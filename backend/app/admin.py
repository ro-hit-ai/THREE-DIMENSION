"""The owner's page: who was invited, who joined, who is there now (docs/ADMIN.md).

    cd backend
    .venv/bin/python -m app.admin               opens it on this computer; the first time it asks for a new password
    .venv/bin/python -m app.admin password      changes the password

A program of its own, off unless started, and no part of the page friends get (app/friends.py): that one has neither its address nor its code. It listens on
this computer only, answers nothing that came through a tunnel such as ngrok, and shows nothing without the password. It only reads: no messages, no answers.
"""

from __future__ import annotations

import asyncio
import getpass
import hashlib
import hmac
import json
import os
import secrets
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from . import db
from .config import Settings, get_settings
from .dating import _error
from .friends import OPEN_DAYS

HOST, COOKIE, STAY = "127.0.0.1", "studio_admin", 12 * 3600  # signed in for so many seconds, or until the program is closed
SHORTEST, LONGEST = 10, 200  # characters of the password
TRIES, WAIT = 5, 60.0  # after so many wrong passwords in a row, nobody can try for so many seconds
ONLINE = 150  # seconds: a friend's open page asks for something at least once a minute (HEALTH_SECONDS in frontend/src/friends.js)
MAX_BODY = 4096
PAGE = Path(__file__).with_name("admin.html")
FROM_OUTSIDE = ("x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "forwarded")  # what a tunnel or proxy adds


# --- the password: only a salted hash is kept, in storage/ (git-ignored) ---

def _file(storage: Path) -> Path:
    return storage / "admin.json"


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def set_password(storage: Path, password: str) -> None:
    if not SHORTEST <= len(password) <= LONGEST:
        raise ValueError(f"The password needs {SHORTEST} to {LONGEST} characters.")
    storage.mkdir(parents=True, exist_ok=True)
    salt, new = secrets.token_bytes(16), _file(storage).with_suffix(".new")
    new.write_text(json.dumps({"salt": salt.hex(), "hash": _scrypt(password, salt).hex()}), encoding="utf-8")
    os.replace(new, _file(storage))


def has_password(storage: Path) -> bool:
    return _file(storage).is_file()


def right_password(storage: Path, password: str) -> bool:
    try:
        kept = json.loads(_file(storage).read_text(encoding="utf-8"))
        return hmac.compare_digest(_scrypt(password, bytes.fromhex(kept["salt"])), bytes.fromhex(kept["hash"]))
    except (OSError, ValueError, KeyError, TypeError):
        return False


# --- what the page shows ---

def people(storage: Path, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    with db.connect(storage) as con:
        invited = con.execute(
            "SELECT i.id, i.name, i.made_at, i.used_at, u.display_name, u.created_at AS joined_at, COUNT(v.token_hash) AS browsers, MIN(v.at) AS opened_at,"
            " MAX(v.last_at) AS last_at FROM dating_invites i LEFT JOIN users u ON u.id = i.user_id LEFT JOIN dating_visits v ON v.invite_id = i.id"
            " GROUP BY i.id ORDER BY i.id").fetchall()
        home = con.execute("SELECT display_name, created_at FROM users WHERE id NOT IN (SELECT user_id FROM dating_invites WHERE user_id IS NOT NULL)"
                           " AND id NOT IN (SELECT user_id FROM dating_demo)"
                           " ORDER BY created_at").fetchall()
        reports = con.execute("SELECT COUNT(*) FROM dating_reports WHERE done = 0").fetchone()[0]

    def state(r) -> str:
        if r["display_name"]:
            return "joined"
        if r["used_at"]:
            return "deleted"
        if r["browsers"]:
            return "opened"
        return "expired" if now - datetime.fromisoformat(r["made_at"]) >= timedelta(days=OPEN_DAYS) else "waiting"

    friends = [{"id": r["id"], "name": r["name"], "profile": r["display_name"], "state": state(r), "invited_at": r["made_at"], "opened_at": r["opened_at"],
                "joined_at": r["joined_at"], "browsers": r["browsers"], "last_at": r["last_at"],
                "online": bool(r["last_at"]) and now - datetime.fromisoformat(r["last_at"]) < timedelta(seconds=ONLINE)} for r in invited]
    return {"now": now.isoformat(), "friends": friends, "home": [{"profile": r["display_name"], "joined_at": r["created_at"]} for r in home], "reports": reports}


class Password(BaseModel):
    password: str = Field(max_length=LONGEST)


def create_app() -> FastAPI:
    app = FastAPI(title="Owner's page", docs_url=None, redoc_url=None, openapi_url=None)
    signed_in: dict[str, float] = {}  # hash of the cookie -> until when; gone when the program is closed
    wrong = {"n": 0, "until": 0.0}
    one = asyncio.Lock()  # one password at a time, so that many at once do not get more tries

    def _key(request: Request) -> str:
        return hashlib.sha256(request.cookies.get(COOKIE, "").encode()).hexdigest()

    def known(request: Request) -> bool:
        return signed_in.get(_key(request), 0) > time.monotonic()

    @app.middleware("http")
    async def only_here(request: Request, call_next):
        # The name is checked too: a tunnel, or another site that points its own name at this computer, comes with a different one.
        name = request.headers.get("host", "").rsplit(":", 1)[0]
        origin = request.headers.get("origin")
        if name not in ("127.0.0.1", "localhost") or any(h in request.headers for h in FROM_OUTSIDE):
            r = _error(403, "not_here", "Not available.")
        elif request.method == "POST" and origin != f"http://{request.headers['host']}":
            r = _error(403, "not_here", "Not available.")
        elif request.method == "POST" and not (request.headers.get("content-length", "").isdigit() and int(request.headers["content-length"]) <= MAX_BODY):
            r = _error(413, "too_big", "That is too much at once.")
        else:
            r = await call_next(request)
        r.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        r.headers["Cache-Control"] = "no-store"
        r.headers["X-Content-Type-Options"] = "nosniff"
        r.headers["Referrer-Policy"] = "no-referrer"
        return r

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError):
        return _error(422, "invalid_request", "That is not a password.")  # never repeats what was typed

    @app.get("/")
    def page() -> HTMLResponse:
        nonce = secrets.token_urlsafe(16)
        rules = f"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
        return HTMLResponse(PAGE.read_text(encoding="utf-8").replace("NONCE", nonce), headers={"Content-Security-Policy": rules})

    @app.post("/login", status_code=204)
    async def login(body: Password, s: Settings = Depends(get_settings)):
        async with one:
            if time.monotonic() < wrong["until"]:
                return _error(429, "wait", "Too many wrong passwords. Try again in a minute.")
            if not await asyncio.to_thread(right_password, s.storage_dir, body.password):
                wrong["n"] += 1
                if wrong["n"] >= TRIES:
                    wrong.update(n=0, until=time.monotonic() + WAIT)
                return _error(401, "wrong", "That is not the password.")
            wrong["n"] = 0
        now, token = time.monotonic(), secrets.token_urlsafe(32)
        for old in [k for k, until in signed_in.items() if until <= now]:
            del signed_in[old]
        signed_in[hashlib.sha256(token.encode()).hexdigest()] = now + STAY
        r = Response(status_code=204)
        r.set_cookie(COOKIE, token, max_age=STAY, httponly=True, samesite="strict")
        return r

    @app.post("/logout", status_code=204)
    def logout(request: Request) -> Response:
        signed_in.pop(_key(request), None)
        r = Response(status_code=204)
        r.delete_cookie(COOKIE, httponly=True, samesite="strict")
        return r

    @app.get("/people")
    def get_people(request: Request, s: Settings = Depends(get_settings)):
        return people(s.storage_dir) if known(request) else _error(401, "sign_in", "Please sign in.")

    return app


def ask_password(storage: Path) -> bool:
    if not sys.stdin.isatty():
        print("There is no password yet. Start this in a terminal window, where you can type one.", file=sys.stderr)
        return False
    first = getpass.getpass(f"New password for the owner's page (at least {SHORTEST} characters; it does not show while you type): ")
    if first != getpass.getpass("The same again: "):
        print("The two are not the same. Nothing was changed.", file=sys.stderr)
        return False
    try:
        set_password(storage, first)
    except ValueError as e:
        print(e, file=sys.stderr)
        return False
    return True


def main(args: list[str]) -> int:
    import uvicorn

    s = get_settings()
    if args == ["password"]:
        if not ask_password(s.storage_dir):
            return 1
        print("The password is changed. If the owner's page is running, close it and start it again to sign everyone out.")
        return 0
    if args:
        print(__doc__)
        return 1
    if s.admin_port == s.friends_port:
        print("ADMIN_PORT is the port of the friends' entrance. Choose another one.", file=sys.stderr)
        return 1
    if not has_password(s.storage_dir) and not ask_password(s.storage_dir):
        return 1
    print(f"The owner's page is open on this computer: http://{HOST}:{s.admin_port}  (Ctrl+C closes it). Never give this port to ngrok.")
    uvicorn.run(create_app(), host=HOST, port=s.admin_port, access_log=False, log_level="warning", proxy_headers=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
