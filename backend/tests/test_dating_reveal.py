"""The face reveal, only when both are ready (app/dating_reveal.py, docs/DATING_REVEAL.md). The pictures are made here; no real photo."""

import pytest

from app import dating_reveal, db
from test_dating_matches import Who, count
from test_dating_photos import ask, decode, pair, photo, seen  # noqa: F401  (fixtures)

NONE, MINE = ({"mine": m, "both": False, "my_photo": True} for m in (False, True))


def both(how):
    return {"mine": True, "both": True, "my_photo": True, "theirs_how": how}


@pytest.fixture
def clock(monkeypatch):
    t = [1000.0]
    monkeypatch.setattr(dating_reveal.time, "time", lambda: t[0])
    return t


def put(a, b, word, how=None):
    return a.do("PUT", f"reveal/{b.id}", json={"say": word} | ({"how": how} if how else {}))


def say(a, b, word, how=None):
    r = put(a, b, word, how)
    assert r.status_code == 200, r.text
    return r.json()


def look(a, b):
    return a.do("GET", f"reveal/{b.id}").json()


def face(a, b):
    return a.do("GET", f"reveal/{b.id}/photo")


def test_nobody_is_told_that_the_other_alone_is_ready(pair, clock):  # noqa: F811
    a, b = pair
    before = [look(b, a), face(b, a).json(), face(b, a).status_code]
    assert say(a, b, "yes", "photo") == MINE
    assert [look(b, a), face(b, a).json(), face(b, a).status_code] == before and before[0] == NONE and before[2] == 403
    assert say(b, a, "keep") == NONE == say(b, a, "no"), "keep is no yes"
    assert look(a, b) == MINE and face(a, b).status_code == 403


def test_both_ready_each_in_their_own_way(pair, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo")
    assert say(b, a, "yes", "camera") == both("photo") and look(a, b) == both("camera")
    assert decode(face(b, a)).shape[0] > 100
    assert face(a, b).status_code == 403, "b shows the camera, so the photo stays where it is"


def test_back_ends_it_for_both_and_an_unknown_yes_stays_private(pair, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo"), say(b, a, "yes", "photo")
    assert say(a, b, "no") == NONE == say(b, a, "keep") and face(a, b).status_code == face(b, a).status_code == 403
    say(a, b, "yes", "photo"), say(b, a, "no")
    assert look(a, b) == MINE


def test_a_yes_runs_out_when_the_page_is_gone(pair, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo"), say(b, a, "yes", "camera")
    clock[0] += dating_reveal.LEASE - 1
    assert say(b, a, "keep") == both("photo")
    clock[0] += 2  # a did not renew
    assert face(b, a).status_code == 403 and say(b, a, "keep") == MINE and say(a, b, "keep") == NONE


def test_without_a_photo_the_camera_can_still_be_chosen(client, photo, clock):  # noqa: F811
    a, b = Who(client), Who(client, display_name="Ravi", gender="man", wants_genders=["woman"], avatar_id=photo())
    a.like(b), b.like(a)
    r = put(a, b, "yes", "photo")
    assert r.status_code == 409 and r.json()["error"]["code"] == "no_photo"
    assert a.do("GET", f"reveal/{b.id}/preview").status_code == 404 and decode(b.do("GET", f"reveal/{a.id}/preview")).size
    assert say(a, b, "yes", "camera") == MINE | {"my_photo": False}
    assert say(b, a, "yes", "photo") == both("camera")
    assert put(a, b, "yes").status_code == 422 and put(a, b, "yes", "both").status_code == 422


def test_a_yes_counts_only_for_the_photo_it_was_given_for(storage, pair, photo, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo"), say(b, a, "yes", "photo")
    with db.connect(storage) as con:  # a links another photo
        con.execute("UPDATE users SET avatar_id = ? WHERE id = ?", (photo(offset=0.05), a.id))
    assert look(a, b) == NONE and look(b, a) == MINE and face(a, b).status_code == face(b, a).status_code == 403


def test_the_photo_steps_and_the_video_stay_as_they_are(pair, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo"), say(b, a, "yes", "photo")
    assert seen(a, b).status_code == 403 and a.people()["matches"][0]["photos"]["step"] == 0
    assert a.do("PUT", f"video/{b.id}", json={"say": "yes"}).status_code == 409


def test_only_the_two_and_gone_with_a_block(client, storage, pair, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo"), say(b, a, "yes", "photo")
    c = Who(client, display_name="Mina")
    for path in ("", "/photo", "/preview"):
        assert c.do("GET", f"reveal/{b.id}{path}").status_code == 403
        assert client.get(f"/api/dating/profiles/{a.id}/reveal/{b.id}{path}").status_code in (401, 403, 404), "no key"
        assert client.get(f"/api/dating/profiles/{a.id}/reveal/{b.id}{path}", headers={"X-Profile-Key": "x" * 43}).status_code in (401, 403, 404)
    a.do("PUT", f"blocks/{b.id}")
    assert put(b, a, "keep").status_code == 403 == face(b, a).status_code and count(storage, "dating_reveal") == 0


def test_gone_with_the_profile(client, storage, pair, clock):  # noqa: F811
    a, b = pair
    say(a, b, "yes", "photo"), say(b, a, "yes", "photo")
    client.delete(f"/api/dating/profiles/{a.id}", headers=a.head)
    assert count(storage, "dating_reveal") == 0
