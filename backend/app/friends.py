"""The entrance for invited friends on other computers (docs/FRIENDS_ONLINE.md).

    cd backend
    .venv/bin/python -m app.friends

A program of its own, next to the usual backend and off unless started. It gives out the built page, Dating, the voices and the live rooms, and nothing else:
saved photos, 3D heads, the AI chat and the talking photo open without a password, so they are not here at all. A friend's own photo is measured and not kept
(app/friends_photo.py). It listens on this computer only (127.0.0.1);
ngrok gives it a public address. So nothing is shown without an invite (scripts/friends.py): opening one leaves a cookie in that browser, which every request
and every live room needs. An invite opens in a few browsers, makes one profile, and taking it back shuts all of them out.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import secrets
import sqlite3
import sys
import time
import urllib.request
from collections import deque
from datetime import datetime, timedelta, timezone
from http.cookies import CookieError, SimpleCookie
from pathlib import Path

from fastapi import Depends, FastAPI, Header, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.middleware.gzip import GZipMiddleware

from . import db, friends_photo, speech
from .config import API_SCHEMA, Settings, get_settings
from .dating import ProfileIn, SignUp, _error, _now, sign_up, update_profile
from .dating import router as dating_router
from .dating_matches import router as matches_router
from .dating_reports import router as reports_router
from .dating_reveal import Say as Ready
from .dating_reveal import router as reveal_router
from .dating_reveal import say as say_ready
from .dating_video import router as video_router

MAX_BODY = 64 * 1024  # a whole profile is about 10 KB
SPEECH_A_MINUTE = 60  # for all friends together: the voices are made by this computer
COOKIE, BROWSERS, OPEN_DAYS, KEEP_DAYS = "friend", 3, 7, 60  # an invite opens in so many browsers, for so many days; a browser stays in for so long
TRUST = 30.0  # seconds a cookie is not looked up again: so long someone shut out can still go on

GATE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>You are invited</title><style>body{font:17px/1.5 system-ui,sans-serif;background:radial-gradient(circle at 50% 0,#3a3024,#0f0e0d 65%) #0f0e0d;color:#f5f1ea;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box}
main{max-width:400px;padding:28px;border-radius:22px;background:#171513;border:1px solid #2e2a26;text-align:center}h1{font-size:24px;line-height:1.25;margin:10px 0}p{margin:0;color:#b0a89c}
b{display:block;font-size:44px;line-height:1.1}.w b{animation:w 1.2s ease-in-out infinite alternate}@keyframes w{to{transform:translateY(-8px)}}@media(prefers-reduced-motion:reduce){.w b{animation:none}}</style>
<main id="m"><b aria-hidden="true">\U0001F44B</b><h1 id="h">A place for invited friends</h1><p id="t" role="status">Here friends meet as 3D avatars. To come in, open the whole link you were sent, in Chrome or Safari. No link? Ask the friend who told you about it.</p></main>
<script>
const code = location.hash.match(/^#invite=([\\w-]{16,64})$/)?.[1], at = (id) => document.getElementById(id), show = (h, t) => { at('h').textContent = h; at('t').textContent = t; at('m').className = ''; };
addEventListener('hashchange', () => location.reload()); // the whole link opened in a tab that shows this page already
if (code) {
  history.replaceState(null, '', location.pathname); show('Welcome!', 'Opening your invitation. The first time can take a minute\\u2026'); at('m').className = 'w';
  fetch('/enter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
    .then((r) => { if (r.ok) location.reload(); else show('This invitation does not work any more', 'It may be too old, or opened in too many browsers. Please ask your friend for a new one.'); })
    .catch(() => show('That did not work', 'Please check your internet connection and open the link again.'));
}
</script></html>"""


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def make_invite(con, name: str) -> str:
    code = secrets.token_urlsafe(16)
    con.execute("INSERT INTO dating_invites (name, code_hash, made_at) VALUES (?,?,?)", (name, _hash(code), _now()))
    return code


def _take(s: Settings, invite: int) -> bool:
    """Uses the invite up, before the profile is made, so that two at once cannot both use it."""
    with db.connect(s.storage_dir) as con:
        return con.execute("UPDATE dating_invites SET used_at = ? WHERE id = ? AND used_at IS NULL", (_now(), invite)).rowcount == 1


def _settle(s: Settings, invite: int, user_id: str | None) -> None:
    """The profile was made; or it was not, and the invite can still make one."""
    with db.connect(s.storage_dir) as con:
        con.execute("UPDATE dating_invites SET user_id = ? WHERE id = ?" if user_id else "UPDATE dating_invites SET used_at = ? WHERE id = ?", (user_id, invite))


def enter(s: Settings, code: str) -> str | None:
    """What the browser keeps from now on, when the code opens."""
    since = (datetime.now(timezone.utc) - timedelta(days=OPEN_DAYS)).isoformat()
    with db.connect(s.storage_dir) as con:
        con.execute("BEGIN IMMEDIATE")
        r = con.execute("SELECT id FROM dating_invites WHERE code_hash = ? AND datetime(made_at) > datetime(?)", (_hash(code), since)).fetchone()
        if r is None or con.execute("SELECT COUNT(*) FROM dating_visits WHERE invite_id = ?", (r["id"],)).fetchone()[0] >= BROWSERS:
            return None
        token = secrets.token_urlsafe(32)
        con.execute("INSERT INTO dating_visits (token_hash, invite_id, at) VALUES (?,?,?)", (_hash(token), r["id"], _now()))
        return token


class Guests:
    """Which cookies belong to an invite that is still good."""

    def __init__(self, settings):
        self.settings, self.known = settings, {}  # settings () -> Settings; hash -> (when looked up, invite)

    def invite(self, cookie_header: str | None) -> int | None:
        try:
            token = SimpleCookie(cookie_header or "").get(COOKIE)
        except CookieError:
            return None
        if token is None or not 20 < len(token.value) < 100:
            return None
        h, t = _hash(token.value), time.monotonic()
        seen = self.known.get(h)
        if seen and t - seen[0] < TRUST:
            return seen[1]
        self.known = {k: v for k, v in self.known.items() if t - v[0] < TRUST}
        with db.connect(self.settings().storage_dir) as con:
            r = con.execute("SELECT i.id FROM dating_visits v JOIN dating_invites i ON i.id = v.invite_id WHERE v.token_hash = ?", (h,)).fetchone()
        if r is None:
            return None  # not kept: made-up cookies must not fill the memory
        self.known[h] = (t, r["id"])
        self._here(h)
        return r["id"]

    def _here(self, h: str) -> None:
        """For the owner's page (app/admin.py): this browser is here now. At most once in TRUST seconds, and never a reason to keep a friend waiting or out."""
        try:
            with db.connect(self.settings().storage_dir, timeout=0.2) as con:
                con.execute("UPDATE dating_visits SET last_at = ? WHERE token_hash = ?", (_now(), h))
        except sqlite3.OperationalError:  # someone else is writing: next time
            pass


class RoomLine(asyncio.Protocol):
    """A live room's line (WebSocket): uvicorn hands it over with its first request. A guest's is passed on to the room server as it is; others are refused."""

    def __init__(self, config, server_state, app_state=None):
        self.guests, self.port, self.lines = config.app.state.guests, config.app.state.rooms_port, server_state.connections
        self.browser = self.server = self.check = None
        self.waiting, self.begun, self.cookie = [], False, None

    def connection_made(self, transport):
        self.browser = transport
        self.lines.add(self)

    def data_received(self, data):
        if self.server:
            self.server.write(data)
        elif self.begun:
            self.waiting.append(data)
            if sum(map(len, self.waiting)) > MAX_BODY * 2:
                self.shutdown()
        else:
            self.begun = True
            self._begin(data)

    def _begin(self, head):
        lines = head.split(b"\r\n\r\n", 1)[0].decode("latin-1").split("\r\n")
        self.cookie = "; ".join(v.strip() for k, _, v in (x.partition(":") for x in lines[1:]) if k.strip().lower() == "cookie")
        path = lines[0].split(" ")[1].split("?")[0].rstrip("/")
        if path != "/rooms" or self.guests.invite(self.cookie) is None:
            self.browser.write(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            self.browser.close()
            return
        self.waiting.append(head)
        self.task = asyncio.ensure_future(self._connect())

    async def _connect(self):
        try:
            server, _ = await asyncio.get_running_loop().create_connection(lambda: _Back(self), "127.0.0.1", self.port)
        except OSError:
            self.shutdown()
            return
        if self.browser.is_closing():
            server.close()
            return
        self.server = server
        for data in self.waiting:
            server.write(data)
        self.waiting.clear()
        self._again()

    def _again(self):
        """Someone who was shut out does not stay in a room."""
        if self.guests.invite(self.cookie) is None:
            self.shutdown()
        else:
            self.check = asyncio.get_running_loop().call_later(TRUST, self._again)

    def pause_writing(self):  # the browser is slow: nothing more is read for it until it has caught up
        if self.server:
            self.server.pause_reading()

    def resume_writing(self):
        if self.server:
            self.server.resume_reading()

    def eof_received(self):
        return False

    def connection_lost(self, exc):
        self.lines.discard(self)
        if self.check:
            self.check.cancel()
        if self.server:
            self.server.close()

    def shutdown(self):
        self.browser.close()


class _Back(asyncio.Protocol):
    def __init__(self, line: RoomLine):
        self.line = line

    def data_received(self, data):
        self.line.browser.write(data)

    def pause_writing(self):
        self.line.browser.pause_reading()

    def resume_writing(self):
        self.line.browser.resume_reading()

    def connection_lost(self, exc):
        self.line.browser.close()


class Code(BaseModel):
    code: str = Field(max_length=64)


def create_app(page: Path) -> FastAPI:
    app = FastAPI(title="Avatar Studio for friends", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.guests = Guests(lambda: app.dependency_overrides.get(get_settings, get_settings)())
    app.state.rooms_port = get_settings().rooms_port
    spoken: deque[float] = deque()

    @app.middleware("http")
    async def limits(request: Request, call_next):
        if request.method not in ("GET", "HEAD", "DELETE"):
            size = request.headers.get("content-length", "")
            if not size.isdigit():
                return _error(411, "length_required", "The size of the message is missing.")
            if int(size) > (friends_photo.MAX_PHOTO if request.method == "POST" and request.url.path == friends_photo.PATH else MAX_BODY):
                return _error(413, "too_big", "That is too much at once.")
        request.state.invite = await run_in_threadpool(app.state.guests.invite, request.headers.get("cookie"))
        if request.state.invite is not None or (request.method == "POST" and request.url.path == "/enter"):
            r = await call_next(request)
        elif request.method == "GET" and request.url.path == "/":
            r = HTMLResponse(GATE, status_code=401, headers={"Cache-Control": "no-store"})
        else:
            r = _error(401, "invite_needed", "This is for invited friends. Please open the link you were sent.")
        r.headers["X-Robots-Tag"] = "noindex"
        r.headers["X-Content-Type-Options"] = "nosniff"
        r.headers["X-Frame-Options"] = "DENY"
        r.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith(("/assets/", "/models/", "/ui/", "/audio/")) and r.status_code == 200:  # /assets/ has a new name after every change
            r.headers["Cache-Control"] = f"private, max-age={365 * 86400}, immutable" if request.url.path.startswith("/assets/") else f"private, max-age={7 * 86400}"
        elif r.headers.get("content-type", "").startswith("text/html"):
            r.headers.setdefault("Cache-Control", "no-cache")  # after an update friends get the new page
        return r

    app.add_middleware(GZipMiddleware, minimum_size=1000)  # the free ngrok address may carry only so much a month

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        return _error(422, "invalid_request", "; ".join(f"{'.'.join(str(p) for p in e['loc'] if p != 'body')}: {e['msg']}" for e in exc.errors()))

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "app": "Avatar Studio", "version": get_settings().version, "schema": API_SCHEMA}

    @app.post("/enter", status_code=204)
    def come_in(body: Code, s: Settings = Depends(get_settings)) -> Response:
        token = enter(s, body.code)
        if token is None:
            return _error(403, "invite_needed", "This invitation does not work any more.")
        r = Response(status_code=204)
        r.set_cookie(COOKIE, token, max_age=KEEP_DAYS * 86400, secure=True, httponly=True, samesite="lax")
        return r

    @app.get("/rooms/info")
    def rooms_info():
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{app.state.rooms_port}/rooms/info", timeout=3) as r:
                return {"rooms": True, "capacity": json.load(r)["capacity"]}
        except (OSError, ValueError, KeyError):
            return _error(503, "no_rooms", "Live rooms are not running now.")

    # these come before the routers, so they stand in for the ones of the same address there
    @app.post("/api/dating/profiles", status_code=201)
    def join(body: SignUp, request: Request, s: Settings = Depends(get_settings)):
        invite = request.state.invite
        body.avatar_id = None  # an avatar id opens a photo on this computer
        if not _take(s, invite):
            return _error(403, "invite_used", "Your invitation has already made a profile. Ask your friend for a new one if you lost it.")
        made = None
        try:
            made = sign_up(body, s)
        finally:
            _settle(s, invite, made["profile"]["id"] if isinstance(made, dict) else None)
        return made

    @app.put("/api/dating/profiles/{user_id}")
    def change(user_id: str, body: ProfileIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
        body.avatar_id = None
        return update_profile(user_id, body, s, x_profile_key)

    # the face reveal with the camera only: its picture goes from page to page and never comes here; no photo is offered, taken or sent
    @app.get("/api/dating/profiles/{user_id}/reveal/{other_id}/photo")
    @app.get("/api/dating/profiles/{user_id}/reveal/{other_id}/preview")
    def no_photos(user_id: str, other_id: str):
        return _error(404, "not_here", "Photos are not shown here.")

    @app.put("/api/dating/profiles/{user_id}/reveal/{other_id}")
    def ready(user_id: str, other_id: str, body: Ready, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
        return _error(409, "no_photo", "There is no photo to show here. You can use your camera.") if body.how == "photo" else say_ready(user_id, other_id, body, s, x_profile_key)

    for router in (dating_router, matches_router, reports_router, video_router, reveal_router):
        app.include_router(router)

    app.include_router(friends_photo.create_router())  # a photo is measured in memory and given back as an avatar; nothing is kept

    app.get("/api/speech/voices")(speech.list_voices)

    @app.post("/api/speech")
    def say(req: speech.SpeechRequest, s: Settings = Depends(get_settings), engine: speech.SpeechEngine = Depends(speech.get_engine)):
        now = time.monotonic()
        while spoken and now - spoken[0] > 60:
            spoken.popleft()
        if len(spoken) >= SPEECH_A_MINUTE:
            return _error(429, "busy", "The voices are busy. Try again in a moment.")
        spoken.append(now)
        req.avatar_id = None
        return speech.create_speech(req, s, engine)

    app.get("/api/speech/{speech_id}/audio")(speech.get_audio)
    app.delete("/api/speech/{speech_id}", status_code=204)(speech.delete_speech)

    @app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "DELETE"], include_in_schema=False)
    def not_here(rest: str) -> JSONResponse:
        return _error(404, "not_here", "That is not part of the friends' page.")

    if (page / "index.html").is_file():
        app.mount("/", StaticFiles(directory=page, html=True))
    else:
        @app.get("/")
        def no_page() -> HTMLResponse:
            return HTMLResponse("<p>The page is not ready yet.</p>", status_code=503)
    return app


def main() -> int:
    import uvicorn

    s = get_settings()
    if not (s.friends_page / "index.html").is_file():
        print("The friends' page is not built yet. In the frontend folder: npm run build:friends", file=sys.stderr)
        return 1
    print(f"The friends' entrance is open on this computer: http://127.0.0.1:{s.friends_port}  (Ctrl+C closes it; docs/FRIENDS_ONLINE.md)")
    uvicorn.run(create_app(s.friends_page), host="127.0.0.1", port=s.friends_port, access_log=False, log_level="warning", http="h11", ws=RoomLine,
                timeout_keep_alive=120)  # longer than the proxy in front keeps a line open, or a request can meet one that is just being closed
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
