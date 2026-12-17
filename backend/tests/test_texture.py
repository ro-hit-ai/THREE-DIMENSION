import io
import math

import cv2
import numpy as np
import pytest
from PIL import Image

from app.faces import Face
from app.texture import (ELLIPSE, EYE_FRAC, FEATHER, SIDE_FACTOR, TextureError, apply_affine, build_face_texture, crop_square,
                         eye_roll_degrees, feather_alpha, leveling_matrix)
from conftest import good_face, make_image, paint_squares, to_bytes


def arr(**kw):
    """make_image() as a BGR numpy array."""
    return np.asarray(make_image(**kw))[:, :, ::-1].copy()


def face_with(re, le, nose=None, mr=None, ml=None, box=(0, 0, 10, 10)):
    nose = nose or ((re[0] + le[0]) / 2, (re[1] + le[1]) / 2 + 60)
    mr = mr or (re[0] + 10, re[1] + 120)
    ml = ml or (le[0] - 10, le[1] + 120)
    return Face(box=box, landmarks={"right_eye": re, "left_eye": le, "nose": nose, "mouth_right": mr, "mouth_left": ml})


# ---------- eye-level rotation math ----------

@pytest.mark.parametrize("re,le", [((250, 300), (390, 340)), ((250, 340), (390, 300)), ((250, 300), (390, 300)), ((300, 300), (330, 420))])
def test_leveling_matrix_makes_eyes_level_and_keeps_midpoint_and_distance(re, le):
    m, angle = leveling_matrix(re, le)
    a, b = apply_affine(m, re), apply_affine(m, le)
    assert abs(a[1] - b[1]) < 1e-6
    assert b[0] > a[0] or abs(angle) > 90  # the person's left eye stays on the right of the picture
    assert math.dist(a, b) == pytest.approx(math.dist(re, le))
    mid, mid2 = ((re[0] + le[0]) / 2, (re[1] + le[1]) / 2), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    assert mid2 == pytest.approx(mid, abs=1e-6)


def test_roll_angle_sign_and_value():
    assert eye_roll_degrees((0, 0), (100, 0)) == 0
    assert eye_roll_degrees((0, 0), (100, 100)) == pytest.approx(45)  # left eye lower on screen: clockwise tilt
    assert eye_roll_degrees((0, 100), (100, 0)) == pytest.approx(-45)


def test_pixels_really_move_to_the_transformed_landmarks():
    """Tilted synthetic image: two white dots at the eyes. After the texture is built they must sit level at the
    returned landmark fractions."""
    re, le = (250.0, 300.0), (390.0, 340.0)  # tilted 15.9 degrees
    img = np.full((640, 640, 3), 90, np.uint8)
    img += np.random.default_rng(0).integers(0, 20, img.shape, dtype=np.uint8)
    for p in (re, le):
        cv2.circle(img, (int(p[0]), int(p[1])), 7, (255, 255, 255), -1)
    tex = build_face_texture(img, face_with(re, le))
    gray = cv2.cvtColor(tex.rgba[:, :, :3], cv2.COLOR_BGR2GRAY)
    ys, xs = np.where(gray > 230)
    left_blob = xs < 256
    for sel, key in ((left_blob, "right_eye"), (~left_blob, "left_eye")):
        cx, cy = xs[sel].mean() / 512, ys[sel].mean() / 512
        fx, fy = tex.landmarks[key]
        assert abs(cx - fx) < 0.01 and abs(cy - fy) < 0.01, (key, (cx, cy), (fx, fy))
    assert tex.landmarks["right_eye"][1] == pytest.approx(tex.landmarks["left_eye"][1], abs=1e-6)
    assert tex.rotation_deg == pytest.approx(15.9, abs=0.1)


def test_landmark_fractions_for_a_level_centred_face():
    re, le = (290.0, 260.0), (390.0, 260.0)
    tex = build_face_texture(arr(), face_with(re, le))
    side = round(SIDE_FACTOR * 100)
    assert tex.crop_side_px == side
    assert tex.landmarks["right_eye"] == pytest.approx((0.5 - 50 / side, EYE_FRAC), abs=0.002)
    assert tex.landmarks["left_eye"] == pytest.approx((0.5 + 50 / side, EYE_FRAC), abs=0.002)
    assert tex.landmarks["mouth"][1] > tex.landmarks["nose"][1] > tex.landmarks["left_eye"][1]
    assert all(0 < x < 1 and 0 < y < 1 for x, y in tex.landmarks.values())


# ---------- crop bounds ----------

@pytest.mark.parametrize("mid", [(10, 10), (630, 630), (320, 5), (5, 320), (320, 320)])
def test_crop_is_clamped_inside_the_image(mid):
    left, top, side, _ = crop_square(mid, 100, 640, 640)
    assert 0 <= left and left + side <= 640
    assert 0 <= top and top + side <= 640


def test_crop_shrinks_when_the_image_is_smaller_than_the_crop_and_says_so():
    left, top, side, notes = crop_square((200, 200), 150, 400, 500)
    assert side == 400 and left == 0 and 0 <= top <= 100
    assert any("tight" in n for n in notes)


def test_face_near_the_edge_still_gives_valid_texture_and_a_note():
    tex = build_face_texture(arr(), face_with((60, 80), (160, 80)))
    assert tex.rgba.shape == (512, 512, 4)
    assert all(0 <= x <= 1 and 0 <= y <= 1 for x, y in tex.landmarks.values())
    assert any("edge" in n for n in tex.notes)


# ---------- alpha feathering ----------

def test_feather_is_opaque_over_the_face_transparent_at_the_edge_and_smooth():
    n = 512
    a = feather_alpha(n)
    cx, cy, rx, ry = ELLIPSE
    row_y, col_x = int(cy * n), int(cx * n)
    assert a[row_y, col_x] == 1.0
    assert a[0, :].max() < 0.01 and a[:, 0].max() < 0.01 and a[-1, :].max() < 0.01 and a[:, -1].max() < 0.01
    assert a[0, 0] == a[0, -1] == a[-1, 0] == a[-1, -1] == 0  # corners
    row = a[row_y, col_x:]  # centre -> right
    assert np.all(np.diff(row) <= 1e-6), "alpha only falls going outwards"
    assert np.abs(np.diff(row)).max() < 0.03, "no hard step"
    x_full = col_x + int(FEATHER[0] * rx * n)
    x_zero = col_x + int(FEATHER[1] * rx * n)
    assert row[x_full - col_x - 2] == 1.0 and row[x_zero - col_x + 2] == 0
    assert 0 < row[(x_full + x_zero) // 2 - col_x] < 1
    # the ellipse is taller than wide: at the same distance from the centre, sideways is more faded than vertical
    off = int(0.3 * n)
    assert a[row_y, col_x + off] < a[row_y + off, col_x]


def test_eyes_and_mouth_of_a_normal_face_are_fully_opaque():
    tex = build_face_texture(arr(), good_face())
    a = tex.rgba[:, :, 3]
    for key in ("right_eye", "left_eye", "nose", "mouth"):
        fx, fy = tex.landmarks[key]
        assert a[int(fy * 512), int(fx * 512)] == 255, key


def test_texture_alpha_channel_is_feathered_and_photo_colours_survive():
    img = arr()
    img[:] = (60, 120, 200)  # flat BGR colour so the expected colour is exact
    tex = build_face_texture(img, good_face())
    alpha = tex.rgba[:, :, 3]
    assert alpha[250, 256] == 255 and alpha[0, 0] == 0 and alpha[0, 256] == 0
    assert np.abs(np.diff(alpha[250, 256:].astype(int))).max() <= 12
    assert tuple(tex.rgba[250, 256, :3]) == (60, 120, 200)


def test_rotation_gaps_are_transparent_not_black_fringes():
    img = np.full((300, 300, 3), (200, 150, 100), np.uint8)
    tex = build_face_texture(img, face_with((60, 90), (200, 190)))  # strongly tilted and near the photo corner
    a = tex.rgba[:, :, 3]
    assert (a == 0).any()
    visible = tex.rgba[a > 30][:, :3]
    assert np.abs(visible.astype(int) - np.array([200, 150, 100])).max() <= 3  # replicated colour, no black bleed


def test_gaps_inside_the_face_area_are_reported():
    img = np.full((300, 300, 3), (200, 150, 100), np.uint8)
    tex = build_face_texture(img, face_with((80, 30), (150, 100)))  # 45 degree tilt, face at the photo's top edge
    assert any("outside the photo" in n for n in tex.notes), tex.notes


def test_no_landmarks_raises():
    with pytest.raises(TextureError):
        build_face_texture(arr(), Face(box=(0, 0, 10, 10)))


# ---------- API ----------

@pytest.fixture
def avatar(upload):
    r = upload(to_bytes(paint_squares(make_image(), "#c68642", "#8b3a1a")))
    assert r.status_code == 201
    return r.json()["id"]


def test_texture_endpoints_build_serve_and_delete(client, avatar, storage):
    assert client.get(f"/api/avatars/{avatar}/face-texture").status_code == 404  # not built yet
    assert client.get(f"/api/avatars/{avatar}/face-texture/info").status_code == 404
    r = client.post(f"/api/avatars/{avatar}/face-texture")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["size"] == 512 and body["url"] == f"/api/avatars/{avatar}/face-texture"
    assert set(body["landmarks"]) == {"right_eye", "left_eye", "nose", "mouth_right", "mouth_left", "mouth"}
    assert client.get(f"/api/avatars/{avatar}/face-texture/info").json() == body

    png = client.get(f"/api/avatars/{avatar}/face-texture")
    assert png.status_code == 200 and png.headers["content-type"] == "image/png"
    assert "no-store" in png.headers["cache-control"]
    img = Image.open(io.BytesIO(png.content))
    assert img.size == (512, 512) and img.mode == "RGBA"
    assert img.getchannel("A").getpixel((256, 256)) == 255 and img.getchannel("A").getpixel((0, 0)) == 0

    path = storage / "avatars" / avatar / "face_texture.png"
    assert path.is_file()
    assert client.delete(f"/api/avatars/{avatar}").status_code == 204
    assert not path.exists() and not path.parent.exists()
    assert client.get(f"/api/avatars/{avatar}/face-texture").status_code == 404
    assert client.get(f"/api/avatars/{avatar}/face-texture/info").status_code == 404


def test_rebuild_replaces_the_file(client, avatar, storage):
    client.post(f"/api/avatars/{avatar}/face-texture")
    assert client.post(f"/api/avatars/{avatar}/face-texture").status_code == 200
    assert sorted(p.name for p in (storage / "avatars" / avatar).iterdir()) == ["face_texture.png", "photo.jpg"]


def test_texture_errors(client, detector, upload):
    zero = "0" * 32
    assert client.post(f"/api/avatars/{zero}/face-texture").status_code == 404
    assert client.get(f"/api/avatars/{zero}/face-texture").status_code == 404
    assert client.post("/api/avatars/..%2f/face-texture").status_code == 404
    detector.faces = [Face(box=(200, 150, 240, 300))]  # detector without landmarks
    aid = upload(to_bytes(make_image())).json()["id"]
    r = client.post(f"/api/avatars/{aid}/face-texture")
    assert r.status_code == 422 and r.json()["error"]["code"] == "texture_failed"
    assert client.get(f"/api/avatars/{aid}/face-texture").status_code == 404


def test_old_database_gets_the_texture_column(tmp_path):
    import sqlite3
    from app import db
    con = sqlite3.connect(tmp_path / "avatars.db")
    con.execute("CREATE TABLE avatars (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, status TEXT NOT NULL, "
                "photo_path TEXT NOT NULL, checks TEXT NOT NULL, spec TEXT)")
    con.commit(); con.close()
    with db.connect(tmp_path) as c:
        assert "texture" in {r[1] for r in c.execute("PRAGMA table_info(avatars)")}


# ---------- skin colours and the forehead ----------

def test_texture_reports_the_plain_skin_colour_and_ignores_eyes_brows_and_mouth():
    from app.texture import skin_colours
    size = 512
    colour = np.full((size, size, 3), (110, 150, 200), np.uint8)  # BGR for #c8966e
    tex_probe = build_face_texture(np.full((640, 640, 3), (110, 150, 200), np.uint8), good_face())
    fx = lambda k: (tex_probe.landmarks[k][0] * size, tex_probe.landmarks[k][1] * size)
    for k in ("right_eye", "left_eye", "mouth"):  # dark features
        x, y = map(int, fx(k))
        colour[y - 20:y + 20, x - 40:x + 40] = (20, 20, 20)
    median, cheek_mean = skin_colours(colour, feather_alpha(size), tex_probe.landmarks)
    assert median == "#c8966e", median
    assert cheek_mean != "#000000"
    assert tex_probe.skin_median == "#c8966e" and tex_probe.info()["skin_median"] == "#c8966e"


def test_the_top_of_the_patch_is_transparent_so_photo_hair_stays_out():
    tex = build_face_texture(arr(), good_face())
    a = tex.rgba[:, :, 3]
    eye_y = int(tex.landmarks["right_eye"][1] * 512)
    e = (tex.landmarks["left_eye"][0] - tex.landmarks["right_eye"][0]) * 512
    assert a[max(0, int(eye_y - 1.1 * e)), 256] < 40, "well above the brows nothing of the photo shows"
    assert a[int(eye_y - 0.3 * e), 256] == 255, "the brow area is fully opaque"
    assert 0 < a[int(eye_y - 0.62 * e), 256] < 255, "and fades in between"


def test_texture_size_is_larger_only_for_a_large_sharp_crop():
    from app.texture import texture_size
    assert texture_size(400) == 512 and texture_size(899) == 512
    assert texture_size(900) == 1024 and texture_size(1500) == 1024
    assert texture_size(1500, max_size=512) == 512  # the setting turns it off
