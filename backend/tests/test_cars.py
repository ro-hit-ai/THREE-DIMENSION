"""Open cars and one-press hangouts (app/cars.py, app/groups.py hangout): who sees them, who gets in, and what a block does. Real rules, no network."""
import pytest

from app.groups import SEAT_KEPT
from test_groups import Party
from test_lobby_dating import KEY


@pytest.fixture
def w(tmp_path):
    return Party(tmp_path)


def drives(w, cid="p1", **more):
    w.enter(cid, **more); w.say(cid, "drive")
    return sits(w, cid)


def sits(w, cid):
    go = w.last(cid, "lobby-go")
    w.raw("r_" + cid, type="join", room=go["room"], ticket=go["ticket"])
    return go


def cars(w, cid):
    return (w.last(cid, "lobby-cars") or {"cars": []})["cars"]


def test_one_drives_off_alone_and_another_hops_in(w):
    w.enter("p9"); go = drives(w)
    assert go["driver"] and go["open"] and go["with"] == "" and "p1" not in w.lobby.people
    assert cars(w, "p9") == [{"room": go["room"], "name": "p1"}]
    w.enter("p2"); assert cars(w, "p2"), "also for who comes later"
    w.say("p2", "hop", room=go["room"]); two = sits(w, "p2")
    assert not two["driver"] and two["with"] == "p1" and w.last("r_p1", "ride-with")["name"] == "p2" and w.last("r_p2", "joined")["peers"] == ["r_p1"]
    assert cars(w, "p9") == [], "the seat is taken"
    w.say("p9", "hop", room=go["room"]); assert w.last("p9", "lobby-no")["why"] == "car" and w.last("p9", "lobby-go") is None
    w.raw("r_p1", type="leave"); assert cars(w, "p9") == [{"room": go["room"], "name": "p2"}], "who stays drives on and can have company again"
    w.raw("r_p2", type="leave"); assert cars(w, "p9") == [] and not w.hub.cars.all and go["room"] not in w.hub.rooms


def test_the_car_opens_with_a_ticket_only_and_keeps_a_seat_for_a_dropped_line(w):
    w.enter("p9"); go = drives(w)
    for t in (None, "x", 5, ["a"]):
        assert w.raw("x", type="join", room=go["room"], ticket=t)[0][1]["code"] == "no_room"
    w.drop("r_p1"); assert cars(w, "p9") == [] and w.hub.cars.all
    w.raw("r2", type="join", room=go["room"], ticket=go["ticket"]); assert cars(w, "p9")
    w.drop("r2"); w.t += SEAT_KEPT + 1; w.say("p9", "hop", room=go["room"]); assert not w.hub.cars.all and w.last("p9", "lobby-go") is None


def test_a_seat_nobody_came_back_to_is_offered_again_by_itself(w):
    w.enter("p9"); go = drives(w); w.enter("p2"); w.say("p2", "hop", room=go["room"]); sits(w, "p2")
    w.drop("r_p2"); assert cars(w, "p9") == [], "kept for a while"
    w.t += SEAT_KEPT + 1; told = w.hub.seats_free(); assert [m["cars"] for c, m in told if c == "p9" and m["type"] == "lobby-cars"] == [[{"room": go["room"], "name": "p1"}]]


def test_who_is_blocked_or_wants_to_be_left_alone_is_not_offered(w):
    w.enter("p2"); go = drives(w); tag = w.hub.cars.all[go["room"]].here()[0].tag
    w.enter("p3", blocked=[tag]); assert cars(w, "p3") == []
    w.say("p3", "hop", room=go["room"]); assert w.last("p3", "lobby-go") is None
    alone = drives(w, "p5", open=False); assert alone["room"] not in [c["room"] for c in cars(w, "p2")]
    for wrong in (None, 5, ["x"], "NOROOM"):
        w.say("p2", "hop", room=wrong); assert w.last("p2", "lobby-go") is None


def test_a_report_after_a_ride_names_the_one_who_is_meant(w):
    go = drives(w); w.enter("p2"); w.say("p2", "hop", room=go["room"]); sits(w, "p2"); first = w.last("r_p1", "ride-with")["tag"]
    w.raw("r_p2", type="leave"); w.enter("p3"); w.say("p3", "hop", room=go["room"]); sits(w, "p3")
    seen = []; w.lobby.dating.report = lambda me, them, msg: seen.append((me[1], them[1])) or True
    say = lambda who, **more: w.say("line", "report", key=KEY.format(who), room=go["room"], reason="rude", note="", lines=[], **more)[0][1]["ok"]  # noqa: E731
    assert say("p1", tag=first) and say("p1") and say("p2") and not say("p1", tag="0" * 32) and not say("p7")
    assert seen == [("p1", "p2"), ("p1", "p3"), ("p2", "p1")]


def test_hang_out_is_one_press_into_the_fullest_or_a_new_one(w):
    w.enter("p1"); w.say("p1", "hangout"); w.go_in("p1"); a = w.last("p1", "lobby-group"); assert (a["place"], a["label"]) == ("rooftop", "Hangout")
    w.enter("p2"); w.say("p2", "hangout", place="beach"); w.go_in("p2"); b = w.last("p2", "lobby-group"); assert b["place"] == "beach" and b["room"] != a["room"], "nobody is at the beach yet"
    w.enter("p3"); w.say("p3", "hangout", place="beach"); w.go_in("p3"); assert w.last("p3", "lobby-group")["room"] == b["room"]
    w.enter("p4"); w.say("p4", "hangout", place="moon"); assert w.last("p4", "lobby-group")["room"] == b["room"], "where most people are"
    w.raw("r_p1", type="leave"); w.enter("p5", blocked=[w.hub.groups.all[b["room"]].here()[0].tag]); w.say("p5", "hangout"); assert w.last("p5", "lobby-group")["room"] not in (a["room"], b["room"])
