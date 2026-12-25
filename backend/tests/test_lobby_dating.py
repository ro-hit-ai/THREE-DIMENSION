"""The avatar world and Dating together (app/lobby_dating.py): a date from the square is a match, blocks count in both, and reports."""
from datetime import date

import pytest

from app import db
from app import dating_options as opt
from app.config import Settings
from app.dating import SignUp, sign_up
from app.lobby import AGAIN, REPORTS_A_DAY, tag_of
from app.lobby_dating import LobbyDating
from app.rooms import Hub

KEY = "key-of-{}-0123456789"


@pytest.fixture
def w(tmp_path):
    return World(tmp_path)


class World:
    def __init__(self, folder):
        self.s = Settings(storage_dir=folder)
        self.t, self.got = 0.0, {}
        self.dating = LobbyDating(folder)
        self.hub = Hub(now=lambda: self.t, dating=self.dating)
        self.lobby = self.hub.lobby

    def sign_up(self, name):
        answers = [{"question_id": q["id"], "answer": q["answers"][0]["id"], "accepted": [a["id"] for a in q["answers"]], "importance": "somewhat"} for q in opt.QUESTIONS]
        r = sign_up(SignUp(display_name=name, birth_date=date(1995, 1, 1), gender="woman", wants_genders=["man"], age_min=opt.MIN_AGE, age_max=opt.MAX_AGE, city="Hyderabad",
                           travel_km=50, languages=["en"], intent="serious", answers=answers, interests=["music", "coffee", "chess"], consent=True), self.s)
        assert isinstance(r, dict), r.body
        return {"id": r["profile"]["id"], "key": r["key"]}

    def say(self, cid, kind, **more):
        out = self.hub.handle(cid, {"type": f"lobby-{kind}", **more})
        for to, m in out:
            self.got.setdefault(to, []).append(m)
        return out

    def enter(self, cid, profile=None, **more):
        return self.say(cid, "enter", key=KEY.format(cid), name=cid, avatar={}, profile=profile, **more)

    def meet(self):
        for cid, x in (("p1", 0.0), ("p2", 1.0)):
            self.lobby.people[cid].x, self.lobby.people[cid].z = x, 5.0
        self.t += AGAIN + 1
        return dict(self.say("p1", "move", x=0, z=5, yaw=0))

    def go(self, place="beach"):
        self.say("p1", "answer", yes=True); self.say("p2", "answer", yes=True); self.say("p1", "pick", place=place)
        return {to: m for to, m in self.say("p2", "pick", place=place) if m["type"] in ("lobby-go", "lobby-over")}

    def rows(self, sql):
        with db.connect(self.s.storage_dir) as con:
            return [tuple(r) for r in con.execute(sql)]


def test_two_with_profiles_become_a_match_when_they_go(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    you = dict(w.enter("p1", a))["p1"]
    assert you["dating"] and you["you"]["name"] == "Asha"
    seen = str(w.enter("p2", b))
    assert not any(x[k] in seen for x in (a, b) for k in ("id", "key")), "nobody is told who has which profile"
    assert w.meet()["p1"]["date"] is True
    with db.connect(w.s.storage_dir) as con:
        con.execute("INSERT INTO dating_choices VALUES (?,?,'pass','x')", (a["id"], b["id"]))
    w.say("p1", "answer", yes=True)
    assert w.got["p2"][-1]["type"] == "lobby-near" and b["id"] not in str(w.got), "one yes is not told"
    assert w.rows("SELECT choice FROM dating_choices") == [("pass",)]
    w.say("p2", "answer", yes=True)
    assert w.got["p1"][-1]["places"] == ["beach", "mountains", "candle", "drive"]
    assert w.rows("SELECT choice FROM dating_choices") == [("pass",)], "either can still take the yes back"
    w.say("p1", "pick", place="candle")
    go = dict(w.say("p2", "pick", place="candle"))
    assert (go["p1"]["date"], go["p2"]["date"]) == (b["id"], a["id"]) and go["p1"]["room"] == go["p2"]["room"]
    assert sorted(w.rows("SELECT from_id, to_id, choice FROM dating_choices")) == sorted([(a["id"], b["id"], "like"), (b["id"], a["id"], "like")])


def test_without_a_profile_it_is_a_walk(w):
    a = w.sign_up("Asha")
    w.enter("p1", a); w.enter("p2")
    assert w.meet()["p1"]["date"] is False
    w.say("p1", "answer", yes=True); w.say("p2", "answer", yes=True)
    assert w.got["p1"][-1]["places"] == ["beach", "mountains", "drive"]
    assert w.say("p1", "pick", place="candle") == []
    w.say("p1", "pick", place="beach")
    go = dict(w.say("p2", "pick", place="beach"))
    assert go["p1"]["date"] is None and go["p2"]["date"] is None and a["id"] not in str(w.got)
    assert w.rows("SELECT * FROM dating_choices") == []


@pytest.mark.parametrize("wrong", [None, 5, {}, {"id": "0" * 32, "key": "x"}, {"id": ["x"], "key": "y"}, "their id"])
def test_someone_elses_profile_does_not_open(w, wrong):
    a = w.sign_up("Asha")
    if wrong == "their id":
        wrong = {"id": a["id"], "key": "not-the-key-é"}
    assert dict(w.enter("p1", wrong))["p1"]["dating"] is False
    assert dict(w.enter("p1", {"id": a["id"], "key": "not-the-key"}))["p1"]["dating"] is False


def test_two_windows_of_one_person_do_not_match(w):
    a = w.sign_up("Asha")
    w.enter("p1", a); w.enter("p2", a)
    assert w.meet()["p1"]["date"] is False


def test_blocked_in_dating_is_unseen_here(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    assert w.dating.block(b["id"], a["id"])
    w.enter("p1", a)
    assert dict(w.enter("p2", b))["p2"]["people"] == [] and [m["type"] for m in w.got["p1"]] == ["lobby"]


def test_blocked_meanwhile_ends_it_without_a_match(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    w.enter("p1", a); w.enter("p2", b); w.meet()
    w.dating.block(b["id"], a["id"])
    assert {m["type"] for m in w.go().values()} == {"lobby-over"}
    assert w.rows("SELECT * FROM dating_choices") == []
    assert [m["type"] for m in w.got["p1"][-2:]] == [m["type"] for m in w.got["p2"][-2:]] == ["lobby-over", "lobby-out"], "and they no longer see each other"
    assert w.meet() == {}


def test_blocked_in_dating_while_both_walk_about(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    w.enter("p1", a); w.enter("p2", b)
    w.dating.block(b["id"], a["id"])
    assert w.meet() == {"p1": {"type": "lobby-out", "id": "p2"}, "p2": {"type": "lobby-out", "id": "p1"}}, "never asked, and gone"
    assert w.meet() == {}


def test_nobody_is_asked_while_the_blocks_cannot_be_read(w, monkeypatch):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    w.enter("p1", a); w.enter("p2", b)
    monkeypatch.setattr(w.dating, "apart", lambda i: None)
    assert {m["type"] for m in w.meet().values()} <= {"lobby-at"} and not w.lobby.meetings
    monkeypatch.undo()
    assert w.meet()["p1"]["date"] is True


def test_a_block_here_counts_in_dating_and_can_be_taken_back(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    w.enter("p1", a); w.enter("p2", b)
    told = [m for to, m in w.say("p1", "block", id="p2") if to == "p1"][-1]
    assert told["id"] == b["id"] and a["id"] not in str(w.got["p2"])
    assert w.rows("SELECT from_id, to_id FROM dating_blocks") == [(a["id"], b["id"])]
    out = w.say("p1", "unblock", tag=told["tag"], id=told["id"])
    assert w.rows("SELECT * FROM dating_blocks") == [] and {m["type"] for _, m in out} == {"lobby-in"}


def test_a_report_from_the_square_and_after_a_walk(w):
    a = w.sign_up("Asha")
    w.enter("p1", a); w.enter("p2"); w.enter("p3")
    assert w.say("p1", "report", key=KEY.format("p1"), id="p2", reason="rude", note="Waved at me  all day", lines=[]) == [("p1", {"type": "lobby-reported", "ok": True})]
    w.meet(); room = w.go()["p1"]["room"]
    lines = [{"mine": False, "text": "bad words"}, {"mine": "x", "text": "no"}, 5]
    assert w.say("p9", "report", key=KEY.format("p2"), room=room, reason="threat", note="", lines=lines)[0][1]["ok"]
    rows = w.rows("SELECT from_id, from_name, to_id, to_name, reason, said FROM dating_reports ORDER BY id")
    assert rows == [(a["id"], "Asha", "", "p2", "rude", "[]"), ("", "p2", a["id"], "Asha", "threat", '[{"mine": false, "text": "bad words"}]')]
    ok = lambda **m: w.say("p3", "report", **{"key": KEY.format("p3"), "reason": "rude", "note": "", "lines": [], **m})[0][1]["ok"]  # noqa: E731
    assert not ok(room=room) and not ok(id="p3") and not ok(id="nobody") and not ok(id=["p1"]) and not ok(room=room, key=5)
    w.enter("p4")
    assert not ok(id="p4", reason="nonsense") and not ok(id="p4", reason=["rude"])
    assert [ok(id="p4") for _ in range(REPORTS_A_DAY + 1)] == [True] * REPORTS_A_DAY + [False]


def test_tags_are_still_not_keys(w):
    w.enter("p1"); w.enter("p2")
    assert KEY.format("p1") not in str(w.got["p2"]) and tag_of(KEY.format("p1")) not in str(w.got["p2"])


def test_a_drive_connects_two_with_profiles_and_can_be_reported_like_a_walk(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    w.enter("p1", a), w.enter("p2", b)
    w.meet()
    went = w.go("drive")
    assert {c: (m["place"], m["date"], m["profile"]) for c, m in went.items()} == {"p1": ("drive", None, b["id"]), "p2": ("drive", None, a["id"])}
    assert sorted(m["driver"] for m in went.values()) == [False, True], "one of them drives"
    assert len(w.rows("SELECT * FROM dating_choices WHERE choice = 'like'")) == 2
    assert w.lobby.trips[went["p1"]["room"]][1].keys() == {went["p1"]["tag"], went["p2"]["tag"]}


def test_friends_know_each_other_on_the_square_and_nobody_else_learns_it(w):
    a, b, c = w.sign_up("Asha"), w.sign_up("Bela"), w.sign_up("Chitra")
    w.enter("p3", c); w.enter("p1", a)
    assert w.dating.match(a["id"], b["id"]) and w.dating.friends(a["id"]) == {b["id"]}
    out = w.enter("p2", b)
    here = {p["id"]: p.get("friend") for p in next(m for to, m in out if to == "p2")["people"]}
    assert here == {"p1": a["id"], "p3": None}
    came = {to: m["person"].get("friend") for to, m in out if m["type"] == "lobby-in"}
    assert came == {"p1": b["id"], "p3": None}, "she was here before they connected"
    w.dating.block(a["id"], b["id"])
    assert w.dating.friends(a["id"]) == set() == w.dating.friends(b["id"])


def test_one_yes_alone_is_not_a_friend(w):
    a, b = w.sign_up("Asha"), w.sign_up("Bela")
    with db.connect(w.s.storage_dir) as con:
        con.execute("INSERT INTO dating_choices VALUES (?,?,'like','x')", (a["id"], b["id"]))
    w.enter("p1", a); assert "friend" not in str(w.enter("p2", b))
