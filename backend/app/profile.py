"""The profile of a face (nose, lips, chin) from an optional photo of the person from the side.

A front photo does not show how far the nose, lips and chin stand out. A side photo does: the edge between the face and the wall is the
profile itself. OpenCV only (grabCut, no model). The photo is measured in memory and not kept.

The edge has no eyes to measure from, so its place and size are found by laying the profile of an average head over it (stretched to the heights of
nose, lips and chin known from the front photo). Unit: eye distances; rows down from the eye line, depth forward of the bridge of the nose.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .faces import Face
from .mouth import level

ROWS = [round(-0.3 + 0.05 * i, 2) for i in range(45)]  # -0.3 .. 1.9
HEIGHT = 720  # the photo is measured at this height at most
# The head model's own middle line: height of a point and how far it stands out. Only its shape is used, to find the face.
_HEAD_Y = np.array([(1.6845 - (1.700 - 0.004 * i)) / 0.065 for i in range(40)])
_HEAD_Z = np.array([.1319, .1305, .1294, .1303, .1331, .1362, .1390, .1419, .1450, .1487, .1511, .1526, .1532, .1519, .1476, .1376, .1354, .1351, .1364, .1376,
                    .1344, .1349, .1351, .1329, .1312, .1302, .1300, .1306, .1312, .1315, .1290, .1265, .1207, .1093, .0932, .0868, .0821, .0783, .0760, .0737]) / 0.065
HEAD_FEATURES = {"base": 0.705, "lip_top": 0.932, "mouth": 1.029, "lip_bottom": 1.178, "chin": 1.752}
MIN_FIT = 0.8  # how well the edge must agree with a face in profile (correlation)
MIN_NOSE = 0.1  # how far the lip lies behind the tip of the nose at least (eye distances; 0.28 on the head, 0.16 with its nose 8 mm shorter)
# How far the nose lies beside the middle of the eyes, in distances between the eyes as the detector sees them: 0.04 from the front, 0.44 at 40 degrees,
# 0.62 at 50, 0.69 at 60, 0.8 and more near 90 (renders of the head). Up to 60 degrees the edge is the cheek's, and the profile is wrong by up to 15 mm.
MIN_TURN = 0.66


@dataclass
class ProfileResult:
    profile: dict | None = None  # {"rows": [...], "depth": [...]}
    reason: str | None = None  # why there is none (shown to the user)
    fit: float | None = None


def not_sideways(faces: list[Face]) -> bool:
    """True when the largest face in the photo still looks towards the camera. No face found says nothing: the edge decides."""
    face = max(faces, key=lambda f: f.box[2] * f.box[3], default=None)
    lm = face.landmarks if face else None
    if not lm:
        return False
    right, left, nose = lm["right_eye"][0], lm["left_eye"][0], lm["nose"][0]
    return left - right > 1e-6 and abs(nose - (left + right) / 2) / (left - right) < MIN_TURN


def features_from_model(raw: dict | None, face: Face, lips: dict | None = None) -> dict | None:
    """Places of nose, lips and chin in the front photo ([x, y] in eye distances from the middle of the eyes), or None when they cannot be a face."""
    try:
        names = ("nose_right", "nose_left", "nose_base", "lip_top", "lip_bottom", "chin")
        f = dict(zip(names, level([raw[n] for n in names], face)))
    except (KeyError, TypeError, ValueError):
        return None
    if not np.isfinite(list(f.values())).all():
        return None
    down = [0.4, f["nose_base"][1], f["lip_top"][1], f["lip_bottom"][1], f["chin"][1], 2.4]
    if min(np.diff(down)) < 0.04 or not 0.3 < f["nose_left"][0] - f["nose_right"][0] < 1.1:
        return None
    out = {k: [round(float(a), 4) for a in v] for k, v in f.items()}
    if lips:
        out["mouth"] = lips["line"][len(lips["line"]) // 2]
    out.update(_irises(raw, face))
    return out


def _irises(raw: dict, face: Face) -> dict:
    """The middle of each iris, nearer the truth than the face detector's eye points. Both or none, and only when they are near those points."""
    try:
        eyes = np.array(level([raw["iris_right"], raw["iris_left"]], face), dtype=float)
    except (KeyError, TypeError, ValueError):
        return {}
    if not np.isfinite(eyes).all() or np.linalg.norm(eyes - [[-0.5, 0], [0.5, 0]], axis=1).max() > 0.2:
        return {}
    return {k: [round(float(a), 4) for a in v] for k, v in zip(("iris_right", "iris_left"), eyes)}


def heights(features: dict | None) -> dict:
    """The rows of the features, named as in HEAD_FEATURES."""
    f = features or {}
    return {k: f[n][1] for k, n in (("base", "nose_base"), ("lip_top", "lip_top"), ("mouth", "mouth"), ("lip_bottom", "lip_bottom"), ("chin", "chin")) if n in f}


def _person(img: np.ndarray) -> np.ndarray | None:
    """Mask of the person: what differs from the wall at the left, right and upper border."""
    h, w = img.shape[:2]
    lab = cv2.cvtColor(img.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)
    b = max(3, w // 50)
    mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    # the wall next to each side border, row by row (light falls off along a wall); one side may be covered by the back of the head
    away = np.minimum(*(np.linalg.norm(lab - cv2.GaussianBlur(np.median(lab[:, s], axis=1)[:, None].astype(np.float32), (1, 31), 12).reshape(h, 1, 3), axis=2)
                        for s in (slice(0, b), slice(w - b, w))))
    mask[away > 14] = cv2.GC_PR_FGD
    mask[:b] = cv2.GC_BGD
    mask[: int(0.6 * h), :b] = mask[: int(0.6 * h), -b:] = cv2.GC_BGD
    if not 0.05 < (mask == cv2.GC_PR_FGD).mean() < 0.95:
        return None
    cv2.setRNGSeed(1)  # the same photo always gives the same answer
    cv2.grabCut(img, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    person = cv2.morphologyEx(((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(person)
    if n < 2:
        return None
    return labels == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))


def _edge(person: np.ndarray) -> tuple[np.ndarray, int]:
    """For each row how far the person reaches to the left (pixels, larger = further out; NaN: nobody there), and the first row with a person."""
    w = person.shape[1]
    out = np.where(person.any(1), w - person.argmax(1).astype(float), np.nan)
    rows = np.flatnonzero(~np.isnan(out))
    return out, int(rows[0]) if len(rows) else 0


def _template(features: dict | None) -> np.ndarray:
    """The head's profile at ROWS, its nose, lips and chin moved to the heights in the front photo."""
    f = {**HEAD_FEATURES, **{k: v for k, v in (features or {}).items() if k in HEAD_FEATURES and isinstance(v, (int, float)) and abs(v - HEAD_FEATURES[k]) < 0.35}}
    here, there = [-1.0, 0.0, *f.values(), 3.0], [-1.0, 0.0, *HEAD_FEATURES.values(), 3.0]
    if np.any(np.diff(here) <= 0.02):
        here = there
    return np.interp(np.interp(ROWS, here, there), _HEAD_Y, _HEAD_Z)


def _straight(v: np.ndarray, x: np.ndarray) -> np.ndarray:
    """v without its slope and height, so the tilt of the head does not matter for finding the face."""
    x = x - x.mean()
    return v - v.mean() - x * float((v * x).sum() / (x * x).sum())


def _locate(edge: np.ndarray, first: int, template: np.ndarray) -> tuple[float, float, float]:
    """(agreement, pixels per eye distance, row of the eye line) of the best place for a face on this edge."""
    rows, n = np.array(ROWS), len(edge)
    floor = template[(rows > 1.2) & (rows < 1.7)].min() - 0.4  # how far the neck lies back says nothing about the face
    t = _straight(np.maximum(template, floor), rows)
    height = n - first

    def score(e: float, y0: float) -> float:
        at = y0 + rows * e
        if at[0] < first or at[-1] > n - 1:
            return -1.0
        v = np.interp(at, np.arange(n), edge)
        if np.isnan(v).any():
            return -1.0
        v = v / e
        v = np.maximum(v, v[(rows > 1.2) & (rows < 1.7)].min() - 0.4)
        s = _straight(v, rows)
        size = float(np.sqrt((s * s).sum() * (t * t).sum()))
        if size < 1e-6 or not 0.5 < float((s * t).sum() / (t * t).sum()) < 1.9:  # as deep as a face, not a ripple in a curtain
            return -1.0
        return float((s * t).sum()) / size

    best = max(((score(e, y0), e, y0) for e in np.geomspace(0.07 * height, 0.32 * height, 34) for y0 in np.arange(first, n, max(1.0, 0.06 * e))), default=(-1.0, 1.0, 0.0))
    for step in (0.03, 0.01):
        _, e0, y1 = best
        best = max([best] + [(score(e0 * (1 + a * step), y1 + b * step * e0), e0 * (1 + a * step), y1 + b * step * e0) for a in range(-3, 4) for b in range(-3, 4)])
    return best


def measure_profile(image: np.ndarray, features: dict | None = None) -> ProfileResult:
    """The profile of the face in a photo from the side (either side), or the reason why it cannot be read."""
    k = min(1.0, HEIGHT / image.shape[0])
    img = cv2.resize(image, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else image
    person = _person(img)
    if person is None:
        return ProfileResult(reason="the person could not be told from the background; use a plain wall")
    template, found = _template(features), []
    for flipped in (False, True):
        edge, first = _edge(person[:, ::-1] if flipped else person)
        found.append((*_locate(edge, first, template), edge))
    fit, e, y0, edge = max(found, key=lambda f: f[0])
    if fit < MIN_FIT:
        return ProfileResult(reason="no face in profile was found; turn the head fully to the side, in front of a plain wall", fit=round(max(fit, 0.0), 3))
    if e < 25:
        return ProfileResult(reason="the face is too small in the side photo", fit=round(fit, 3))
    smooth = cv2.GaussianBlur(edge[None].astype(np.float64), (0, 0), max(0.6, 0.012 * e), borderType=cv2.BORDER_REPLICATE)[0]
    smooth = np.where(np.isnan(smooth), edge, smooth)
    z = np.interp(y0 + np.array(ROWS) * e, np.arange(len(edge)), smooth) / e
    rows = np.array(ROWS)
    tip = int(np.argmax(np.where((rows > 0.25) & (rows < 0.85), z, -np.inf)))
    if z[tip] - z[tip : tip + 10].min() < MIN_NOSE:  # any round thing agrees fairly well with a profile, but has no nose
        return ProfileResult(reason="no nose was found in the outline; turn the head fully to the side, in front of a plain wall", fit=round(fit, 3))
    bridge = float(z[(rows >= -0.1) & (rows <= 0.15)].min())
    return ProfileResult(profile={"rows": ROWS, "depth": [round(float(v) - bridge, 4) for v in z]}, fit=round(fit, 3))
