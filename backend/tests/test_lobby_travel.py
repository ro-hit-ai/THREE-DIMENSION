"""Asking someone from afar and getting back into the car (app/lobby.py, docs/WORLD.md)."""
import json

from app.lobby import AGAIN, TRIP_KEPT, tag_of
from tests.test_lobby import World


def world(*who):
    w = World()
    for n, cid in enumerate(who or ("p1", "p2")):
        w.enter(cid)
        w.stand(cid, 6 - 5 * n, -6 + 4 * n)
    for cid in list(w.got):
        w.take(cid)
    return w


def riding(w):
    """p1 asked p2 for a ride and both are in the car."""
    w.say("p1", "invite", id="p2", place="drive"); w.say("p2", "answer", yes=True)
    room = next(m["room"] for m in w.take("p1") if m["type"] == "lobby-go"); w.take("p2")
    for c in ("p1", "p2"):
        w.hub.handle(c, {"type": "join", "room": room})
    return room


def out(w, cid):
    for to, m in w.hub.handle(cid, {"type": "leave"}):
        w.got.setdefault(to, []).append(m)


def test_an_invitation_reaches_them_from_afar_and_a_yes_takes_both_there():
    w = world(); w.say("p1", "invite", id="p2", place="beach")
    assert w.take("p1") == [{"type": "lobby-invited", "id": "p2", "place": "beach", "date": False, "mine": True}]
    assert w.take("p2") == [{"type": "lobby-invited", "id": "p1", "place": "beach", "date": False, "mine": False}]
    w.say("p1", "answer", yes=True)
    assert w.take("p1") == [], "nobody says yes for the other one"
    w.stand("p1", 5, -6)
    assert "p1" in w.hub.lobby.meetings, "walking does not end it"
    w.say("p2", "answer", yes=True)
    a, b = (next(m for m in w.take(c) if m["type"] == "lobby-go") for c in ("p1", "p2"))
    assert a["place"] == b["place"] == "beach" and a["room"] == b["room"]


def test_a_no_ends_it_and_they_are_left_alone_for_a_while():
    w = world(); w.say("p1", "invite", id="p2", place="drive"); w.say("p2", "answer", yes=False)
    assert w.kinds("p1")[-1] == "lobby-over"
    w.say("p1", "invite", id="p2", place="drive")
    assert w.kinds("p1") == ["lobby-no"]
    w.t += AGAIN; w.say("p1", "invite", id="p2", place="drive")
    assert w.kinds("p1") == ["lobby-invited"]


def test_whoever_does_not_want_to_be_asked_is_not_and_the_asker_does_not_learn_why():
    for why in ({"type": "lobby-open", "open": False}, {"type": "lobby-mute", "id": "p1", "on": True}):
        w = world(); w.hub.handle("p2", why); w.say("p1", "invite", id="p2", place="drive")
        assert w.take("p1") == [{"type": "lobby-no"}] and not w.take("p2")
    w = world("p1", "p2", "p3"); w.say("p3", "invite", id="p2", place="beach"); w.take("p2"); w.say("p1", "invite", id="p2", place="drive")
    assert w.take("p1") == [{"type": "lobby-no"}] and not w.take("p2"), "busy with someone else"
    w = world(); w.say("p2", "block", id="p1"); w.take("p1"); w.take("p2"); w.say("p1", "invite", id="p2", place="drive")
    assert w.take("p1") == [{"type": "lobby-no"}] and not w.take("p2")


def test_what_is_not_right_is_not_asked():
    w = world()
    for m in ({"id": "p1", "place": "drive"}, {"id": "p9", "place": "drive"}, {"id": ["p2"], "place": "drive"}, {"id": "p2", "place": "candle"}, {"id": "p2", "place": ["x"]}, {}):
        w.say("p1", "invite", **m)
    assert not w.take("p2") and not w.hub.lobby.meetings


def test_one_gets_out_and_back_in_while_the_other_drives_on():
    w = world(); room = riding(w); out(w, "p2"); w.take("p2"); w.enter("p2")
    assert w.take("p2")[-1] == {"type": "lobby-ride", "room": room, "with": "p1"}
    w.say("p2", "rejoin", room=room); go = next(m for m in w.take("p2") if m["type"] == "lobby-go")
    assert (go["room"], go["place"], go["driver"], go["with"]) == (room, "drive", False, "p1")
    assert w.hub.handle("p2", {"type": "join", "room": room})[0][1]["peers"] == ["p1"]


def test_the_way_back_closes_when_the_car_is_empty_full_blocked_or_too_old():
    w = world(); room = riding(w); out(w, "p2"); w.enter("p2"); w.take("p2"); out(w, "p1")
    assert w.take("p2") == [{"type": "lobby-ride", "room": None, "with": ""}], "they hear it at once"
    w.say("p2", "rejoin", room=room); assert "lobby-go" not in w.kinds("p2")
    w = world(); room = riding(w); out(w, "p2"); w.enter("p2", blocked=[tag_of("key-of-p1-0123456789")]); assert "lobby-ride" not in w.kinds("p2")
    w.say("p2", "rejoin", room=room); assert "lobby-go" not in w.kinds("p2")
    w = world(); room = riding(w); out(w, "p2"); w.t += TRIP_KEPT + 1; w.enter("p2"); assert "lobby-ride" not in w.kinds("p2")


def test_nobody_else_gets_into_that_car():
    w = world("p1", "p2", "p3"); room = riding(w); out(w, "p2"); w.take("p3"); w.say("p3", "rejoin", room=room)
    assert w.take("p3") == [{"type": "lobby-ride", "room": None, "with": ""}]
    w = world(); w.say("p1", "invite", id="p2", place="beach"); w.say("p2", "answer", yes=True); room = next(m["room"] for m in w.take("p1") if m["type"] == "lobby-go")
    w.hub.handle("p1", {"type": "join", "room": room}); w.enter("p2"); w.take("p2"); w.say("p2", "rejoin", room=room); assert "lobby-go" not in w.kinds("p2"), "only a ride has a way back"


def test_a_browser_is_told_whom_it_was_away_with_and_the_other_one_is_not():
    w = World(); w.enter("p1"); w.enter("p2", met=[tag_of("key-of-p1-0123456789"), "nonsense", 5])
    assert w.take("p2")[0]["people"][0]["met"] is True
    assert "met" not in json.dumps(w.take("p1"))
