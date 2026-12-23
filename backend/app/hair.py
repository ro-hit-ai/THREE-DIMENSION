"""Measure the hair in a face photo: where it starts, how high and wide it stands, how much skin shows through it, how it is combed.

Numpy + OpenCV only (grabCut, no model). Everything is measured on the face turned level, in eye distances: x right of the middle of
the eyes, y down from the eye line (so hair is at negative y). Anything that cannot be told is left out and the avatar keeps its default.
"""

from __future__ import annotations

import cv2
import numpy as np

PX = 50  # pixels per eye distance in the level window
X0, X1, Y0, Y1 = -2.4, 2.4, -3.4, 2.2  # the window, eye distances


def level_window(image: np.ndarray, right_eye, left_eye, px: int = PX) -> tuple[np.ndarray, np.ndarray]:
    """(window BGR, mask of the pixels that are inside the photo)."""
    re, le = np.array(right_eye, float), np.array(left_eye, float)
    d, mid = le - re, (re + le) / 2
    k = px / float(np.linalg.norm(d))
    m = cv2.getRotationMatrix2D((float(mid[0]), float(mid[1])), float(np.degrees(np.arctan2(d[1], d[0]))), k)
    m[:, 2] += np.array([-X0 * px, -Y0 * px]) - mid
    size = (int((X1 - X0) * px), int((Y1 - Y0) * px))
    if k < 0.5:  # shrink first: a warp alone skips pixels
        image = cv2.GaussianBlur(image, (0, 0), 0.4 / k)
    window = cv2.warpAffine(image, m, size, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    inside = cv2.warpAffine(np.full(image.shape[:2], 255, np.uint8), m, size, flags=cv2.INTER_NEAREST, borderValue=0) > 0
    return window, inside


def _grid(shape) -> tuple[np.ndarray, np.ndarray]:
    r, c = np.indices(shape)
    return (c + 0.5) / PX + X0, (r + 0.5) / PX + Y0


def _cut(window: np.ndarray, mask: np.ndarray, rounds: int = 4) -> np.ndarray:
    cv2.setRNGSeed(1)  # the same photo always gives the same answer
    cv2.grabCut(window, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), rounds, cv2.GC_INIT_WITH_MASK)
    return (mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)


def _main_part(mask: np.ndarray, seed: np.ndarray) -> np.ndarray:
    """The connected parts of the mask that touch the seed."""
    _, labels = cv2.connectedComponents(mask.astype(np.uint8))
    keep = np.unique(labels[seed & mask])
    return np.isin(labels, keep[keep > 0])


def segment(window: np.ndarray, inside: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(person, hair) masks. Two cuts: the person from the wall, then the hair from the skin."""
    x, y = _grid(inside.shape)
    ell = lambda cx, cy, rx, ry: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1
    m = np.full(inside.shape, cv2.GC_PR_BGD, np.uint8)
    m[ell(0, -0.35, 1.6, 2.0)] = cv2.GC_PR_FGD  # wide enough for full hair: what starts as wall teaches the cut that its colour is wall
    m[ell(0, 0.25, 0.8, 1.25)] = cv2.GC_FGD
    m[(np.abs(x) > 2.1) & (y < 0.6)] = cv2.GC_BGD
    m[(y < -2.9)] = cv2.GC_BGD
    m[~inside] = cv2.GC_BGD
    person = _cut(window, m)
    person = cv2.morphologyEx(person.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
    person = _main_part(person, ell(0, 0.25, 0.8, 1.25))
    top = _top_rows(person, x)
    if top is None:
        return person, np.zeros_like(person)
    h = np.full(inside.shape, cv2.GC_BGD, np.uint8)
    zone = person & (y < 1.6) & ~ell(0, 0.5, 0.75, 0.95)
    h[zone] = cv2.GC_PR_BGD
    h[zone & (y < -0.95)] = cv2.GC_PR_FGD
    h[ell(0, -0.55, 0.45, 0.12) | ell(-0.45, 0.45, 0.2, 0.2) | ell(0.45, 0.45, 0.2, 0.2)] = cv2.GC_BGD
    under_top = (y - top) < 0.22
    h[person & under_top & (np.abs(x) < 0.6) & (y < -1.1)] = cv2.GC_FGD
    h[(y > -0.45) & (np.abs(x) < 0.85)] = cv2.GC_BGD  # brows, eyes, beard
    if not (h == cv2.GC_FGD).any():
        return person, np.zeros_like(person)
    # at the sides dark, colourless pixels are more likely hair than shaded skin (shade on skin keeps its colour)
    lab = _lab(window)
    skin = np.median(lab[ell(0, -0.5, 0.4, 0.12) & person], axis=0)
    strong = np.hypot(lab[..., 1], lab[..., 2])
    h[zone & (np.abs(x) > 0.85) & (y < 0.1) & (lab[..., 0] < 0.5 * skin[0]) & (strong < 0.75 * np.hypot(skin[1], skin[2]))] = cv2.GC_PR_FGD
    hair = _cut(window, h) & person
    if not hair.any():
        return person, hair
    # what does not have the colour of the hair (a ceiling or wall that came along) and thin things (a bar, a cable) go
    core = hair & (y < -0.9) & (np.abs(x) < 0.9)
    if core.any():
        mid = np.median(lab[core], axis=0)
        off = np.linalg.norm(lab - mid, axis=2)
        hair &= off < max(24.0, 3.5 * float(np.median(off[core])))
    hair = cv2.morphologyEx(hair.astype(np.uint8), cv2.MORPH_CLOSE, _disc(0.1)) > 0
    opened = cv2.morphologyEx(hair.astype(np.uint8), cv2.MORPH_OPEN, _disc(0.2)) > 0
    hair = _main_part(opened, (np.abs(x) < 0.9) & (y < -0.9))
    return person, hair


def _disc(size: float) -> np.ndarray:
    n = max(3, int(round(size * PX)) | 1)
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def _lab(window: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(window.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)


def _top_rows(person: np.ndarray, x: np.ndarray):
    """For every column the y of the highest person pixel (columns without one: far down)."""
    if not person.any():
        return None
    rows = np.where(person.any(0), person.argmax(0), person.shape[0])
    return ((rows + 0.5) / PX + Y0)[None, :]


def cut_out(image: np.ndarray, right_eye, left_eye):
    """(window, inside, person, hair): what measure_hair and ears.py work on."""
    window, inside = level_window(image, right_eye, left_eye)
    return window, inside, *segment(window, inside)


LINE_AT = (0.0, 0.25, 0.5, 0.75)  # where the hairline is read, eye distances from the middle (both sides averaged)
OUTLINE_AT = (-75, -50, -25, 0, 25, 50, 75)  # directions in which the outline of the hair is read, degrees from straight up
OUTLINE_CENTRE = -0.6  # ... seen from this point of the middle line
COMB_AT = ((-0.95, -0.5), (-0.5, -0.15), (-0.15, 0.15), (0.15, 0.5), (0.5, 0.95))  # where the run of the strands is read (x)
COMB_PX = 150  # single strands only show at a larger size
MIN_COMB = 0.5  # how much the strands must agree (0..1) for a direction; curls and waves stay below it


def measure_comb(image: np.ndarray, right_eye, left_eye, hair: np.ndarray) -> tuple[list, float | None]:
    """(which way the strands run above the hairline, how much lighter and darker strands differ in Lab L*).

    For each place of COMB_AT the degrees the strands lean from upright (positive: to the right of the photo going up, -90..90), None where they run every way."""
    window, _ = level_window(image, right_eye, left_eye, COMB_PX)
    size = (window.shape[1], window.shape[0])
    inner = cv2.erode(cv2.resize(hair.astype(np.uint8), size, interpolation=cv2.INTER_NEAREST), np.ones((15, 15), np.uint8)) > 0
    light = _lab(window)[..., 0]
    light = light - cv2.GaussianBlur(light, (0, 0), 0.06 * COMB_PX)
    gx, gy = cv2.Sobel(light, cv2.CV_32F, 1, 0), cv2.Sobel(light, cv2.CV_32F, 0, 1)
    r, c = np.indices(light.shape)
    x, y = c / COMB_PX + X0, r / COMB_PX + Y0
    out, spread = [], []
    for a, b in COMB_AT:
        z = inner & (x > a) & (x < b) & (y < -0.9)
        if z.sum() < 0.03 * COMB_PX**2:
            out.append(None)
            continue
        z &= y > np.percentile(y[z], 45)  # the lower part: just above the hairline, seen from the front
        xx, yy, xy = float((gx[z] ** 2).sum()), float((gy[z] ** 2).sum()), float((gx[z] * gy[z]).sum())
        agree = np.hypot(xx - yy, 2 * xy) / max(xx + yy, 1e-6)
        out.append(round(float(np.degrees(0.5 * np.arctan2(2 * xy, xx - yy)))) if agree > MIN_COMB else None)  # across the strand the light changes most
        spread.append(float(light[z].std()))
    return out, round(float(np.median(spread)), 1) if spread else None


MIN_SKIN_GAP = 11.0  # Lab: hair closer to the skin than this is not told from a shaved head


def measure_hair(image: np.ndarray, right_eye, left_eye, cut=None) -> dict | None:
    """Numbers for the avatar's hair; {"kind": "bald"} when the top of the head is skin; None when nothing can be read.

    line: height of the hairline above the eyes at LINE_AT. volume: how far the outline stands off an average skull at the upper corners of the
    head, side: the same beside the forehead (None when the photo is cut off there). top: height of the hair. low: how far down the hair at the
    sides reaches (below the eyes is positive). cover_top, cover_side: 1 = no skin shows between the hairs. soft: how gradual the hairline is.
    line_sides: the hairline on the left and the right of the photo. outline: distance from OUTLINE_CENTRE to the edge of the hair at OUTLINE_AT.
    comb, contrast: see measure_comb.
    color, light: the hair's colour and how much lighter its bright streaks are (Lab L*)."""
    window, inside, person, hair = cut or cut_out(image, right_eye, left_eye)
    x, y = _grid(inside.shape)
    lab = _lab(window)
    ax = np.abs(x)
    col = lambda v: int(round((v - X0) * PX))
    row = lambda v: int(round((v - Y0) * PX))
    forehead = (ax < 0.4) & (np.abs(y + 0.5) < 0.12) & person
    crown = person & (ax < 0.5) & (y < -1.25)
    if not forehead.any() or crown.sum() < 0.1 * PX * PX:
        return None  # the top of the head is not in the photo
    skin = np.median(lab[forehead], axis=0)
    upper = hair & (y < -0.9)
    if upper.sum() < 0.2 * PX * PX or float(np.linalg.norm(np.median(lab[upper], axis=0) - skin)) < MIN_SKIN_GAP:
        return {"kind": "bald"} if float(np.linalg.norm(np.median(lab[crown], axis=0) - skin)) < MIN_SKIN_GAP else None

    def column_ends(x0, x1):
        t, b = [], []
        for c in range(col(x0), col(x1)):
            r = np.flatnonzero(hair[: row(-0.45), c])
            if len(r) > 2:
                t.append(r[0] / PX + Y0)
                b.append((r[-1] + 1) / PX + Y0)
        return (float(np.median(t)), float(np.median(b))) if len(t) > 3 else (None, None)  # medians: single tufts do not count

    top, middle = column_ends(-0.35, 0.35)
    if top is None:
        return None
    sides = []  # the hairline on the left and on the right of the photo
    for s in (-1, 1):
        one = []
        for at in LINE_AT:
            v = column_ends(s * at - 0.1, s * at + 0.1)[1]
            one.append(-v if v is not None else one[-1] if one else -middle)
        sides.append(one)
    line = [float(np.mean(v)) for v in zip(*sides)]

    solid = np.where(y < -0.9, hair, person)  # high up only hair counts: a piece of wall may have come along with the person

    def stands_off(y0, y1):
        """Half the width of the head with its hair over some rows; None when the photo ends there."""
        w = []
        for r in range(row(y0), row(y1)):
            c = np.flatnonzero(solid[r] & (ax[r] < 1.9))
            if len(c) and inside[r, max(0, c[0] - 2)] and inside[r, min(inside.shape[1] - 1, c[-1] + 2)]:
                w.append((c[-1] - c[0] + 1) / 2 / PX)
        return float(np.median(w)) if len(w) > 3 else None

    def outline(angle):
        """How far from OUTLINE_CENTRE the hair ends in a direction (degrees from straight up, positive to the right); None when the photo ends first."""
        a, far = np.radians(angle), None
        for step in np.arange(0.5, 2.2, 0.5 / PX):
            c, r = col(step * np.sin(a)), row(OUTLINE_CENTRE - step * np.cos(a))
            if not (0 <= r < inside.shape[0] and 0 <= c < inside.shape[1]) or not inside[r, c]:
                return None
            if solid[r, c]:
                far = step
            elif far is not None and step - far > 0.15:
                break
        return far

    round_head = []
    for a in OUTLINE_AT:  # medians over neighbouring directions: a tuft or a bit of wall does not count
        v = [outline(a + da) for da in (-8, -4, 0, 4, 8)]
        v = [w for w in v if w is not None]
        round_head.append(float(np.median(v)) if len(v) > 2 else None)
    whole = bool(inside[max(0, row(top) - 3), col(0)])  # there is room above the hair
    high, beside = stands_off(-1.35, -1.15), stands_off(-0.8, -0.6)
    lows = []
    for s in (-1, 1):
        r = np.flatnonzero((hair & (s * x > 0.8)).sum(1) > 0.06 * PX)
        if len(r):
            lows.append(r[-1] / PX + Y0)
    shade = float(np.percentile(lab[..., 0][hair], 20))  # the hair itself, without the skin between the hairs

    def cover(zone):
        z = zone & hair
        return float(np.clip((skin[0] - np.median(lab[..., 0][z])) / max(skin[0] - shade, 8.0), 0, 1)) if z.sum() > 30 else None

    # from skin to hair: how many eye distances the lightness takes to fall, upwards through the middle of the hairline
    middle_line = -line[0]
    profile = np.array([np.median(lab[r, col(-0.3):col(0.3), 0]) for r in range(row(middle_line + 0.3), max(row(top), row(middle_line - 0.45)), -1)])
    soft = None
    if len(profile) > 8 and profile[0] - profile[-3:].min() > 8:
        fall = np.minimum.accumulate((profile - profile.min()) / max(profile[0] - profile.min(), 1e-3))
        soft = float((np.argmax(fall < 0.2) - np.argmax(fall < 0.8)) / PX)

    main = np.median(lab[upper], axis=0)
    # grey or sun-bleached strands are on both sides of the head, the shine of a lamp from one side is not: the side with less of it counts
    halves = [lab[..., 0][upper & half] for half in (x < 0, x > 0)]
    lit = min((float(np.percentile(v, 92) - np.median(v)) for v in halves if v.size > 0.1 * PX * PX), default=float(np.percentile(lab[..., 0][upper], 92) - main[0]))
    comb, contrast = measure_comb(image, right_eye, left_eye, hair)
    r2 = lambda v: None if v is None else round(float(v), 3)
    return {
        "kind": "hair", "line": [r2(v) for v in line], "line_sides": [[r2(v) for v in one] for one in sides], "outline": [r2(v) for v in round_head], "top": r2(-top) if whole else None, "volume": r2(high), "side": r2(beside),
        "low": r2(max(lows)) if lows else None, "cover_top": r2(cover((ax < 0.7) & (y < (top + middle) / 2))),
        "cover_side": r2(cover((ax > 0.75) & (y > -0.9) & (y < -0.1))), "soft": r2(soft),
        "color": [round(float(v), 1) for v in main], "light": r2(lit),
        "comb": comb, "contrast": contrast,
    }
