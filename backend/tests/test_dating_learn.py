"""Learning from dates (app/dating_learn.py): what a good date is, how it changes the order of the suggestions, and that it gives nothing away."""

import sqlite3

import pytest

from app.dating_learn import NUDGE, alike, nudge, outcome
from app.dating_matches import in_order, score
from test_dating_matches import Who, count, man, person

MAN = {"gender": "man", "wants_genders": ["woman"]}


def test_a_yes_makes_it_good_and_a_no_never_does():
    assert outcome(True, True, 3, 3600, 300, 300) == pytest.approx(1)
    assert outcome(True, False, 0, 0, 0, 0) > 0.5 > outcome(False, False, 3, 3600, 300, 300)
    assert outcome(False, True, 0, 0, 100, 0) == 0
    assert outcome(True, False, 0, 900, 200, 200) > outcome(True, False, 0, 900, 390, 10), "both talked"
    assert outcome(True, False, 0, 900, 5, 0) == outcome(True, False, 0, 900, 0, 0), "too little talk to say anything about it"


def test_people_like_the_good_dates_come_first_and_like_the_bad_ones_later():
    chess, cook = man(id="c1", interests=["chess"]), man(id="k1", interests=["cooking"])
    me = person(interests=["chess", "cooking"])
    assert score(me, chess) == score(me, cook)
    first = lambda dates: in_order(me, [chess, cook], {}, 0, "2026-12-24", dates)[0][0]["id"]  # noqa: E731
    assert first([(man(interests=["chess"]), 0.9)]) == "c1" and first([(man(interests=["cooking"]), 0.9)]) == "k1"
    assert first([(man(interests=["chess"]), 0.1)]) == "k1"


def test_it_stays_a_nudge():
    twin = man(interests=["chess"])
    assert alike(twin, twin) == pytest.approx(1) and nudge(twin, []) == 0
    one, many = nudge(twin, [(twin, 1.0)]), nudge(twin, [(twin, 1.0)] * 50)
    assert 0 < one < NUDGE / 2 < many < NUDGE and nudge(twin, [(twin, 0.0)]) == -one


@pytest.fixture
def pair(client):
    asha, ravi = Who(client, interests=["chess", "music"]), Who(client, display_name="Ravi", interests=["chess"], **MAN)
    asha.like(ravi), ravi.like(asha)
    return asha, ravi


def went(a, b, again, seconds=1200, mine=300, theirs=280):
    assert a.do("PUT", f"dates/{b.id}", json={"seconds": seconds, "mine": mine, "theirs": theirs}).status_code == 204
    assert a.do("PUT", f"again/{b.id}", json={"again": again}).status_code == 200


def others(client):
    return Who(client, display_name="Chess", interests=["chess", "tea"], **MAN), Who(client, display_name="Music", interests=["music", "tea"], **MAN)


def test_a_date_changes_the_order_and_not_the_fit(client, pair):
    asha, ravi = pair
    chess, music = others(client)
    before = {p["id"]: p["fit"] for p in asha.people()["suggestions"]}
    went(asha, ravi, True)
    assert asha.suggested() == [chess.id, music.id]
    went(asha, ravi, False)
    assert asha.suggested() == [music.id, chess.id]
    assert {p["id"]: p["fit"] for p in asha.people()["suggestions"]} == before


def test_the_others_answer_never_shows_in_the_order(client, pair):
    asha, ravi = pair
    others(client)
    went(asha, ravi, True)
    before = asha.people()
    went(ravi, asha, False, 10, 0, 0)
    assert asha.people() == before, "his no changes nothing for her"


def test_what_stays_when_the_match_ends(client, pair, storage):
    asha, ravi = pair
    chess, music = others(client)
    went(asha, ravi, False)
    asha.passes(ravi)
    assert count(storage, "dating_again") == 0
    with sqlite3.connect(storage / "avatars.db") as con:
        [row] = con.execute("SELECT from_id, seconds, mine, theirs, outcome FROM dating_dates").fetchall()
    assert row[:4] == (asha.id, 0, 0, 0) and 0 < row[4] < 0.5, "one number, and only for the one who answered"
    assert asha.suggested() == [music.id, chess.id]


def test_a_report_counts_as_zero_and_blocks(client, pair, storage):
    asha, ravi = pair
    others(client)
    went(asha, ravi, True), went(ravi, asha, True)
    assert asha.do("PUT", f"reports/{ravi.id}", json={"reason": "nonsense"}).status_code == 422
    assert asha.do("PUT", f"reports/{ravi.id}", json={"reason": "rude"}).status_code == 204
    assert asha.matched() == [] and ravi.matched() == [] and [b["id"] for b in asha.people()["blocked"]] == [ravi.id]
    with sqlite3.connect(storage / "avatars.db") as con:
        kept = dict(con.execute("SELECT from_id, outcome FROM dating_dates").fetchall())
    assert kept[asha.id] == 0 and kept[ravi.id] > 0.5 and count(storage, "dating_reports") == 1
    assert "report" not in str(ravi.people())
    assert asha.do("PUT", f"reports/{ravi.id}", json={"reason": "rude"}).status_code == 404


def test_only_for_matches_and_gone_with_the_profile(client, pair, storage):
    asha, ravi = pair
    stranger = Who(client, display_name="New", **MAN)
    ok = {"seconds": 5, "mine": 1, "theirs": 1}
    assert asha.do("PUT", f"dates/{stranger.id}", json=ok).status_code == 403
    assert asha.do("PUT", f"dates/{ravi.id}", json={**ok, "seconds": -1}).status_code == 422
    assert client.put(f"/api/dating/profiles/{asha.id}/dates/{ravi.id}", json=ok, headers=ravi.head).status_code == 403
    assert client.put(f"/api/dating/profiles/{asha.id}/reports/{ravi.id}", json={"reason": "rude"}).status_code == 401
    went(asha, ravi, True)
    assert client.delete(f"/api/dating/profiles/{ravi.id}", headers=ravi.head).status_code == 204
    assert count(storage, "dating_dates") == 0
