"""Measure a face photo: skin tone, hair colour and a few proportions.

Pure numpy + OpenCV colour maths (no extra models). Inputs: a BGR image and a Face with box + 5 landmarks.
Colours are returned as sRGB hex strings. All sampling uses Lab space so "lighter / darker" is perceptual,
and highlights and shadows are trimmed before the median is taken.

Skin tone is corrected for exposure: the whites of the eyes are the one thing in a face that should look the same in
every photo (nearly white, neutral), so how bright they came out says how far the exposure is off. See exposure_gain().
"""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

from .faces import Face
from .ears import measure_ears
from .glasses import measure_glasses
from .hair import cut_out, measure_hair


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
    jaw_width: float | None = None  # lower-face width / the base head's, from the outline in the photo; None = not measurable
    facial_hair: str = "none"  # "none" | "moustache" | "beard", from how dark the lip and chin areas are
    exposure_gain: float = 1.0  # linear-light factor the skin colour was multiplied by (1 = left as photographed)
    cast_gains: list | None = None  # per-channel linear gains (R, G, B) at full strength; None = the eye whites were not found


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


# ---------- exposure ----------

SCLERA_SIDE = 0.17  # eye distances from the pupil, sideways: on the white of the eye
# Lab L* of the eye whites: at or above SCLERA_OK the photo is taken as it is; at or below SCLERA_FULL they are lifted all the way to
# SCLERA_TARGET, in between smoothly. Above SCLERA_CLIPPED (blown out) they are taken down to SCLERA_BRIGHT.
SCLERA_OK, SCLERA_FULL, SCLERA_TARGET = 72.0, 58.0, 76.0
SCLERA_CLIPPED, SCLERA_BRIGHT = 95.0, 90.0
GAIN_LIMITS = (0.6, 4.0)


def _srgb_to_linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def _lab_y(l_star: float) -> float:
    """Relative luminance of a Lab lightness."""
    f = (l_star + 16.0) / 116.0
    return f ** 3 if f > 6 / 29 else (f - 16 / 116) * 3 * (6 / 29) ** 2


def exposure_gain(image: np.ndarray, face: Face, skin_lab: np.ndarray) -> tuple[float, dict]:
    """How much brighter (in linear light) the photo should be: 1 = leave it.

    Looks at the whites of the eyes (a small patch each side of every pupil). A usable patch is brighter than the skin,
    not strongly coloured and not clipped. With a patch at both eyes, their median lightness is compared with the band
    an ordinary exposure gives: a darker white is brightened towards SCLERA_TARGET, a blown-out one is darkened.
    Anything unclear (closed eyes, glasses, one eye in shadow) gives 1 and says why in the returned info."""
    lm = face.landmarks
    re, le = np.array(lm["right_eye"], float), np.array(lm["left_eye"], float)
    e = float(np.linalg.norm(le - re))
    d = (le - re) / e
    info: dict = {"sclera_patches": 0}
    per_eye = []
    down = np.array([-d[1], d[0]])
    for eye in (re, le):
        best = None
        # The detector's eye points are a few pixels off on some faces, so look around the nominal place for the white:
        # beside the iris, a little up or down. The pupil/iris is the darkest spot close to the eye point.
        iris = [np.median(_to_lab(_patch(image, *(eye + d * ox * e + down * oy * e), max(1.0, 0.02 * e))[0])[:, 0]) for ox in (-0.04, 0, 0.04) for oy in (-0.04, 0, 0.04)
                if len(_patch(image, *(eye + d * ox * e + down * oy * e), max(1.0, 0.02 * e))[0])]
        darkest = min(iris) if iris else None
        for sign in (-1, 1):
            for off in (0.13, 0.17, 0.21):
                for oy in (-0.05, 0.0, 0.05):
                    c = eye + sign * d * off * e + down * oy * e
                    px, inside = _patch(image, c[0], c[1], max(1.5, 0.03 * e))
                    if inside < 0.9 or len(px) < 6 or darkest is None:
                        continue
                    lab = np.median(_to_lab(px), axis=0)
                    chroma = float(np.hypot(lab[1], lab[2]))
                    if lab[0] < skin_lab[0] + 8 or chroma > 25 or lab[0] > 98 or darkest > lab[0] - 15:
                        continue
                    best = lab[0] if best is None else max(best, lab[0])
        if best is not None:
            per_eye.append(float(best))
    info["sclera_patches"] = len(per_eye)
    if len(per_eye) < 2:
        info["reason"] = "the whites of both eyes were not clearly visible"
        return 1.0, info
    white = float(np.median(per_eye))
    info["sclera_l"] = round(white, 1)
    lift = min(max((SCLERA_OK - white) / (SCLERA_OK - SCLERA_FULL), 0.0), 1.0)
    want = white + (SCLERA_TARGET - white) * lift
    if white > SCLERA_CLIPPED:
        want = white - (white - SCLERA_BRIGHT) * min((white - SCLERA_CLIPPED) / 3.0, 1.0)
    gain = _lab_y(want) / max(_lab_y(white), 1e-4)
    return float(min(max(gain, GAIN_LIMITS[0]), GAIN_LIMITS[1])), info


# ---------- colour cast: the whites of the eyes should be (nearly) neutral ----------

CAST_TARGET = np.array([1.0, 0.96, 0.90])  # linear R, G, B of an eye white in ordinary light, slightly warm (relative sizes only)
CAST_NONE = 0.08  # every channel within this of 1 at full strength: no visible cast, nothing is changed
CAST_MAX_SPREAD = 8.0  # largest / smallest channel gain at full strength; more means this was not an eye white (or the photo is unusable)
CAST_DEFAULT = 0.5  # share of the correction that is applied unless the user moves the slider
WHITE_MAX_CHROMA = 60  # eye whites in strongly coloured light stay below this (the exposure check uses 25; coloured light needs more room)
WHITE_PAIR_DE = 12  # the two eyes' whites must agree this closely (Lab a/b distance) or neither is trusted


def _lin_luma(rgb: np.ndarray) -> float:
    return float(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2])


def _lab_to_linear_rgb(lab: np.ndarray) -> np.ndarray:
    bgr = cv2.cvtColor(np.asarray(lab, np.float32).reshape(1, 1, 3), cv2.COLOR_Lab2BGR).reshape(3).astype(np.float64)
    return _srgb_to_linear(np.clip(bgr[::-1], 0, 1))


def _linear_rgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    srgb = _linear_to_srgb(np.clip(rgb, 0, 1))
    return cv2.cvtColor(srgb[::-1].astype(np.float32).reshape(1, 1, 3), cv2.COLOR_BGR2Lab).reshape(3)


def eye_whites(image: np.ndarray, face: Face, skin_lab: np.ndarray) -> tuple[list[np.ndarray], dict]:
    """The linear-light RGB of the white of each eye, or an empty list with the reason. Strict on purpose: a wrong 'white' would tint the whole face.

    A patch beside the iris counts only if it is brighter than the skin, clearly lighter than the darkest spot at the iris, even in lightness
    (not a highlight or an eyelash), not clipped, paler than the skin and of a similar hue. Both eyes must give one, and they must agree."""
    lm = face.landmarks
    re, le = np.array(lm["right_eye"], float), np.array(lm["left_eye"], float)
    e = float(np.linalg.norm(le - re))
    d = (le - re) / e
    down = np.array([-d[1], d[0]])
    skin_chroma = float(np.hypot(skin_lab[1], skin_lab[2]))
    skin_hue = float(np.arctan2(skin_lab[2], skin_lab[1]))
    found, labs = [], []
    for eye in (re, le):
        iris = [np.median(_to_lab(_patch(image, *(eye + d * ox * e + down * oy * e), max(1.0, 0.02 * e))[0])[:, 0]) for ox in (-0.04, 0, 0.04) for oy in (-0.04, 0, 0.04)
                if len(_patch(image, *(eye + d * ox * e + down * oy * e), max(1.0, 0.02 * e))[0])]
        darkest = min(iris) if iris else None
        best = None
        for sign in (-1, 1):
            for off in (0.13, 0.17, 0.21):
                for oy in (-0.05, 0.0, 0.05):
                    c = eye + sign * d * off * e + down * oy * e
                    px, inside = _patch(image, c[0], c[1], max(1.5, 0.03 * e))
                    if inside < 0.9 or len(px) < 9 or darkest is None:
                        continue
                    lab_px = _to_lab(px)
                    lab = np.median(lab_px, axis=0)
                    chroma = float(np.hypot(lab[1], lab[2]))
                    hue_gap = abs(float(np.angle(np.exp(1j * (np.arctan2(lab[2], lab[1]) - skin_hue)))))
                    if (lab[0] < skin_lab[0] + 8 or lab[0] > 98 or darkest > lab[0] - 15 or px.max() > 0.97
                            or chroma > WHITE_MAX_CHROMA or chroma > 1.05 * skin_chroma or hue_gap > np.radians(40)
                            or float(np.std(lab_px[:, 0])) > 7):
                        continue
                    if best is None or lab[0] > best[0][0]:
                        keep = (lab_px[:, 0] >= np.percentile(lab_px[:, 0], 40))
                        rgb = _srgb_to_linear(px[keep][:, ::-1]).mean(axis=0)
                        best = (lab, rgb)
        if best is not None:
            labs.append(best[0])
            found.append(best[1])
    info: dict = {"white_patches": len(found)}
    if len(found) < 2:
        info["reason"] = "the whites of both eyes were not clearly visible"
        return [], info
    if float(np.hypot(*(labs[0][1:] - labs[1][1:]))) > WHITE_PAIR_DE:
        info["reason"] = "the whites of the two eyes have different colours (glasses, a reflection or uneven light)"
        return [], info
    info["white_hex"] = lab_to_hex(np.median(np.array(labs), axis=0))
    return found, info


def colour_cast(image: np.ndarray, face: Face, skin_lab: np.ndarray) -> tuple[np.ndarray | None, dict]:
    """Per-channel linear gains (R, G, B) that make the eye whites look like ordinary white, at full strength, or None if they cannot be found.

    The gains keep the brightness of the whites, and are then scaled down if they would make the skin lighter (the correction never makes skin
    paler). At a share s of the correction use gains ** s: that stays darker or equal as well."""
    whites, info = eye_whites(image, face, skin_lab)
    if not whites:
        info["found"] = False
        return None, info
    w = np.mean(whites, axis=0)
    g = CAST_TARGET / np.maximum(w, 1e-4)
    g = g * _lin_luma(w) / max(_lin_luma(w * g), 1e-6)
    skin = _lab_to_linear_rgb(skin_lab)
    lighter = _lin_luma(skin * g) / max(_lin_luma(skin), 1e-6)
    if lighter > 1.0:
        g = g / lighter
    info["cast_spread"] = round(float(g.max() / g.min()), 2)
    if g.max() / g.min() > CAST_MAX_SPREAD:
        info["found"], info["reason"] = False, "the whites of the eyes are too strongly coloured to be trusted"
        return None, info
    info["found"] = True
    if float(np.max(np.abs(g / g.mean() - 1))) < CAST_NONE:
        info["reason"] = "no visible colour cast"
        return np.ones(3), info
    return g, info


def _tint(lab: np.ndarray, gains: np.ndarray, strength: float) -> np.ndarray:
    """A Lab colour with its linear RGB multiplied by gains ** strength."""
    return _linear_rgb_to_lab(_lab_to_linear_rgb(lab) * np.power(gains, strength))


def _expose(lab: np.ndarray, gain: float) -> np.ndarray:
    """A Lab colour with its linear light multiplied by `gain`; a channel that would pass white scales them all (keeps the hue)."""
    bgr = cv2.cvtColor(np.asarray(lab, np.float32).reshape(1, 1, 3), cv2.COLOR_Lab2BGR).reshape(3).astype(np.float64)
    lin = _srgb_to_linear(np.clip(bgr, 0, 1)) * gain
    if lin.max() > 1:
        lin = lin / lin.max()
    out = _linear_to_srgb(lin).astype(np.float32)
    return cv2.cvtColor(out.reshape(1, 1, 3), cv2.COLOR_BGR2Lab).reshape(3)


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


# ---------- outline and facial hair, measured on the face turned level ----------

WINDOW_PX_PER_EYE = 100  # the level window is this many pixels per eye distance, so sizes can be read off in eye distances
WINDOW_SIDE = 4.4  # eye distances, left to right and top to bottom
WINDOW_EYES_DOWN = 0.32  # fraction of the window above the eye line
MODEL_JAW_RATIO = 0.77  # lower-face half width / cheek half width of the base head (1.0 in the spec = this)


def _level_window(image: np.ndarray, face: Face):
    """(window BGR, to_window(point) -> (x, y) in eye distances right of / below the eye midpoint)."""
    re, le, _, _, e, d, _, mid = _frame(face)
    size = int(WINDOW_SIDE * WINDOW_PX_PER_EYE)
    k = WINDOW_PX_PER_EYE / e
    angle = float(np.degrees(np.arctan2(d[1], d[0])))
    m = cv2.getRotationMatrix2D((float(mid[0]), float(mid[1])), angle, k)
    m[:, 2] += np.array([size / 2, WINDOW_EYES_DOWN * size]) - np.array([mid[0], mid[1]])
    window = cv2.warpAffine(image, m, (size, size), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR,
                            borderMode=cv2.BORDER_CONSTANT, borderValue=(128, 128, 128))
    def to_window(p):
        q = m @ np.array([p[0], p[1], 1.0])
        return (q[0] - size / 2) / WINDOW_PX_PER_EYE, (q[1] - WINDOW_EYES_DOWN * size) / WINDOW_PX_PER_EYE
    return window, to_window


def _outline_halfwidths(window: np.ndarray, skin_lab: np.ndarray, rows: list[float]) -> dict[float, float]:
    """Half width of the face, in eye distances, at each row (eye distances below the eye line); rows where it cannot be told are left out.
    A pixel belongs to the face when its colour is near the skin colour, or is dark (beard) within a face's width of the middle."""
    size = window.shape[0]
    lab = _to_lab(window.astype(np.float32) / 255.0).reshape(size, size, 3)
    near = np.linalg.norm(lab - skin_lab[None, None, :], axis=2) < 26
    dark = lab[:, :, 0] < skin_lab[0] * 0.6
    out = {}
    cx, cy = size / 2, WINDOW_EYES_DOWN * size
    for y in rows:
        r = int(round(cy + y * WINDOW_PX_PER_EYE))
        if not 0 <= r < size:
            continue
        row_near, row_dark = near[r], dark[r]
        start = int(round(cx + 0.5 * WINDOW_PX_PER_EYE))
        x, miss, last = start, 0, None
        if not (row_near[start] or row_dark[start]):
            continue
        while x < size - 1 and miss < 4:
            x += 1
            inside = row_near[x] or (row_dark[x] and (x - cx) < 1.0 * WINDOW_PX_PER_EYE)
            if inside:
                last, miss = x, 0
            else:
                miss += 1
        if last is None:
            continue
        half = (last - cx) / WINDOW_PX_PER_EYE
        if 0.55 <= half <= 1.4:
            out[y] = half
    return out


def measure_jaw(window: np.ndarray, skin_lab: np.ndarray) -> tuple[float | None, dict]:
    """Jaw width relative to the base head: width of the lower face (1.15 to 1.35 eye distances below the eyes) divided by the cheek
    width (0.3 to 0.6), as a multiple of the base head's own ratio. None when the outline is not readable (wall like skin, hair over the jaw)."""
    cheek_rows = [0.3 + 0.05 * i for i in range(7)]
    jaw_rows = [1.15 + 0.05 * i for i in range(5)]
    widths = _outline_halfwidths(window, skin_lab, cheek_rows + jaw_rows)
    cheek = [widths[y] for y in cheek_rows if y in widths]
    jaw = [widths[y] for y in jaw_rows if y in widths]
    info = {"cheek_half_width": None, "jaw_half_width": None}
    if len(cheek) < 4 or len(jaw) < 3:
        return None, info
    c, j = float(np.median(cheek)), float(np.median(jaw))
    info.update(cheek_half_width=round(c, 3), jaw_half_width=round(j, 3))
    if j > 0.97 * c:  # no jaw is as wide as the cheeks: a beard, a collar or the wall was read along with it
        return None, info
    return round(min(1.2, max(0.8, (j / c) / MODEL_JAW_RATIO)), 3), info


FACIAL_HAIR_DARK = 0.40  # share of dark pixels in the area that makes it "hair"
SHORT_BEARD_JAW, SHORT_BEARD_CHIN, SHORT_BEARD_ROUGH = 0.5, 0.3, 5.0  # shaded share of both jaw sides and of the chin, roughness of the chin (Lab L*); ten real photos: beards 0.56+/0.32+/5.4+, bare faces fail at least one


def detect_facial_hair(window: np.ndarray, to_window, face: Face, skin_lab: np.ndarray) -> tuple[str, dict]:
    """"beard" / "moustache" / "none": how dark the area above the lips and the area on the chin are, compared with the skin."""
    lm = face.landmarks
    nose, mr, ml = (np.array(to_window(lm[k])) for k in ("nose", "mouth_right", "mouth_left"))
    mouth = (mr + ml) / 2
    size = window.shape[0]
    lab = _to_lab(window.astype(np.float32) / 255.0).reshape(size, size, 3)
    dark = lab[:, :, 0] < skin_lab[0] * 0.6

    def share(x0, x1, y0, y1):
        c0, c1 = int(round(size / 2 + x0 * WINDOW_PX_PER_EYE)), int(round(size / 2 + x1 * WINDOW_PX_PER_EYE))
        r0, r1 = int(round(WINDOW_EYES_DOWN * size + y0 * WINDOW_PX_PER_EYE)), int(round(WINDOW_EYES_DOWN * size + y1 * WINDOW_PX_PER_EYE))
        box = dark[max(0, r0):min(size, r1), max(0, c0):min(size, c1)]
        return float(box.mean()) if box.size else 0.0

    def shaded(x0, x1, y0, y1):
        """(share of the box that is clearly darker than the skin, how rough it is: hairs are, a shadow is smooth)"""
        c = np.clip(np.round(size / 2 + np.array([x0, x1]) * WINDOW_PX_PER_EYE).astype(int), 0, size)
        r = np.clip(np.round(WINDOW_EYES_DOWN * size + np.array([y0, y1]) * WINDOW_PX_PER_EYE).astype(int), 0, size)
        box = lab[r[0]:r[1], c[0]:c[1], 0]
        return (float((box < skin_lab[0] * 0.75).mean()), float((box - cv2.GaussianBlur(box, (0, 0), 3)).std())) if box.size else (0.0, 0.0)

    half = 0.35 * abs(ml[0] - mr[0])
    gap = max(mouth[1] - nose[1], 0.2)
    lip = share(mouth[0] - half, mouth[0] + half, nose[1] + 0.35 * gap, mouth[1] - 0.10 * gap)
    chin = share(mouth[0] - 0.32, mouth[0] + 0.32, mouth[1] + 0.28, mouth[1] + 0.62)
    # a short or fair beard is not that dark, but it is on both sides of the jaw and on the chin, and rough; the shade of a lamp is on one side
    jaw = min(shaded(mouth[0] + a, mouth[0] + a + 0.25, mouth[1] + 0.05, mouth[1] + 0.35)[0] for a in (-0.75, 0.5))
    chin_shade, chin_rough = shaded(mouth[0] - 0.32, mouth[0] + 0.32, mouth[1] + 0.28, mouth[1] + 0.62)
    short_beard = jaw > SHORT_BEARD_JAW and chin_shade > SHORT_BEARD_CHIN and chin_rough > SHORT_BEARD_ROUGH
    kind = "beard" if chin > FACIAL_HAIR_DARK or short_beard else "moustache" if lip > FACIAL_HAIR_DARK else "none"
    info = {"lip_dark": round(lip, 2), "chin_dark": round(chin, 2)}
    if kind == "beard":  # how thick it looks: skin showing between short hairs keeps the area light (0.2 a few days' growth .. 1 a full dark beard)
        def level(x0, x1, y0, y1):
            c = np.clip(np.round(size / 2 + np.array([x0, x1]) * WINDOW_PX_PER_EYE).astype(int), 0, size)
            r = np.clip(np.round(WINDOW_EYES_DOWN * size + np.array([y0, y1]) * WINDOW_PX_PER_EYE).astype(int), 0, size)
            box = lab[r[0]:r[1], c[0]:c[1], 0]
            return float(np.median(box) / max(skin_lab[0], 1.0)) if box.size else 0.6
        sides = max(level(mouth[0] + a, mouth[0] + a + 0.25, mouth[1] + 0.05, mouth[1] + 0.35) for a in (-0.75, 0.5))
        info["beard_density"] = round(float(np.clip((0.95 - (sides + level(mouth[0] - 0.32, mouth[0] + 0.32, mouth[1] + 0.28, mouth[1] + 0.62)) / 2) / 0.6, 0.2, 1.0)), 2)
    return kind, info


def sample_skin(image: np.ndarray, face: Face) -> tuple[np.ndarray, list[np.ndarray], int]:
    """(median Lab skin colour, the per-patch medians, number of usable patches): both cheeks and the forehead, shadows and highlights
    trimmed, median of the patch medians so one bad patch (hair, glasses) is outvoted. usable == 0: nothing could be read."""
    re, le, mr, ml, e, d, up, mid = _frame(face)
    centers = [(re + mr) / 2 - d * 0.10 * e, (le + ml) / 2 + d * 0.10 * e, mid + up * 0.75 * e]
    meds = []
    for c in centers:
        px, inside = _patch(image, c[0], c[1], 0.13 * e)
        if inside >= 0.6 and len(px) >= 25:
            meds.append(_trimmed_median_lab(px)[0])
    if not meds:
        return np.zeros(3, np.float32), [], 0
    return np.median(np.array(meds), axis=0), meds, len(meds)


FACE_WIDE_MIN_GAP = 3.0  # Lab L*: smaller differences between the lit spots and the whole face are left alone
FACE_WIDE_SHARE = 0.75  # how far the skin tone moves from the lit spots to the whole face


def whole_face_skin(image: np.ndarray, face: Face, skin_lab: np.ndarray) -> np.ndarray:
    """The skin tone for a face in uneven light. The three spots of sample_skin sit where a lamp in front hits hardest, so with light that
    falls off at the sides they are lighter than the face looks. Takes the median over the whole face (eyes, nose, mouth, hair and
    beard left out) and moves towards it, only when it is darker; an evenly lit face keeps its tone."""
    re, le, mr, ml, e, d, up, mid = _frame(face)
    mouth_down = float(np.dot(mid - (mr + ml) / 2, up)) / e
    labs = []
    for y in np.arange(-0.85, 0.95, 0.1):  # eye distances below the eye line
        for x in np.arange(-0.85, 0.9, 0.1):
            if (-0.5 < y < 0.25) or (abs(x) < 0.25 and 0 < y < 0.85) or (abs(x) < 0.6 and abs(y - mouth_down) < 0.3):
                continue
            px, inside = _patch(image, *(mid + d * x * e - up * y * e), max(1.0, 0.03 * e))
            if inside > 0.9 and len(px):
                labs.append(np.median(_to_lab(px), axis=0))
    # Skin in deep shade keeps its colour; hair, beard and walls do not. Judging by lightness alone threw the shaded half of the face away.
    strong = np.hypot(skin_lab[1], skin_lab[2])
    labs = [v for v in labs if v[0] > 0.28 * skin_lab[0] and np.hypot(v[1], v[2]) > 0.5 * strong and np.hypot(*(v[1:] - skin_lab[1:])) < 22]
    if len(labs) < 20:
        return skin_lab
    wide = np.median(np.array(labs), axis=0)
    if wide[0] > skin_lab[0] - FACE_WIDE_MIN_GAP:
        return skin_lab
    return skin_lab + FACE_WIDE_SHARE * (wide - skin_lab)


MOUTH_INTERIOR_DARK = 0.45  # a pixel this much darker than the skin (share of its lightness) is the inside of an open mouth
MOUTH_START_WINDOW = 0.14  # the inside of an open mouth starts within this many mouth widths below the line between the corners


def mouth_open_ratio(image: np.ndarray, face: Face, skin_lab: np.ndarray) -> float | None:
    """How far the mouth is open, as a multiple of the mouth width (0 = closed).

    Below the line between the mouth corners, the picture is walked down in steps. Each step is the inside of a mouth (dark, or teeth: bright with
    little colour), a lip (redder or darker than skin) or skin. An open mouth is a run of inside that starts right under the line and ends on
    the lower lip. A run that does not end on a lip is a beard or a shadow and does not count, and hair above the lip is above the line.
    None when the mouth is outside the photo."""
    lm = face.landmarks
    mr, ml = np.array(lm["mouth_right"], float), np.array(lm["mouth_left"], float)
    mw = float(np.linalg.norm(ml - mr))
    if mw < 8:
        return None
    u = (ml - mr) / mw
    down = np.array([-u[1], u[0]])
    if down[1] < 0:  # the perpendicular that points towards the chin (down in the picture)
        down = -down
    mc = (mr + ml) / 2
    skin_chroma = max(float(np.hypot(skin_lab[1], skin_lab[2])), 1.0)
    step = 0.02
    runs = []
    for off in (-0.15, 0.0, 0.15):
        kinds = []
        for t in np.arange(0.0, 0.62, step):
            c = mc + u * off * mw + down * t * mw
            px, inside = _patch(image, c[0], c[1], max(1.0, 0.025 * mw))
            if inside < 0.9:
                return None
            lab = np.median(_to_lab(px), axis=0)
            teeth = lab[0] > 0.9 * skin_lab[0] and np.hypot(lab[1], lab[2]) < 0.55 * skin_chroma
            if lab[0] < MOUTH_INTERIOR_DARK * skin_lab[0] or teeth:
                kinds.append("in")
            elif lab[1] >= skin_lab[1] + 4 or lab[0] <= 0.82 * skin_lab[0]:
                kinds.append("lip")
            else:
                kinds.append("skin")
        first = next((i for i, k in enumerate(kinds) if k == "in"), None)
        if first is None or first * step > MOUTH_START_WINDOW:
            runs.append(0.0)
            continue
        end = first
        while end + 1 < len(kinds) and (kinds[end + 1] == "in" or (end + 2 < len(kinds) and kinds[end + 1] != "skin" and kinds[end + 2] == "in")):
            end += 1
        below = kinds[end + 1:end + 7]
        runs.append((end - first + 1) * step if "lip" in below else 0.0)
    return float(np.median(runs))


def analyze_face(image: np.ndarray, face: Face) -> Analysis:
    if not face.landmarks:
        raise AnalysisError("This face has no landmarks, so it cannot be measured.")
    re, le, mr, ml, e, d, up, mid = _frame(face)
    notes: list[str] = []

    # --- skin: two cheeks (between eye and mouth corner, a little outward) and the forehead ---
    skin_lab, meds, usable = sample_skin(image, face)
    if usable == 0:
        raise AnalysisError("The cheek and forehead areas are outside the photo.")
    if usable < 3:
        notes.append("Part of the face area was outside the photo, so the skin tone is less certain.")
    if usable >= 2 and max(delta_e(m, skin_lab) for m in meds) > 18:
        notes.append("The skin looks unevenly lit, so the skin tone is approximate. You can adjust it.")
    raw_skin_lab = skin_lab  # the lit spots: what hair, beard and eye whites are compared with
    skin_lab = skin_in_photo = whole_face_skin(image, face, raw_skin_lab)

    # --- exposure: the whites of the eyes say how far the photo is from a normal exposure ---
    gain, exposure = exposure_gain(image, face, raw_skin_lab)
    if abs(gain - 1.0) > 0.12:
        skin_lab = _expose(skin_lab, gain)
        notes.append("The photo looks underexposed, so the skin tone was lightened to make up for it. Check the Skin swatch."
                     if gain > 1 else "The photo looks overexposed, so the skin tone was darkened to make up for it. Check the Skin swatch.")
    else:
        gain = 1.0

    # --- colour cast: eye whites that look orange or blue say the whole photo is tinted ---
    skin_before_cast = skin_lab
    cast, cast_info = colour_cast(image, face, raw_skin_lab)  # measured on the photo as it is, before the exposure correction
    if cast is not None and float(np.max(np.abs(cast / cast.mean() - 1))) >= CAST_NONE:
        skin_lab = _tint(skin_lab, cast, CAST_DEFAULT)
        notes.append("The photo has a colour cast (the whites of the eyes are not white), so the skin tone was partly corrected. "
                     "Check the Skin swatch and use the Colour cast slider.")

    # --- outline and facial hair, on the face turned level ---
    window, to_window = _level_window(image, face)
    jaw, jaw_info = measure_jaw(window, raw_skin_lab)
    facial_hair, hair_info = detect_facial_hair(window, to_window, face, raw_skin_lab)

    # --- hair: its shape from the outline, its colour from all of it; when that cannot be read, a patch above the forehead gives the colour ---
    hair_hex = None
    cut = cut_out(image, re, le)
    hair, ears = measure_hair(image, re, le, cut), measure_ears(*cut)
    hc = mid + up * 1.5 * e
    px, inside = _patch(image, hc[0], hc[1], 0.25 * e)
    if hair and hair["kind"] == "hair":
        hair_hex = lab_to_hex(np.array(hair["color"], np.float32))
    elif inside < 0.7 or len(px) < 25:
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
        "skin_in_photo": lab_to_hex(skin_in_photo),  # the skin tone as the photo shows it: what the photo on the face is compared with
        "skin_before_exposure": lab_to_hex(raw_skin_lab), "exposure_gain": round(gain, 2), "skin_before_cast": lab_to_hex(skin_before_cast),
        "cast_gains": None if cast is None else [round(float(v), 4) for v in cast], **{f"cast_{k}": v for k, v in cast_info.items()}, **exposure, **jaw_info, **hair_info,
        "hair": hair, "ears": ears, "glasses": measure_glasses(image, re, le),
    }
    return Analysis(
        skin_hex=lab_to_hex(skin_lab),
        hair_hex=hair_hex,
        face_ratio=FACE_RATIO_CAL * raw_ratio,
        eye_spacing=e / width,
        mouth_width=float(np.linalg.norm(ml - mr)) / width,
        notes=notes,
        measurements=measurements,
        jaw_width=jaw,
        facial_hair=facial_hair,
        exposure_gain=gain,
        cast_gains=None if cast is None else [float(v) for v in cast],
    )
