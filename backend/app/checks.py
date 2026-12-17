"""Photo quality checks. Each returns a CheckResult with a plain-English message."""

from __future__ import annotations

import math
from dataclasses import dataclass

import cv2
import numpy as np

from .analysis import exposure_gain, mouth_open_ratio, sample_skin
from .config import Settings
from .faces import Face


@dataclass
class CheckResult:
    id: str
    label: str
    status: str  # "pass" | "warn" (accepted, but worth knowing) | "fail" | "skip"
    message: str
    hard: bool = True  # a failed hard check rejects the upload
    value: float | None = None

    @property
    def failed(self) -> bool:
        return self.status == "fail"

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "label": self.label,
            "status": self.status,
            "hard": self.hard,
            "message": self.message,
            "value": None if self.value is None else round(self.value, 3),
        }


def _crop(gray: np.ndarray, face: Face) -> np.ndarray:
    x, y, w, h = face.box
    h_img, w_img = gray.shape[:2]
    x0, y0 = max(0, int(x)), max(0, int(y))
    x1, y1 = min(w_img, int(x + w)), min(h_img, int(y + h))
    crop = gray[y0:y1, x0:x1]
    return crop if crop.size else gray


def sharpness(gray: np.ndarray) -> float:
    """Variance of the Laplacian, measured at a fixed width so it does not depend on image size."""
    h, w = gray.shape[:2]
    target = 256
    if w != target:
        gray = cv2.resize(gray, (target, max(1, round(h * target / w))), interpolation=cv2.INTER_AREA)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def face_detail(gray: np.ndarray, face: Face) -> float | None:
    """How much fine detail the skin of the face has: variance of the Laplacian on the middle of the face (from just above the eyes to just
    below the mouth, 0.9 eye distances either side of the middle), at a fixed width. The whole face box also holds hair, glasses frames and the
    background edge, which are sharp even when the skin is soft, so they would hide a hazy or smoothed face. None when that area is outside the photo."""
    if not face.landmarks:
        return None
    re, le, mr, ml = (np.array(face.landmarks[k], float) for k in ("right_eye", "left_eye", "mouth_right", "mouth_left"))
    e = float(np.linalg.norm(le - re))
    cx = (re[0] + le[0]) / 2
    h, w = gray.shape[:2]
    x0, x1 = int(round(cx - 0.9 * e)), int(round(cx + 0.9 * e))
    y0, y1 = int(round(min(re[1], le[1]) - 0.3 * e)), int(round(max(mr[1], ml[1]) + 0.3 * e))
    if x0 < 0 or y0 < 0 or x1 > w or y1 > h or x1 - x0 < 40 or y1 - y0 < 40:
        return None
    return sharpness(gray[y0:y1, x0:x1])


def run_checks(image: np.ndarray, faces: list[Face], s: Settings) -> list[CheckResult]:
    h, w = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    results: list[CheckResult] = []

    # 1. exactly one face
    n = len(faces)
    if n == 1:
        results.append(CheckResult("one_face", "Exactly one face", "pass", "Found one face.", value=1))
    elif n == 0:
        results.append(CheckResult("one_face", "Exactly one face", "fail",
                                   "No face was found. Use a clear photo of one person facing the camera.", value=0))
    else:
        results.append(CheckResult("one_face", "Exactly one face", "fail",
                                   f"Found {n} faces. Use a photo with only you in it.", value=n))
    face = faces[0] if n == 1 else None
    if face is not None and face.problems:
        # a detection the plausibility checks do not trust: say so instead of passing it
        results[-1] = CheckResult("one_face", "Exactly one face", "fail",
                                  "Found something that might be a face, but not confident it is one ("
                                  + "; ".join(face.problems) + "). Use a clear, well-lit photo of one face looking at the camera.",
                                  value=face.score)
        face = None
    region = _crop(gray, face) if face else gray
    skip_msg = "Not checked because there is not exactly one face."

    # 2. face size in pixels: too small is rejected, small is accepted with a warning
    if face:
        fw = face.box[2]
        if fw < s.min_face_width_px:
            results.append(CheckResult("face_size", "Face large enough", "fail",
                                       f"The face is too small ({fw:.0f} px wide, at least {s.min_face_width_px} px is needed). "
                                       "Move closer or crop the photo around the face.", value=fw))
        elif fw < s.soft_face_width_px:
            results.append(CheckResult("face_size", "Face large enough", "warn",
                                       f"The face is small ({fw:.0f} px wide), so the face texture will be soft. "
                                       f"Move closer or crop the photo around the face: {s.soft_face_width_px} px or more looks best.", value=fw, hard=False))
        else:
            results.append(CheckResult("face_size", "Face large enough", "pass", f"The face is large enough ({fw:.0f} px wide).", value=fw))
    else:
        results.append(CheckResult("face_size", "Face large enough", "skip", skip_msg))

    # 3. not blurry (measured on the face when there is one)
    sharp = sharpness(region)
    detail = face_detail(gray, face) if face else None
    if sharp < s.min_sharpness:
        results.append(CheckResult("sharpness", "Sharp enough", "fail",
                                   "The photo looks blurry. Hold the camera steady and focus on the face.", value=sharp))
    elif detail is not None and detail < s.warn_soft_detail:
        # only a warning: the photo is usable, but the skin has little fine detail, so the avatar's face will look smooth and flat
        results.append(CheckResult("sharpness", "Sharp enough", "warn",
                                   f"The face is soft (detail {detail:.0f}; {s.warn_soft_detail:.0f} or more looks best), so the avatar's skin will look smooth and low in detail. "
                                   "Retake it in even daylight, with the camera focused on your face (tap it on the screen), held still, "
                                   "no beauty filter or digital zoom, and the lens wiped clean.", value=detail, hard=False))
    else:
        results.append(CheckResult("sharpness", "Sharp enough", "pass", "The photo is sharp enough.", value=sharp if detail is None else detail))

    # 4. lighting
    mean = float(region.mean())
    if mean < s.min_brightness:
        results.append(CheckResult("lighting", "Good lighting", "fail",
                                   "The face is too dark. Face a window or turn on a light.", value=mean))
    elif mean > s.max_brightness:
        results.append(CheckResult("lighting", "Good lighting", "fail",
                                   "The face is too bright or washed out. Avoid direct flash or strong backlight.", value=mean))
    else:
        results.append(CheckResult("lighting", "Good lighting", "pass", "The lighting looks fine.", value=mean))

    # 5. roughly frontal (needs landmarks)
    if face is None:
        results.append(CheckResult("frontal", "Facing the camera", "skip", skip_msg))
    elif not face.landmarks:
        results.append(CheckResult("frontal", "Facing the camera", "skip",
                                   "This detector gave no landmarks, so the head angle was not checked."))
    else:
        re, le, nose = (np.array(face.landmarks[k], float) for k in ("right_eye", "left_eye", "nose"))
        eye_vec = le - re
        eye_dist = float(np.linalg.norm(eye_vec))
        if eye_dist < 1e-6:
            results.append(CheckResult("frontal", "Facing the camera", "fail", "Could not measure the head angle."))
        else:
            mid = (re + le) / 2
            yaw = abs(float(np.dot(nose - mid, eye_vec / eye_dist))) / eye_dist
            roll = abs(math.degrees(math.atan2(eye_vec[1], eye_vec[0])))
            if yaw > s.max_yaw_ratio:  # (a smaller turn only warns, below)
                results.append(CheckResult("frontal", "Facing the camera", "fail",
                                           "The head is turned to the side. Look straight at the camera.", value=yaw))
            elif roll > s.max_roll_deg:
                results.append(CheckResult("frontal", "Facing the camera", "fail",
                                           f"The head is tilted by about {roll:.0f} degrees. Keep it level.", value=roll))
            elif yaw > s.warn_yaw_ratio:
                results.append(CheckResult("frontal", "Facing the camera", "warn",
                                           "The head is turned a little to the side, so the face on the avatar will look slightly off-centre. "
                                           "Look straight at the camera with your nose between your eyes.", value=yaw, hard=False))
            elif roll > s.warn_roll_deg:
                results.append(CheckResult("frontal", "Facing the camera", "warn",
                                           f"The head is tilted by about {roll:.0f} degrees. It is levelled automatically, but a level head looks best.",
                                           value=roll, hard=False))
            else:
                results.append(CheckResult("frontal", "Facing the camera", "pass",
                                           "The face looks roughly frontal.", value=yaw))

    # 6 and 7: exposure and an open mouth. Both only warn: the photo is used either way.
    skin_lab = sample_skin(image, face)[0] if face and face.landmarks and sample_skin(image, face)[2] else None
    results.append(_exposure_check(image, gray, face, region, skin_lab, s))
    results.append(_mouth_check(image, face, skin_lab, s))
    return results


def _exposure_check(image, gray, face, region, skin_lab, s) -> CheckResult:
    label = "Even exposure"
    if face is None:
        return CheckResult("exposure", label, "skip", "Not checked because there is not exactly one face.")
    h, w = gray.shape
    x, y, bw, bh = face.box
    x0, x1, y0, y1 = max(0, int(x - 0.2 * bw)), min(w, int(x + 1.2 * bw)), max(0, int(y - 0.2 * bh)), min(h, int(y + 1.2 * bh))
    outside = np.ones(gray.shape, bool)
    outside[y0:y1, x0:x1] = False
    face_mean = float(region.mean())
    if outside.mean() > 0.1:
        around = float(gray[outside].mean())
        if 1 < face_mean < 110 and around / face_mean >= s.warn_backlight_ratio and around > 140:  # bright surround AND a dim face: a pale wall behind a well-lit face is fine
            return CheckResult("exposure", label, "warn",
                               "The light is behind you (the background is much brighter than your face), so the face is in shadow. "
                               "Turn so the light, such as a window, is in front of you, or move away from the window.",
                               value=around / face_mean, hard=False)
    if skin_lab is not None:
        gain, info = exposure_gain(image, face, skin_lab)
        if gain >= s.warn_dark_exposure_gain:
            return CheckResult("exposure", label, "warn",
                               "The photo looks underexposed (dark). The skin colour is corrected for it, but your face needs more light: "
                               "face a window or turn on a light, and retake it if you can.", value=gain, hard=False)
        if "sclera_l" in info:
            return CheckResult("exposure", label, "pass", "The exposure looks fine.", value=gain)
    return CheckResult("exposure", label, "pass", "The exposure looks fine.", value=None)


def _mouth_check(image, face, skin_lab, s) -> CheckResult:
    label = "Mouth closed"
    if face is None or not face.landmarks or skin_lab is None:
        return CheckResult("mouth_closed", label, "skip", "Not checked because there is not exactly one face with landmarks.")
    ratio = mouth_open_ratio(image, face, skin_lab)
    if ratio is None:
        return CheckResult("mouth_closed", label, "skip", "The mouth is too close to the edge of the photo to check.")
    if ratio >= s.warn_mouth_open:
        return CheckResult("mouth_closed", label, "warn",
                           "The mouth looks open. Close your lips and relax your face: the avatar's mouth opens by itself when it speaks, "
                           "so it should start closed.", value=ratio, hard=False)
    return CheckResult("mouth_closed", label, "pass", "The mouth looks closed.", value=ratio)


def hard_failures(results: list[CheckResult]) -> list[CheckResult]:
    return [r for r in results if r.hard and r.failed]
