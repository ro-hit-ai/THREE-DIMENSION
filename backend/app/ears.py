"""Where the ears are in a front photo: from the outline of the person, which steps out at the top of an ear and back in at its lobe.

Unit: eye distances, y down from the eye line. None when no ear can be told (hair over them, a wall of the same colour, the head turned).
"""

from __future__ import annotations

import numpy as np

from .hair import PX, Y0, _grid, _lab


def measure_ears(window: np.ndarray, inside: np.ndarray, person: np.ndarray, hair: np.ndarray) -> dict | None:
    """{"top", "bottom": rows of the ears, "out": how far they stand off the side of the head}, averaged over the ears that can be read."""
    x, y = _grid(person.shape)
    lab = _lab(window)
    cheeks = person & (np.abs(np.abs(x) - 0.5) < 0.15) & (np.abs(y - 0.4) < 0.12)
    if not cheeks.any():
        return None
    skin = np.median(lab[cheeks], axis=0)
    skin_like = (np.hypot(lab[..., 1] - skin[1], lab[..., 2] - skin[2]) < 22) & (lab[..., 0] > 0.2 * skin[0])
    middle, rows = person.shape[1] // 2, np.arange(int((-0.7 - Y0) * PX), int((1.25 - Y0) * PX))
    found = []
    for side in (-1, 1):
        edge = []
        for r in rows:
            c = middle
            while 0 <= c < person.shape[1] and person[r, c]:
                c += side
            edge.append(abs(c - middle) / PX)
        edge = np.array(edge)
        step = np.array([np.median(edge[i + 2 : i + 8]) - np.median(edge[max(0, i - 6) : i]) if i >= 4 else 0 for i in range(len(edge) - 8)])
        step[int(1.0 * PX) :] = 0  # an ear starts between the brow and the bottom of the eye
        i = int(step.argmax())
        if step[i] < 0.05:
            continue
        beside = float(np.median(edge[max(0, i - 6) : i]))
        jaw = float(np.median(edge[-12:]))
        bare = np.linspace(beside, min(jaw, beside), len(edge) - i)  # the side of the head without the ear
        off = edge[i:] - bare
        out = float(np.percentile(off[: int(0.6 * PX)], 80))
        ends = np.flatnonzero((off < 0.3 * out) & (np.arange(len(off)) > 0.35 * PX))
        if not len(ends) or not 0.05 <= out <= 0.36:
            continue
        top, bottom = y[rows[i + 1], 0], y[rows[i + int(ends[0])], 0]
        strip = np.zeros_like(person)
        for n in range(int(ends[0])):
            a, b = sorted((middle + side * int(bare[n] * PX), middle + side * int(edge[i + n] * PX)))
            strip[rows[i + n], a:b] = True
        if not 0.5 <= bottom - top <= 1.15 or strip.sum() < 10 or float(skin_like[strip].mean()) < 0.5 or not inside[strip].all():
            continue
        found.append((top, bottom, out))
    if not found:
        return None
    top, bottom, out = np.mean(found, axis=0)
    return {"top": round(float(top), 3), "bottom": round(float(bottom), 3), "out": round(float(out), 3), "seen": len(found)}
