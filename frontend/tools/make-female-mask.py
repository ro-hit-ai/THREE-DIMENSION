"""One-time: the skin and hair mask of the female body (Rocketbox Female_Adult_01), written over the one of convert-rocketbox-textures.py.

    backend/.venv/bin/python frontend/tools/make-female-mask.py <folder with *_color.tga> <out folder>

The general mask goes by colour alone: her blonde hair and her pink shirt come out as skin. Here the hair is outlined by hand on the head
picture, and skin on the body picture is told from pink by its yellow. red = skin of the head, green = skin of the body, blue = hair of the
head. Prints the mean colours that src/avatar/femaleRig.js uses. See docs/FEMALE_BODY.md.
"""
import glob
import sys

import cv2
import numpy as np

from rocketbox_images import ramp, read_tga, skin_mask

src, out = sys.argv[1:3]
head, body, hair = (read_tga(glob.glob(f"{src}/*_{n}_color.tga")[0]) for n in ("head", "body", "opacity"))
n = head.shape[0]

# the hairline on the left half of the picture, from the parting down to the nape (shares of the picture, from the top left); the right half mirrors it
LINE = [(0.5, 0.105), (0.455, 0.125), (0.40, 0.145), (0.355, 0.155), (0.345, 0.19), (0.335, 0.225), (0.31, 0.26), (0.305, 0.30), (0.285, 0.33), (0.275, 0.31),
        (0.255, 0.293), (0.22, 0.287), (0.195, 0.30), (0.165, 0.335), (0.14, 0.365), (0.10, 0.385), (0.05, 0.41), (-0.1, 0.42), (-0.1, -0.1), (0.5, -0.1)]
TAIL = [(0.47, 1.1), (0.47, 0.93), (0.50, 0.87), (0.545, 0.835), (0.60, 0.795), (0.66, 0.76), (0.72, 0.72), (0.80, 0.675), (0.86, 0.645), (0.925, 0.63), (0.96, 0.612), (1.1, 0.625), (1.1, 1.1)]


def area(points, soft):
    m = np.zeros((n, n), np.float32)
    cv2.fillPoly(m, [np.round(np.array(points) * n).astype(np.int32)], 1.0)
    return cv2.GaussianBlur(m, (0, 0), soft * n)


on_head = np.maximum(np.maximum(area(LINE, 0.009), area([(1 - x, y) for x, y in LINE], 0.009)), area(TAIL, 0.002))
v, u = np.mgrid[0:n, 0:n] / n
mh = skin_mask(head)
mh[((v > 0.60) & (u < 0.2)) | ((v > 0.8) & (u < 0.38))] = 0  # mouth, teeth and eyeball
mh *= 1 - on_head

f = cv2.GaussianBlur(body, (0, 0), 3).astype(np.float32)
mb = skin_mask(body) * ramp((f[..., 1] - f[..., 0]) / np.maximum(f[..., 2], 1), 0.0, 0.07)  # skin: more green than blue; the shirt: the other way round

small = lambda m: cv2.resize(cv2.GaussianBlur(m, (0, 0), 2), (512, 512), interpolation=cv2.INTER_AREA)
mask = np.dstack([small(on_head.astype(np.float32)), small(mb), small(mh)])
cv2.imwrite(f"{out}/skin-mask.png", (mask * 255).round().astype(np.uint8))


def mean(img, m):
    lin = (img[..., 2::-1].astype(np.float64) / 255) ** 2.2
    return "#%02x%02x%02x" % tuple((lin[m].mean(axis=0) ** (1 / 2.2) * 255).round().astype(int))


print("head skin", mean(head, mh > 0.9), "body skin", mean(body, mb > 0.9))
print("hair on the head", mean(head, (on_head > 0.95) & (head.max(axis=2) > 60)), "loose hair", mean(hair, (hair[..., 3] > 200) & (v < 0.85)))
