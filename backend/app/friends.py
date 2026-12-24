"""The entrance for invited friends on other computers (docs/FRIENDS_ONLINE.md).

    cd backend
    .venv/bin/python -m app.friends

A program of its own, next to the usual backend and off unless started. It gives out the built page, Dating and the voices, and nothing else: saved photos,
3D heads, the AI chat and the talking photo open without a password, so they are not here at all. It listens on this computer only (127.0.0.1); a private
network such as Tailscale brings the friends to it. Making a profile needs an invite code (scripts/friends.py), and each code makes one profile.
"""

from __future__ import annotations

import hashlib
import secrets
import sys
import time
from collections import deque
from pathlib import Path

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import db, speech
from .config import API_SCHEMA, Settings, get_settings
from .dating import ProfileIn, SignUp, _error, _now, sign_up, update_profile
from .dating import router as dating_router
from .dating_matches import router as matches_router
from .dating_reports import router as reports_router
from .dating_video import router as video_router

MAX_BODY = 64 * 1024  # a whole profile is about 10 KB
SPEECH_A_MINUTE = 60  # for all friends together: the voices are made by this computer


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def make_invite(con, name: str) -> str:
    code = secrets.token_urlsafe(16)
    con.execute("INSERT INTO dating_invites (name, code_hash, made_at) VALUES (?,?,?)", (name, _hash(code), _now()))
    return code


def _take(s: Settings, code: str) -> bool:
    """Uses the code up, before the profile is made, so that two at once cannot both use it."""
    with db.connect(s.storage_dir) as con:
        return con.execute("UPDATE dating_invites SET used_at = ? WHERE code_hash = ? AND used_at IS NULL", (_now(), _hash(code))).rowcount == 1


def _settle(s: Settings, code: str, user_id: str | None) -> None:
    """The profile was made; or it was not, and the code can be used again."""
    with db.connect(s.storage_dir) as con:
        if user_id:
            con.execute("UPDATE dating_invites SET user_id = ? WHERE code_hash = ?", (user_id, _hash(code)))
        else:
            con.execute("UPDATE dating_invites SET used_at = NULL WHERE code_hash = ?", (_hash(code),))


def create_app(page: Path) -> FastAPI:
    app = FastAPI(title="Avatar Studio for friends", docs_url=None, redoc_url=None, openapi_url=None)
    spoken: deque[float] = deque()

    @app.middleware("http")
    async def limits(request: Request, call_next):
        if request.method not in ("GET", "HEAD", "DELETE"):
            size = request.headers.get("content-length", "")
            if not size.isdigit():
                return _error(411, "length_required", "The size of the message is missing.")
            if int(size) > MAX_BODY:
                return _error(413, "too_big", "That is too much at once.")
        r = await call_next(request)
        r.headers["X-Content-Type-Options"] = "nosniff"
        r.headers["X-Frame-Options"] = "DENY"
        r.headers["Referrer-Policy"] = "no-referrer"
        if r.headers.get("content-type", "").startswith("text/html"):
            r.headers["Cache-Control"] = "no-cache"  # after an update friends get the new page
        return r

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        return _error(422, "invalid_request", "; ".join(f"{'.'.join(str(p) for p in e['loc'] if p != 'body')}: {e['msg']}" for e in exc.errors()))

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "app": "Avatar Studio", "version": get_settings().version, "schema": API_SCHEMA}

    # these come before the routers, so they stand in for the ones of the same address there
    @app.post("/api/dating/profiles", status_code=201)
    def join(body: SignUp, s: Settings = Depends(get_settings), x_invite: str | None = Header(None)):
        code = x_invite or ""
        body.avatar_id = None  # an avatar id opens a photo on this computer
        if not code or not _take(s, code):
            return _error(403, "invite_needed", "This needs an invitation that has not been used yet. Open the link you were sent, or ask for a new one.")
        made = None
        try:
            made = sign_up(body, s)
        finally:
            _settle(s, code, made["profile"]["id"] if isinstance(made, dict) else None)
        return made

    @app.put("/api/dating/profiles/{user_id}")
    def change(user_id: str, body: ProfileIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
        body.avatar_id = None
        return update_profile(user_id, body, s, x_profile_key)

    for router in (dating_router, matches_router, reports_router, video_router):
        app.include_router(router)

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
    uvicorn.run(create_app(s.friends_page), host="127.0.0.1", port=s.friends_port, access_log=False, log_level="warning",
                timeout_keep_alive=120)  # longer than the proxy in front keeps a line open, or a request can meet one that is just being closed
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
