"""Photo quality checks. Each returns a CheckResult with a plain-English message."""

from __future__ import annotations

import math
from dataclasses import dataclass

import cv2
import numpy as np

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
                                       f"{s.soft_face_width_px} px or more looks best.", value=fw, hard=False))
        else:
            results.append(CheckResult("face_size", "Face large enough", "pass", f"The face is large enough ({fw:.0f} px wide).", value=fw))
    else:
        results.append(CheckResult("face_size", "Face large enough", "skip", skip_msg))

    # 3. not blurry (measured on the face when there is one)
    sharp = sharpness(region)
    ok = sharp >= s.min_sharpness
    results.append(CheckResult("sharpness", "Sharp enough", "pass" if ok else "fail",
                               "The photo is sharp enough." if ok else
                               "The photo looks blurry. Hold the camera steady and focus on the face.", value=sharp))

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
            if yaw > s.max_yaw_ratio:
                results.append(CheckResult("frontal", "Facing the camera", "fail",
                                           "The head is turned to the side. Look straight at the camera.", value=yaw))
            elif roll > s.max_roll_deg:
                results.append(CheckResult("frontal", "Facing the camera", "fail",
                                           f"The head is tilted by about {roll:.0f} degrees. Keep it level.", value=roll))
            else:
                results.append(CheckResult("frontal", "Facing the camera", "pass",
                                           "The face looks roughly frontal.", value=yaw))
    return results


def hard_failures(results: list[CheckResult]) -> list[CheckResult]:
    return [r for r in results if r.hard and r.failed]
