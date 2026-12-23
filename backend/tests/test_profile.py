"""The profile from a side photo and the feature points of the front photo: drawn silhouettes only, no real person."""

import io

import cv2
import numpy as np
import pytest
from PIL import Image

from app.faces import Face
from app.profile import _HEAD_Y, _HEAD_Z, ROWS, features_from_model, heights, measure_profile, not_sideways

from conftest import make_image, to_bytes

E = 110
WALL, SKIN, HAIR, SHIRT = (215, 210, 205), (110, 150, 205), (25, 30, 40), (150, 110, 70)  # BGR
ROW = np.array(ROWS)
FACE = (ROW > 0.2) & (ROW < 1.6)


def bump(r, middle, width, height):
    return height * np.exp(-(((r - middle) / width) ** 2))


def side_view(nose=0.0, chin=0.0, left=True, tilt=0.0, background=WALL):
    """A drawn head from the side (looking left or right), its nose and chin further out by `nose` and `chin` eye distances."""
    img = np.full((800, 700, 3), background, np.uint8)
    y, x = np.indices(img.shape[:2])
    r = (np.arange(800) - 330) / E
    front = np.interp(r, _HEAD_Y, _HEAD_Z) + bump(r, 0.5, 0.18, nose) + bump(r, 1.6, 0.2, chin)
    edge = (400 - front * E)[:, None]
    top, neck = 330 - 1.9 * E, 330 + 2.1 * E
    img[((x - 400) / (2.0 * E)) ** 2 + ((y - 330) / (1.9 * E)) ** 2 < 1] = HAIR
    img[(x > edge) & (x < 420) & (y > 330 - 0.4 * E) & (y < neck)] = SKIN
    img[(x > 370) & (x < 520) & (y > 330) & (y < 700)] = SKIN
    img[(y > 640) & (np.abs(x - 440) < 200)] = SHIRT
    assert top > 0
    if tilt:
        img = cv2.warpAffine(img, cv2.getRotationMatrix2D((400, 330), tilt, 1), (700, 800), borderMode=cv2.BORDER_REPLICATE)
    img = np.clip(cv2.GaussianBlur(img, (0, 0), 1.2) + np.random.default_rng(1).normal(0, 3, img.shape), 0, 255).astype(np.uint8)
    return img if left else img[:, ::-1].copy()


def depth(**kw):
    r = measure_profile(side_view(**kw))
    assert r.profile, r.reason
    assert r.profile["rows"] == ROWS and len(r.profile["depth"]) == len(ROWS)
    return np.array(r.profile["depth"])


@pytest.mark.parametrize("left", [True, False])
def test_the_drawn_profile_is_read_in_both_directions(left):
    want = np.interp(ROW, _HEAD_Y, _HEAD_Z)
    want -= want[(ROW >= -0.1) & (ROW <= 0.15)].min()
    assert np.abs(depth(left=left) - want)[FACE].mean() < 0.04


@pytest.mark.parametrize("left", [True, False])
def test_a_longer_nose_and_a_weaker_chin_are_read_as_such(left):
    base = depth(left=left)
    nose, chin = depth(nose=0.12, left=left) - base, depth(chin=-0.12, left=left) - base
    assert 0.07 < nose[np.argmin(np.abs(ROW - 0.5))] < 0.17
    assert -0.17 < chin[np.argmin(np.abs(ROW - 1.6))] < -0.07
    assert abs(chin[np.argmin(np.abs(ROW - 0.5))]) < 0.04


def test_a_slightly_tilted_head_is_still_found():
    assert measure_profile(side_view(tilt=6)).profile and measure_profile(side_view(tilt=-6)).profile


def test_pictures_without_a_profile_are_refused_with_a_reason():
    plain, ball = np.full((600, 500, 3), WALL, np.uint8), np.full((600, 500, 3), WALL, np.uint8)
    cv2.circle(ball, (250, 300), 150, SKIN, -1)
    noise = np.random.default_rng(1).integers(0, 256, (600, 500, 3), dtype=np.uint8)
    for img in (plain, ball, noise):
        r = measure_profile(img)
        assert r.profile is None and r.reason


def sideways(nose):
    lm = {"right_eye": (100, 100), "left_eye": (140, 100), "nose": (120 + nose * 40, 130), "mouth_right": (105, 160), "mouth_left": (135, 160)}
    return Face(box=(60, 60, 120, 150), landmarks=lm)


def test_a_face_looking_at_the_camera_is_not_a_side_photo():
    assert not_sideways([sideways(0.04)]) and not_sideways([sideways(-0.6)])
    assert not not_sideways([sideways(0.9)]) and not not_sideways([sideways(-0.9)])
    assert not not_sideways([]) and not not_sideways([Face(box=(0, 0, 10, 10))])
    small = Face(box=(0, 0, 10, 10), landmarks=sideways(0).landmarks)  # somebody on a poster behind
    assert not not_sideways([small, sideways(1.0)])


FRONT = Face(box=(180, 250, 240, 330), landmarks={"right_eye": (250, 400), "left_eye": (350, 400), "nose": (300, 455), "mouth_right": (262, 500), "mouth_left": (338, 500)})
RAW = {"nose_right": [270, 465], "nose_left": [330, 465], "nose_base": [300, 478], "lip_top": [300, 502], "lip_bottom": [300, 524], "chin": [300, 580]}


def test_features_are_in_eye_distances_from_the_middle_of_the_eyes():
    f = features_from_model(RAW, FRONT)
    assert f["nose_left"] == pytest.approx([0.3, 0.65]) and f["chin"] == pytest.approx([0, 1.8])
    assert heights(f) == {"base": 0.78, "lip_top": 1.02, "lip_bottom": 1.24, "chin": 1.8}
    assert heights(None) == {}


def test_points_that_cannot_be_a_face_are_not_used():
    assert features_from_model(None, FRONT) is None and features_from_model({"chin": [1, 2]}, FRONT) is None
    for bad in ({"lip_top": [300, 470]}, {"nose_left": [272, 465]}, {"chin": [300, float("nan")]}, {"chin": "x"}):
        assert features_from_model({**RAW, **bad}, FRONT) is None


# ---------- endpoint ----------

def png(img):
    buf = io.BytesIO()
    Image.fromarray(img[:, :, ::-1]).save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture
def avatar(client, upload, detector):
    r = upload(to_bytes(make_image()))
    assert r.status_code == 201, r.text
    detector.faces = []  # a face seen from the side is often not detected
    return r.json()["id"]


@pytest.fixture
def side(client):
    def _side(avatar_id, data, consent="true"):
        return client.post(f"/api/avatars/{avatar_id}/side-photo", files={"file": ("side.png", data, "image/png")}, data={"consent": consent} if consent else {})
    return _side


def test_a_side_photo_gives_a_profile_and_is_not_stored(side, avatar, storage):
    before = {p: p.stat().st_size for p in storage.rglob("*") if p.is_file() and "db" not in p.name}
    r = side(avatar, png(side_view()))
    assert r.status_code == 200 and r.json()["reason"] is None and len(r.json()["profile"]["depth"]) == len(ROWS)
    assert {p: p.stat().st_size for p in storage.rglob("*") if p.is_file() and "db" not in p.name} == before


def test_a_front_photo_as_side_photo_is_refused(side, avatar, detector):
    detector.faces = [sideways(0.0)]
    body = side(avatar, png(side_view())).json()
    assert body["profile"] is None and "towards the camera" in body["reason"]


def test_a_side_photo_needs_consent_an_avatar_and_a_picture(side, avatar):
    good = png(side_view())
    assert side(avatar, good, consent=None).json()["error"]["code"] == "consent_required"
    assert side("0" * 32, good).status_code == 404
    assert side(avatar, b"").status_code == 400
    assert side(avatar, b"not a picture").status_code in (400, 415, 422)
    assert side(avatar, b"x" * (30 * 1024 * 1024)).status_code == 413


def test_irises_are_passed_on_only_when_both_are_near_the_eyes():
    (rx, ry), (lx, ly) = FRONT.landmarks["right_eye"], FRONT.landmarks["left_eye"]
    good = {**RAW, "iris_right": [rx + 2, ry - 3], "iris_left": [lx + 1, ly]}
    f = features_from_model(good, FRONT)
    apart = lx - rx
    assert np.allclose(f["iris_right"], [-0.5 + 2 / apart, -3 / apart], atol=1e-3) and np.allclose(f["iris_left"], [0.5 + 1 / apart, 0], atol=1e-3)
    for bad in ({"iris_left": [lx, ly + apart]}, {"iris_left": [float("nan"), ly]}, {"iris_left": None}):
        f = features_from_model({**good, **bad}, FRONT)
        assert f and "iris_right" not in f and "iris_left" not in f, "the rest of the face is kept"
