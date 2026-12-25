"""The owner's page (app/admin.py): what it shows, and that friends cannot open it."""
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import admin, db, friends
from app.config import get_settings
from tests.test_friends import body, come, door, invite, join  # noqa: F401 (door is a fixture)

HERE, PASSWORD = "http://127.0.0.1:8030", "correct horse battery"


@pytest.fixture
def owner(settings):
    admin.set_password(settings.storage_dir, PASSWORD)
    app = admin.create_app()
    app.dependency_overrides = {get_settings: lambda: settings}
    return TestClient(app, base_url=HERE, headers={"Origin": HERE})


def sign_in(owner, password=PASSWORD):
    return owner.post("/login", json={"password": password})


def test_nothing_without_the_password(owner, settings):
    invite(settings, "Meera")
    page = owner.get("/")
    assert page.status_code == 200 and "Meera" not in page.text and "NONCE" not in page.text and page.headers["cache-control"] == "no-store"
    assert owner.get("/people").status_code == 401 and owner.get("/people", headers={"Cookie": "studio_admin=x"}).status_code == 401
    assert sign_in(owner, "wrong").status_code == 401 and owner.get("/people").status_code == 401
    r = sign_in(owner)
    assert r.status_code == 204 and "HttpOnly" in r.headers["set-cookie"] and "samesite=strict" in r.headers["set-cookie"].lower()
    assert owner.get("/people").json()["friends"][0]["name"] == "Meera"
    cookie = {"Cookie": f"studio_admin={owner.cookies['studio_admin']}"}
    assert owner.post("/logout").status_code == 204
    owner.cookies.clear()
    assert owner.get("/people", headers=cookie).status_code == 401, "the old cookie does not work after signing out"
    assert owner.get("/docs").status_code == 404 and owner.get("/openapi.json").status_code == 404


def test_signing_in_runs_out(owner, monkeypatch):
    monkeypatch.setattr(admin, "STAY", 0)
    token = re.search("studio_admin=([^;]+)", sign_in(owner).headers["set-cookie"])[1]
    assert owner.get("/people", headers={"Cookie": f"studio_admin={token}"}).status_code == 401


def test_guessing_is_slowed_down(owner, monkeypatch):
    assert [sign_in(owner, f"wrong {i}").status_code for i in range(admin.TRIES + 1)] == [401] * admin.TRIES + [429]
    assert sign_in(owner).status_code == 429, "also with the right one"
    monkeypatch.setattr(admin.time, "monotonic", lambda t=admin.time.monotonic() + admin.WAIT + 1: t)
    assert sign_in(owner).status_code == 204


def test_nothing_from_outside_this_computer(owner):
    sign_in(owner)
    assert owner.get("/people").status_code == 200 and owner.get("/people", headers={"Host": "localhost:8030"}).status_code == 200
    for h in ({"Host": "home.example.ngrok-free.app"}, {"Host": "127.0.0.1.evil.test"}, {"Host": ""}, *({name: "1.2.3.4"} for name in admin.FROM_OUTSIDE)):
        for path in ("/", "/people"):
            assert owner.get(path, headers=h).status_code == 403, (path, h)
    for origin in ("https://evil.test", "http://127.0.0.1:5173", "null"):
        assert owner.post("/login", json={"password": PASSWORD}, headers={"Origin": origin}).status_code == 403
    assert owner.post("/login", content=b"x" * (admin.MAX_BODY + 1)).status_code == 413
    r = sign_in(owner, "secret" * 100)
    assert r.status_code == 422 and "secret" not in r.text


def test_friends_and_the_app_do_not_have_it(owner, door, client, settings):  # noqa: F811
    come(door, invite(settings))
    assert "hello friends" in door.get("/").text, "a real guest"
    for path in ("/people", "/login", "/logout", "/admin", "/admin.html", "/api/admin", "/api/people"):
        assert door.get(path).status_code in (404, 405) and door.post(path, json={"password": PASSWORD}).status_code in (404, 405), path
        assert client.get(path).status_code in (404, 405), path
    for path in ("/people", "/login", "/admin"):
        door.cookies.clear()
        assert door.get(path).status_code == 401
    front = Path(__file__).resolve().parents[2] / "frontend"
    for f in [*(front / "src").rglob("*.js"), *front.glob("*.html"), *front.glob("*.js")]:
        text = f.read_text(encoding="utf-8")
        assert not re.search(r"\b8030\b|studio_admin|app\.admin", text), f


def test_who_is_here(owner, door, settings):  # noqa: F811
    join(door, invite(settings, "Meera"), name="Mira <b>")
    come(door, invite(settings, "Asha"))
    door.get("/api/health")
    invite(settings, "Ravi")
    invite(settings, "Old")
    with db.connect(settings.storage_dir) as con:
        con.execute("UPDATE dating_invites SET made_at = '2026-01-01T00:00:00+00:00' WHERE name = 'Old'")
    d = admin.people(settings.storage_dir)
    assert [(f["name"], f["state"], f["profile"], f["online"], f["browsers"]) for f in d["friends"]] == [
        ("Meera", "joined", "Mira <b>", True, 1), ("Asha", "opened", None, True, 1), ("Ravi", "waiting", None, False, 0), ("Old", "expired", None, False, 0)]
    assert d["home"] == [] and d["reports"] == 0
    later = admin.people(settings.storage_dir, datetime.now(timezone.utc) + timedelta(seconds=admin.ONLINE + 5))["friends"][0]
    assert not later["online"] and later["last_at"]


def test_deleted_home_and_private_things(owner, door, client, settings):  # noqa: F811
    r = join(door, invite(settings)).json()
    client.post("/api/dating/profiles", json=body("Home"))
    d = admin.people(settings.storage_dir)
    assert [p["profile"] for p in d["home"]] == ["Home"]
    text = str(d)
    assert r["key"] not in text and "1995" not in text and "Hyderabad" not in text and "hash" not in text
    assert door.delete(f"/api/dating/profiles/{r['profile']['id']}", headers={"X-Profile-Key": r["key"]}).status_code == 204
    assert admin.people(settings.storage_dir)["friends"][0]["state"] == "deleted"


def test_last_here_is_noted_now_and_then_and_never_in_the_way(door, settings, monkeypatch):  # noqa: F811
    come(door, invite(settings))
    last = lambda: admin.people(settings.storage_dir)["friends"][0]["last_at"]  # noqa: E731
    door.get("/api/health")
    first = last()
    door.get("/api/health")
    assert first and last() == first, "not written again within TRUST seconds"
    monkeypatch.setattr(friends, "TRUST", 0)
    con = sqlite3.connect(settings.storage_dir / "avatars.db", isolation_level=None)
    con.execute("BEGIN IMMEDIATE")  # another program is writing
    assert door.get("/api/health").status_code == 200 and last() == first
    con.execute("ROLLBACK")
    con.close()
    monkeypatch.setattr(friends, "_now", lambda: "2099-01-01T00:00:00+00:00")
    door.get("/api/health")
    assert last() == "2099-01-01T00:00:00+00:00"


def test_a_database_from_before(settings):
    settings.storage_dir.mkdir(parents=True)
    con = sqlite3.connect(settings.storage_dir / "avatars.db")
    con.execute("CREATE TABLE dating_visits (token_hash TEXT PRIMARY KEY, invite_id INTEGER NOT NULL, at TEXT NOT NULL)")
    con.execute("INSERT INTO dating_visits VALUES ('x', 1, '2026-12-24T00:00:00+00:00')")
    con.commit()
    con.close()
    with db.connect(settings.storage_dir) as con:
        con.execute("INSERT INTO dating_invites (name, code_hash, made_at) VALUES ('Meera', 'h', '2026-12-24T00:00:00+00:00')")
    f = admin.people(settings.storage_dir)["friends"][0]
    assert f["browsers"] == 1 and f["last_at"] is None and not f["online"]


def test_the_password(settings, monkeypatch, capsys):
    s = settings.storage_dir
    assert not admin.has_password(s) and not admin.right_password(s, "")
    for bad in ("short", "x" * 201):
        with pytest.raises(ValueError):
            admin.set_password(s, bad)
    admin.set_password(s, PASSWORD)
    assert admin.right_password(s, PASSWORD) and not admin.right_password(s, PASSWORD + " ") and PASSWORD not in (s / "admin.json").read_text()
    monkeypatch.setattr(admin, "get_settings", lambda: settings)
    monkeypatch.setattr(admin.sys.stdin, "isatty", lambda: True, raising=False)
    typed = iter(["another password", "another passw0rd", "another password", "another password"])
    monkeypatch.setattr(admin.getpass, "getpass", lambda _: next(typed))
    assert admin.main(["password"]) == 1 and admin.right_password(s, PASSWORD)
    assert admin.main(["password"]) == 0 and admin.right_password(s, "another password")
    assert admin.main(["nonsense"]) == 1
    monkeypatch.setattr(settings, "admin_port", settings.friends_port)
    assert admin.main([]) == 1 and "ADMIN_PORT" in capsys.readouterr().err
