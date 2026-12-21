"""Mouth movement from the voice's own timing: the Windows voices report which mouth shape (viseme) starts when.

mouth_track: visemes -> how far the lips are apart (0..1) and how wide the mouth is (1 = at rest, less = round), one value
per frame. The lips really meet for p, b and m, and nearly for f and v, which loudness alone (lipsync.py) can never show.
"""

from __future__ import annotations

import numpy as np

# SAPI viseme -> (open, width) at its start and at its end; a diphthong travels from one to the other
_SHAPES: dict[int, tuple[tuple[float, float], tuple[float, float]]] = {
    v: (a, b or a) for v, a, b in [
        (0, (0.0, 1.0), None),  # silence
        (1, (0.55, 1.02), None),  # ae, ax, ah
        (2, (0.9, 1.0), None),  # aa
        (3, (0.65, 0.84), None),  # ao
        (4, (0.5, 1.08), None),  # ey, eh, uh
        (5, (0.35, 0.88), None),  # er
        (6, (0.3, 1.14), None),  # y, iy, ih, ix
        (7, (0.25, 0.68), None),  # w, uw
        (8, (0.55, 0.8), (0.3, 0.7)),  # ow
        (9, (0.85, 1.0), (0.35, 0.74)),  # aw
        (10, (0.6, 0.78), (0.3, 1.1)),  # oy
        (11, (0.85, 1.0), (0.35, 1.12)),  # ay
        (12, (0.4, 1.0), None),  # h
        (13, (0.25, 0.84), None),  # r
        (14, (0.38, 1.02), None),  # l
        (15, (0.16, 1.1), None),  # s, z
        (16, (0.22, 0.82), None),  # sh, ch, jh, zh
        (17, (0.24, 1.02), None),  # th, dh
        (18, (0.07, 1.0), None),  # f, v
        (19, (0.24, 1.04), None),  # d, t, n
        (20, (0.32, 1.02), None),  # k, g, ng
        (21, (0.0, 1.0), None),  # p, b, m
    ]
}
CLOSED = 21
SILENT = 0
STEP = 0.005  # the movement is worked out in steps of 5 ms, then read off once per frame
SOFT = 0.022  # how far neighbouring shapes run into each other (standard deviation, seconds)
SOFT_WIDTH = 0.045  # the lips round and spread earlier and more slowly than the jaw moves
MEET = 0.02  # how long the lips take to meet and to part


def _smooth(x: np.ndarray, sigma: float) -> np.ndarray:
    n = int(round(3 * sigma / STEP))
    k = np.exp(-0.5 * (np.arange(-n, n + 1) * STEP / sigma) ** 2)
    return np.convolve(np.pad(x, n, mode="edge"), k / k.sum(), mode="valid")


def mouth_track(visemes: list[tuple[float, int]], duration: float, frame_ms: float, envelope: list[float]) -> dict | None:
    """[(start in seconds, viseme number)] -> {mouth_open, mouth_width}, or None when there is nothing usable."""
    if any(t > duration + 0.1 for t, _ in visemes):
        return None  # these times do not belong to this sound
    marks = sorted((t, v) for t, v in visemes if 0 <= t < duration and v in _SHAPES)
    if not envelope or not any(v != SILENT for _, v in marks):
        return None
    t = np.arange(int(np.ceil(duration / STEP)) + 1) * STEP
    opening, width, met = np.zeros(len(t)), np.ones(len(t)), np.zeros(len(t))
    for (start, v), (end, _) in zip(marks, [*marks[1:], (duration, SILENT)]):
        if end <= start:
            continue
        here = (t >= start) & (t < end)
        part = np.clip((t[here] - start) / (end - start), 0, 1)
        part = part * part * (3 - 2 * part)
        (o0, w0), (o1, w1) = _SHAPES[v]
        opening[here], width[here] = o0 + (o1 - o0) * part, w0 + (w1 - w0) * part
        if v == CLOSED:  # fully shut in the middle of the sound, however short it is
            edge = min(MEET, (end - start) / 3)
            met = np.maximum(met, np.clip(np.minimum(t - start + edge, end + edge - t) / (2 * edge), 0, 1))
    # a stressed syllable is louder and opens wider
    centres = (np.arange(len(envelope)) + 0.5) * frame_ms / 1000
    loud = _smooth(np.interp(t, centres, envelope), 0.04)
    opening = _smooth(opening, SOFT) * (0.75 + 0.35 * loud) * (1 - met)
    width = _smooth(width, SOFT_WIDTH)
    return {
        "mouth_open": [round(float(x), 3) for x in np.clip(np.interp(centres, t, opening), 0, 1)],
        "mouth_width": [round(float(x), 3) for x in np.interp(centres, t, width)],
    }
