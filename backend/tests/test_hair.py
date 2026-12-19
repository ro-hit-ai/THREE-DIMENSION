"""The hair read from a photo: drawn heads only, no real person."""

import cv2
import numpy as np
import pytest

from app.hair import measure_hair

E = 100  # pixels between the eyes
EYES = ((250, 400), (350, 400))
SKIN, HAIR, WALL = (110, 150, 205), (25, 30, 40), (215, 210, 205)  # BGR


def head(line=1.05, volume=0.1, corner=0.2, hair=HAIR, wall=WALL, size=(600, 800), noise=4):
    """A drawn head: `line` hairline above the eyes, `volume` how far the hair stands off the skull, `corner` how much lower the hairline is at the sides."""
    w, h = size
    img = np.full((h, w, 3), wall, np.uint8)
    y, x = np.indices((h, w))
    u, v = (x - 300) / E, (y - 400) / E
    inside = lambda grow: (u / (1.05 + grow)) ** 2 + (np.where(v < 0, v / (1.78 + grow), v / 1.7)) ** 2 < 1
    img[(np.abs(u) < 0.5) & (v > 1.2)] = SKIN
    if hair is not None:
        img[inside(volume) & (v < -0.4)] = hair
    start = -line + corner * np.clip(np.abs(u) / 0.75, 0, 1) ** 2
    img[inside(0) & ((v > start) | (hair is None)) & (np.abs(u) < 0.95)] = SKIN
    for ex, ey in EYES:
        cv2.ellipse(img, (ex, ey), (18, 8), 0, 0, 360, (60, 60, 60), -1)
    rng = np.random.default_rng(1)
    return np.clip(img + rng.normal(0, noise, img.shape), 0, 255).astype(np.uint8)


@pytest.mark.parametrize("line", [0.9, 1.1, 1.25])
def test_the_hairline_is_found(line):
    m = measure_hair(head(line=line), *EYES)
    assert m["kind"] == "hair"
    assert m["line"][0] == pytest.approx(line, abs=0.06)
    assert m["line"][3] == pytest.approx(line - 0.2, abs=0.1), "lower at the corners"


def test_fuller_hair_measures_fuller():
    flat, full = (measure_hair(head(volume=v), *EYES) for v in (0.03, 0.3))
    assert full["volume"] > flat["volume"] + 0.15
    assert full["top"] > flat["top"] + 0.15


@pytest.mark.parametrize("hair", [(25, 30, 40), (70, 120, 165), (20, 45, 105), (150, 150, 150)])
def test_the_colour_is_that_of_the_hair(hair):
    m = measure_hair(head(hair=hair, wall=(120, 70, 40)), *EYES)
    lab = cv2.cvtColor(np.float32([[hair]]) / 255, cv2.COLOR_BGR2Lab)[0, 0]
    assert m["kind"] == "hair" and np.linalg.norm(np.array(m["color"]) - lab) < 6


def test_a_shaved_head_is_bald():
    assert measure_hair(head(hair=None), *EYES) == {"kind": "bald"}


def test_a_photo_cut_off_at_the_forehead_says_nothing_about_hair():
    img = head()[300:]
    assert measure_hair(img, *((x, y - 300) for x, y in EYES)) is None


def test_hair_cut_off_at_the_top_has_no_height():
    img = head()[235:]  # some hair, but not where it ends
    m = measure_hair(img, *((x, y - 235) for x, y in EYES))
    assert m is None or m["top"] is None


def test_the_same_photo_gives_the_same_numbers_and_a_tilted_head_nearly_the_same():
    img = head()
    a = measure_hair(img, *EYES)
    assert measure_hair(img, *EYES) == a
    m = cv2.getRotationMatrix2D((300, 400), 12, 1.0)
    turned = cv2.warpAffine(img, m, (600, 800), borderValue=WALL)
    b = measure_hair(turned, *(tuple(m @ np.array([x, y, 1.0])) for x, y in EYES))
    assert b["line"][0] == pytest.approx(a["line"][0], abs=0.06)


def test_hair_that_is_fuller_on_one_side_measures_fuller_there():
    img = head(volume=0.05)
    y, x = np.indices(img.shape[:2])
    u, v = (x - 300) / E, (y - 400) / E
    img[((u + 0.75) ** 2 + (v + 1.35) ** 2 < 0.45 ** 2) & (v < -1.1)] = HAIR  # a swept side on the left of the photo
    out = measure_hair(img, *EYES)["outline"]
    assert out[1] > out[5] + 0.12, out
    even = measure_hair(head(volume=0.05), *EYES)["outline"]
    assert abs(even[1] - even[5]) < 0.06 and abs(even[0] - even[6]) < 0.06


def combed_head(lean, strength=18):
    """The drawn head with strands leaning `lean` degrees from upright; None: no strands, only grain."""
    img = head().astype(float)
    y, x = np.indices(img.shape[:2])
    a = np.radians(lean or 0)
    across = x * np.cos(a) + y * np.sin(a)  # strands run up and, for a positive lean, to the right
    light = np.sin(across * 0.9) * strength if lean is not None else np.random.default_rng(3).normal(0, strength, x.shape)
    hair = (y < 290) & (np.abs(img - HAIR).sum(2) < 60)
    img[hair] += light[hair][:, None]
    return np.clip(img, 0, 255).astype(np.uint8)


@pytest.mark.parametrize("lean", [-40, 0, 35])
def test_the_run_of_the_strands_is_read(lean):
    m = measure_hair(combed_head(lean), *EYES)
    assert m["comb"][1:4] == pytest.approx([lean] * 3, abs=6)


def test_hair_without_a_direction_has_none():
    assert measure_hair(combed_head(None), *EYES)["comb"][1:4] == [None] * 3


def test_more_contrast_between_strands_measures_more():
    low, high = (measure_hair(combed_head(20, s), *EYES)["contrast"] for s in (6, 18))
    assert high > 1.5 * low
