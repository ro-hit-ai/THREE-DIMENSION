import io
import sqlite3

import pytest
from PIL import Image
from pydantic import ValidationError

from app import db
from app.spec import HAIR_STYLES, RANGES, AvatarSpec
from conftest import good_face, hex_rgb, make_image, paint_squares, to_bytes

SKIN, HAIR = "#c68642", "#8b3a1a"


def close(a, b, tol=8):
    return all(abs(x - y) <= tol for x, y in zip(hex_rgb(a), hex_rgb(b)))


@pytest.fixture
def avatar(upload):
    r = upload(to_bytes(paint_squares(make_image(), SKIN, HAIR)))
    assert r.status_code == 201, r.text
    return r.json()["id"]


# ---------- model ----------

def test_defaults_are_valid_and_inside_ranges():
    s = AvatarSpec()
    for name, (lo, hi) in RANGES.items():
        assert lo <= getattr(s, name) <= hi
    assert s.hair_style in HAIR_STYLES


@pytest.mark.parametrize("bad", [
    {"skin_tone": "red"}, {"skin_tone": "#12345"}, {"hair_color": "#gggggg"},
    {"face_ratio": 5}, {"eye_spacing": 0.1}, {"mouth_width": 1}, {"build": 0.1}, {"height": 3},
    {"hair_style": "beehive"}, {"unknown_field": 1},
])
def test_invalid_values_are_rejected(bad):
    with pytest.raises(ValidationError):
        AvatarSpec(**bad)


def test_colours_are_normalised_to_lowercase():
    assert AvatarSpec(skin_tone="#AABBCC").skin_tone == "#aabbcc"


# ---------- API ----------

def test_build_spec_from_photo_then_get(client, avatar):
    r = client.post(f"/api/avatars/{avatar}/spec")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["avatar_id"] == avatar and body["source"] == "photo"
    assert close(body["spec"]["skin_tone"], SKIN), body["spec"]["skin_tone"]
    assert close(body["spec"]["hair_color"], HAIR), body["spec"]["hair_color"]
    assert body["spec"]["face_ratio"] == pytest.approx(0.78, abs=0.002)
    assert body["spec"]["eye_spacing"] == pytest.approx(0.405, abs=0.002)
    assert body["spec"]["mouth_width"] == pytest.approx(0.324, abs=0.002)
    assert body["measurements"]["landmark_ratio"] > 0 and body["measurements"]["box_ratio"] == pytest.approx(0.8, abs=0.001)
    assert body["spec"]["hair_style"] == "photo" and body["measurements"]["hair"]["kind"] == "hair"
    again = client.get(f"/api/avatars/{avatar}/spec")
    assert again.status_code == 200 and again.json() == body


def test_spec_is_stored_in_the_database(client, avatar, settings):
    client.post(f"/api/avatars/{avatar}/spec")
    with db.connect(settings.storage_dir) as con:
        raw = con.execute("SELECT spec FROM avatars WHERE id = ?", (avatar,)).fetchone()["spec"]
    assert '"skin_tone"' in raw


def test_get_before_build_is_404_no_spec(client, avatar):
    r = client.get(f"/api/avatars/{avatar}/spec")
    assert r.status_code == 404 and r.json()["error"]["code"] == "no_spec"


def test_unknown_or_bad_ids(client):
    for method in ("get", "post"):
        assert getattr(client, method)("/api/avatars/" + "0" * 32 + "/spec").status_code == 404
        assert getattr(client, method)("/api/avatars/..%2f/spec").status_code == 404
    assert client.put("/api/avatars/" + "0" * 32 + "/spec", json=AvatarSpec().model_dump()).status_code == 404


def test_put_edits_and_get_returns_them(client, avatar):
    client.post(f"/api/avatars/{avatar}/spec")
    edit = AvatarSpec(skin_tone="#112233", hair_style="bun", build=1.1, shirt_color="#AA0000").model_dump()
    r = client.put(f"/api/avatars/{avatar}/spec", json=edit)
    assert r.status_code == 200
    assert r.json()["source"] == "edited" and r.json()["spec"]["shirt_color"] == "#aa0000"
    got = client.get(f"/api/avatars/{avatar}/spec").json()
    assert got["spec"]["hair_style"] == "bun" and got["spec"]["build"] == 1.1 and got["source"] == "edited"


def test_put_validates(client, avatar):
    ok = AvatarSpec().model_dump()
    for patch in ({"skin_tone": "blue"}, {"face_ratio": 9}, {"hair_style": "beehive"}, {"extra": 1}):
        r = client.put(f"/api/avatars/{avatar}/spec", json={**ok, **patch})
        assert r.status_code == 422 and r.json()["error"]["code"] == "invalid_request", patch
    assert client.get(f"/api/avatars/{avatar}/spec").status_code == 404  # nothing was saved


def test_rebuild_overwrites_edits(client, avatar):
    client.put(f"/api/avatars/{avatar}/spec", json={**AvatarSpec().model_dump(), "skin_tone": "#000000"})
    r = client.post(f"/api/avatars/{avatar}/spec").json()
    assert r["source"] == "photo" and r["spec"]["skin_tone"] != "#000000"


def test_detector_without_landmarks_cannot_build_spec(client, detector, upload):
    from app.faces import Face
    detector.faces = [Face(box=(200, 150, 240, 300))]
    aid = upload(to_bytes(make_image())).json()["id"]
    r = client.post(f"/api/avatars/{aid}/spec")
    assert r.status_code == 422 and r.json()["error"]["code"] == "analysis_failed"


def test_delete_avatar_removes_its_spec(client, avatar):
    client.post(f"/api/avatars/{avatar}/spec")
    assert client.delete(f"/api/avatars/{avatar}").status_code == 204
    assert client.get(f"/api/avatars/{avatar}/spec").status_code == 404


def test_old_m1_database_gets_the_spec_column(tmp_path):
    tmp_path.mkdir(exist_ok=True)
    con = sqlite3.connect(tmp_path / "avatars.db")
    con.execute("CREATE TABLE avatars (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, status TEXT NOT NULL, "
                "photo_path TEXT NOT NULL, checks TEXT NOT NULL)")
    con.commit(); con.close()
    with db.connect(tmp_path) as c:
        assert "spec" in {r[1] for r in c.execute("PRAGMA table_info(avatars)")}


def test_stubble_and_swept_hair_are_valid_choices():
    s = AvatarSpec(hair_style="swept", facial_hair="stubble")
    assert s.hair_style == "swept" and s.facial_hair == "stubble"


def test_cropped_hair_is_a_valid_choice():
    assert AvatarSpec(hair_style="cropped").hair_style == "cropped"


def test_the_body_is_a_man_unless_a_woman_is_chosen():
    assert AvatarSpec().figure == "male"
    s = AvatarSpec(figure="female", hair_style="longwavy")
    assert s.figure == "female" and s.hair_style == "longwavy"
    with pytest.raises(ValidationError):
        AvatarSpec(figure="robot")
