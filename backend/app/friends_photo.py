"""A friend's photo becomes an avatar (docs/FRIENDS_ONLINE.md): one message with the photo, one answer with everything measured on it and the face cut out.

Nothing is kept here: the photo and the face are only ever in memory, never in a file, in the database or in the log, and there is no address to fetch one again.
The friend's own browser keeps the answer. The photo comes as the plain body of the message, not as a form: a form's larger files go through a file on the disk.
"""

from __future__ import annotations

import base64
import io
import threading
import time
from collections import deque

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import JSONResponse
from PIL import Image
from starlette.concurrency import run_in_threadpool

from .avatars import _error, examine, get_detector, get_oval_provider, measure
from .config import Settings, get_settings
from .faces import FaceDetector
from .ovals import OvalProvider
from .texture import TextureError, build_face_texture

PATH = "/api/photo-avatar"
MAX_PHOTO = 4 * 1024 * 1024  # the page makes the photo smaller before it is sent; most are under 1 MB
MAX_PIXELS = 12_000_000
HOUR, EACH, ALL = 3600.0, 12, 60  # photos an hour: for one invite, and for everyone together
WAIT = 25.0  # seconds a photo waits for the one before it: this computer measures one at a time


class Turns:
    """Who may send a photo now."""

    def __init__(self):
        self.lock, self.work, self.sent = threading.Lock(), threading.Lock(), deque()  # (when, invite)

    def take(self, invite: int, now: float) -> bool:
        with self.lock:
            while self.sent and now - self.sent[0][0] > HOUR:
                self.sent.popleft()
            if len(self.sent) >= ALL or sum(1 for _, i in self.sent if i == invite) >= EACH:
                return False
            self.sent.append((now, invite))
            return True


def _webp(bgra) -> str:
    """Small enough for a phone's connection; exact: the colours under the see-through edge stay, so no dark fringe comes."""
    buf = io.BytesIO()
    Image.fromarray(bgra[..., [2, 1, 0, 3]].copy(), "RGBA").save(buf, "WEBP", quality=92, exact=True)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def _make(data: bytes, s: Settings, detector: FaceDetector, ovals: OvalProvider | None):
    looked = examine(data, s.model_copy(update={"max_pixels": min(s.max_pixels, MAX_PIXELS)}), detector)
    if isinstance(looked, JSONResponse):
        return looked
    clean, faces, info = looked
    measured = measure(faces[0], clean.bgr, ovals, None)
    if isinstance(measured, JSONResponse):
        return measured
    spec, notes, measurements = measured
    try:
        tex = build_face_texture(clean.bgr, faces[0], max_size=s.face_texture_max_size)
    except TextureError as e:
        return _error(422, "texture_failed", str(e))
    return JSONResponse({**info, "spec": spec.model_dump(), "notes": notes, "measurements": measurements, "face": {**tex.info(), "picture": _webp(tex.rgba)}},
                        headers={"Cache-Control": "no-store"})


def create_router() -> APIRouter:
    router, turns = APIRouter(), Turns()

    def work(data, s, detector, ovals):
        if not turns.work.acquire(timeout=WAIT):
            return _error(429, "busy", "Many photos at once just now. Try again in a minute.")
        try:
            return _make(data, s, detector, ovals)
        finally:
            turns.work.release()

    @router.post(PATH)
    async def photo_avatar(request: Request, x_consent: str | None = Header(None), s: Settings = Depends(get_settings),
                           detector: FaceDetector = Depends(get_detector), ovals: OvalProvider | None = Depends(get_oval_provider)):
        if x_consent != "true":
            return _error(400, "consent_required", "You must confirm consent before uploading a photo.")
        if not turns.take(request.state.invite, time.monotonic()):
            return _error(429, "too_many", "That were many photos in a short time. Try again in an hour.")
        data = await request.body()  # its size was looked at by the entrance
        return await run_in_threadpool(work, data, s, detector, ovals) if data else _error(400, "empty_file", "The file is empty.")

    return router
