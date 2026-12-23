"""Exposure-corrected skin, jaw width, facial hair, mouth-open and the new photo warnings. Generated faces only (no real person)."""

import cv2
import numpy as np
import pytest
from PIL import Image, ImageDraw

from app.analysis import Analysis, analyze_face, detect_facial_hair, exposure_gain, measure_jaw, mouth_open_ratio, sample_skin, _level_window, whole_face_skin
from app.checks import run_checks
from app.config import Settings
from app.faces import Face
from app.spec import RANGES, AvatarSpec, spec_from_analysis
from conftest import good_face, hex_rgb

TRUE_SKIN = "#c98d66"
E = 100  # eye distance of good_face(): eyes (290,260) and (390,260)


def photo(skin=TRUE_SKIN, cheek=1.08, jaw=0.83, eyes=True, open_mouth=False, moustache=False, beard=False, light=1.0, bg=(232, 232, 226)):
    """A 640x640 face with the landmarks of good_face(): outline from cheek/jaw half widths (in eye distances), eye whites, lips, optional extras.
    `light` multiplies the light (in linear light, like an exposure), after drawing."""
    img = Image.new("RGB", (640, 640), bg)
    d = ImageDraw.Draw(img)
    nodes = [(-0.8, 0.7), (-0.2, 1.0), (0.3, cheek), (0.6, cheek), (1.15, jaw), (1.4, jaw * 0.9), (1.8, jaw * 0.55), (2.15, 0.12)]
    ys = np.arange(-0.8, 2.15, 0.01)
    half = np.interp(ys, [n[0] for n in nodes], [n[1] for n in nodes])
    left = [(340 - h * E, 260 + y * E) for y, h in zip(ys, half)]
    right = [(340 + h * E, 260 + y * E) for y, h in zip(ys, half)]
    d.polygon(left + right[::-1], fill=hex_rgb(skin))
    d.rectangle([340 - 0.6 * E, 260 + 1.9 * E, 340 + 0.6 * E, 640], fill=hex_rgb(skin))  # neck
    if eyes:
        for cx in (290, 390):
            d.ellipse([cx - 24, 260 - 9, cx + 24, 260 + 9], fill=(236, 230, 224))
            d.ellipse([cx - 9, 260 - 9, cx + 9, 260 + 9], fill=(70, 45, 30))
            d.ellipse([cx - 4, 260 - 4, cx + 4, 260 + 4], fill=(8, 8, 8))
    if moustache:
        d.rectangle([303, 352, 377, 372], fill=(32, 24, 20))
    if beard:
        d.rectangle([300, 398, 380, 445], fill=(32, 24, 20))
    if open_mouth:
        d.rectangle([300, 372, 380, 379], fill=(176, 92, 92))  # upper lip, the inside, the lower lip
        d.ellipse([306, 379, 374, 416], fill=(40, 14, 18))
        d.rectangle([306, 410, 374, 420], fill=(176, 92, 92))
    else:
        d.rectangle([300, 376, 380, 384], fill=(176, 92, 92))  # lips
    a = np.asarray(img).astype(np.float64) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4) * light
    lin = np.clip(lin, 0, 1)
    out = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    return (out * 255).round().astype(np.uint8)[:, :, ::-1].copy()  # BGR


def lab(hex_):
    r, g, b = hex_rgb(hex_)
    return cv2.cvtColor(np.array([[[b, g, r]]], np.uint8), cv2.COLOR_BGR2Lab).reshape(3).astype(float) * [100 / 255, 1, 1] - [0, 128, 128]


def err(a, b):
    return float(np.linalg.norm(lab(a) - lab(b)))


# ---------- exposure ----------

def test_a_normal_exposure_is_left_alone():
    a = analyze_face(photo(), good_face())
    assert a.exposure_gain == 1.0
    assert err(a.skin_hex, TRUE_SKIN) < 4
    assert not any("exposed" in n for n in a.notes)


@pytest.mark.parametrize("light", [0.12, 0.2, 0.35])
def test_an_underexposed_photo_gets_a_skin_tone_closer_to_the_truth(light):
    dark = photo(light=light)
    a = analyze_face(dark, good_face())
    raw = err(a.measurements["skin_before_exposure"], TRUE_SKIN)
    assert a.exposure_gain > 1.5
    assert err(a.skin_hex, TRUE_SKIN) < 0.6 * raw, (a.skin_hex, a.measurements["skin_before_exposure"])
    assert any("underexposed" in n for n in a.notes)


def test_the_correction_grows_smoothly_with_the_darkness_and_never_makes_it_worse():
    gains, errors = [], []
    for light in (1.0, 0.8, 0.65, 0.5, 0.35, 0.2):
        a = analyze_face(photo(light=light), good_face())
        gains.append(a.exposure_gain)
        errors.append((err(a.skin_hex, TRUE_SKIN), err(a.measurements["skin_before_exposure"], TRUE_SKIN)))
    assert gains == sorted(gains) and gains[0] == 1.0 and gains[-1] > 2.5
    assert all(new <= old + 0.5 for new, old in errors), errors
    assert max(b - a for a, b in zip(gains, gains[1:])) < 1.8, f"no jumps: {gains}"


def test_without_the_whites_of_the_eyes_nothing_is_corrected():
    a = analyze_face(photo(light=0.2, eyes=False), good_face())
    assert a.exposure_gain == 1.0 and "reason" in a.measurements
    assert a.skin_hex == a.measurements["skin_before_exposure"]


def test_a_grey_wall_beside_the_eyes_is_not_mistaken_for_eye_whites():
    # no pupil in the middle: the patch beside the eye is not brighter than the eye itself
    img = photo(light=0.3, eyes=False)
    cv2.rectangle(img, (250, 250), (330, 270), (150, 150, 150), -1)
    cv2.rectangle(img, (350, 250), (430, 270), (150, 150, 150), -1)
    assert analyze_face(img, good_face()).exposure_gain == 1.0


def test_the_gain_is_bounded():
    gain, _ = exposure_gain(photo(light=0.01), good_face(), sample_skin(photo(light=0.01), good_face())[0])
    assert 1.0 <= gain <= 4.0


# ---------- jaw width ----------

@pytest.mark.parametrize("jaw,low,high", [(0.83, 0.93, 1.07), (1.0, 1.12, 1.2), (0.68, 0.8, 0.9)])
def test_jaw_width_follows_the_outline(jaw, low, high):
    img = photo(jaw=jaw)
    face = good_face()
    window, _ = _level_window(img, face)
    value, info = measure_jaw(window, sample_skin(img, face)[0])
    assert value is not None and low <= value <= high, (value, info)
    assert analyze_face(img, face).jaw_width == value


def test_jaw_width_is_none_when_the_outline_cannot_be_read():
    skin_wall = photo(bg=hex_rgb(TRUE_SKIN))  # a wall the colour of skin: no outline to see
    assert analyze_face(skin_wall, good_face()).jaw_width in (None, 1.2)  # never a made-up in-between value
    face = good_face()
    assert measure_jaw(_level_window(np.full((640, 640, 3), 128, np.uint8), face)[0], np.array([60.0, 20.0, 25.0], np.float32))[0] is None


def test_a_rotated_photo_gives_the_same_jaw():
    img = photo(jaw=0.83)
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((320, 320), 12, 1.0)
    rotated = cv2.warpAffine(img, m, (w, h), borderValue=(232, 232, 226))
    f = good_face()
    pts = {k: tuple(m @ np.array([x, y, 1.0])) for k, (x, y) in f.landmarks.items()}
    a = analyze_face(rotated, Face(box=f.box, landmarks=pts))
    b = analyze_face(img, f)
    assert abs(a.jaw_width - b.jaw_width) < 0.06


# ---------- facial hair ----------

@pytest.mark.parametrize("kw,expected", [({}, "none"), ({"moustache": True}, "moustache"), ({"moustache": True, "beard": True}, "beard"), ({"beard": True}, "beard")])
def test_facial_hair_is_detected(kw, expected):
    assert analyze_face(photo(**kw), good_face()).facial_hair == expected


def test_facial_hair_is_not_found_on_a_shadowed_but_hairless_face():
    assert analyze_face(photo(light=0.5), good_face()).facial_hair == "none"


# ---------- mouth ----------

def test_open_mouth_is_measured_and_a_closed_one_is_not():
    f = good_face()
    skin = sample_skin(photo(), f)[0]
    assert mouth_open_ratio(photo(), f, skin) < 0.08
    assert mouth_open_ratio(photo(open_mouth=True), f, skin) > 0.25
    assert mouth_open_ratio(photo(moustache=True, beard=True), f, skin) < 0.08, "hair above and below the lips is not an open mouth"


# ---------- the warnings people see ----------

def warns(img, face=None, **settings):
    results = run_checks(img, [face or good_face()], Settings(_env_file=None, **settings))
    return {r.id: r for r in results}


def test_a_good_photo_passes_everything():
    r = warns(photo())
    assert all(c.status == "pass" for c in r.values()), {k: (v.status, v.message) for k, v in r.items()}


def test_underexposed_photo_warns_and_says_how_to_fix_it():
    r = warns(photo(light=0.25))
    c = r["exposure"]
    assert c.status == "warn" and not c.hard and "light" in c.message and "retake" in c.message


def test_backlit_photo_warns():
    img = photo(light=0.3)
    img[:140] = img[500:] = (250, 250, 245)  # a bright window behind the head
    img[:, :150] = img[:, 530:] = (250, 250, 245)
    c = warns(img)["exposure"]
    assert c.status == "warn" and "behind you" in c.message and "window" in c.message


def test_open_mouth_warns():
    c = warns(photo(open_mouth=True))["mouth_closed"]
    assert c.status == "warn" and "Close your lips" in c.message


def test_head_turned_a_little_warns_and_a_lot_is_still_rejected():
    f = good_face()
    little = Face(box=f.box, landmarks={**f.landmarks, "nose": (340 + 20, 320)})  # nose 0.2 eye distances off centre
    c = warns(photo(), little)["frontal"]
    assert c.status == "warn" and not c.hard and "turned" in c.message
    a_lot = Face(box=f.box, landmarks={**f.landmarks, "nose": (340 + 40, 320)})
    assert warns(photo(), a_lot)["frontal"].status == "fail"


def test_a_small_face_warns_with_the_fix():
    c = run_checks(photo(), [good_face()], Settings(_env_file=None, soft_face_width_px=400))
    size = {r.id: r for r in c}["face_size"]
    assert size.status == "warn" and "Move closer or crop" in size.message


def test_the_new_checks_never_reject_a_photo():
    from app.checks import hard_failures
    bad = run_checks(photo(light=0.25, open_mouth=True), [good_face()], Settings(_env_file=None))
    assert not hard_failures(bad)
    assert {r.id for r in bad if r.status == "warn"} >= {"exposure", "mouth_closed"}


def test_checks_are_skipped_without_exactly_one_face():
    r = {c.id: c for c in run_checks(photo(), [], Settings(_env_file=None))}
    assert r["exposure"].status == "skip" and r["mouth_closed"].status == "skip"


# ---------- the spec ----------

def test_new_spec_fields_have_defaults_ranges_and_validation():
    s = AvatarSpec()
    assert (s.jaw_width, s.chin, s.nose_width, s.facial_hair) == (1.0, 1.0, 1.0, "none")
    for name in ("jaw_width", "chin", "nose_width"):
        lo, hi = RANGES[name]
        AvatarSpec(**{name: lo}), AvatarSpec(**{name: hi})
        with pytest.raises(ValueError):
            AvatarSpec(**{name: hi + 0.01})
    with pytest.raises(ValueError):
        AvatarSpec(facial_hair="mullet")


def test_spec_from_analysis_carries_the_measured_shape_and_facial_hair():
    a = Analysis(skin_hex="#aabbcc", hair_hex=None, face_ratio=0.8, eye_spacing=0.44, mouth_width=0.38, jaw_width=1.13, facial_hair="beard")
    spec, _ = spec_from_analysis(a)
    assert spec.jaw_width == 1.13 and spec.facial_hair == "beard" and spec.chin == 1.0 and spec.nose_width == 1.0
    spec, _ = spec_from_analysis(Analysis(skin_hex="#aabbcc", hair_hex=None, face_ratio=0.8, eye_spacing=0.44, mouth_width=0.38))
    assert spec.jaw_width == 1.0, "not measurable: the base head"


def test_an_old_stored_spec_without_the_new_fields_still_loads():
    old = {"skin_tone": "#aabbcc", "hair_color": "#112233", "hair_style": "short", "face_ratio": 0.8, "eye_spacing": 0.44,
           "mouth_width": 0.38, "build": 1.0, "height": 1.0, "shirt_color": "#3b6ea5", "trouser_color": "#34405a"}
    assert AvatarSpec(**old).facial_hair == "none"


def test_chin_shorten_is_a_small_manual_value_with_a_nearly_off_default():
    from app.spec import AvatarSpec, RANGES
    assert RANGES["chin_shorten"] == (0.0, 0.5)
    assert AvatarSpec().chin_shorten == 0.1
    assert AvatarSpec(chin_shorten=0.5).chin_shorten == 0.5
    with pytest.raises(Exception):
        AvatarSpec(chin_shorten=1.0)


# ---------- colour cast ----------

from app.analysis import _lab_to_linear_rgb, _lin_luma, _tint, colour_cast  # noqa: E402


def tinted(img, rgb_gain):
    """The photo seen through coloured light: linear RGB multiplied per channel (img is BGR)."""
    a = img[:, :, ::-1].astype(np.float64) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4) * np.array(rgb_gain)
    lin = np.clip(lin, 0, 1)
    out = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    return (out * 255).round().astype(np.uint8)[:, :, ::-1].copy()


WARM = (1.0, 0.55, 0.32)


def test_a_warm_photo_is_detected_and_the_skin_is_made_less_orange_but_never_paler():
    a = analyze_face(tinted(photo(), WARM), good_face())
    m = a.measurements
    assert m["cast_found"] and a.cast_gains is not None
    r, g, b = a.cast_gains
    assert r < g < b  # less red, more blue
    before, after = lab(m["skin_before_cast"]), lab(a.skin_hex)
    assert after[0] <= before[0] + 0.6  # not paler (rounding of the hex only)
    assert np.hypot(after[1], after[2]) < np.hypot(before[1], before[2])  # less coloured
    assert any("colour cast" in n for n in a.notes)


def test_a_neutral_photo_has_no_cast_and_keeps_its_skin():
    a = analyze_face(photo(), good_face())
    assert a.measurements["cast_found"]
    assert a.skin_hex == a.measurements["skin_before_cast"]
    assert not any("colour cast" in n for n in a.notes)


def test_no_eye_whites_means_no_colour_correction():
    a = analyze_face(tinted(photo(eyes=False), WARM), good_face())
    assert a.cast_gains is None and not a.measurements["cast_found"] and "reason" in str(a.measurements)
    assert a.skin_hex == a.measurements["skin_before_cast"]


def test_a_grey_wall_beside_the_eyes_is_not_taken_for_a_white():
    img = photo(eyes=False)
    cv2.rectangle(img, (250, 250), (330, 270), (150, 150, 150), -1)
    cv2.rectangle(img, (350, 250), (430, 270), (150, 150, 150), -1)
    assert analyze_face(tinted(img, WARM), good_face()).cast_gains is None


def test_two_eyes_that_disagree_are_not_trusted():
    img = tinted(photo(), WARM)
    cv2.ellipse(img, (390, 260), (24, 9), 0, 0, 360, (255, 140, 60), -1)  # one white is blue-ish (BGR) while the other stays warm
    cv2.ellipse(img, (390, 260), (9, 9), 0, 0, 360, (30, 20, 10), -1)
    a = analyze_face(img, good_face())
    assert a.cast_gains is None


@pytest.mark.parametrize("s", [0.0, 0.25, 0.5, 0.75, 1.0])
def test_any_share_of_the_correction_keeps_the_skin_from_getting_lighter(s):
    gains, _ = colour_cast(tinted(photo(), WARM), good_face(), lab(TRUE_SKIN) * [255 / 100, 1, 1] / [255 / 100, 1, 1])
    assert gains is not None
    skin = lab("#e0a070")
    y0 = _lin_luma(_lab_to_linear_rgb(skin))
    y1 = _lin_luma(_lab_to_linear_rgb(_tint(skin, gains, s)))
    assert y1 <= y0 * 1.001


def test_the_cast_slider_is_a_spec_field_that_defaults_to_half():
    assert AvatarSpec().colour_cast == 0.5 and RANGES["colour_cast"] == (0.0, 1.0)
    with pytest.raises(Exception):
        AvatarSpec(colour_cast=1.2)


# ---------- soft photo warning ----------

from app.checks import face_detail  # noqa: E402
from conftest import make_image  # noqa: E402


def noisy(blur):
    return np.asarray(make_image(blur=blur))[:, :, ::-1].copy()


def test_a_detailed_photo_passes_the_sharpness_check():
    r = warns(noisy(0.0))["sharpness"]
    assert r.status == "pass" and r.value > 120


def test_a_soft_face_gets_a_warning_that_says_how_to_fix_it_and_never_blocks():
    from app.checks import hard_failures
    results = run_checks(noisy(1.0), [good_face()], Settings(_env_file=None))
    r = {x.id: x for x in results}["sharpness"]
    assert r.status == "warn" and not r.hard and r.value < 120
    assert all(w in r.message for w in ("soft", "daylight", "focused", "beauty filter"))
    assert hard_failures(results) == []  # a warning is not a rejection


def test_a_blurry_photo_is_still_rejected():
    assert warns(noisy(3.0))["sharpness"].status == "fail"


def test_a_soft_but_usable_photo_is_accepted_with_a_warning():
    assert warns(noisy(1.5))["sharpness"].status == "warn"


def lower_face(chin, jaw_left, jaw_right, rough):
    """What detect_facial_hair sees: a level window of plain skin whose chin and jaw sides have the given lightness (Lab L) and roughness."""
    from app.analysis import WINDOW_EYES_DOWN, WINDOW_PX_PER_EYE as P
    size, rng = 512, np.random.default_rng(3)
    light = np.full((size, size), 70.0)
    mouth = WINDOW_EYES_DOWN * size + 1.0 * P
    def fill(x0, x1, y0, y1, value):
        r, c = slice(int(mouth + y0 * P), int(mouth + y1 * P)), slice(int(size / 2 + x0 * P), int(size / 2 + x1 * P))
        light[r, c] = value + rng.normal(0, rough, light[r, c].shape)
    fill(-0.85, -0.45, 0.0, 0.4, jaw_left)
    fill(0.45, 0.85, 0.0, 0.4, jaw_right)
    fill(-0.4, 0.4, 0.2, 0.7, chin)
    lab = np.dstack([light, np.zeros_like(light), np.zeros_like(light)]).astype(np.float32)
    window = (cv2.cvtColor(lab, cv2.COLOR_Lab2BGR) * 255).clip(0, 255).astype(np.uint8)
    face = Face(box=(0, 0, 1, 1), score=1.0, landmarks={"right_eye": (-0.5, 0), "left_eye": (0.5, 0), "nose": (0, 0.6), "mouth_right": (-0.4, 1.0), "mouth_left": (0.4, 1.0)})
    return detect_facial_hair(window, lambda p: p, face, np.array([70.0, 0.0, 0.0]))


def test_a_short_beard_is_found_and_measured_thinner_than_a_full_one():
    kind, info = lower_face(50, 45, 45, 9)
    full, dark = lower_face(20, 20, 20, 4)
    assert (kind, full) == ("beard", "beard") and 0.2 <= info["beard_density"] < 0.7 < dark["beard_density"] <= 1


def test_a_shadow_is_not_a_short_beard():
    assert lower_face(50, 45, 70, 9)[0] == "none"  # a lamp from one side: only one jaw side is dark
    assert lower_face(50, 45, 45, 0)[0] == "none"  # smooth: shade, not hair


def test_the_threshold_is_a_setting_and_a_lower_one_lets_the_soft_face_pass():
    assert warns(noisy(1.0), warn_soft_detail=50.0)["sharpness"].status == "pass"


def test_the_detail_is_read_in_the_middle_of_the_face_not_in_the_hair_or_background():
    img = noisy(1.2)  # a soft face (the whole-box check still passes it) ...
    for y in range(160, 200, 8):  # ... with sharp-edged stripes inside the face box but above and below its middle (hair, a collar)
        cv2.line(img, (200, y), (440, y), (0, 0, 0), 3)
        cv2.line(img, (200, y + 260), (440, y + 260), (255, 255, 255), 3)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    from app.checks import _crop, sharpness
    assert sharpness(_crop(g, good_face())) > 120 > face_detail(g, good_face())  # the old whole-box number is fooled, the middle of the face is not
    assert warns(img)["sharpness"].status == "warn"


def test_without_landmarks_or_room_the_detail_is_not_judged():
    g = cv2.cvtColor(noisy(0.0), cv2.COLOR_BGR2GRAY)
    assert face_detail(g, Face(box=(200, 150, 240, 300), score=0.9, landmarks=None)) is None
    edge = Face(box=(0, 250, 100, 100), score=0.9, landmarks={"right_eye": (5, 300), "left_eye": (45, 300), "nose": (25, 330), "mouth_right": (10, 350), "mouth_left": (40, 350)})
    assert face_detail(g, edge) is None


# ---------- light that falls off at the sides ----------

def test_light_falling_off_at_the_sides_gives_a_skin_tone_between_the_lit_spots_and_the_whole_face():
    img = photo().astype(np.float64)
    x = np.abs(np.arange(640) - 340) / E
    img *= (1 - 0.5 * np.clip((x - 0.1) / 0.7, 0, 1))[None, :, None]
    img = img.astype(np.uint8)
    skin = np.array(lab(TRUE_SKIN))
    moved = whole_face_skin(img, good_face(), skin)
    assert moved[0] < skin[0] - 3, moved
    assert moved[0] > 0.5 * skin[0], "not as dark as the shade itself"


def test_an_evenly_lit_face_with_or_without_a_beard_keeps_the_tone_of_the_lit_spots():
    skin = np.array(lab(TRUE_SKIN))
    for options in ({}, {"beard": True, "moustache": True}):
        assert np.array_equal(whole_face_skin(photo(**options), good_face(), skin), skin)


def test_skin_in_deep_shade_counts_as_skin_and_dark_colourless_hair_does_not():
    skin = np.array(lab(TRUE_SKIN))
    x = np.abs(np.arange(640) - 340) / E
    less = np.array([0.32, 0.38, 0.46])  # blue, green, red: shade on skin is warmer than the lit part
    shaded = photo().astype(np.float64) * np.where((x > 0.35)[:, None], less, 1.0)[None]
    moved = whole_face_skin(shaded.astype(np.uint8), good_face(), skin)
    grey = photo()
    grey[:, x > 0.35] = 40
    assert moved[0] < skin[0] - 10, moved
    assert np.array_equal(whole_face_skin(grey, good_face(), skin), skin)


def test_a_jaw_as_wide_as_the_cheeks_is_not_a_jaw():
    window = np.full((440, 440, 3), 235, np.uint8)
    skin = tuple(int(v) for v in hex_rgb(TRUE_SKIN)[::-1])
    window[:, 120:320] = skin  # as wide below the mouth as at the cheeks
    jaw, info = measure_jaw(window, np.array(lab(TRUE_SKIN)))
    assert jaw is None and info["jaw_half_width"] == info["cheek_half_width"]


def test_the_skin_the_photo_shows_is_reported_for_the_photo_face():
    a = analyze_face(photo(), good_face())
    assert a.measurements["skin_in_photo"] == a.skin_hex  # an ordinary photo: nothing was corrected
