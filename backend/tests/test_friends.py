"""The entrance for invited friends (app/friends.py) and its script."""
import re

import pytest
from fastapi.testclient import TestClient

from app import dating_options as opt
from app import db, friends
from app.config import get_settings
from app.speech import get_engine
from scripts.friends import main as script
from tests.conftest import make_image, to_bytes

URL = "https://home.example.ts.net"


@pytest.fixture
def door(settings, engine, tmp_path):
    page = tmp_path / "page"
    page.mkdir()
    (page / "index.html").write_text("<p>hello friends</p>")
    app = friends.create_app(page)
    app.dependency_overrides = {get_settings: lambda: settings, get_engine: lambda: engine}
    return TestClient(app)


def body(name="Meera", **more):
    answers = [{"question_id": q["id"], "answer": q["answers"][0]["id"], "accepted": [a["id"] for a in q["answers"]], "importance": "somewhat"} for q in opt.QUESTIONS]
    return {"display_name": name, "birth_date": "1995-01-01", "gender": "woman", "wants_genders": ["woman"], "age_min": opt.MIN_AGE, "age_max": opt.MAX_AGE, "city": "Hyderabad", "travel_km": 50,
            "languages": ["en"], "intent": "serious", "answers": answers, "interests": ["music", "coffee", "chess"], "consent": True, **more}


def invite(settings, name="Meera"):
    return re.search(rf"^{URL}/#invite=([\w-]{{22}})$", script(["add", name, URL + "/anything"], settings.storage_dir), re.M)[1]


def join(door, code, **more):
    return door.post("/api/dating/profiles", json=body(**more), headers={"X-Invite": code} if code else {})


def test_a_code_makes_one_profile(door, settings):
    for wrong in (None, "", "nonsense-nonsense-1234"):
        assert (r := join(door, wrong)).status_code == 403 and r.json()["error"]["code"] == "invite_needed"
    code = invite(settings)
    with db.connect(settings.storage_dir) as con:
        assert code not in str([tuple(r) for r in con.execute("SELECT * FROM dating_invites")]), "the code itself is not kept"
    assert join(door, code, birth_date="2020-01-01").status_code == 422
    assert join(door, code, consent=False).status_code == 400
    r = join(door, code)
    assert r.status_code == 201 and r.json()["key"], "a refused form does not use the code up"
    assert join(door, code).status_code == 403
    assert "No. 1  Meera: joined as Meera" in script([], settings.storage_dir)


def test_nothing_else_of_the_backend_is_here(door, client):
    others = set(client.app.openapi()["paths"])
    here = set(door.app.openapi()["paths"]) - {"/"}
    assert here <= others
    assert {p.split("/")[2] for p in here} == {"health", "dating", "speech"} and not any("photos" in p for p in here)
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


def test_the_page_and_the_limits(door, monkeypatch):
    r = door.get("/")
    assert "hello friends" in r.text and r.headers["cache-control"] == "no-cache" and r.headers["x-frame-options"] == "DENY"
    assert door.post("/api/speech", content=b"x" * (friends.MAX_BODY + 1)).status_code == 413
    assert door.post("/api/speech", content=iter([b"{}"])).status_code == 411
    monkeypatch.setattr(friends, "SPEECH_A_MINUTE", 2)
    assert [door.post("/api/speech", json={"text": "hello", "avatar_id": "0" * 32}).status_code for _ in range(3)] == [200, 200, 429]


def test_without_a_built_page(tmp_path):
    assert TestClient(friends.create_app(tmp_path)).get("/").status_code == 503


def test_taking_an_invite_back(door, settings):
    s = settings.storage_dir
    code = invite(settings, "Asha")
    assert "no longer works" in script(["remove", "1"], s) and join(door, code).status_code == 403
    r = join(door, invite(settings)).json()
    assert "add: yes" in script(["remove", "2"], s) and "joined" in script([], s)
    assert "is removed" in script(["remove", "2", "yes"], s)
    assert door.get(f"/api/dating/profiles/{r['profile']['id']}").status_code == 404 and script([], s) == "Nobody is invited yet."
    assert "https://" in script(["add", "X", "http://plain"], s) and script(["remove", "x"], s).startswith("Invites for friends")
