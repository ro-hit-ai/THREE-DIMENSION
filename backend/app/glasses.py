"""Glasses in a face photo: the shape, thickness and colour of the frame, and the same face without them.

Numpy + OpenCV only. A dark frame is a thin dark line that closes around each eye and joins over the nose; nothing else on a face does that.
Unit: eye distances, x right of and y down from the middle of the eyes, on the face turned level. Rimless, half-rim, pale and sunglasses are not
found: those stay painted on the face as they are in the photo.
"""

from __future__ import annotations

import cv2
import numpy as np

from .hair import X0, Y0, _lab, level_window

PX = 120  # pixels per eye distance
CENTRE = (0.5, 0.17)  # the middle of a lens: below the eye
ANGLES = 180
RADII = np.arange(0.17, 0.85, 0.006)
POINTS = 48  # points of the rim that are handed on
MIN_LINE = 5.0  # Lab L* a frame is darker than what lies on both sides of it


def _ring(light: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The closed path around the lens centre on the strongest line. light: (angles, radii). -> (index of the radius, line strength, coverage)."""
    n, m = light.shape
    value = np.minimum(light, 25.0)
    twice = np.vstack([value, value, value])  # three times round, so the middle round does not know where it began
    best, back = twice[0].copy(), np.zeros((3 * n, m), np.int8)
    cost = {-2: 3.0, -1: 0.8, 0: 0.0, 1: 0.8, 2: 3.0}
    for i in range(1, 3 * n):
        options = []
        for s, c in cost.items():
            o = np.roll(best, s) - c
            if s > 0:
                o[:s] = -1e9
            elif s < 0:
                o[s:] = -1e9
            options.append(o)
        options = np.array(options)
        pick = options.argmax(0)
        back[i] = pick - 2
        best = options.max(0) + twice[i]
    r = int(best.argmax())
    path = np.zeros(3 * n, int)
    for i in range(3 * n - 1, -1, -1):
        path[i] = r
        r = int(np.clip(r - back[i][r], 0, m - 1))
    path = path[n : 2 * n]
    return path, light[np.arange(n), path]


def measure_glasses(image: np.ndarray, right_eye, left_eye) -> dict | None:
    """{"rims": the two rims as POINTS points each (left of the photo first), "thick": the line's width at each point, "bridge": [y of the bridge, its
    thickness], "color": "#rrggbb"} or None when there is no frame (or one that cannot be read)."""
    window, inside = level_window(image, right_eye, left_eye, PX)
    lab = _lab(window)
    light = cv2.GaussianBlur(lab[..., 0], (0, 0), 0.8)
    size = int(0.09 * PX) | 1  # wider dark things (a brow, hair) do not show in full
    line = cv2.morphologyEx(light, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size)))
    a = np.arange(ANGLES) * 2 * np.pi / ANGLES
    look = lambda img, x, y: cv2.remap(img, ((x - X0) * PX - 0.5).astype(np.float32), ((y - Y0) * PX - 0.5).astype(np.float32), cv2.INTER_LINEAR)
    rims, thick, cover = [], [], []
    for side in (-1, 1):
        x = side * CENTRE[0] + np.cos(a)[:, None] * RADII
        y = CENTRE[1] + np.sin(a)[:, None] * RADII
        polar = look(line, x, y)
        path, strength = _ring(polar)
        below = np.sin(a) > 0.5  # the part of the rim that lies on the bare cheek
        cover.append((float((strength > MIN_LINE).mean()), float((strength[below] > MIN_LINE).mean())))
        radius = RADII[path]
        smooth = np.convolve(np.r_[radius[-3:], radius, radius[:3]], np.ones(7) / 7, "valid")
        width = []
        for row, p, s in zip(polar, path, strength):  # the unbroken run around the path
            dark = row > 0.5 * max(float(s), MIN_LINE)
            lo = hi = int(p)
            while lo > 0 and dark[lo - 1]:
                lo -= 1
            while hi < len(row) - 1 and dark[hi + 1]:
                hi += 1
            width.append((hi - lo + 1) * (RADII[1] - RADII[0]))
        width = np.array(width)
        slope = np.gradient(np.r_[smooth[-1], smooth, smooth[0]])[1:-1] * ANGLES / (2 * np.pi)
        width = width * smooth / np.hypot(smooth, slope)  # across the line, not along the ray
        width = np.array([np.median(np.take(width, range(i - 8, i + 9), mode="wrap")) for i in range(ANGLES)])
        width = np.minimum(width, 2.2 * np.median(width))  # a brow or a shadow that touches the frame is not part of it
        rims.append(np.stack([side * CENTRE[0] + np.cos(a) * smooth, CENTRE[1] + np.sin(a) * smooth], axis=1))
        thick.append(width)
    # the bridge: a line that crosses the middle between the rims
    rows = np.arange(-0.3, 0.3, 0.005)
    cols = np.array([-0.04, 0.0, 0.04])
    across = look(line, np.tile(cols, (len(rows), 1)), np.tile(rows[:, None], (1, 3))).min(1)
    b = int(across.argmax())
    if min(c[0] for c in cover) < 0.8 or min(c[1] for c in cover) < 0.85 or across[b] < MIN_LINE:
        return None
    if not -0.02 < -rims[0][:, 0].max() < 0.35 or not -0.02 < rims[1][:, 0].min() < 0.35:
        return None  # the rims end beside the nose
    on = np.concatenate([look(window, r[:, 0][None], r[:, 1][None])[0] for r in rims])
    tone = np.median(on[np.argsort(on.sum(1))[: len(on) * 2 // 3]], axis=0)
    step = [int(round(i * ANGLES / POINTS)) for i in range(POINTS)]
    r3 = lambda v: round(float(v), 4)
    return {"rims": [[[r3(p), r3(q)] for p, q in r[step]] for r in rims], "thick": [[r3(np.clip(v, 0.015, 0.15)) for v in t[step]] for t in thick],
            "bridge": [r3(rows[b]), r3(np.clip((across > 0.5 * across[b]).sum() * 0.005, 0.015, 0.15))], "color": "#{:02x}{:02x}{:02x}".format(*(int(round(float(v))) for v in tone[::-1]))}


def frame_mask(glasses: dict, shape: tuple[int, int], place, unit: float) -> np.ndarray:
    """Where the frame is in a picture: rims, bridge and the ends towards the ears. place: (x, y) in eye distances -> pixel; unit: pixels per eye distance."""
    mask = np.zeros(shape, np.uint8)
    at = lambda p: tuple(int(round(v * 8)) for v in place(p))
    thick = lambda t: max(2, int(np.ceil((t + 0.035) * unit)))  # a little more: the edge is soft and casts a shadow
    draw = lambda p, q, t: cv2.line(mask, at(p), at(q), 255, thick(t), cv2.LINE_AA, 3)
    for rim, width in zip(glasses["rims"], glasses["thick"]):
        for i in range(len(rim)):
            draw(rim[i - 1], rim[i], (width[i - 1] + width[i]) / 2)
    (left, right), (row, t) = glasses["rims"], glasses["bridge"]
    near = lambda rim, inner: min(rim, key=lambda p: abs(p[1] - row) * 2 + abs(p[0]) if inner else 9)
    draw(near(left, True), (0.0, row), t)
    draw((0.0, row), near(right, True), t)
    for side, rim in ((-1, left), (1, right)):
        corner = max(rim, key=lambda p: side * p[0] - p[1])  # the outer upper corner; from there an end piece goes to the hinge
        draw(corner, (corner[0] + side * 0.16, corner[1]), 0.08)
    return mask


def remove_glasses(colour: np.ndarray, glasses: dict, place, unit: float) -> np.ndarray:
    """The picture with the frame painted over from the skin on both sides of it."""
    mask = frame_mask(glasses, colour.shape[:2], place, unit) > 40
    disc = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(3, int(size * unit) | 1),) * 2)
    grow = lambda m, size: cv2.dilate(m.astype(np.uint8), disc(size)) > 0
    # what else belongs to the frame lies right beside it: its inner edge, the pads on the nose (dark), the shine along the rim (bright); never the eyes
    light = cv2.GaussianBlur(_lab(colour)[..., 0], (0, 0), 0.8)
    odd = np.maximum(cv2.morphologyEx(light, cv2.MORPH_BLACKHAT, disc(0.11)), cv2.morphologyEx(light, cv2.MORPH_TOPHAT, disc(0.11))) > 3.0
    beside = grow(mask, 0.12)
    y, x = np.indices(mask.shape)
    beside &= y > place((0.0, min(p[1] for rim in glasses["rims"] for p in rim) + 0.04))[1]  # above the rims are the brows
    for side in (-0.5, 0.5):
        ex, ey = place((side, 0.0))
        beside &= ((x - ex) / (0.27 * unit)) ** 2 + ((y - ey) / (0.12 * unit)) ** 2 > 1
    mask |= grow(odd & beside, 0.02)
    out = cv2.inpaint(colour, mask.astype(np.uint8), max(3.0, 0.03 * unit), cv2.INPAINT_TELEA)
    # painted-over skin is smooth and streaky: soften it, and give it back the grain of the photo
    soft = cv2.GaussianBlur(out, (0, 0), 0.03 * unit)
    edge = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.012 * unit)[..., None]
    grain = np.random.default_rng(1).normal(0, 1.5, mask.shape)[..., None]
    return np.clip(np.rint(out * (1 - edge) + (soft + grain) * edge), 0, 255).astype(np.uint8)
