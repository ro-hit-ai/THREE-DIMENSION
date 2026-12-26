"""The avatar world's lobby (app/lobby.py): the rules on their own, and once over real sockets. Needs only the standard library and pytest."""
import json

import pytest

from app.lobby import PEOPLE, RADIUS
from app.rooms import Hub


class World:
    def __init__(self):
        self.t = 0.0
        self.hub = Hub(now=lambda: self.t)
        self.got = {}

    def say(self, cid, kind, **more):
        out = self.hub.handle(cid, {"type": f"lobby-{kind}", **more})
        json.dumps(out)
        for to, m in out:
            self.got.setdefault(to, []).append(m)
        return out

    def enter(self, cid, **more):
        return self.say(cid, "enter", **{"key": f"key-of-{cid}-0123456789", "name": cid, "avatar": {"kind": "male"}, **more})

    def stand(self, cid, x, z):
        p = self.hub.lobby.people[cid]
        p.x, p.z = x, z
        return self.say(cid, "move", x=x, z=z, yaw=0)

    def take(self, cid):
        got, self.got[cid] = self.got.get(cid, []), []
        return got

    def kinds(self, cid):
        return [m["type"] for m in self.take(cid)]


@pytest.fixture
def w():
    return World()


def together(w, a="p1", b="p2"):
    w.enter(a); w.enter(b)
    w.stand(a, 0, 0); w.stand(b, 1, 0)


def picking(w):
    """They met, and p1 suggested the beach."""
    together(w)
    w.say("p1", "invite", id="p2", place="beach")
    w.take("p1"); w.take("p2")


def test_everyone_sees_who_comes_walks_and_goes(w):
    w.enter("p1", name="  Asha\u202e \n Rao ")
    w.enter("p2")
    first = w.take("p2")[0]
    assert first["type"] == "lobby" and [p["name"] for p in first["people"]] == ["Asha Rao"]
    assert "key" not in json.dumps(first) and "tag" not in json.dumps(first)
    assert w.kinds("p1") == ["lobby", "lobby-in"]
    x = w.hub.lobby.people["p2"].x
    w.say("p2", "move", x=x + 0.1, z=w.hub.lobby.people["p2"].z, yaw=9.0)
    at = w.take("p1")[0]
    assert at["type"] == "lobby-at" and at["x"] == pytest.approx(x + 0.1, abs=0.011) and abs(at["yaw"]) <= 3.142
    w.say("p2", "leave")
    assert w.kinds("p1") == ["lobby-out"]


def test_nobody_jumps_or_leaves_the_ground(w):
    w.enter("p1")
    p = w.hub.lobby.people["p1"]
    before = (p.x, p.z)
    w.say("p1", "move", x=-p.x, z=-p.z, yaw=0)
    assert ((p.x - before[0]) ** 2 + (p.z - before[1]) ** 2) ** 0.5 < 1.52
    for _ in range(30):
        w.say("p1", "move", x=100, z=0, yaw=0)
    assert (p.x ** 2 + p.z ** 2) ** 0.5 <= RADIUS + 0.02
    for bad in ({"x": "1", "z": 0, "yaw": 0}, {"x": float("nan"), "z": 0, "yaw": 0}, {"x": True, "z": 0, "yaw": 0}, {}):
        assert w.say("p1", "move", **bad) == []


def test_one_suggests_a_place_and_a_yes_takes_both_there(w):
    together(w)
    assert w.kinds("p1")[-1] == "lobby-near" and w.kinds("p2")[-1] == "lobby-near"
    assert w.say("p1", "answer", yes=True) == [], "nothing is suggested yet"
    w.say("p1", "invite", id="p2", place="beach")
    assert w.take("p2")[-1] == {"type": "lobby-invited", "id": "p1", "place": "beach", "date": False, "mine": False} and w.take("p1")[-1]["mine"] is True
    assert w.say("p1", "answer", yes=True) == [], "nobody says yes for the other one"
    w.enter("p3"); w.take("p3")
    out = dict(w.say("p2", "answer", yes=True))
    assert out["p1"]["type"] == out["p2"]["type"] == "lobby-go" and out["p1"]["place"] == "beach"
    assert out["p1"]["room"] == out["p2"]["room"] and out["p1"]["with"] == "p2"
    assert w.kinds("p3") == ["lobby-out", "lobby-out"] and list(w.hub.lobby.people) == ["p3"]


def test_one_can_block_whom_one_was_away_with(w):
    picking(w)
    tag = dict(w.say("p2", "answer", yes=True))["p1"]["tag"]
    w.enter("p2"); w.take("p2")
    assert [m["type"] for to, m in w.enter("p1", blocked=[tag]) if to == "p2"] == [] and w.take("p1")[-1]["people"] == []


def test_the_room_is_for_two_and_is_forgotten_when_unused(w):
    picking(w)
    room = w.say("p2", "answer", yes=True)[0][1]["room"]
    for p in ("p1", "p2"):
        assert w.hub.join(p, room)[0][1]["type"] == "joined"
    assert w.hub.join("p9", room)[0][1]["code"] == "room_full"
    w.hub.leave("p1"); w.hub.leave("p2")
    assert room not in w.hub.rooms and room not in w.hub.reserved
    unused = w.hub.reserve()
    w.t = 61
    w.hub.reserve()
    assert unused not in w.hub.rooms


def test_the_other_one_can_suggest_something_else_or_the_same(w):
    picking(w)
    assert w.say("p1", "invite", id="p2", place="drive") == [], "it is the other one's turn"
    out = dict(w.say("p2", "invite", id="p1", place="mountains"))
    assert out["p1"]["place"] == "mountains" and out["p1"]["mine"] is False and out["p2"]["mine"] is True
    assert w.say("p1", "invite", id="p2", place="candle") == [] == w.say("p1", "invite", id="p2", place=["x"]) == w.say("p1", "invite", id="p9", place="beach")
    assert dict(w.say("p1", "answer", yes=True))["p2"]["place"] == "mountains"
    w = World(); picking(w)
    assert dict(w.say("p2", "invite", id="p1", place="beach"))["p1"]["type"] == "lobby-go", "both want the same"


def test_a_no_ends_it_at_any_stage_and_is_not_repeated_at_once(w):
    together(w)
    out = w.say("p1", "answer", yes=False)
    assert [m for _, m in out] == [{"type": "lobby-over", "why": "no"}] * 2
    assert "lobby-near" not in [m["type"] for _, m in w.stand("p1", 0.1, 0)]
    w.t = 61
    assert "lobby-near" in [m["type"] for _, m in w.stand("p1", 0.1, 0)]
    w.say("p1", "invite", id="p2", place="beach")
    assert w.say("p2", "answer", yes=False)[0][1]["type"] == "lobby-over"
    assert w.say("p1", "answer", yes=True) == []


def test_walking_away_or_closing_the_page_ends_the_question(w):
    together(w); w.take("p2")
    for x in (-1.0, -2.0):
        w.say("p1", "move", x=x, z=0, yaw=0)
    assert w.take("p2")[-1] == {"type": "lobby-over", "why": "apart"}
    w.t = 61
    w.stand("p1", 0, 0); w.take("p2")
    w.say("p1", "leave")
    assert w.kinds("p2") == ["lobby-over", "lobby-out"]


def test_dont_approach_me(w):
    w.enter("p1", open=False); w.enter("p2")
    w.stand("p1", 0, 0)
    assert "lobby-near" not in [m["type"] for _, m in w.stand("p2", 1, 0)]
    assert "lobby-near" in [m["type"] for _, m in w.say("p1", "open", open=True)]
    assert "lobby-over" in [m["type"] for _, m in w.say("p1", "open", open=False)]


def test_a_block_hides_both_ways_and_lasts(w):
    together(w)
    out = w.say("p1", "block", id="p2")
    assert ("p2", {"type": "lobby-out", "id": "p1"}) in out and not any("block" in m["type"] for to, m in out if to == "p2")
    tag = next(m["tag"] for _, m in out if m["type"] == "lobby-blocked")
    w.t = 100
    assert w.stand("p2", 0.2, 0) == [] and w.say("p2", "sign", sign="wave") == []
    w.say("p1", "leave"); w.take("p2")
    w.enter("p1", blocked=[tag, "nonsense", 5])  # back later: the page remembers the tag
    assert w.take("p1")[-1]["people"] == [] and w.take("p2") == []
    assert {to for to, _ in w.say("p1", "unblock", tag=tag)} == {"p1", "p2"}


def test_a_muted_person_is_seen_but_sends_no_signs(w):
    w.enter("p1"); w.enter("p2")
    assert w.say("p2", "sign", sign="wave") == [("p1", {"type": "lobby-sign", "id": "p2", "sign": "wave"})]
    w.say("p1", "mute", id="p2", on=True)
    assert w.say("p2", "sign", sign="wave") == [] and w.say("p2", "move", x=0, z=0, yaw=0)
    w.say("p1", "mute", id="p2", on=False)
    assert w.say("p2", "sign", sign="wave") and w.say("p2", "sign", sign="<b>") == []


def test_what_is_not_right_is_refused(w):
    for bad in ({"key": "short"}, {"key": None}, {"avatar": "x"}, {"avatar": {"a": "x" * 20000}}):
        assert w.enter("p1", **bad)[0][1]["type"] == "error"
    assert w.say("p1", "move", x=0, z=0, yaw=0) == [] and w.say("p1", "nonsense") == []
    w.enter("p1")
    for kind, more in (("block", {"id": ["p2"]}), ("mute", {"id": {}}), ("unblock", {"tag": []}), ("pick", {"place": []}), ("sign", {"sign": {}}), ("agree", {}), ("answer", {"yes": 1})):
        assert w.say("p1", kind, **more) == []
    for i in range(2, PEOPLE + 1):
        w.enter(f"p{i}")
    assert w.enter("p99")[0][1]["code"] == "lobby_full"


def test_sitting_down_and_standing_up(w):
    from app.lobby import SEATS

    assert len(SEATS) == 16 and SEATS[0][:2] == (0.37, 8.6) and SEATS[5] == (8.6, 0.37, -1.571)  # as in frontend/test/sit.test.js
    for c in ("p1", "p2", "p3"):
        w.enter(c)
    w.say("p1", "open", open=False), w.say("p2", "open", open=False)
    w.stand("p1", 0.3, 8.0), w.stand("p2", -0.4, 8.0), w.stand("p3", 0, -6)
    for c in ("p1", "p2", "p3"):
        w.take(c)
    w.say("p3", "sit", seat=0)
    assert w.take("p3") == [{"type": "lobby-sit", "id": "p3", "seat": None, "taken": False}], "too far away"
    w.say("p1", "sit", seat=0)
    assert {"type": "lobby-sit", "id": "p1", "seat": 0} in w.take("p2") and w.take("p1") == [{"type": "lobby-sit", "id": "p1", "seat": 0}]
    w.say("p2", "sit", seat=0)
    assert w.take("p2") == [{"type": "lobby-sit", "id": "p2", "seat": None, "taken": True}]
    w.say("p2", "sit", seat=1)
    assert w.hub.lobby.people["p2"].seat == 1
    assert w.say("p1", "move", x=0, z=5, yaw=0) == [], "one stands up first"
    w.take("p2")
    w.say("p1", "sit", seat=None)
    assert w.take("p2") == [{"type": "lobby-sit", "id": "p1", "seat": None}] and w.say("p1", "sit", seat=None) == []
    for bad in (True, 1.0, -1, 16, "0", []):
        assert w.say("p1", "sit", seat=bad) == []
    w.enter("p4")
    assert next(p for p in w.take("p4")[0]["people"] if p["id"] == "p2")["seat"] == 1


def test_a_seat_does_not_give_away_someone_blocked(w):
    from app.lobby import tag_of

    w.enter("p1"), w.enter("p2", blocked=[tag_of("key-of-p1-0123456789")])
    w.stand("p1", 0.3, 8.0), w.stand("p2", 0.3, 8.0)
    w.take("p1"), w.take("p2")
    w.say("p1", "sit", seat=0)
    assert w.take("p2") == []
    w.say("p2", "sit", seat=0)
    assert w.take("p2") == [{"type": "lobby-sit", "id": "p2", "seat": 0}]


DOG = {"kind": "male", "pet": {"animal": "dog", "name": "Bruno"}}


def test_pets_do_tricks_for_their_owner_and_anyone_near_may_stroke_them(w):
    w.enter("p1", avatar=DOG)
    w.enter("p2")
    w.enter("p3")
    w.stand("p1", 0, 3); w.stand("p2", 2, 3); w.stand("p3", 0, -5)
    w.take("p1"); w.take("p2"); w.take("p3")
    w.t = 100
    assert sorted(w.say("p1", "pet", act="paw")) == [(c, {"type": "lobby-pet", "id": "p1", "of": "p1", "act": "paw"}) for c in ("p2", "p3")]
    assert w.say("p1", "pet", act="sit") == []  # not faster than a pet can follow
    assert {to for to, _ in w.say("p2", "pet", act="love", id="p1")} == {"p1", "p3"}
    w.t = 200
    assert w.say("p2", "pet", act="sit", id="p1") == []  # only its owner tells it what to do
    assert w.say("p3", "pet", act="love", id="p1") == []  # too far away
    assert w.say("p1", "pet", act="love", id="p2") == []  # there is no pet
    for bad in ({"act": "fly"}, {}, {"act": ["love"]}, {"act": "love", "id": 5}, {"act": "love", "id": "p9"}):
        assert w.say("p1", "pet", **bad) == []


def test_a_muted_or_blocked_person_does_not_reach_a_pet(w):
    w.enter("p1", avatar=DOG)
    w.enter("p2")
    w.enter("p3")
    w.stand("p1", 0, 3); w.stand("p2", 2, 3)
    w.say("p1", "mute", id="p2", on=True)
    w.t = 100
    assert w.say("p2", "pet", act="love", id="p1") == []
    w.say("p1", "mute", id="p2", on=False)
    w.say("p3", "block", id="p1")
    w.t = 200
    assert {to for to, _ in w.say("p2", "pet", act="love", id="p1")} == {"p1"}  # p3 does not see p1, nor who strokes their pet
    w.say("p1", "block", id="p2")
    w.t = 300
    assert w.say("p2", "pet", act="love", id="p1") == []


def test_a_line_on_the_square_goes_to_whoever_sees_them_and_has_not_muted_them(w):
    for p in ("p1", "p2", "p3"):
        w.enter(p)
    said = {"type": "lobby-said", "id": "p1", "text": "Hi all"}
    assert w.say("p1", "say", text="  Hi \n\u202e all ") == [("p2", said), ("p3", said)]
    w.say("p2", "mute", id="p1", on=True); w.say("p3", "block", id="p1")
    assert w.say("p1", "say", text="Hello?") == []
    for bad in ("", "   ", None, 5, ["x"]):
        assert w.say("p2", "say", text=bad) == []
    assert len(w.say("p2", "say", text="x" * 900)[0][1]["text"]) == 200
    assert w.say("nobody", "say", text="Hi") == []


def test_nobody_floods_the_square(w):
    w.enter("p1"); w.enter("p2")
    assert sum(bool(w.say("p1", "say", text="Hi")) for _ in range(50)) == 5
    w.t += 1.1
    assert w.say("p1", "say", text="Hi") and not w.say("p1", "say", text="Hi")
    w.t += 60
    assert sum(bool(w.say("p1", "say", text="Hi")) for _ in range(50)) == 5, "a long silence does not save up more"
