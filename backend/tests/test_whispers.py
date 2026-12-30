"""The words on the street of the Whisper City (app/whispers.py)."""
import pytest

from app import db, whispers
from app.lobby import tag_of
from tests.test_friends import door, inside  # noqa: F401

A, B, C = "a" * 32, "b" * 32, "c" * 32


@pytest.fixture
def street(client):
    class Street:
        def leave(self, key, text, status=201, **more):
            r = client.post("/api/whispers", json={"key": key, "name": f"N{key[0]}", "text": text, "spot": 5, **more})
            assert r.status_code == status, r.text
            return r.json()

        def look(self, key, blocked=()):
            r = client.post("/api/whispers/look", json={"key": key, "blocked": list(blocked)})
            assert r.status_code == 200, r.text
            return r.json()["whispers"]

        def do(self, key, i, what):
            return client.post(f"/api/whispers/{i}/{what}", json={"key": key})

    return Street()


def test_a_word_left_is_found_and_answered_and_nobody_learns_whose_browser_it_was(street, settings):
    w = street.leave(A, "  moon \u202e light\n", spot=500, name="  Meera\x07 ")
    assert (w["text"], w["name"], w["spot"], w["mine"], w["answers"]) == ("moon light", "Meera", whispers.LONG, True, [])
    a = street.leave(B, "always", to=w["id"], spot=1)
    assert a["spot"] == w["spot"]
    [seen] = street.look(B)
    assert seen["mine"] is False and [(x["text"], x["mine"]) for x in seen["answers"]] == [("always", True)] and "tag" not in seen
    street.leave(A, "again", 404, to=a["id"])  # an answer is not answered
    street.leave(A, "again", 404, to=999)
    with db.connect(settings.storage_dir) as con:
        kept = " ".join(str(v) for r in con.execute("SELECT * FROM whispers") for v in tuple(r))
    assert A not in kept and tag_of(A) in kept


@pytest.mark.parametrize("text", ["", "  \u200b ", "...", "one two three four five six seven", "x" * 41, "call 98765 43210", "me@home.org", "www.example.com"])
def test_what_is_no_whisper_is_not_taken(street, text):
    street.leave(A, text, 422)
    assert street.look(A) == []


@pytest.mark.parametrize("text", ["చందమామ", "चाँद", "月", "🌙", "don't", "7"])
def test_every_script_and_an_emoji_can_be_whispered(street, text):
    assert street.leave(A, text)["text"] == text


def test_a_bad_key_or_spot_is_refused(street, client):
    street.leave("short", "moon", 422)
    assert client.post("/api/whispers/look", json={"key": "../../etc"}).status_code == 422
    assert client.post("/api/whispers", content='{"key": "%s", "text": "moon", "spot": NaN}' % A, headers={"Content-Type": "application/json"}).status_code == 422
    for what in ("take-back", "report", "block"):
        assert street.do("short", 1, what).status_code == 404


def test_only_ones_own_can_be_taken_back_and_its_answers_go_with_it(street):
    w = street.leave(A, "moon")
    street.leave(B, "star", to=w["id"])
    assert street.do(B, w["id"], "take-back").status_code == 404 and len(street.look(A)) == 1
    assert street.do(A, w["id"], "take-back").status_code == 204 and street.look(B) == []
    assert street.do(A, w["id"], "take-back").status_code == 404


def test_a_reported_word_is_gone_for_that_person_and_for_all_when_two_did(street):
    w = street.leave(A, "moon")
    assert street.do(A, w["id"], "report").status_code == 404  # one's own is taken back instead
    assert street.do(B, w["id"], "report").status_code == 204
    assert street.look(B) == [] and len(street.look(C)) == 1 and len(street.look(A)) == 1
    street.leave(B, "hello", 404, to=w["id"])
    assert street.do(B, w["id"], "report").status_code == 404 and len(street.look(C)) == 1  # one person counts once
    assert street.do(C, w["id"], "report").status_code == 204 and street.look(A) == []


def test_two_of_whom_one_blocked_the_other_see_nothing_of_each_other(street):
    mine, theirs = street.leave(A, "moon"), street.leave(B, "star")
    street.leave(B, "sun", to=mine["id"])
    r = street.do(A, theirs["id"], "block")
    assert r.json() == {"tag": tag_of(B), "name": "Nb"}
    for key, blocked, word in ((A, [tag_of(B)], "moon"), (B, [], "star")):
        [w] = street.look(key, blocked)
        assert w["text"] == word and w["answers"] == []
    street.leave(B, "hello", 404, to=mine["id"])
    assert len(street.look(C)) == 2
    assert len(street.look(A)) == 2  # the browser's own list no longer holds them: it is over


def test_the_street_does_not_fill_up(street, settings, monkeypatch):
    monkeypatch.setattr(whispers, "A_DAY", 3), monkeypatch.setattr(whispers, "SHOWN", 4), monkeypatch.setattr(whispers, "ANSWERS", 1)
    for n in range(3):
        w = street.leave(A, f"word {n}")
    street.leave(A, "more", 429)
    street.leave(B, "one", to=w["id"])
    street.leave(C, "two", 409, to=w["id"])
    street.leave(B, "x"), street.leave(B, "y")
    assert [x["text"] for x in street.look(C)] == ["y", "x", "word 2", "word 1"]
    with db.connect(settings.storage_dir) as con:
        con.execute("UPDATE whispers SET at = '2020-01-01T00:00:00+00:00' WHERE id = ?", (w["id"],))
    assert "word 2" not in [x["text"] for x in street.look(C)]
    with db.connect(settings.storage_dir) as con:
        assert con.execute("SELECT COUNT(*) FROM whispers WHERE parent = ?", (w["id"],)).fetchone()[0] == 0


def test_friends_reach_the_street_with_their_invite_only(door, inside):  # noqa: F811
    look = {"key": A, "blocked": []}
    assert inside.post("/api/whispers/look", json=look).json() == {"whispers": []}
    assert inside.post("/api/whispers", json={"key": A, "text": "moon"}).status_code == 201
    door.cookies.clear()
    assert door.post("/api/whispers/look", json=look).status_code == 401
