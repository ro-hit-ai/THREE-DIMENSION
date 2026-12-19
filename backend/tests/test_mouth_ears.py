"""Where the lips meet and where the ears are: drawn heads only, no real person."""

import cv2
import numpy as np
import pytest

from app.ears import measure_ears
from app.faces import Face
from app.hair import cut_out
from app.mouth import POINTS, lips_from_model, trace_lips

E = 100
EYES = ((250.0, 400.0), (350.0, 400.0))
SKIN, EAR, LIP, HAIR, WALL = (110, 150, 205), (100, 140, 200), (105, 105, 190), (25, 30, 40), (215, 210, 205)  # BGR


def face(corner_row=1.0):
    return Face(box=(180, 250, 240, 330), score=0.95, landmarks={
        "right_eye": EYES[0], "left_eye": EYES[1], "nose": (300, 455), "mouth_right": (262, 400 + corner_row * E), "mouth_left": (338, 400 + corner_row * E)})


def head(parting=1.1, moustache=False, ears=None, cover=False):
    """A drawn head whose lips meet at `parting`; ears = (top, bottom, how far out)."""
    img = np.full((800, 600, 3), WALL, np.uint8)
    y, x = np.indices(img.shape[:2])
    u, v = (x - 300) / E, (y - 400) / E
    if ears:
        top, bottom, out = ears
        for s in (-1, 1):
            img[((u - s * 0.95) / (0.1 + out)) ** 2 + ((v - (top + bottom) / 2) / ((bottom - top) / 2)) ** 2 < 1] = EAR
    img[(np.abs(u) < 0.5) & (v > 1.2)] = SKIN
    img[(u / 1.05) ** 2 + np.where(v < 0, (v / 1.78) ** 2, np.abs(v / 1.7) ** 3) < 1] = SKIN  # cheeks stay wide down to the mouth
    img[((u / 1.1) ** 2 + (v / 1.85) ** 2 < 1) & (v < -0.8)] = HAIR
    if cover:
        img[(np.abs(u) > 0.8) & (np.abs(u) < 1.3) & (v > -0.9) & (v < 1.2)] = HAIR
    if moustache:
        img[(np.abs(u) < 0.45) & (v > parting - 0.28) & (v < parting - 0.1)] = HAIR
    img[((u / 0.38) ** 2 + ((v - parting - 0.03) / 0.14) ** 2 < 1)] = LIP
    img[(np.abs(u) < 0.36) & (np.abs(v - parting) < 0.012)] = (50, 45, 90)
    for ex, ey in EYES:
        cv2.ellipse(img, (int(ex), int(ey)), (18, 8), 0, 0, 360, (60, 60, 60), -1)
    return np.clip(cv2.GaussianBlur(img, (0, 0), 1.2) + np.random.default_rng(1).normal(0, 3, img.shape), 0, 255).astype(np.uint8)


@pytest.mark.parametrize("moustache", [False, True])
@pytest.mark.parametrize("parting", [1.0, 1.1, 1.18])
def test_the_line_between_the_lips_is_found_even_when_the_detected_corners_are_on_the_moustache(parting, moustache):
    lips = trace_lips(head(parting=parting, moustache=moustache), face())
    assert len(lips["line"]) == POINTS
    middle = [p[1] for p in lips["line"][3:8]]
    assert middle == pytest.approx([parting] * 5, abs=0.03)
    assert 0.03 < lips["upper"] < 0.25 and 0.08 < lips["lower"] < 0.3


def test_no_mouth_to_see_gives_no_line():
    img = np.full((800, 600, 3), SKIN, np.uint8)
    assert trace_lips(img, face()) is None


def points(upper_row, lower_row):
    xs = np.linspace(264, 336, POINTS)
    return {"upper_inner": [[x, 400 + upper_row * E] for x in xs], "lower_inner": [[x, 400 + lower_row * E] for x in xs],
            "upper_outer": [300, 400 + (upper_row - 0.1) * E], "lower_outer": [300, 400 + (lower_row + 0.15) * E]}


def test_the_models_points_become_eye_distances():
    lips = lips_from_model(points(1.1, 1.1), face())
    assert [p[1] for p in lips["line"]] == pytest.approx([1.1] * POINTS)
    assert (lips["upper"], lips["lower"]) == (pytest.approx(0.1), pytest.approx(0.15))


def test_a_mouth_open_in_the_photo_splits_along_the_upper_lip():
    assert lips_from_model(points(1.05, 1.2), face())["line"][5][1] == pytest.approx(1.05)


@pytest.mark.parametrize("raw", [None, {}, {"upper_inner": "x"}, points(2.2, 2.2), points(float("nan"), 1.1), {**points(1.1, 1.1), "upper_inner": [[1, 2]]}])
def test_odd_points_are_refused_not_raised(raw):
    assert lips_from_model(raw, face()) is None


@pytest.mark.parametrize("ears", [(-0.3, 0.5, 0.18), (-0.1, 0.8, 0.14)])
def test_ears_are_measured(ears):
    m = measure_ears(*cut_out(head(ears=ears), *EYES))
    assert m["seen"] >= 1
    assert (m["top"], m["bottom"]) == (pytest.approx(ears[0], abs=0.15), pytest.approx(ears[1], abs=0.17))


def test_ears_that_stand_out_further_measure_further():
    near, far = (measure_ears(*cut_out(head(ears=(-0.2, 0.65, o)), *EYES))["out"] for o in (0.12, 0.22))
    assert far > near + 0.04


def test_no_ears_or_covered_ears_say_nothing():
    assert measure_ears(*cut_out(head(), *EYES)) is None
    assert measure_ears(*cut_out(head(ears=(-0.2, 0.65, 0.15), cover=True), *EYES)) is None
