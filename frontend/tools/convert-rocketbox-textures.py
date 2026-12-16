"""One-time conversion of a Rocketbox character's TGA textures to small JPG/PNG files plus a skin mask.

    backend/.venv/Scripts/python frontend/tools/convert-rocketbox-textures.py <folder with *_color.tga> <out folder>

The mask says where skin is (red = head texture, green = body texture), so the app can change the skin tone without
touching hair, eyes, teeth or clothes. Needs only OpenCV and numpy, which the backend already has. See docs/MALE_BODY.md.
"""
import glob
import sys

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


src, out = sys.argv[1:3]
head, body, hair = (read_tga(glob.glob(f"{src}/*_{n}_color.tga")[0]) for n in ("head", "body", "opacity"))
n = head.shape[0]

mh = skin_mask(head)
v, u = np.mgrid[0:n, 0:n] / n
mh[(v > 0.58 + 0.4 * u) & (u < 0.36)] = 0  # mouth inside, teeth and the eyeball live in this corner, below the neck
mb = skin_mask(body)
small = lambda m: cv2.resize(cv2.GaussianBlur(m, (0, 0), 2), (512, 512), interpolation=cv2.INTER_AREA)
mask = np.zeros((512, 512, 3), np.float32)
mask[..., 2], mask[..., 1] = small(mh), small(mb)
cv2.imwrite(f"{out}/skin-mask.png", (mask * 255).round().astype(np.uint8))

for name, img, m in (("head", head, mh), ("body", body, mb)):
    lin = (img[..., ::-1].astype(np.float64) / 255) ** 2.2
    mean = (lin[m > 0.9].mean(axis=0) ** (1 / 2.2) * 255).round().astype(int)
    print(name, "mean skin colour", "#%02x%02x%02x" % tuple(mean))

cv2.imwrite(f"{out}/head.jpg", head, [cv2.IMWRITE_JPEG_QUALITY, 88])
cv2.imwrite(f"{out}/body.jpg", body, [cv2.IMWRITE_JPEG_QUALITY, 85])
cv2.imwrite(f"{out}/hair.png", cv2.resize(hair, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_PNG_COMPRESSION, 9])
