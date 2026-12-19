"""Where the lips meet, and how thick they are: the line along which the avatar's mouth opens.

The face detector only gives the two mouth corners, and puts them too high on many faces (onto a moustache). The line comes from the landmark
model when it is set up (ovals.py), otherwise it is traced in the picture. Unit: eye distances, x right of and y down from the middle of the eyes.
"""

from __future__ import annotations

import cv2
import numpy as np

from .faces import Face

POINTS = 11
PX = 120  # pixels per eye distance while tracing


def level(points, face: Face) -> np.ndarray:
    """Photo pixels -> eye distances from the middle of the eyes, on the face turned level."""
    re, le = (np.array(face.landmarks[k], float) for k in ("right_eye", "left_eye"))
    e = float(np.linalg.norm(le - re))
    d = (le - re) / e
    q = (np.asarray(points, float) - (re + le) / 2) / e
    return np.stack([q @ d, q @ np.array([-d[1], d[0]])], axis=1)


def check_lips(line: np.ndarray, upper: float, lower: float, face: Face) -> dict | None:
    """The lips as a dict, or None when they cannot be a mouth. line: POINTS points from corner to corner; upper, lower: thickness in the middle."""
    line = np.asarray(line, float)
    if line.shape != (POINTS, 2) or not np.isfinite(line).all() or not np.isfinite([upper, lower]).all():
        return None
    corners = level([face.landmarks["mouth_right"], face.landmarks["mouth_left"]], face)
    width = float(line[-1, 0] - line[0, 0])
    far = float(np.abs(line.mean(0) - corners.mean(0)).max())
    if (np.diff(line[:, 0]) <= 0).any() or not 0.35 <= width <= 1.5 or far > 0.45 or np.ptp(line[:, 1]) > 0.5 * width:
        return None
    return {"line": [[round(float(a), 4), round(float(b), 4)] for a, b in line],
            "upper": round(min(max(float(upper), 0.0), 0.4), 4), "lower": round(min(max(float(lower), 0.0), 0.5), 4)}


def lips_from_model(raw: dict | None, face: Face) -> dict | None:
    """From the landmark model's points (photo pixels): the inner edge of the upper and of the lower lip, and the outer edges in the middle."""
    try:
        top, bottom = level(raw["upper_inner"], face), level(raw["lower_inner"], face)
        outer = level([raw["upper_outer"], raw["lower_outer"]], face)
        mid = POINTS // 2
        open_already = float(bottom[mid, 1] - top[mid, 1]) > 0.04  # teeth show: the upper lip's edge stays where it is when the mouth opens further
        line = top if open_already else (top + bottom) / 2
        return check_lips(line, line[mid, 1] - outer[0, 1], outer[1, 1] - line[mid, 1], face)
    except (KeyError, TypeError, ValueError, IndexError):
        return None


def trace_lips(image: np.ndarray, face: Face) -> dict | None:
    """The same from the picture alone: lips meet in a narrow dark line with lip colour above and below it."""
    re, le = (np.array(face.landmarks[k], float) for k in ("right_eye", "left_eye"))
    corners = level([face.landmarks["mouth_right"], face.landmarks["mouth_left"]], face)
    width = float(corners[1, 0] - corners[0, 0])
    if not 0.35 <= width <= 1.5:
        return None
    k = PX / float(np.linalg.norm(le - re))
    d, mid = le - re, (re + le) / 2
    cx, cy = corners.mean(0)
    w, h = int(0.8 * width * PX), int(0.95 * width * PX)
    m = cv2.getRotationMatrix2D((float(mid[0]), float(mid[1])), float(np.degrees(np.arctan2(d[1], d[0]))), k)
    m[:, 2] += np.array([w / 2 - cx * PX, 0.35 * width * PX - cy * PX]) - mid
    if k < 0.5:
        image = cv2.GaussianBlur(image, (0, 0), 0.4 / k)
    lab = cv2.cvtColor(cv2.warpAffine(image, m, (w, h), borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255, cv2.COLOR_BGR2Lab)
    light = cv2.GaussianBlur(lab[..., 0], (0, 0), sigmaX=0.04 * width * PX, sigmaY=1.2)
    red = cv2.GaussianBlur(lab[..., 1] - 0.5 * lab[..., 2], (0, 0), 0.03 * width * PX)
    step = max(3, int(0.045 * width * PX))  # lips meet in a thin line; the shadow under the lower lip is broad
    up, down = np.roll(light, step, 0), np.roll(light, -step, 0)
    valley = np.minimum(up, down) - light  # dark against what is above and what is below: the edge of a moustache is only dark on one side
    colour = np.minimum(np.roll(red, step, 0), np.roll(red, -step, 0))
    score = np.clip(valley, -4, 14) + 1.2 * np.clip(colour - np.median(red), -8, 8)
    rows = np.arange(h)[:, None] / (width * PX) - 0.35  # mouth widths below the corners the detector found; the true line is there or a little lower
    score -= 4 * ((rows - 0.09) / 0.12) ** 2
    score[: step + 1] = score[-step - 1 :] = -50
    # the best path from left to right that never climbs more than one pixel per column
    best, back = score[:, 0].copy(), []
    for c in range(1, w):
        options = np.stack([np.roll(best, 1) - 0.6, best, np.roll(best, -1) - 0.6])
        options[0, 0] = options[2, -1] = -1e9
        pick = options.argmax(0)
        back.append(pick)
        best = options.max(0) + score[:, c]
    r = int(best.argmax())
    path = [r]
    for pick in reversed(back):
        r += int(pick[r]) - 1
        path.append(r)
    path = np.array(path[::-1], float)
    if float(np.median(valley[path.astype(int), np.arange(w)])) < 1.0:
        return None
    path = np.convolve(np.pad(path, 8, mode="edge"), np.ones(17) / 17, "valid")
    x = np.linspace(-0.5, 0.5, POINTS) * width
    y = np.interp(np.clip(x * PX + w / 2, 0, w - 1), np.arange(w), path) / PX + cy - 0.35 * width
    centre = slice(int(w * 0.4), int(w * 0.6))
    base, row = float(np.median(red[:, [0, -1]])), int(path[w // 2])
    tint = np.median(red[:, centre], axis=1) - base

    def thick(sign):
        n = 0
        while 0 <= row + sign * n < h and n < 0.3 * width * PX and (n < step or tint[row + sign * n] > 0.35 * tint[max(row - step, 0): row + step].max()):
            n += 1
        return n / PX

    return check_lips(np.stack([x + cx, y], axis=1), thick(-1), thick(1), face)
