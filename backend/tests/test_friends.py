"""The entrance for invited friends (app/friends.py) and its script."""
import asyncio
import json
import re

import pytest
import uvicorn
from fastapi.testclient import TestClient

from app import dating_options as opt
from app import db, friends
from app.config import get_settings
from app.rooms import RoomServer
from app.speech import get_engine
from scripts.friends import main as script
from tests.conftest import make_image, to_bytes

URL = "https://home.example.ngrok-free.app"


@pytest.fixture
def door(settings, engine, tmp_path):
    page = tmp_path / "page"
    page.mkdir()
    (page / "index.html").write_text("<p>hello friends</p>")
    app = friends.create_app(page)
    app.dependency_overrides = {get_settings: lambda: settings, get_engine: lambda: engine}
    return TestClient(app, base_url=URL)  # https: the cookie is sent over nothing else


def body(name="Meera", **more):
    answers = [{"question_id": q["id"], "answer": q["answers"][0]["id"], "accepted": [a["id"] for a in q["answers"]], "importance": "somewhat"} for q in opt.QUESTIONS]
    return {"display_name": name, "birth_date": "1995-01-01", "gender": "woman", "wants_genders": ["woman"], "age_min": opt.MIN_AGE, "age_max": opt.MAX_AGE, "city": "Hyderabad", "travel_km": 50,
            "languages": ["en"], "intent": "serious", "answers": answers, "interests": ["music", "coffee", "chess"], "consent": True, **more}


def invite(settings, name="Meera"):
    return re.search(rf"^{URL}/#invite=([\w-]{{22}})$", script(["add", name, URL + "/anything"], settings.storage_dir), re.M)[1]


def come(door, code):
    door.cookies.clear()
    return door.post("/enter", json={"code": code})


def join(door, code, **more):
    assert come(door, code).status_code == 204
    return door.post("/api/dating/profiles", json=body(**more))


@pytest.fixture
def inside(door, settings):
    assert come(door, invite(settings)).status_code == 204
    return door


def test_without_an_invite_there_is_only_the_gate(door, settings):
    r = door.get("/")
    assert r.status_code == 401 and "hello friends" not in r.text and "invited friends" in r.text and r.headers["x-robots-tag"] == "noindex" and r.headers["cache-control"] == "no-store"
    for path in ("/index.html", "/assets/x.js", "/api/health", "/api/dating/options", "/api/speech/voices", "/rooms/info", "/enter"):
        assert (r := door.get(path)).status_code == 401 and r.json()["error"]["code"] == "invite_needed", path
    assert door.post("/api/dating/profiles", json=body()).status_code == 401 and door.post("/api/speech", json={"text": "hello"}).status_code == 401
    for made_up in ("x", "a" * 43, "a" * 5000):
        assert door.get("/api/health", headers={"Cookie": f"friend={made_up}"}).status_code == 401
    assert come(door, "nonsense-nonsense-1234").status_code == 403 and door.post("/enter", json={"code": "x" * 65}).status_code == 422
    r = come(door, code := invite(settings))
    assert r.status_code == 204 and all(x in r.headers["set-cookie"] for x in ("HttpOnly", "Secure", "SameSite=lax"))
    assert "hello friends" in door.get("/").text and door.get("/api/health").status_code == 200
    with db.connect(settings.storage_dir) as con:
        kept = str([tuple(r) for t in ("dating_invites", "dating_visits") for r in con.execute(f"SELECT * FROM {t}")])
    assert code not in kept and door.cookies["friend"] not in kept, "only hashes are kept"


def test_an_invite_opens_in_a_few_browsers_for_a_week(door, settings):
    code = invite(settings)
    assert [come(door, code).status_code for _ in range(friends.BROWSERS + 1)] == [204] * friends.BROWSERS + [403]
    code = invite(settings)
    with db.connect(settings.storage_dir) as con:
        con.execute("UPDATE dating_invites SET made_at = '2026-01-01T00:00:00+00:00'")
    assert come(door, code).status_code == 403


def test_a_link_opened_in_a_tab_that_shows_the_gate_is_read(door):
    assert "addEventListener('hashchange'" in door.get("/").text


def test_an_invite_makes_one_profile(door, settings):
    code = invite(settings)
    assert join(door, code, birth_date="2020-01-01").status_code == 422
    assert door.post("/api/dating/profiles", json=body(consent=False)).status_code == 400
    r = door.post("/api/dating/profiles", json=body())
    assert r.status_code == 201 and r.json()["key"], "a refused form does not use the invite up"
    assert (r := join(door, code)).status_code == 403 and r.json()["error"]["code"] == "invite_used", "nor does another browser make a second one"
    assert "No. 1  Meera: joined as Meera" in script([], settings.storage_dir)


def test_nothing_else_of_the_backend_is_here(inside, client):
    door = inside
    others = set(client.app.openapi()["paths"])
    here = set(door.app.openapi()["paths"]) - {"/", "/enter", "/rooms/info"}
    assert here - others == {"/api/photo-avatar"}, "a photo is measured and not kept: test_friends_photo.py"
    assert {p.split("/")[2] for p in here} == {"health", "dating", "speech", "photo-avatar"} and not any("photos" in p for p in here)
    for path in ("/api/avatars/" + "0" * 32, "/api/heads", "/api/chat/status", "/api/talking/status", "/docs", "/openapi.json"):
        assert door.get(path).status_code == 404
    assert door.delete("/api/speech").status_code in (404, 405), "one friend does not delete everybody's sound"
    assert door.get("/../../storage/avatars.db").status_code == 404 and door.get("/%2e%2e/%2e%2e/pytest.ini").status_code == 404


def test_a_photo_cannot_be_linked_from_outside(door, settings, upload):
    avatar = upload(to_bytes(make_image())).json()["id"]
    r = join(door, invite(settings), avatar_id=avatar).json()
    me, key = r["profile"]["id"], {"X-Profile-Key": r["key"]}
    assert r["profile"]["avatar_id"] is None
    r = door.put(f"/api/dating/profiles/{me}", json=body(name="Mira", avatar_id=avatar), headers=key)
    assert r.status_code == 200 and r.json()["display_name"] == "Mira" and r.json()["avatar_id"] is None
    assert door.put(f"/api/dating/profiles/{me}", json=body(), headers={"X-Profile-Key": "wrong"}).status_code == 403


def test_a_friend_and_someone_at_home_match_and_write(door, client, settings):
    a, b = join(door, invite(settings)).json(), client.post("/api/dating/profiles", json=body("Home")).json()
    A, B = (f"/api/dating/profiles/{x['profile']['id']}" for x in (a, b))
    ka, kb = ({"X-Profile-Key": x["key"]} for x in (a, b))
    assert [p["display_name"] for p in door.get(A + "/people", headers=ka).json()["suggestions"]] == ["Home"]
    door.put(f"{A}/choices/{b['profile']['id']}", json={"choice": "like"}, headers=ka)
    assert client.put(f"{B}/choices/{a['profile']['id']}", json={"choice": "like"}, headers=kb).json()["matched"]
    assert door.post(f"{A}/messages/{b['profile']['id']}", json={"text": "hi"}, headers=ka).status_code == 201
    assert client.get(f"{B}/messages/{a['profile']['id']}", headers=kb).json()["messages"][0]["text"] == "hi"


def test_the_face_reveal_is_with_the_camera_only(door, client, settings, upload):
    photo = upload(to_bytes(make_image()), consent="true").json()["id"]
    code = invite(settings)
    r = join(door, code, wants_genders=["man", "woman"]).json()
    me, key = r["profile"]["id"], {"X-Profile-Key": r["key"]}
    r = client.post("/api/dating/profiles", json=body("Asha", wants_genders=["man", "woman"], avatar_id=photo)).json()
    home, home_key = r["profile"]["id"], {"X-Profile-Key": r["key"]}
    door.put(f"/api/dating/profiles/{me}/choices/{home}", json={"choice": "like"}, headers=key)
    client.put(f"/api/dating/profiles/{home}/choices/{me}", json={"choice": "like"}, headers=home_key)
    out, at_home = f"/api/dating/profiles/{me}/reveal/{home}", f"/api/dating/profiles/{home}/reveal/{me}"
    assert door.get(out, headers=key).json() == {"mine": False, "both": False, "my_photo": False}
    with db.connect(settings.storage_dir) as con:  # even if a photo were linked to the friend's profile somehow
        con.execute("UPDATE users SET avatar_id = ? WHERE id = ?", (photo, me))
    assert door.get(out, headers=key).json()["my_photo"] is client.get(at_home, headers=home_key).json()["my_photo"] is False, "nor is the one at home offered theirs"
    for c, path, k in ((door, out, key), (client, at_home, home_key)):
        assert (r := c.put(path, json={"say": "yes", "how": "photo"}, headers=k)).status_code == 409 and r.json()["error"]["code"] == "no_photo"
    assert client.put(at_home, json={"say": "yes", "how": "camera"}, headers=home_key).json()["mine"] is True
    assert door.get(out, headers=key).json() == {"mine": False, "both": False, "my_photo": False}
    assert door.put(out, json={"say": "yes", "how": "camera"}, headers=key).json() == {"mine": True, "both": True, "my_photo": False, "theirs_how": "camera"}
    for c, path, k in ((door, out, key), (client, at_home, home_key)):
        for end in ("photo", "preview"):
            assert (r := c.get(f"{path}/{end}", headers=k)).status_code in (403, 404) and "image" not in r.headers["content-type"], (path, end)
    assert door.put(out, json={"say": "no"}, headers=key).json()["both"] is False and client.get(at_home, headers=home_key).json()["mine"] is False
    assert door.put(out, json={"say": "yes", "how": "camera"}).status_code in (401, 403, 404), "without the profile's key"
    door.cookies.clear()  # a stranger, even with the key
    for path in (out, f"{out}/photo", f"{out}/preview"):
        assert (r := door.get(path, headers=key)).status_code == 401 and r.json()["error"]["code"] == "invite_needed"
    assert door.put(out, json={"say": "yes", "how": "camera"}, headers=key).status_code == 401


def test_the_page_and_the_limits(inside, monkeypatch):
    door = inside
    r = door.get("/")
    assert "hello friends" in r.text and r.headers["cache-control"] == "no-cache" and r.headers["x-frame-options"] == "DENY"
    assert door.post("/api/speech", content=b"x" * (friends.MAX_BODY + 1)).status_code == 413
    assert door.post("/api/speech", content=iter([b"{}"])).status_code == 411
    monkeypatch.setattr(friends, "SPEECH_A_MINUTE", 2)
    assert [door.post("/api/speech", json={"text": "hello", "avatar_id": "0" * 32}).status_code for _ in range(3)] == [200, 200, 429]


def test_without_a_built_page(settings, tmp_path):
    app = friends.create_app(tmp_path)
    app.dependency_overrides = {get_settings: lambda: settings}
    door = TestClient(app, base_url=URL)
    come(door, invite(settings))
    assert door.get("/").status_code == 503


def test_taking_an_invite_back(door, settings, monkeypatch):
    s = settings.storage_dir
    code = invite(settings, "Asha")
    come(door, code)
    assert door.get("/api/health").status_code == 200
    assert "no longer works" in script(["remove", "1"], s)
    assert door.post("/api/dating/profiles", json=body()).status_code == 403
    monkeypatch.setattr(friends, "TRUST", 0)
    assert door.get("/api/health").status_code == 401 and come(door, code).status_code == 403
    r = join(door, invite(settings)).json()
    n = re.search(r"No\. (\d+)  Meera", script([], s))[1]
    assert "add: yes" in script(["remove", n], s) and "joined" in script([], s)
    assert "is removed" in script(["remove", n, "yes"], s) and door.get("/").status_code == 401
    assert script([], s) == "Nobody is invited yet."
    with db.connect(s) as con:
        assert con.execute("SELECT COUNT(*) FROM users WHERE id = ?", (r["profile"]["id"],)).fetchone()[0] == 0
    assert "https://" in script(["add", "X", "http://plain"], s) and script(["remove", "x"], s).startswith("Invites for friends")


def test_live_rooms_through_the_entrance(door, settings, monkeypatch):
    """The real room server behind the real entrance, over real sockets."""
    monkeypatch.setattr(friends, "TRUST", 0.3)
    come(door, invite(settings))
    good = f"friend={door.cookies['friend']}"

    async def shake(port, cookie, path="/rooms", origin="http://friends.test"):
        r, w = await asyncio.open_connection("127.0.0.1", port)
        w.write((f"GET {path} HTTP/1.1\r\nHost: friends.test\r\nOrigin: {origin}\r\nCookie: a=b; {cookie}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                 "Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n").encode())
        head = await asyncio.wait_for(r.readuntil(b"\r\n\r\n"), 5)
        return int(head.split()[1]), r, w

    async def go():
        rooms = RoomServer(port=0)
        back = await rooms.start()
        door.app.state.rooms_port = rooms.port
        server = uvicorn.Server(uvicorn.Config(door.app, port=0, log_level="warning", http="h11", ws=friends.RoomLine))
        task = asyncio.create_task(server.serve())
        while not server.started:
            await asyncio.sleep(0.01)
        port = server.servers[0].sockets[0].getsockname()[1]
        try:
            assert (await shake(port, "friend=" + "a" * 43))[0] == 403 and (await shake(port, "x=y"))[0] == 403
            assert (await shake(port, good, "/api/health"))[0] == 403
            assert (await shake(port, good, origin="https://elsewhere.test"))[0] == 403, "another site's page"
            assert not rooms.clients
            status, r, w = await shake(port, good)
            assert status == 101
            w.write(encode(b'{"type": "create"}'))
            head = await asyncio.wait_for(r.readexactly(2), 5)
            answer = json.loads(await r.readexactly(head[1]))
            assert answer["type"] == "joined" and "here" not in answer
            assert len(rooms.clients) == 1 and not rooms.hub.here, "a friend is not taken for someone at this computer"
            await asyncio.sleep(0.8)
            assert len(rooms.clients) == 1, "a guest stays"
            script(["remove", "1"], settings.storage_dir)
            await asyncio.wait_for(r.read(), 5)
            await asyncio.sleep(0.2)
            assert not rooms.clients, "who is shut out leaves the room"
            w.close()
        finally:
            server.should_exit = True
            await asyncio.wait_for(task, 10)
            back.close()

    def encode(data):
        mask = b"\1\2\3\4"
        return bytes([0x81, 0x80 | len(data)]) + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(data))

    asyncio.run(go())
