"""The photos of a match, step by step (app/dating_photos.py, docs/DATING_PHOTOS.md). The pictures are made here; no real photo."""

import cv2
import numpy as np
import pytest

from app.dating_photos import SIDE, picture
from conftest import make_image, to_bytes
from test_dating_matches import Who, count


@pytest.fixture
def photo(client):
    def upload(offset=0.0):
        r = client.post("/api/avatars", files={"file": ("p.jpg", to_bytes(make_image(offset=offset)), "image/jpeg")}, data={"consent": "true"})
        assert r.status_code == 201, r.text
        return r.json()["id"]
    return upload


@pytest.fixture
def pair(client, photo):
    a = Who(client, avatar_id=photo())
    b = Who(client, display_name="Ravi", gender="man", wants_genders=["woman"], avatar_id=photo())
    a.like(b), b.like(a)
    return a, b


def ask(a, b, step):
    return a.do("PUT", f"photos/{b.id}", json={"step": step})


def seen(a, b):
    return a.do("GET", f"photos/{b.id}")


def decode(r):
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg" and "no-store" in r.headers["cache-control"]
    return cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)


def test_nothing_shows_until_both_ask_and_asking_is_private(pair):
    a, b = pair
    assert seen(a, b).status_code == 403
    assert ask(a, b, 1).json() == {"step": 0, "mine": 1, "steps": 3, "my_photo": True, "their_photo": True}
    assert seen(a, b).status_code == 403 and seen(b, a).status_code == 403
    assert b.people()["matches"][0]["photos"] == {"step": 0, "mine": 0, "steps": 3, "my_photo": True, "their_photo": True}, "he is not told"
    assert ask(b, a, 1).json()["step"] == 1
    assert seen(a, b).status_code == 200 and seen(b, a).status_code == 200


def test_one_step_at_a_time(pair):
    a, b = pair
    assert ask(a, b, 2).status_code == 409 and ask(a, b, 4).status_code == 422 and ask(a, b, -1).status_code == 422
    ask(a, b, 1)
    assert ask(a, b, 2).status_code == 409, "not before he said yes to the first"
    for n in (1, 2, 3):
        ask(a, b, n), ask(b, a, n)
        assert a.people()["matches"][0]["photos"]["step"] == n


def test_the_early_steps_hold_no_detail(pair):
    a, b = pair
    pictures = {}
    for n in (1, 2, 3):
        ask(a, b, n), ask(b, a, n)
        pictures[n] = decode(seen(a, b))
    assert pictures[1].shape == pictures[2].shape == (320, 320, 3) and pictures[3].shape[0] > 320
    detail = {n: cv2.Laplacian(cv2.resize(p, (320, 320)), cv2.CV_64F).var() for n, p in pictures.items()}
    assert detail[1] < 1 and detail[2] < 5 and detail[3] > 100, detail
    for n in (1, 2):  # made small and enlarged again: nothing more in it than SIDE pixels
        p = pictures[n].astype(np.float32)
        again = cv2.resize(cv2.resize(p, (SIDE[n], SIDE[n]), interpolation=cv2.INTER_AREA), (320, 320), interpolation=cv2.INTER_CUBIC)
        assert np.abs(again - p).mean() < 4


def test_going_back_needs_both_again(pair):
    a, b = pair
    for n in (1, 2, 3):
        ask(a, b, n), ask(b, a, n)
    assert ask(a, b, 0).json()["step"] == 0
    assert seen(a, b).status_code == 403 and seen(b, a).status_code == 403
    assert ask(a, b, 1).json()["step"] == 0, "his old yes does not count any more"
    assert ask(b, a, 1).json()["step"] == 1
    ask(a, b, 2)
    assert ask(a, b, 1).json() | {} == {"step": 1, "mine": 1, "steps": 3, "my_photo": True, "their_photo": True}, "a wish not answered yet can be taken back alone"
    assert seen(b, a).status_code == 200


def test_the_preview_is_what_the_other_gets(pair):
    a, b = pair
    first = a.do("GET", f"photos/{b.id}/preview?step=1")
    ask(a, b, 1), ask(b, a, 1)
    assert seen(b, a).content == first.content
    assert a.do("GET", f"photos/{b.id}/preview?step=0").status_code == 422


def test_a_yes_counts_only_for_the_photo_it_was_given_for(client, pair, photo):
    from test_dating import body
    a, b = pair
    ask(a, b, 1), ask(b, a, 1)
    other = photo(offset=5)
    assert client.put(f"/api/dating/profiles/{a.id}", headers=a.head, json=body(avatar_id=other)).status_code == 200
    assert seen(b, a).status_code == 403 and a.people()["matches"][0]["photos"]["mine"] == 0
    ask(a, b, 1)
    assert seen(b, a).status_code == 200
    client.delete(f"/api/avatars/{other}")
    assert seen(b, a).status_code == 403 and b.people()["matches"][0]["photos"]["their_photo"] is False


def test_without_a_photo_there_are_no_steps(client, photo):
    a = Who(client, avatar_id=photo())
    b = Who(client, display_name="Ravi", gender="man", wants_genders=["woman"])
    a.like(b), b.like(a)
    assert ask(a, b, 1).status_code == 409 and ask(b, a, 1).status_code == 409 and ask(b, a, 0).status_code == 200
    assert b.do("GET", f"photos/{a.id}/preview?step=1").status_code == 404


def test_only_for_matches_and_with_the_key(client, pair, storage):
    a, b = pair
    ask(a, b, 1), ask(b, a, 1)
    c = Who(client, display_name="Dev", gender="man", wants_genders=["woman"])
    assert seen(c, a).status_code == 403 and ask(c, a, 1).status_code == 403 and c.do("GET", f"photos/{a.id}/preview?step=3").status_code == 403
    for path in ("", "/preview?step=1"):
        assert client.get(f"/api/dating/profiles/{a.id}/photos/{b.id}{path}").status_code == 401
        assert client.get(f"/api/dating/profiles/{a.id}/photos/{b.id}{path}", headers=b.head).status_code == 403
    b.do("PUT", f"blocks/{a.id}")
    assert seen(a, b).status_code == 403 and count(storage, "dating_photos") == 0


def test_nobody_else_gets_the_avatar_id(client, pair):
    a, b = pair
    own = client.get(f"/api/dating/profiles/{a.id}", headers=a.head).json()
    text = str(b.people()) + client.get(f"/api/dating/profiles/{a.id}").text
    assert own["avatar_id"] and own["avatar_id"] not in text and "avatar_id" not in text


def test_a_path_outside_the_storage_is_not_read(tmp_path):
    cv2.imwrite(str(tmp_path / "x.jpg"), np.zeros((50, 50, 3), np.uint8))
    (tmp_path / "in").mkdir()
    assert picture(tmp_path / "in", {"photo_path": "../x.jpg", "checks": "{}"}, 3) is None
