"""Glasses in a photo: drawn faces only, no real person."""

import cv2
import numpy as np
import pytest

from app.faces import Face
from app.glasses import POINTS, measure_glasses, remove_glasses
from app.texture import build_face_texture

E = 200
EYES = ((500.0, 800.0), (700.0, 800.0))
SKIN, FRAME = (110, 150, 205), (40, 45, 70)  # BGR


def face_picture(glasses=True, shape="square", thick=8, half=(0.4, 0.3), frame=FRAME, brows=True, only_top=False):
    img = np.full((1600, 1200, 3), (215, 210, 205), np.uint8)
    cv2.ellipse(img, (600, 850), (230, 360), 0, 0, 360, SKIN, -1)
    for ex, ey in EYES:
        c = (int(ex), int(ey))
        cv2.ellipse(img, c, (40, 17), 0, 0, 360, (225, 228, 230), -1)
        cv2.circle(img, c, 16, (45, 45, 60), -1)
        if brows:
            cv2.ellipse(img, (c[0], c[1] - 62), (60, 13), 0, 0, 360, (40, 45, 55), -1)
        if glasses:
            a, b = int(half[0] * E), int(half[1] * E)
            mid = (c[0], c[1] + 34)
            if shape == "round":
                cv2.ellipse(img, mid, (a, b), 0, 180 if only_top else 0, 360, frame, thick, cv2.LINE_AA)
            else:
                cv2.rectangle(img, (mid[0] - a, mid[1] - b), (mid[0] + a, mid[1] + b), frame, thick, cv2.LINE_AA)
    if glasses:
        cv2.line(img, (500 + int(half[0] * E), 805), (700 - int(half[0] * E), 805), frame, thick, cv2.LINE_AA)
    img = cv2.GaussianBlur(img, (0, 0), 1.5)
    return np.clip(img + np.random.default_rng(1).normal(0, 3, img.shape), 0, 255).astype(np.uint8)


def test_the_frame_is_measured():
    g = measure_glasses(face_picture(), *EYES)
    for side, rim in zip((-1, 1), g["rims"]):
        rim = np.array(rim)
        assert len(rim) == POINTS
        assert (rim[:, 0].min(), rim[:, 0].max()) == pytest.approx((side * 0.5 - 0.4, side * 0.5 + 0.4), abs=0.03)
        assert (rim[:, 1].min(), rim[:, 1].max()) == pytest.approx((0.17 - 0.3, 0.17 + 0.3), abs=0.03)
    assert np.median(g["thick"]) == pytest.approx(8 / E, abs=0.02)
    assert g["bridge"][0] == pytest.approx(0.025, abs=0.03)
    b, r = int(g["color"][5:], 16), int(g["color"][1:3], 16)
    assert r < 110 and b < 90


def test_round_and_square_frames_measure_differently():
    far = lambda shape: max(np.hypot(p[0] - 0.5, p[1] - 0.17) for p in measure_glasses(face_picture(shape=shape), *EYES)["rims"][1])
    assert far("square") > far("round") + 0.05


@pytest.mark.parametrize("kw", [{"glasses": False}, {"glasses": False, "brows": False}, {"shape": "round", "only_top": True}, {"frame": (105, 145, 200)}])
def test_no_frame_or_one_that_cannot_be_read_gives_nothing(kw):
    assert measure_glasses(face_picture(**kw), *EYES) is None


def test_the_frame_is_painted_over_and_the_eyes_stay():
    img, clean = face_picture(), face_picture(glasses=False)
    g = measure_glasses(img, *EYES)
    out = remove_glasses(img, g, lambda p: (600 + p[0] * E, 800 + p[1] * E), E)
    cheek = (slice(870, 910), slice(430, 570))  # across the lower rim
    assert np.abs(out[cheek].astype(int) - clean[cheek]).mean() < 6 < np.abs(img[cheek].astype(int) - clean[cheek]).mean()
    eye = (slice(790, 810), slice(480, 520))
    assert np.array_equal(out[eye], img[eye])


def test_the_face_texture_has_no_frame_and_is_untouched_without_glasses(monkeypatch):
    face = Face(box=(370, 490, 460, 720), score=0.95, landmarks={"right_eye": EYES[0], "left_eye": EYES[1], "nose": (600, 900), "mouth_right": (530, 1000), "mouth_left": (670, 1000)})
    worn, bare = (build_face_texture(face_picture(glasses=g), face).rgba for g in (True, False))
    assert np.abs(worn[..., :3].astype(int) - bare[..., :3]).max(axis=2)[260:320, 130:380].mean() < 8
    monkeypatch.setattr("app.texture.measure_glasses", lambda *a: None)
    assert np.array_equal(build_face_texture(face_picture(glasses=False), face).rgba, bare)
