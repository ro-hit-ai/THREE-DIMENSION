"""Measure a face photo: skin tone, hair colour and a few proportions.

Pure numpy + OpenCV colour maths (no extra models). Inputs: a BGR image and a Face with box + 5 landmarks.
Colours are returned as sRGB hex strings. All sampling uses Lab space so "lighter / darker" is perceptual,
and highlights and shadows are trimmed before the median is taken.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

from .faces import Face


class AnalysisError(ValueError):
    pass


@dataclass
class Analysis:
    skin_hex: str
    hair_hex: str | None
    face_ratio: float  # estimated head width / head height, calibrated so an average face is about 0.82 (see FACE_RATIO_CAL)
    eye_spacing: float  # distance between the eyes / estimated head width
    mouth_width: float  # distance between the mouth corners / estimated head width
    notes: list[str] = field(default_factory=list)
    measurements: dict = field(default_factory=dict)  # raw numbers behind the proportions, for debugging


# Head proportions come from the landmarks, because the detector box is tight (roughly brow to chin, cheek to cheek)
# and its aspect ratio says little about the head. Typical human proportions in units of the eye distance e and the
# distance v from the eye line to the mouth (v is about 1.06 e):
FACE_WIDTH_PER_EYE = 2.25  # head width ~ 2.25 e
BOX_WIDTH_GROW = 1.12  # the tight box is about 12% narrower than the head
HEAD_HEIGHT_PER_V = 3.3  # crown to chin ~ 3.3 v
FACE_RATIO_CAL = 1.25  # an average face (width/height about 0.66) maps to the avatar's default 0.82


# ---------- colour helpers ----------

def _to_lab(bgr_pixels: np.ndarray) -> np.ndarray:
    """(N,3) float32 BGR 0..1 -> (N,3) Lab (L 0..100)."""
    return cv2.cvtColor(bgr_pixels.reshape(-1, 1, 3).astype(np.float32), cv2.COLOR_BGR2Lab).reshape(-1, 3)


def lab_to_hex(lab: np.ndarray) -> str:
    bgr = cv2.cvtColor(np.asarray(lab, np.float32).reshape(1, 1, 3), cv2.COLOR_Lab2BGR).reshape(3)
    r, g, b = (int(round(float(np.clip(v, 0, 1)) * 255)) for v in (bgr[2], bgr[1], bgr[0]))
    return f"#{r:02x}{g:02x}{b:02x}"


def delta_e(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.linalg.norm(np.asarray(a) - np.asarray(b)))


def _patch(image: np.ndarray, cx: float, cy: float, r: float) -> tuple[np.ndarray, float]:
    """Square patch around (cx, cy) with half-size r. Returns (pixels (N,3) float 0..1, fraction inside image)."""
    h, w = image.shape[:2]
    x0, x1 = int(round(cx - r)), int(round(cx + r))
    y0, y1 = int(round(cy - r)), int(round(cy + r))
    full = max(1, (x1 - x0) * (y1 - y0))
    cx0, cx1, cy0, cy1 = max(0, x0), min(w, x1), max(0, y0), min(h, y1)
    if cx1 <= cx0 or cy1 <= cy0:
        return np.empty((0, 3), np.float32), 0.0
    px = image[cy0:cy1, cx0:cx1].reshape(-1, 3).astype(np.float32) / 255.0
    return px, ((cx1 - cx0) * (cy1 - cy0)) / full


def _trimmed_median_lab(pixels: np.ndarray, lo: float = 15, hi: float = 85) -> tuple[np.ndarray, float]:
    """Median Lab colour after dropping the darkest and brightest pixels (shadows and highlights).
    Returns (median_lab, "busyness": the larger of the std of L and of the a/b channels before trimming).
    Plain hair or skin is around 5-10; random clutter is 20-45."""
    lab = _to_lab(pixels)
    lo_v, hi_v = np.percentile(lab[:, 0], [lo, hi])
    kept = lab[(lab[:, 0] >= lo_v) & (lab[:, 0] <= hi_v)]
    if len(kept) == 0:
        kept = lab
    busy = max(float(lab[:, 0].std()), float(lab[:, 1].std()), float(lab[:, 2].std()))
    return np.median(kept, axis=0), busy


# ---------- face geometry ----------

def _frame(face: Face):
    lm = face.landmarks
    re, le = np.array(lm["right_eye"], float), np.array(lm["left_eye"], float)
    mr, ml = np.array(lm["mouth_right"], float), np.array(lm["mouth_left"], float)
    eye_vec = le - re
    e = float(np.linalg.norm(eye_vec))
    if e < 1e-6:
        raise AnalysisError("The eye landmarks are on top of each other.")
    d = eye_vec / e
    up = np.array([d[1], -d[0]])  # perpendicular to the eye line, pointing towards the top of the head
    return re, le, mr, ml, e, d, up, (re + le) / 2


def analyze_face(image: np.ndarray, face: Face) -> Analysis:
    if not face.landmarks:
        raise AnalysisError("This face has no landmarks, so it cannot be measured.")
    re, le, mr, ml, e, d, up, mid = _frame(face)
    notes: list[str] = []

    # --- skin: two cheeks (between eye and mouth corner, a little outward) and the forehead ---
    r_patch = 0.13 * e
    centers = [
        (re + mr) / 2 - d * 0.10 * e,
        (le + ml) / 2 + d * 0.10 * e,
        mid + up * 0.75 * e,
    ]
    meds, usable = [], 0
    for c in centers:
        px, inside = _patch(image, c[0], c[1], r_patch)
        if inside >= 0.6 and len(px) >= 25:
            meds.append(_trimmed_median_lab(px)[0])
            usable += 1
    if usable == 0:
        raise AnalysisError("The cheek and forehead areas are outside the photo.")
    skin_lab = np.median(np.array(meds), axis=0)  # median of patch medians: one bad patch (hair, glasses) is outvoted
    if usable < 3:
        notes.append("Part of the face area was outside the photo, so the skin tone is less certain.")
    if usable >= 2 and max(delta_e(m, skin_lab) for m in meds) > 18:
        notes.append("The skin looks unevenly lit, so the skin tone is approximate. You can adjust it.")

    # --- hair: a patch above the forehead ---
    hair_hex = None
    hc = mid + up * 1.5 * e
    px, inside = _patch(image, hc[0], hc[1], 0.25 * e)
    if inside < 0.7 or len(px) < 25:
        notes.append("There is no room above the head to read the hair colour. Pick it yourself.")
    else:
        hair_lab, busy = _trimmed_median_lab(px, 10, 90)
        chroma = float(np.hypot(hair_lab[1], hair_lab[2]))
        if busy > 18:
            notes.append("The area above the head is busy, so the hair colour was not guessed. Pick it yourself.")
        elif delta_e(hair_lab, skin_lab) < 14:
            notes.append("The area above the forehead looks like skin (bald or short hair?), so hair colour was not guessed.")
        elif hair_lab[0] > 85 and chroma < 8:
            notes.append("The area above the head is white or grey (a wall?), so the hair colour was not guessed.")
        else:
            hair_hex = lab_to_hex(hair_lab)

    # --- proportions: head width and height estimated from the landmarks (the box only contributes to the width) ---
    bx, by, bw, bh = face.box
    if bw <= 0 or bh <= 0:
        raise AnalysisError("The face box is empty.")
    mouth_c = (mr + ml) / 2
    v = float(np.dot(mid - mouth_c, up))  # eye line to mouth, along the face's own vertical (positive when upright)
    if v < 0.2 * e:
        raise AnalysisError("The mouth is not below the eyes, so the face cannot be measured.")
    width = 0.5 * FACE_WIDTH_PER_EYE * e + 0.5 * BOX_WIDTH_GROW * bw
    height = HEAD_HEIGHT_PER_V * v
    raw_ratio = width / height
    measurements = {
        "box_ratio": round(bw / bh, 3),  # the old measure: detector box width / height
        "landmark_ratio": round(raw_ratio, 3),  # estimated head width / height before calibration
        "face_ratio_raw": round(FACE_RATIO_CAL * raw_ratio, 3),  # what goes into the spec, before clamping to its range
        "eye_distance_px": round(e, 1), "eye_to_mouth_px": round(v, 1), "head_width_px": round(width, 1),
        "head_height_px": round(height, 1), "box_width_px": round(bw, 1), "box_height_px": round(bh, 1),
    }
    return Analysis(
        skin_hex=lab_to_hex(skin_lab),
        hair_hex=hair_hex,
        face_ratio=FACE_RATIO_CAL * raw_ratio,
        eye_spacing=e / width,
        mouth_width=float(np.linalg.norm(ml - mr)) / width,
        notes=notes,
        measurements=measurements,
    )
