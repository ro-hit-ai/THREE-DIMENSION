"""Face texture: the photo's face, levelled, cropped, resized to a square and feathered, for projecting onto the avatar.

Steps (all numpy / OpenCV, no models):
  1. Rotate the photo about the midpoint between the eyes so the eye line is horizontal.
  2. Crop a square around the face (side = SIDE_FACTOR x the eye distance, eyes EYE_FRAC from the top), clamped inside
     the image (shifted, and shrunk if the image is smaller than the crop).
  3. Resize to `size` x `size` (512).
  4. Build the alpha channel: 1 over the face, smoothly 0 towards a face-shaped ellipse inside the square, and 0 where
     the rotation left no photo behind it. Colours near the border are filled by replication so no dark fringe appears.
Landmark positions in the texture are returned as fractions (0..1) of its width and height, x right, y down, as in the photo
(the person's right eye is on the left of the picture).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import cv2
import numpy as np

from .glasses import measure_glasses, remove_glasses
from .faces import Face

SIDE_FACTOR = 2.9  # crop side / distance between the eyes (a face is about 2.3 eye distances wide)
EYE_FRAC = 0.42  # eyes sit this far down the crop
# Face-shaped (elliptical) feather, in fractions of the texture side. Narrower than the crop so the photo's background
# beside the cheeks and jaw has faded out completely before the face outline; the avatar's skin tone shows there instead.
# The top is deliberately low (about 0.8 eye distances above the eyes): the photo's hair and hairline stay out of the
# patch, and the avatar's own skin and hair show above it. The wide, soft feather hides the outline of the patch.
ELLIPSE = (0.5, 0.575, 0.385, 0.43)  # centre x, centre y, half width, half height
FEATHER = (0.62, 1.0)  # alpha is 1 inside 62% of the ellipse radius and falls smoothly to 0 at the ellipse itself
LANDMARKS = ("right_eye", "left_eye", "nose", "mouth_right", "mouth_left")


class TextureError(ValueError):
    pass


@dataclass
class FaceTexture:
    rgba: np.ndarray  # (size, size, 4) uint8, BGRA, straight (not premultiplied) alpha
    landmarks: dict[str, tuple[float, float]]  # fractions of the texture size, plus "mouth" (centre of the mouth corners)
    skin_median: str  # "#rrggbb": median colour of the plain skin of the texture (no eyes, brows or mouth)
    skin_cheek_mean: str  # "#rrggbb": plain mean of the three small sample boxes the avatar's skin tone is measured from
    rotation_deg: float  # how far the photo was rotated to level the eyes
    crop_side_px: int  # side of the crop in (rotated) photo pixels
    notes: list[str] = field(default_factory=list)

    def info(self) -> dict:
        return {
            "size": int(self.rgba.shape[0]),
            "landmarks": {k: [round(v[0], 5), round(v[1], 5)] for k, v in self.landmarks.items()},
            "skin_median": self.skin_median,
            "skin_cheek_mean": self.skin_cheek_mean,
            "rotation_deg": round(self.rotation_deg, 3),
            "crop_side_px": self.crop_side_px,
            "notes": self.notes,
        }


# ---------- geometry ----------

def eye_roll_degrees(right_eye, left_eye) -> float:
    """Angle of the eye line in image coordinates (y down). Positive = the left eye (image right) is lower."""
    return math.degrees(math.atan2(left_eye[1] - right_eye[1], left_eye[0] - right_eye[0]))


def leveling_matrix(right_eye, left_eye) -> tuple[np.ndarray, float]:
    """2x3 affine that rotates about the eye midpoint so the eyes end up level, and the angle used.
    cv2 treats a positive angle as counter-clockwise on screen, which is what undoes a clockwise tilt."""
    angle = eye_roll_degrees(right_eye, left_eye)
    mid = ((right_eye[0] + left_eye[0]) / 2, (right_eye[1] + left_eye[1]) / 2)
    return cv2.getRotationMatrix2D(mid, angle, 1.0), angle


def apply_affine(m: np.ndarray, pt) -> tuple[float, float]:
    x, y = pt
    return (float(m[0, 0] * x + m[0, 1] * y + m[0, 2]), float(m[1, 0] * x + m[1, 1] * y + m[1, 2]))


def crop_square(mid, eye_dist: float, width: int, height: int) -> tuple[float, float, int, list[str]]:
    """Square crop around the face, always inside the image. Returns (left, top, side, notes)."""
    notes: list[str] = []
    side = max(8, int(round(SIDE_FACTOR * eye_dist)))
    if side > min(width, height):
        side = min(width, height)
        notes.append("The photo is tight around the face, so the texture crop was reduced and has less margin.")
    left = mid[0] - side / 2
    top = mid[1] - EYE_FRAC * side
    clamped_left = min(max(left, 0.0), width - side)
    clamped_top = min(max(top, 0.0), height - side)
    if abs(clamped_left - left) > 1 or abs(clamped_top - top) > 1:
        notes.append("The face is close to the edge of the photo, so the crop was shifted; the face may sit off centre.")
    return clamped_left, clamped_top, side, notes


def feather_alpha(size: int, start: float = FEATHER[0], end: float = FEATHER[1], ellipse=ELLIPSE) -> np.ndarray:
    """(size, size) float32 in 0..1: 1 inside `start` x the ellipse, smootherstep down to 0 at `end` x the ellipse."""
    cx, cy, rx, ry = ellipse
    c = (np.arange(size, dtype=np.float32) + 0.5) / size
    d = np.sqrt(((c[None, :] - cx) / rx) ** 2 + ((c[:, None] - cy) / ry) ** 2)
    t = np.clip((end - d) / (end - start), 0.0, 1.0)
    return t * t * t * (t * (6 * t - 15) + 10)  # smootherstep: no visible kink where the fade starts or ends


def _hex_from_bgr(bgr) -> str:
    b, g, r = (int(round(float(v))) for v in bgr)
    return f"#{r:02x}{g:02x}{b:02x}"


def skin_colours(colour: np.ndarray, feather: np.ndarray, frac: dict[str, tuple[float, float]]) -> tuple[str, str]:
    """(median of the plain skin, mean of the three analysis sample boxes) of a BGR texture, as hex.

    The median covers the whole opaque face except eyes, brows, nose bridge and mouth. It is the colour the patch looks
    like as a whole, and what the "match patch to skin" correction compares against the avatar's skin tone."""
    size = colour.shape[0]
    e = (frac["left_eye"][0] - frac["right_eye"][0]) * size  # eye distance in texture pixels
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) + 0.5
    mask = feather > 0.99
    for k in ("right_eye", "left_eye"):  # eye + brow band
        cx, cy = frac[k][0] * size, frac[k][1] * size
        mask &= ~((np.abs(xx - cx) < 0.42 * e) & (yy > cy - 0.5 * e) & (yy < cy + 0.22 * e))
    mx, my = frac["mouth"][0] * size, frac["mouth"][1] * size
    mask &= ~((np.abs(xx - mx) < 0.6 * e) & (np.abs(yy - my) < 0.25 * e))
    nx, ny = frac["nose"][0] * size, frac["nose"][1] * size
    mask &= ~((np.abs(xx - nx) < 0.2 * e) & (np.abs(yy - ny) < 0.3 * e))
    if mask.sum() < 200:
        mask = feather > 0.99
    median = np.median(colour[mask], axis=0)
    # the three boxes the skin tone is measured from (same places as analysis.py: both cheeks, forehead)
    rx, ry = frac["right_eye"][0] * size, frac["right_eye"][1] * size
    lx, ly = frac["left_eye"][0] * size, frac["left_eye"][1] * size
    mrx, mry = frac["mouth_right"][0] * size, frac["mouth_right"][1] * size
    mlx, mly = frac["mouth_left"][0] * size, frac["mouth_left"][1] * size
    boxes = [((rx + mrx) / 2 - 0.10 * e, (ry + mry) / 2), ((lx + mlx) / 2 + 0.10 * e, (ly + mly) / 2),
             ((rx + lx) / 2, (ry + ly) / 2 - 0.75 * e)]
    r = 0.13 * e
    px = []
    for cx, cy in boxes:
        x0, x1, y0, y1 = int(max(0, cx - r)), int(min(size, cx + r)), int(max(0, cy - r)), int(min(size, cy + r))
        if x1 > x0 and y1 > y0:
            px.append(colour[y0:y1, x0:x1].reshape(-1, 3))
    mean = np.concatenate(px).mean(axis=0) if px else median
    return _hex_from_bgr(median), _hex_from_bgr(mean)


# ---------- main entry ----------

HIGH_SIZE, SHARP_CROP_PX = 1024, 900


def texture_size(crop_side_px: int, max_size: int = HIGH_SIZE) -> int:
    """512 normally; 1024 when the face crop in the photo is at least 900 px wide (a smaller crop gains nothing from more pixels)."""
    return HIGH_SIZE if crop_side_px >= SHARP_CROP_PX and max_size >= HIGH_SIZE else 512


def build_face_texture(image: np.ndarray, face: Face, size: int | None = None, max_size: int = HIGH_SIZE) -> FaceTexture:
    if not face.landmarks:
        raise TextureError("This face has no landmarks, so a face texture cannot be made.")
    lm = {k: tuple(map(float, face.landmarks[k])) for k in LANDMARKS}
    eye_dist = math.dist(lm["right_eye"], lm["left_eye"])
    if eye_dist < 4:
        raise TextureError("The eyes are too close together to build a texture.")
    h, w = image.shape[:2]

    m, angle = leveling_matrix(lm["right_eye"], lm["left_eye"])
    rot = {k: apply_affine(m, p) for k, p in lm.items()}
    mid = ((rot["right_eye"][0] + rot["left_eye"][0]) / 2, (rot["right_eye"][1] + rot["left_eye"][1]) / 2)
    left, top, side, notes = crop_square(mid, eye_dist, w, h)
    if size is None:
        size = texture_size(side, max_size)

    # rotate + crop in one warp (translation folded into the matrix), then one resize to the final size
    m_crop = m.copy()
    m_crop[0, 2] -= left
    m_crop[1, 2] -= top
    colour = cv2.warpAffine(image, m_crop, (side, side), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    valid = cv2.warpAffine(np.full((h, w), 255, np.uint8), m_crop, (side, side), flags=cv2.INTER_LINEAR,
                           borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    interp = cv2.INTER_AREA if side > size else cv2.INTER_CUBIC
    colour = cv2.resize(colour, (size, size), interpolation=interp)
    valid = cv2.resize(valid, (size, size), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0

    glasses = measure_glasses(image, lm["right_eye"], lm["left_eye"])
    if glasses:  # the avatar wears them as an object (frontend glasses.js), so they must not be painted on the face as well
        k = size / side
        colour = remove_glasses(colour, glasses, lambda p: ((mid[0] + p[0] * eye_dist - left) * k - 0.5, (mid[1] + p[1] * eye_dist - top) * k - 0.5), eye_dist * k)

    feather = feather_alpha(size)
    alpha = np.clip(valid * feather, 0, 1)
    # how much of the inner face area had no photo behind it (rotation or image border)?
    inner = feather > 0.99
    if inner.any() and float((valid[inner] < 0.99).mean()) > 0.03:
        notes.append("Part of the face area was outside the photo, so the texture has transparent gaps there.")

    rgba = np.dstack([colour, np.round(alpha * 255).astype(np.uint8)])
    frac = {k: ((p[0] - left) / side, (p[1] - top) / side) for k, p in rot.items()}
    frac["mouth"] = ((frac["mouth_right"][0] + frac["mouth_left"][0]) / 2, (frac["mouth_right"][1] + frac["mouth_left"][1]) / 2)
    skin_median, skin_cheek_mean = skin_colours(colour, feather, frac)
    return FaceTexture(rgba=rgba, landmarks=frac, skin_median=skin_median, skin_cheek_mean=skin_cheek_mean,
                       rotation_deg=angle, crop_side_px=side, notes=notes)


def encode_png(rgba: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", rgba)
    if not ok:
        raise TextureError("Could not encode the texture.")
    return buf.tobytes()
