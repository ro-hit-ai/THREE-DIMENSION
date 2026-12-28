"""A friend's photo becomes an avatar and is not kept (app/friends_photo.py)."""
import base64
import io
import logging
import threading

import numpy as np
import pytest
from PIL import Image

from app import friends_photo as fp
from app.avatars import get_detector, get_oval_provider
from app.ovals import FakeOvalProvider
from tests.conftest import make_image, to_bytes
from tests.test_friends import come, door, invite  # noqa: F401  (door is a fixture)

OK = {"X-Consent": "true", "Content-Type": "image/jpeg"}


@pytest.fixture
def friend(door, settings, detector):  # noqa: F811
    door.app.dependency_overrides |= {get_detector: lambda: detector, get_oval_provider: lambda: FakeOvalProvider()}
    assert come(door, invite(settings)).status_code == 204
    return door


def send(door, data=None, **headers):  # noqa: F811
    return door.post(fp.PATH, content=to_bytes(make_image()) if data is None else data, headers={**OK, **headers})


def everything(folder):
    return {p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.is_file()}


def test_a_photo_comes_back_as_an_avatar_and_leaves_nothing(friend, settings, caplog, client, upload):
    before = everything(settings.storage_dir)
    with caplog.at_level(logging.DEBUG):
        r = send(friend)
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    b = r.json()
    assert {"image", "faces", "checks", "spec", "notes", "measurements", "face"} == set(b) and "id" not in b
    pic = Image.open(io.BytesIO(base64.b64decode(b["face"]["picture"].split(",", 1)[1])))
    assert pic.format == "WEBP" and pic.mode == "RGBA" and pic.size == (b["face"]["size"],) * 2
    alpha = np.asarray(pic)[..., 3]
    assert alpha[0, 0] == 0 and alpha[pic.height // 2, pic.width // 2] == 255
    assert everything(settings.storage_dir) == before and not (settings.storage_dir / "avatars").exists(), "no file"
    assert "face_ratio" not in caplog.text, "what was measured on a friend is not written down"
    # the same photo, stored at home, is measured the same
    home = upload(to_bytes(make_image())).json()["id"]
    client.app.dependency_overrides[get_oval_provider] = lambda: FakeOvalProvider()
    there = client.post(f"/api/avatars/{home}/spec").json()["spec"]
    colours = {k for k, v in there.items() if isinstance(v, str) and v.startswith("#")}  # at home they are read from the stored JPEG: a step or two apart
    assert {k: v for k, v in there.items() if k not in colours} == {k: v for k, v in b["spec"].items() if k not in colours}


def test_only_an_invited_friend_who_agreed(door, friend):  # noqa: F811
    assert send(friend, **{"X-Consent": "no"}).json()["error"]["code"] == "consent_required"
    assert friend.post(fp.PATH, content=b"x").json()["error"]["code"] == "consent_required"
    assert friend.get(fp.PATH).status_code in (404, 405)
    friend.cookies.clear()
    assert send(friend).status_code == 401


def test_what_is_refused(friend, detector, monkeypatch):
    assert send(friend, b"").status_code == 400
    assert send(friend, b"not a picture").json()["error"]["code"] == "not_an_image"
    assert send(friend, b"x" * (fp.MAX_PHOTO + 1)).status_code == 413
    assert friend.post("/api/speech", content=b"x" * (70 * 1024)).status_code == 413, "only a photo may be this large"
    monkeypatch.setattr(fp, "MAX_PIXELS", 640 * 639)
    assert send(friend).json()["error"]["code"] == "too_many_pixels"
    monkeypatch.setattr(fp, "MAX_PIXELS", 12_000_000)
    detector.faces = []
    r = send(friend)
    assert r.status_code == 422 and r.json()["error"]["code"] == "checks_failed" and r.json()["checks"]


def test_so_many_an_hour():
    t = fp.Turns()
    assert [t.take(1, 0.0) for _ in range(fp.EACH + 1)] == [True] * fp.EACH + [False]
    assert t.take(2, 1.0) and t.take(1, fp.HOUR + 2)
    t = fp.Turns()
    assert sum(t.take(i, 0.0) for i in range(fp.ALL + 5)) == fp.ALL


def test_one_at_a_time(friend, monkeypatch):
    monkeypatch.setattr(fp, "WAIT", 0.05)
    inside, go, got = threading.Event(), threading.Event(), []

    def slow(*_):
        inside.set()
        go.wait(5)
        return fp.JSONResponse({})

    monkeypatch.setattr(fp, "_make", slow)
    first = threading.Thread(target=lambda: got.append(send(friend).status_code))
    first.start()
    assert inside.wait(5)
    assert send(friend).json()["error"]["code"] == "busy"
    go.set()
    first.join(5)
    assert got == [200]
