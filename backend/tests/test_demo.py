"""The made-up people (app/demo.py, docs/DEMO_PEOPLE.md)."""

import asyncio
import json
import math
import random
from pathlib import Path

import pytest

from app import db, demo
from app.config import get_settings
from app.lobby import PEOPLE as PLACES
from app.lobby_dating import LobbyDating
from app.rooms import Hub, RoomServer
from test_dating import body


@pytest.fixture
def s(client):
    return client.app.dependency_overrides[get_settings]()


def me(client, **over):
    r = client.post("/api/dating/profiles", json=body(consent=True, city="Jaipur", travel_km=5, **over))
    assert r.status_code == 201, r.text
    return r.json()["profile"]["id"], {"X-Profile-Key": r.json()["key"]}


def seen(client, who):
    r = client.get(f"/api/dating/profiles/{who[0]}/people", headers=who[1]).json()
    return [p for k in ("suggestions", "matches") for p in r[k]]


def test_ten_complete_people_with_looks_the_card_keeps(client, s):
    assert demo.add(s) == 10 and demo.add(s) == 0
    assert [p["gender"] for p in demo.PEOPLE].count("man") == 4 and [p["gender"] for p in demo.PEOPLE].count("woman") == 6
    got = {p["display_name"]: p for p in seen(client, me(client, wants_genders=["man", "woman"], age_min=18, age_max=60, languages=["en"]))}
    assert len(got) == 10, "also far away"
    for p in demo.PEOPLE:
        card = got[p["slot"] + demo.MARK]
        assert card["avatar_look"] == demo.look_of(p), "nothing is dropped by the check"
        assert card["age"] == p["age"] and card["interests"] == p["interests"]
    assert len({p["look"]["ready_face"] for p in demo.PEOPLE}) == 10


def test_an_invited_friend_never_meets_one(client, s):
    demo.add(s)
    who = me(client, wants_genders=["man", "woman"], age_min=18, age_max=60, languages=["en"])
    with db.connect(s.storage_dir) as con:
        con.execute("INSERT INTO dating_invites (name, code_hash, made_at, user_id) VALUES ('x','x','2026-01-01',?)", (who[0],))
    assert seen(client, who) == []
    some = next(iter(demo.here(s).values()))[0]
    assert client.put(f"/api/dating/profiles/{who[0]}/choices/{some}", json={"choice": "like"}, headers=who[1]).status_code == 404


def test_they_like_back_and_answer_but_not_at_once(client, s, monkeypatch):
    demo.add(s)
    who = me(client, wants_genders=["man", "woman"], age_min=18, age_max=60, languages=["en"])
    for i, _ in demo.here(s).values():
        client.put(f"/api/dating/profiles/{who[0]}/choices/{i}", json={"choice": "like"}, headers=who[1])
    assert demo.friends_step(s, random.Random(1)) == 0
    monkeypatch.setattr(demo, "_age", lambda at: 1000)
    monkeypatch.setattr(demo, "LIKES_BACK", 1.0)
    demo.friends_step(s, random.Random(1))
    matches = client.get(f"/api/dating/profiles/{who[0]}/people", headers=who[1]).json()["matches"]
    assert len(matches) == 10
    url = f"/api/dating/profiles/{who[0]}/messages/{matches[0]['id']}"
    client.post(url, json={"text": "Are you real?"}, headers=who[1])
    assert demo.friends_step(s, random.Random(1)) == 1 and demo.friends_step(s, random.Random(1)) == 0, "one answer each"
    assert "demo person" in client.get(url, headers=who[1]).json()["messages"][-1]["text"]
    client.put(f"/api/dating/profiles/{who[0]}/blocks/{matches[1]['id']}", headers=who[1])
    assert demo.friends_step(s, random.Random(1)) == 0, "a block holds"


def test_every_ready_sentence_can_be_said():
    for p in demo.PEOPLE:
        for keys in demo.READY:
            for n in range(6):
                assert "{" not in demo.answer(p, f"Well, {keys[0]}!", random.Random(n))
        assert demo.answer(p, "What is this?", random.Random(1)).endswith("And you?")
        assert "hello" not in p["says"]
    assert "Hyderabad" in demo.answer(demo.PEOPLE[0], "Hi! Where are you from?", random.Random(1)), "the question, not only the greeting"
    assert demo.answer(demo.PEOPLE[0], "this thing", random.Random(1)) in demo.PEOPLE[0]["says"], "'hi' inside a word is no greeting"


def test_removing_takes_only_them(client, s):
    who = me(client, display_name="Real (demo)")
    demo.add(s)
    assert demo.remove(s) == 10 and demo.here(s) == {}
    with db.connect(s.storage_dir) as con:
        assert [r[0] for r in con.execute("SELECT id FROM users")] == [who[0]]


def test_a_place_stays_free_for_somebody_real():
    assert [demo.wanted(n) for n in range(7)] == [4, 4, 3, 2, 1, 0, 0]
    assert all(n + demo.wanted(n) < PLACES for n in range(PLACES))


def test_they_walk_round_the_fountain():
    w = demo.Walker(demo.PEOPLE[0], ("", ""), 0)
    w.send = lambda **m: None
    for n in range(200):
        pick = random.Random(n)
        spot = lambda: (lambda a, r: (r * math.sin(a), r * math.cos(a)))(pick.uniform(0, math.tau), pick.uniform(demo.INNER + 0.4, demo.OUTER))  # noqa: E731
        (x, z), to = spot(), spot()
        w.me = {"x": x, "z": z}
        for step in range(240):
            was = (w.me["x"], w.me["z"])
            if w.step_to(*to, demo.PACE * demo.TICK):
                break
            assert math.hypot(w.me["x"], w.me["z"]) > 2.2 and math.dist(was, (w.me["x"], w.me["z"])) < 0.5
        assert math.dist((w.me["x"], w.me["z"]), to) < 0.1


def test_on_the_real_square(client, s, monkeypatch):
    """They come in, are seen with their mark, wave back, and leave when many real people come."""
    demo.add(s)
    monkeypatch.setattr(demo.Walker, "__init__", (lambda init: lambda self, *a: (init(self, *a), setattr(self.pick, "random", lambda: 0.5))[0])(demo.Walker.__init__))

    async def go():
        room = RoomServer(Hub(dating=LobbyDating(s.storage_dir)), port=0)
        server = await room.start()
        s2 = s.model_copy(update={"rooms_port": room.port})
        them = asyncio.create_task(demo.world(s2))
        lobby = room.hub.lobby
        for _ in range(60):
            await asyncio.sleep(0.25)
            if len(lobby.people) == 4:
                break
        assert len(lobby.people) == 4 and all(p.name.endswith(demo.MARK) and p.profile and not p.open for p in lobby.people.values())
        assert all(len(json.dumps(p.avatar)) < 12000 and p.avatar["spec"]["ready_face"] for p in lobby.people.values())
        start = {i: (p.x, p.z) for i, p in lobby.people.items()}
        for n in range(3):
            lobby.enter(f"r{n}", {"key": f"{n}" * 20, "name": f"Real {n}", "avatar": {}, "open": True})
            room._deliver(lobby.enter(f"r{n}", {"key": f"{n}" * 20, "name": f"Real {n}", "avatar": {}, "open": True}))
            if n == 0:
                got = []
                deliver = room._deliver
                room._deliver = lambda out: (got.extend(m for _, m in out), deliver(out))[1]
                room._deliver(lobby.handle("r0", {"type": "lobby-sign", "sign": "heart"}))
                await asyncio.sleep(3)
                assert any(m["type"] == "lobby-sign" and m["sign"] == "heart" and m["id"] != "r0" for m in got), "answered"
            for _ in range(40):
                await asyncio.sleep(0.25)
                if len(lobby.people) <= demo.ROOM_FOR:
                    break
            assert len(lobby.people) <= demo.ROOM_FOR
        assert any(i in lobby.people and math.dist(at, (lobby.people[i].x, lobby.people[i].z)) > 0.5 for i, at in start.items()), "they walk"
        them.cancel()
        await asyncio.sleep(0.3)
        assert {p.name for p in lobby.people.values()} == {"Real 0", "Real 1", "Real 2"}
        server.close()

    asyncio.run(go())


def test_one_of_them_comes_to_somebody_alone_and_answers(monkeypatch):
    """In a hangout or a car: told of it on the square, asks to come along, shows themself, answers, and never goes to one of their own."""
    import asyncio
    from app import demo

    class Line:
        def is_closing(self):
            return False

    async def go():
        monkeypatch.setattr(demo, "COMES", (0, 0)); monkeypatch.setattr(demo, "STAY", (3, 3))
        w = demo.Walker(demo.PEOPLE[0], ("i", "k"), 0); sent = []
        w.send, w.writer, w.me = (lambda **m: sent.append(m)), Line(), "p1"
        w.hear({"type": "lobby-groups", "groups": [{"room": "OWN", "names": ["Mei (demo)"]}, {"room": "TWO", "names": ["A", "B"]}]})
        w.hear({"type": "lobby-cars", "cars": [{"room": "CAR", "name": "Asha"}]})
        assert w.lonely == {"CAR": "hop"}
        t = asyncio.create_task(w.company()); await asyncio.sleep(1.3)
        assert sent == [{"type": "lobby-hop", "room": "CAR"}] and demo.Walker.coming == {"CAR"}
        w.hear({"type": "lobby-go", "room": "CAR", "ticket": "t"}); w.hear({"type": "joined", "peers": ["p2"]})
        assert sent[1] == {"type": "join", "room": "CAR", "ticket": "t"} and sent[2]["data"]["profile"]["name"].endswith("(demo)")
        monkeypatch.setattr(w.pick, "uniform", lambda a, b: 0.1)
        w.beside.radio = True  # its own test below
        w.hear({"type": "relay", "from": "p2", "data": {"k": "e", "type": "chat", "text": "Are you real?"}}); await asyncio.sleep(0.3)
        assert "demo person" in sent[-1]["data"]["text"]
        for _ in range(2):
            w.hear({"type": "relay", "from": "p2", "data": {"k": "e", "type": "date", "data": {"ride": {"at": [0, 0, 0, 0, 0], "trip": {"to": None, "auto": False, "in": None}}}}})
        await asyncio.sleep(0.3)
        assert [m["data"]["data"]["ride"]["wish"] in demo.GOALS for m in sent if m.get("data", {}).get("type") == "date"] == [True], "asked once"
        def doing(**d):
            w.hear({"type": "relay", "from": "p2", "data": {"k": "e", "type": "date", "data": {"doing": {"is": "coffee", **d}}}})
        said = lambda: [m["data"]["data"]["doing"] for m in sent if "doing" in (m.get("data", {}).get("data") or {})]  # noqa: E731
        doing(ask=True); await asyncio.sleep(0.45); doing(cheers=True); await asyncio.sleep(0.25)
        assert said()[0] == {"is": "coffee", "yes": True} and any(d.get("choice") in demo.DRINKS for d in said()) and {"is": "coffee", "cheers": True} in said() and {"is": "coffee", "sip": True} in said()
        doing(stop=True); n = len(said()); await asyncio.sleep(0.25); assert len(said()) == n, "over is over"
        def visit(**d):
            w.hear({"type": "relay", "from": "p2", "data": {"k": "e", "type": "date", "data": {"visit": d}}})
        heard = lambda: [m["data"]["data"]["visit"] for m in sent if "visit" in (m.get("data", {}).get("data") or {})]  # noqa: E731
        walks = lambda: [m for m in sent if "walk" in (m.get("data", {}).get("data") or {})]  # noqa: E731
        visit(ask="yours"); await asyncio.sleep(0.35)
        assert heard()[0] == {"yes": True} and [d.get("part") for d in heard()[1:3]] == [0, 1] and heard()[3] == {"ready": True} and isinstance(heard()[1]["room"]["sample"], int) and walks()
        visit(gift="candle"); assert heard()[-1]["put"]["kind"] == "candle"
        visit(stop=True); n = len(walks()); await asyncio.sleep(0.25); assert len(walks()) == n, "home again"
        n = len(heard()); visit(ask="mine"); await asyncio.sleep(0.15); visit(part=0, room={}, pieces=[]); visit(part=1, room={}, pieces=[]); await asyncio.sleep(0.25)
        assert [d for d in heard()[n:] if "part" in d] == [] and heard()[n:][1] == {"ready": True} and heard()[-1]["gift"] in demo.GIFTS
        visit(stop=True)
        w.hear({"type": "peer-left", "id": "p2"}); await asyncio.wait_for(t, 6)
        assert sent[-1] == {"type": "leave"} and not demo.Walker.coming
    asyncio.run(go())


def test_nobody_leaves_in_the_middle_of_a_coffee(monkeypatch):
    class Me:
        sent = []
        pick = type("P", (), {"uniform": lambda self, a, b: 0, "choice": lambda self, x: x[0]})()

        def send(self, **m):
            self.sent.append(m["type"])

    async def go():
        real = asyncio.sleep
        monkeypatch.setattr(demo.asyncio, "sleep", lambda s: real(0.001))
        b = demo.Beside.__new__(demo.Beside)
        b.w, b.busy, b.others, b.met, b.tell = Me(), True, {"p2"}, True, lambda **m: None
        t = asyncio.create_task(b.stay())
        await real(0.05)
        assert "leave" not in Me.sent
        b.busy = False
        await asyncio.wait_for(t, 3)
        assert Me.sent[-1] == "leave"
    asyncio.run(go())


def test_nobody_is_called_away_from_a_ride():
    who = lambda beside: type("W", (), {"beside": beside})()  # noqa: E731
    assert demo.whose_turn({"a": (None, who(None), 9), "b": (None, who(object()), 1), "c": (None, who(None), 5)}) == ["c", "a"]


def test_a_friend_invited_home_says_yes_and_comes_to_that_room(monkeypatch):
    talk = (Path(__file__).parents[2] / "frontend/src/dating/talk.js").read_text("utf-8")
    assert "come over to my place? The code is" in talk
    m = demo.HOME.search("Would you like to come over to my place? The code is K7P 2QX.")
    assert "".join(m.groups()) == "K7P2QX" and not demo.HOME.search("Would you like to hang out with me as avatars? The code is K7P 2QX.")
    sent = []

    async def go():
        monkeypatch.setattr(demo.Walker, "send", lambda self, **m: sent.append(m))
        g = demo.Guest(demo.PEOPLE[0], ("a" * 32, "k"), 1, "K7P2QX")
        g.writer = type("W", (), {"is_closing": lambda self: False})()
        monkeypatch.setattr(g.pick, "uniform", lambda a, b: 0.1)
        jobs = [asyncio.create_task(c) for c in g.arrive()]
        assert sent == [{"type": "join", "room": "K7P2QX"}], "no lobby, no square"
        g.hear({"type": "joined", "peers": ["p1"]})
        await asyncio.sleep(0.05)
        visits = lambda: [m["data"]["data"]["visit"] for m in sent if "visit" in (m.get("data", {}).get("data") or {})]  # noqa: E731
        assert visits() == [{"come": True}]
        for n in (0, 1):
            g.hear({"type": "relay", "from": "p1", "data": {"k": "e", "type": "date", "data": {"visit": {"part": n, "room": {}, "pieces": []}}}})
        await asyncio.sleep(0.3)
        assert {"ready": True} in visits() and any("gift" in v for v in visits()) and not g.beside.knocks
        assert any("walk" in (m.get("data", {}).get("data") or {}) for m in sent)
        do = lambda **d: g.hear({"type": "relay", "from": "p1", "data": {"k": "e", "type": "date", "data": {"doing": {"is": "tea", **d}}}})  # noqa: E731
        do(ask=True)
        await asyncio.sleep(0.3)
        said = [m["data"]["data"]["doing"] for m in sent if "doing" in (m.get("data", {}).get("data") or {})]
        assert said[0] == {"is": "tea", "yes": True} and any(d.get("choice") in demo.TEAS for d in said)
        n = sum("walk" in (m.get("data", {}).get("data") or {}) for m in sent)
        await asyncio.sleep(0.25)
        assert sum("walk" in (m.get("data", {}).get("data") or {}) for m in sent) == n, "they stay on their seat"
        do(stop=True)
        assert g.beside.busy and not g.beside.tea, "the tea is over, the visit is not"
        for j in jobs:
            j.cancel()
    asyncio.run(go())


def test_one_of_them_puts_on_music_once_and_only_while_nobody_has(monkeypatch):
    """Riding along: a known station and a word about it; not when the other one chose, nor inside a place."""
    from app import demo

    def ride_with(*heard):
        w = demo.Walker(demo.PEOPLE[0], ("i", "k"), 0); sent = []
        w.send = lambda **m: sent.append(m["data"])
        b = demo.Beside(w)
        b.later, b.others = (lambda s, what, *a: what(*a) if what == b.tell_line else None), {"p2"}
        for d in heard:
            b.hear({"type": "relay", "from": "p2", "data": {"k": "e", "type": "date", "data": d}})
        b.tune(); b.tune()
        return sent

    trip = {"ride": {"at": [0, 0, 0, 0, 0], "trip": {"to": None, "auto": False, "in": None}}}
    music, line = ride_with(trip)
    on = music["data"]["music"]["on"]
    assert on in demo.STATIONS and music["data"]["music"] == {"on": on, "at": 0, "n": 1} and line["text"] == demo.STATIONS[on]
    assert ride_with(trip, {"music": {"on": "jazz", "at": 2, "n": 1}}) == []
    assert ride_with({"ride": {"at": [0, 0, 0, 0, 0], "trip": {"to": None, "auto": False, "in": "beach"}}}) == [] and ride_with() == []


def test_one_of_them_plays_a_whole_game_and_says_yes_to_a_selfie():
    w = demo.Walker(demo.PEOPLE[0], ("i", "k"), 0)
    sent = []
    w.send = lambda **m: sent.append(m["data"]["data"])
    b = demo.Beside(w)
    b.later = lambda s, what, *a: what(*a)
    hear = lambda **d: b.hear({"type": "relay", "from": "p2", "data": {"k": "e", "type": "date", "data": d}})  # noqa: E731
    hear(together={"selfie": "ask"})
    hear(ttt={"ask": 1})
    assert sent == [{"together": {"selfie": "yes"}}, {"ttt": {"yes": 1}}]
    for r in range(4):
        while not b.over():
            n = len(b.game)
            assert n % 2 == r % 2, "it is our turn"
            hear(ttt={"cell": next(c for c in range(9) if c not in b.game), "n": n, "round": r})
        assert sent[-1]["ttt"]["round"] == r and len(set(b.game)) == len(b.game)
        hear(ttt={"again": r + 1})
    hear(ttt={"no": 1})
    assert b.game is None


def test_asked_out_they_come_to_the_car_and_stay_until_the_goodbye(monkeypatch):
    talk = (Path(__file__).parents[2] / "frontend/src/dating/talk.js").read_text("utf-8")
    assert "Would you go on a date with me" in talk
    m = demo.DATE.search("Would you go on a date with me? A drive, then chai at the café. The code is K7P 2QX.")
    assert "".join(m.groups()) == "K7P2QX" and not demo.PLANNED.search(m.string)
    later = "Would you go on a date with me on 26 Dec 2026 at 20:00 (UTC+05:30)? A drive, then chai at the café."
    assert demo.PLANNED.search(later) and not demo.DATE.search(later)
    sent = []

    async def go():
        monkeypatch.setattr(demo.Walker, "send", lambda self, **m: sent.append(m))
        g = demo.Guest(demo.PEOPLE[0], ("a" * 32, "k"), 1, "K7P2QX", True)
        g.writer = type("W", (), {"is_closing": lambda self: False})()
        jobs = [asyncio.create_task(c) for c in g.arrive()]
        b = g.beside
        assert b.date and not b.knocks and b.asks, "they do not ask to go elsewhere"
        b.later = lambda s, what, *a: what(*a)
        g.hear({"type": "joined", "peers": ["p1"]})
        hear = lambda **d: g.hear({"type": "relay", "from": "p1", "data": {"k": "e", "type": "date", "data": d}})  # noqa: E731
        n = len(sent)
        for step in (1, 1, 2, 3, 4):
            hear(evening={"step": step, "place": "cafe", "rev": 0})
        assert sum(m.get("data", {}).get("type") == "chat" for m in sent[n:]) == 3 and b.date
        hear(evening={"step": 5, "place": "cafe", "rev": 0})
        assert not b.date and not any("visit" in (m.get("data", {}).get("data") or {}) for m in sent)
        for j in jobs:
            j.cancel()
    asyncio.run(go())


def test_on_the_square_the_nearest_of_them_answers_what_somebody_real_wrote(monkeypatch):
    sent = []

    async def go():
        monkeypatch.setattr(demo.Walker, "send", lambda self, **m: sent.append((self.p["slot"], m)))
        monkeypatch.setattr(asyncio.get_running_loop(), "call_later", lambda s, what, *a: what(*a))
        at = {"a": 1.0, "b": 4.0}
        people = {i: {"id": i, "name": demo.PEOPLE[n]["slot"] + demo.MARK, "x": x, "z": 0.0} for n, (i, x) in enumerate(at.items())} | {"me": {"id": "me", "name": "Asha", "x": 0.0, "z": 0.0}}
        for n, i in enumerate(at):
            g = demo.Walker(demo.PEOPLE[n], ("a" * 32, "k"), 1)
            g.writer = type("W", (), {"is_closing": lambda self: False})()
            g.hear({"type": "lobby", "you": dict(people[i]), "people": [dict(p) for k, p in people.items() if k != i]})
            g.hear({"type": "lobby-said", "id": "me", "text": "Hi, where are you from?"})
            g.hear({"type": "lobby-said", "id": "b" if i == "a" else "a", "text": "Hi"})  # they do not talk to each other without end
    asyncio.run(go())
    assert [(who, m["type"]) for who, m in sent] == [(demo.PEOPLE[0]["slot"], "lobby-say")] and sent[0][1]["text"]
