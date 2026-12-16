import numpy as np
import pytest

from app.analysis import AnalysisError, analyze_face
from app.faces import Face
from app.spec import RANGES, AvatarSpec, spec_from_analysis
from app.analysis import Analysis
from conftest import CHEEK_L, CHEEK_R, FOREHEAD, HAIR, good_face, hex_rgb


def canvas(skin=None, hair=None, bg=(128, 128, 128)):
    """640x640 BGR picture with flat skin squares and a hair square at the sample positions of good_face()."""
    img = np.full((640, 640, 3), bg[::-1], np.uint8)
    if skin:
        for cx, cy in (CHEEK_L, CHEEK_R, FOREHEAD):
            img[cy - 30:cy + 30, cx - 30:cx + 30] = hex_rgb(skin)[::-1]
    if hair:
        img[HAIR[1] - 30:HAIR[1] + 30, HAIR[0] - 30:HAIR[0] + 30] = hex_rgb(hair)[::-1]
    return img


def close(hex_a, hex_b, tol=4):
    return all(abs(a - b) <= tol for a, b in zip(hex_rgb(hex_a), hex_rgb(hex_b)))


@pytest.mark.parametrize("skin", ["#ffdbb4", "#f1c9a5", "#c68642", "#8d5524", "#e0b08c"])
def test_skin_tone_is_recovered_in_srgb(skin):
    a = analyze_face(canvas(skin, "#2b1f1a"), good_face())
    assert close(a.skin_hex, skin), (a.skin_hex, skin)


def test_highlights_and_shadows_are_ignored():
    skin = "#d9a47e"
    img = canvas(skin, "#2b1f1a")
    for cx, cy in (CHEEK_L, CHEEK_R, FOREHEAD):
        img[cy - 13:cy - 11, cx - 13:cx + 13] = (225, 235, 255)  # specular strip (BGR), about 8% of the patch
        img[cy + 11:cy + 13, cx - 13:cx + 13] = (40, 50, 80)  # shadow strip
    a = analyze_face(img, good_face())
    assert close(a.skin_hex, skin, 6), a.skin_hex


def test_one_bad_patch_is_outvoted():
    skin = "#d9a47e"
    img = canvas(skin, "#2b1f1a")
    img[FOREHEAD[1] - 30:FOREHEAD[1] + 30, FOREHEAD[0] - 30:FOREHEAD[0] + 30] = (20, 20, 20)  # fringe over the forehead
    a = analyze_face(img, good_face())
    assert close(a.skin_hex, skin, 6), a.skin_hex


@pytest.mark.parametrize("hair", ["#2b1f1a", "#c9a45c", "#8b3a1a", "#1a1a1a"])
def test_hair_colour_is_recovered(hair):
    a = analyze_face(canvas("#e0b08c", hair), good_face())
    assert a.hair_hex is not None and close(a.hair_hex, hair), (a.hair_hex, hair)


def test_hair_is_none_when_unsure():
    # 1. no room above the head
    f = good_face()
    f.landmarks = {k: (x, y - 200) for k, (x, y) in f.landmarks.items()}
    f.box = (f.box[0], f.box[1] - 200, f.box[2], f.box[3])
    img = canvas("#e0b08c", "#2b1f1a")
    img = np.roll(img, -200, axis=0)
    a = analyze_face(img, f)
    assert a.hair_hex is None and any("room" in n for n in a.notes)
    # 2. busy background above the head
    noisy = canvas("#e0b08c")
    noisy[80:140, 310:370] = np.random.default_rng(0).integers(0, 256, (60, 60, 3), dtype=np.uint8)
    assert analyze_face(noisy, good_face()).hair_hex is None
    # 3. looks like skin (bald)
    assert analyze_face(canvas("#e0b08c", "#e2b48e"), good_face()).hair_hex is None
    # 4. white wall
    assert analyze_face(canvas("#e0b08c", "#f4f4f4"), good_face()).hair_hex is None


def test_proportions_from_landmarks_and_box():
    a = analyze_face(canvas("#e0b08c", "#2b1f1a"), good_face())
    # good_face(): eyes 100 px apart, mouth 120 px below the eye line, mouth corners 80 px apart, box 240 x 300
    width = 0.5 * 2.25 * 100 + 0.5 * 1.12 * 240  # landmark estimate and (grown) box estimate, averaged
    height = 3.3 * 120
    assert a.face_ratio == pytest.approx(1.25 * width / height)
    assert a.eye_spacing == pytest.approx(100 / width)
    assert a.mouth_width == pytest.approx(80 / width)
    m = a.measurements
    assert m["box_ratio"] == pytest.approx(240 / 300, abs=0.001), "the old box-only value is kept for debugging"
    assert m["landmark_ratio"] == pytest.approx(width / height, abs=0.001)
    assert m["face_ratio_raw"] == pytest.approx(a.face_ratio, abs=0.001)
    assert m["eye_to_mouth_px"] == pytest.approx(120, abs=0.1)


def test_face_ratio_follows_the_landmarks_not_the_box():
    f = good_face()
    wide_box = Face(box=(f.box[0], f.box[1], 290, 300), score=f.score, landmarks=f.landmarks)
    a, b = analyze_face(canvas("#e0b08c", "#2b1f1a"), f), analyze_face(canvas("#e0b08c", "#2b1f1a"), wide_box)
    assert abs(a.face_ratio - b.face_ratio) < 0.12 * a.face_ratio, "a looser box moves the answer only a little"
    # a longer lower face (mouth further from the eyes) gives a narrower head
    lm = dict(f.landmarks); lm["mouth_right"] = (300, 420); lm["mouth_left"] = (380, 420)
    longer = analyze_face(canvas("#e0b08c", "#2b1f1a"), Face(box=f.box, score=f.score, landmarks=lm))
    assert longer.face_ratio < a.face_ratio


def test_rotated_face_still_samples_the_right_places():
    # Roll the whole landmark set by 90 degrees about the face centre: the "up" direction follows the eyes.
    f = good_face()
    cx, cy = 340, 300
    rot = lambda p: (cx - (p[1] - cy), cy + (p[0] - cx))  # 90 degrees clockwise in image coordinates
    f.landmarks = {k: rot(v) for k, v in f.landmarks.items()}
    img = np.full((640, 640, 3), 128, np.uint8)
    # With the head turned right-side-up -> sideways, hair is now to the right of the eyes.
    for p in [(285, 320), (395, 320), (340, 185)]:
        x, y = rot(p)
        img[int(y) - 30:int(y) + 30, int(x) - 30:int(x) + 30] = hex_rgb("#c68642")[::-1]
    a = analyze_face(img, f)
    assert close(a.skin_hex, "#c68642")


def test_missing_landmarks_raises():
    with pytest.raises(AnalysisError):
        analyze_face(canvas("#e0b08c"), Face(box=(200, 150, 240, 300)))


def test_spec_from_analysis_clamps_into_ranges_and_defaults_unknowns():
    a = Analysis(skin_hex="#aabbcc", hair_hex=None, face_ratio=3.0, eye_spacing=0.01, mouth_width=9.0)
    spec, notes = spec_from_analysis(a)
    assert spec.face_ratio == RANGES["face_ratio"][1]
    assert spec.eye_spacing == RANGES["eye_spacing"][0]
    assert spec.mouth_width == RANGES["mouth_width"][1]
    assert spec.hair_color == AvatarSpec().hair_color  # unsure -> default
    assert spec.skin_tone == "#aabbcc" and spec.hair_style == "short"
