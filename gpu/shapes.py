"""Mouth and eyelid shapes for the viewer, found in the head model's own expression space. Only numpy is needed.

The head model (FLAME) has about 100 expression components, but they have no names: component 7 is not "smile". So each shape the
viewer needs (lips wide, lips round, smile, blink) is found by asking for a movement of the standard 68 face landmarks and solving
for the expression that makes it, while the other landmarks stay where they are:

    minimise  sum_i  w_i |L_i(e) - L_i(0) - t_i|^2  +  lam |e|^2

where L(e) is linear in e (expression only, no pose). Targets are given in units of the mouth width (or the eye opening for blinks),
so they fit any face size. The numbers are a starting point, not measured on people: see docs/HEAD_3D.md.

Landmark numbers follow the usual 68-point layout: 36-41 the subject's right eye (37, 38 upper lid; 40, 41 lower lid), 42-47 the
left eye (43, 44 upper; 46, 47 lower), 48-59 the outer lips (48 and 54 the corners, 51 top, 57 bottom), 60-67 the inner lips.
"""

from __future__ import annotations

import numpy as np

N_LMK = 68
MOUTH = list(range(48, 68))
RIGHT_EYE, LEFT_EYE = list(range(36, 42)), list(range(42, 48))
UPPER_LIDS = {37: 41, 38: 40, 43: 47, 44: 46}  # upper lid landmark -> the lower lid landmark below it


def _mouth_frame(lmk0: np.ndarray):
    c = (lmk0[48] + lmk0[54]) / 2
    width = float(np.linalg.norm(lmk0[54] - lmk0[48]))
    return c, width


def targets(lmk0: np.ndarray) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    """For each shape: (target moves (68, 3), weights (68,)). Unlisted landmarks get a move of 0 with weight 0.5 (stay put)."""
    lmk0 = np.asarray(lmk0, dtype=np.float64)[:N_LMK]
    c, W = _mouth_frame(lmk0)
    up, fwd = np.array([0.0, 1.0, 0.0]), np.array([0.0, 0.0, 1.0])

    def out_dir(i):  # sideways, away from the middle of the mouth
        return np.array([np.sign(lmk0[i, 0] - c[0]) or 1.0, 0.0, 0.0])

    def base():
        return np.zeros((N_LMK, 3)), np.full(N_LMK, 0.5)

    res = {}
    # lips wide ("ee"): the corners go out and a little up and back
    t, w = base()
    for i in (48, 54):
        t[i] = out_dir(i) * 0.10 * W + up * 0.01 * W - fwd * 0.02 * W
        w[i] = 1
    for i in (49, 53, 55, 59, 60, 64):
        t[i] = out_dir(i) * 0.05 * W
        w[i] = 1
    res["lipsWide"] = (t, w)
    # lips round ("oo"): the corners come in, the lips push forward
    t, w = base()
    for i in (48, 54, 60, 64):
        t[i] = -out_dir(i) * 0.14 * W + fwd * 0.03 * W
        w[i] = 1
    for i in (49, 50, 51, 52, 53, 55, 56, 57, 58, 59):
        t[i] = np.array([-(lmk0[i, 0] - c[0]) * 0.3, 0.0, 0.0]) + fwd * 0.08 * W
        w[i] = 1
    res["lipsRound"] = (t, w)
    # a light smile: the corners go up and out
    t, w = base()
    for i in (48, 54):
        t[i] = out_dir(i) * 0.06 * W + up * 0.08 * W
        w[i] = 1
    for i in (49, 53, 59, 55):
        t[i] = out_dir(i) * 0.02 * W + up * 0.03 * W
        w[i] = 1
    res["lipsSmile"] = (t, w)
    # blink: each upper lid comes down to just above the lower lid; the lower lids rise a little
    t, w = base()
    for upper, lower in UPPER_LIDS.items():
        t[upper] = (lmk0[lower] - lmk0[upper]) * 0.92
        w[upper] = 2
        t[lower] = (lmk0[upper] - lmk0[lower]) * 0.05
        w[lower] = 1
    res["blink"] = (t, w)
    return res


def solve(basis: np.ndarray, target: np.ndarray, weight: np.ndarray, lam_rel: float = 1e-3, max_norm: float = 5.0):
    """The expression vector e (K,) that moves the landmarks closest to the target.

    basis (68, 3, K): landmark movement per unit of each expression component. target (68, 3), weight (68,).
    Returns (e, achieved): achieved = 1 - |A e - t| / |t| over the weighted landmarks (1 = exactly the asked movement).
    The size of e is capped at max_norm, so an unreachable target gives a mild shape instead of a wild one.
    """
    K = basis.shape[-1]
    A = basis.reshape(-1, K)
    sw = np.repeat(np.sqrt(np.asarray(weight, dtype=np.float64)), 3)
    Aw, tw = A * sw[:, None], target.reshape(-1) * sw
    ata = Aw.T @ Aw
    lam = lam_rel * float(np.trace(ata)) / K
    e = np.linalg.solve(ata + lam * np.eye(K), Aw.T @ tw)
    n = float(np.linalg.norm(e))
    if n > max_norm:
        e *= max_norm / n
    tn = float(np.linalg.norm(tw))
    achieved = 1.0 - float(np.linalg.norm(Aw @ e - tw)) / tn if tn > 0 else 1.0
    return e, achieved
