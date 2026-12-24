"""Video on a date, only while both want it (app/dating_video.py, docs/DATING_VIDEO.md)."""

import pytest

from app import dating_video
from test_dating_matches import Who, count
from test_dating_photos import ask, pair, photo  # noqa: F401  (fixtures)

OFF, WAITING, ON = ({"ready": True, "mine": m, "both": b} for m, b in ((False, False), (True, False), (True, True)))


@pytest.fixture
def clock(monkeypatch):
    t = [1000.0]
    monkeypatch.setattr(dating_video.time, "time", lambda: t[0])
    return t


@pytest.fixture
def known(pair):  # noqa: F811
    a, b = pair
    for step in (1, 2, 3):
        assert ask(a, b, step).status_code == ask(b, a, step).status_code == 200
    return a, b


def say(a, b, word):
    r = a.do("PUT", f"video/{b.id}", json={"say": word})
    assert r.status_code == 200, r.text
    return r.json()


def look(a, b):
    return a.do("GET", f"video/{b.id}").json()


def test_video_comes_only_after_the_photo(pair):  # noqa: F811
    a, b = pair
    for step in (1, 2):
        ask(a, b, step), ask(b, a, step)
    ask(a, b, 3)  # one yes alone is not the step
    assert look(a, b) == {"ready": False, "mine": False, "both": False}
    r = a.do("PUT", f"video/{b.id}", json={"say": "yes"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "photo_first"


def test_a_yes_is_private_until_both_said_it(known, clock):
    a, b = known
    assert say(a, b, "yes") == WAITING
    assert look(b, a) == say(b, a, "keep") == OFF  # nothing tells b, and keep is no yes
    assert say(b, a, "yes") == ON and look(a, b) == ON


def test_off_ends_it_for_both_and_both_must_say_yes_again(known, clock):
    a, b = known
    say(a, b, "yes"), say(b, a, "yes")
    assert say(a, b, "no") == OFF and say(b, a, "keep") == OFF
    assert say(a, b, "yes") == WAITING


def test_taking_back_a_lone_yes_tells_nobody_anything(known, clock):
    a, b = known
    say(a, b, "yes")
    say(b, a, "no")  # b never said yes
    assert look(a, b) == WAITING and say(a, b, "no") == OFF


def test_a_yes_runs_out_when_the_page_is_gone(known, clock):
    a, b = known
    say(a, b, "yes"), say(b, a, "yes")
    clock[0] += dating_video.LEASE - 1
    assert say(b, a, "keep") == ON
    clock[0] += 2  # a did not renew
    assert say(b, a, "keep") == WAITING and say(a, b, "keep") == OFF


def test_hiding_the_photos_ends_the_video_and_old_yeses_do_not_come_back(known, clock):
    a, b = known
    say(a, b, "yes"), say(b, a, "yes")
    ask(b, a, 0)
    assert look(a, b)["both"] is False and say(a, b, "keep")["ready"] is False and say(b, a, "keep")["ready"] is False
    for step in (1, 2, 3):
        ask(a, b, step), ask(b, a, step)
    assert look(a, b) == OFF == look(b, a)


def test_only_the_two_and_gone_with_the_match(client, storage, known, clock):
    a, b = known
    say(a, b, "yes"), say(b, a, "yes")
    c = Who(client, display_name="Mina")
    assert c.do("GET", f"video/{b.id}").status_code == 403
    assert client.get(f"/api/dating/profiles/{a.id}/video/{b.id}").status_code in (401, 403, 404)
    a.do("PUT", f"blocks/{b.id}")
    assert b.do("GET", f"video/{a.id}").status_code == 403 and count(storage, "dating_video") == 0
