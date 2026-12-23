"""Picture helpers shared by the Rocketbox texture tools."""
import cv2
import numpy as np


def read_tga(path: str) -> np.ndarray:
    """Uncompressed 24/32-bit TGA -> BGR(A), top row first."""
    b = open(path, "rb").read()
    w, h, channels = int.from_bytes(b[12:14], "little"), int.from_bytes(b[14:16], "little"), b[16] // 8
    if b[2] != 2:
        raise SystemExit(f"{path}: only uncompressed TGA is supported")
    a = np.frombuffer(b, np.uint8, count=w * h * channels, offset=18 + b[0]).reshape(h, w, channels)
    return (a if b[17] & 32 else a[::-1]).copy()


def ramp(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def skin_mask(bgr: np.ndarray) -> np.ndarray:
    """0..1: warm and not dark. Hair is dark or grey-brown, clothes are blue or black."""
    f = cv2.GaussianBlur(bgr, (0, 0), 3).astype(np.float32)
    b, g, r = f[..., 0], f[..., 1], f[..., 2]
    return ramp(r, 70, 130) * ramp((r - b) / np.maximum(r, 1), 0.14, 0.26)
