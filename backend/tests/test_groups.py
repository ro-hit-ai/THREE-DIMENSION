"""Group hangouts of the avatar world (app/groups.py): who may join, mute, remove, block and report. Real rules, no network."""
import pytest

from app.groups import LARGEST, SEAT_KEPT, SEEN_KEPT
from app.rooms import Hub
from test_lobby_dating import KEY, World


@pytest.fixture
def w(tmp_path):
    return Party(tmp_path)


class Party(World):
    """cid walks on the square; r_cid is the line their page opens to the room."""
    def raw(self, cid, **msg):
        out = self.hub.handle(cid, msg)
        for to, m in out:
            self.got.setdefault(to, []).append(m)
        return out

    def drop(self, cid):
        for to, m in self.hub.leave(cid, False):
            self.got.setdefault(to, []).append(m)

    def last(self, cid, kind):
        return next((m for m in reversed(self.got.get(cid, [])) if m["type"] == kind), None)

    def go_in(self, cid):
        g = self.last(cid, "lobby-group")
        return self.raw("r_" + cid, type="join", room=g["room"], ticket=g["ticket"])

    def start(self, cid="p1", size=5, profile=None):
        self.enter(cid, profile)
        self.say(cid, "start", interest="music", place="beach", size=size)
        self.go_in(cid)
        return self.last(cid, "lobby-group")["room"]

    def come(self, cid, room, profile=None):
        self.enter(cid, profile)
        self.say(cid, "join", room=room)
        return self.go_in(cid) if self.last(cid, "lobby-group") else None

    def reach(self, cid, **data):
        return {to for to, m in self.raw(cid, type="relay", data=data) if m["type"] == "relay"}

    def report(self, cid, room, who, **more):
        return self.say("line", "report", key=KEY.format(cid), room=room, who=who, reason="rude", note="", lines=[], **more)[0][1]["ok"]


def test_one_is_started_listed_on_the_square_and_joined(w):
    w.enter("p9")
    room = w.start()
    assert "p1" not in w.lobby.people, "away from the square, which has room for six"
    assert w.last("p9", "lobby-groups")["groups"] == [{"room": room, "interest": "music", "label": "Music", "place": "beach", "size": 5, "names": ["p1"]}]
    w.come("p2", room); w.come("p3", room)
    assert w.last("r_p3", "joined")["peers"] == ["r_p1", "r_p2"]
    assert w.last("r_p1", "group")["names"] == {"r_p1": "p1", "r_p2": "p2", "r_p3": "p3"} and w.last("r_p3", "group")["host"] == "r_p1"
    assert w.reach("r_p2", k="e", type="chat", text="hi") == {"r_p1", "r_p3"}
    w.enter("p8")
    assert w.last("p8", "lobby-groups")["groups"][0]["names"] == ["p1", "p2", "p3"], "also for who comes later"


def test_only_what_is_allowed_is_started(w):
    w.enter("p1")
    ok = {"interest": "music", "place": "beach", "size": 5}
    for wrong in ({"size": 2}, {"size": 11}, {"size": 5.0}, {"size": True}, {"interest": "x"}, {"interest": ["music"]}, {"place": "candle"}, {"place": "disco"}):
        assert w.say("p1", "start", **{**ok, **wrong}) == []
    assert w.hub.groups.all == {}


def test_the_room_opens_with_a_ticket_only(w):
    room = w.start()
    for t in (None, "x", 5, ["a"]):
        assert w.raw("x", type="join", room=room, ticket=t) == [("x", {"type": "group-out", "why": "over"})]
    assert w.raw("x", type="relay", data={})[0][1]["code"] == "not_in_room" and w.reach("r_p1", k="f") == set()


def test_it_holds_as_many_as_it_was_made_for_up_to_ten(w):
    room = w.start(size=LARGEST)
    for i in range(2, 13):
        w.come(f"p{i}", room)
    assert len(w.hub.rooms[room]) == 10 and w.last("p11", "lobby-refused")["message"] == "That hangout is full."
    assert len(w.last("r_p10", "joined")["peers"]) == 9
    assert len({to for to, _ in w.raw("r_p10", type="relay", data={}, to=[f"r_p{i}" for i in range(1, 10)])}) == 9


def test_only_who_runs_it_mutes_and_a_muted_one_is_heard_by_nobody(w):
    room = w.start(); w.come("p2", room); w.come("p3", room)
    assert w.raw("r_p2", type="group-mute", id="r_p3", on=True) == [] and w.raw("r_p2", type="group-mute", id="r_p1", on=True) == []
    w.raw("r_p1", type="group-mute", id="r_p2", on=True)
    assert w.last("r_p3", "group")["muted"] == ["r_p2"] == w.last("r_p2", "group")["muted"]
    for kind in ("chat", "speech", "date", "pet"):
        assert w.reach("r_p2", k="e", type=kind) == set()
    assert w.reach("r_p2", k="f") == {"r_p1", "r_p3"}, "still seen"
    w.drop("r_p2"); w.go_in("p2")
    assert w.last("r_p1", "group")["muted"] == ["r_p2"], "coming back does not undo it"
    w.raw("r_p1", type="group-mute", id="r_p2", on=False)
    assert w.reach("r_p2", k="e", type="chat") == {"r_p1", "r_p3"}


def test_who_is_removed_is_out_and_stays_out(w):
    room = w.start(); w.come("p2", room); w.come("p3", room)
    assert w.raw("r_p2", type="group-remove", id="r_p3") == []
    w.raw("r_p1", type="group-remove", id="r_p2")
    assert w.last("r_p2", "group-out") == {"type": "group-out", "why": "removed"} and w.last("r_p3", "peer-left")["id"] == "r_p2"
    assert w.raw("r_p2", type="relay", data={})[0][1]["code"] == "not_in_room"
    w.go_in("p2")
    assert w.hub.rooms[room] == ["r_p1", "r_p3"], "the old ticket is no good"
    w.enter("p2")
    assert w.last("p2", "lobby-groups")["groups"] == []
    w.say("p2", "join", room=room)
    assert w.last("p2", "lobby-refused")["message"] == "You cannot join that hangout."


def test_a_block_makes_two_disappear_for_each_other_only(w):
    room = w.start()
    for p in ("p2", "p3", "p4"):
        w.come(p, room)
    w.raw("r_p2", type="group-block", id="r_p3")
    assert w.last("r_p2", "peer-left")["id"] == "r_p3" and w.last("r_p3", "peer-left")["id"] == "r_p2" and w.last("r_p2", "group-blocked")["name"] == "p3"
    assert w.last("r_p3", "group-blocked") is None, "they are not told"
    assert w.reach("r_p3", k="e", type="chat") == {"r_p1", "r_p4"} == w.reach("r_p2", k="e", type="chat")
    assert "r_p3" not in w.last("r_p2", "group")["names"] and "r_p3" in w.last("r_p4", "group")["names"]
    assert w.raw("r_p3", type="relay", data={"rtc": {}}, to=["r_p2"]) == []


def test_a_block_with_who_runs_it_parts_them_for_good(w):
    room = w.start()
    for p in ("p2", "p3", "p4"):
        w.come(p, room)
    w.raw("r_p1", type="group-block", id="r_p2")
    assert w.last("r_p2", "group-out")["why"] == "removed"
    w.raw("r_p3", type="group-block", id="r_p1")
    assert w.last("r_p3", "group-out")["why"] == "block" and w.hub.rooms[room] == ["r_p1", "r_p4"]


def test_a_group_with_someone_blocked_is_neither_shown_nor_joined(w):
    room = w.start(); w.come("p2", room)
    tag = w.hub.groups.all[room].seen["r_p2"][0]
    w.enter("p5", blocked=[tag])
    assert w.last("p5", "lobby-groups")["groups"] == []
    w.say("p5", "join", room=room)
    assert w.last("p5", "lobby-group") is None and w.last("p5", "lobby-refused")


def test_a_block_counts_in_friends_and_one_made_there_counts_here(w):
    a, b, c = w.sign_up("Asha"), w.sign_up("Ravi"), w.sign_up("Meera")
    room = w.start(profile=a); w.come("p2", room, b)
    w.enter("p3", c)
    w.dating.block(b["id"], c["id"])  # in Friends, meanwhile
    w.say("p3", "join", room=room)
    assert w.last("p3", "lobby-group") is None
    w.raw("r_p1", type="group-block", id="r_p2")
    assert w.dating.apart(a["id"]) == {b["id"]} and w.last("r_p1", "group-blocked")["profile"] == b["id"]
    assert w.last("r_p1", "group")["names"] == {"r_p1": "Asha"}, "the name of the profile"


def test_a_dropped_connection_comes_back_and_the_starter_runs_it_again(w):
    room = w.start(); w.come("p2", room)
    w.drop("r_p1")
    assert w.last("r_p2", "group")["host"] == "r_p2"
    w.go_in("p1")
    assert w.last("r_p2", "group")["host"] == "r_p1"
    w.drop("r_p1"); w.t += SEAT_KEPT + 1; w.enter("p5"); w.say("p5", "join", room=room); w.go_in("p5")
    assert w.raw("r_p1", type="join", room=room, ticket=w.last("p1", "lobby-group")["ticket"])[0][1]["why"] == "over", "not after a minute"


def test_when_all_have_left_it_is_over(w):
    room = w.start(); w.come("p2", room); w.enter("p5")
    w.raw("r_p1", type="leave"); w.raw("r_p2", type="leave")
    assert w.hub.rooms == {} and w.hub.where == {} and w.hub.groups.all == {} and w.last("p5", "lobby-groups")["groups"] == []
    w.say("p5", "join", room=room)
    assert w.last("p5", "lobby-refused")["message"] == "That hangout is over."


def test_a_ticket_never_used_does_not_leave_a_group_behind(w):
    w.enter("p1"); w.say("p1", "start", interest="music", place="beach", size=5)
    w.enter("p2")
    assert w.last("p2", "lobby-groups")["groups"] == []
    w.t += SEAT_KEPT + 1; w.hub.groups.tidy()
    assert w.hub.groups.all == {} and w.hub.rooms == {}


def test_reports_from_a_group_also_after_it_but_only_between_people_of_it(w):
    a = w.sign_up("Asha")
    room = w.start(profile=a); w.come("p2", room); w.enter("p7")
    assert w.report("p1", room, "r_p2") and not w.report("p7", room, "r_p2") and not w.report("p1", room, "r_p1") and not w.report("p1", room, "nobody") and not w.report("p1", "ZZZZZZ", "r_p2")
    w.raw("r_p1", type="leave"); w.raw("r_p2", type="leave")
    assert w.report("p2", room, "r_p1")
    assert w.rows("SELECT from_name, to_id, to_name, reason FROM dating_reports ORDER BY rowid") == [("Asha", "", "p2", "rude"), ("p2", a["id"], "Asha", "rude")]
    w.t += SEEN_KEPT + 1
    assert not w.report("p2", room, "r_p1")


def test_without_friends_it_works_too_and_ordinary_rooms_are_as_before():
    hub = Hub()
    code = hub.create("a")[0][1]["room"]
    assert hub.join("b", code)[0][1]["peers"] == ["a"] and hub.handle("b", {"type": "group-remove", "id": "a"}) == []
