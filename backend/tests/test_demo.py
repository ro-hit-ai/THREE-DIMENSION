"""The made-up people (app/demo.py, docs/DEMO_PEOPLE.md)."""

import asyncio
import json
import math
import random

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
