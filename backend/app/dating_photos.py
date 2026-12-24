"""/api/dating, step 4: the photos of a match, step by step (docs/DATING_PHOTOS.md).

Two people who matched know each other's avatars. Their photos come in three steps, and each step only when both have asked for it: a first hint, clearer,
and the photo. Until then the other's photo does not leave the backend: what is sent for a step is made here, so small that the rest is not in it.
Asking is private: the other finds out only when they ask for the same step. Going back takes it back for both, and both must ask again.
A yes counts for the photo it was given for: with another avatar linked, or that one deleted, it is gone.
"""

from __future__ import annotations

import json
from pathlib import Path

import cv2
from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import db
from .config import Settings, get_settings
from .dating import _error, _now, _owner

router = APIRouter(prefix="/api/dating/profiles/{user_id}/photos", tags=["dating"])

STEPS = 3
SIDE = {1: 5, 2: 12, 3: 640}  # pixels along the picture that is made for a step: 5 are only colours, 12 the outline of a head; more is a face one could know
SHOWN = 320  # the small ones are sent smoothly enlarged to this


def _photo_of(con, user_id: str) -> dict | None:
    """The person's linked avatar, when it was made from a photo that is still there."""
    r = con.execute("SELECT a.id, a.photo_path, a.checks FROM users u JOIN avatars a ON a.id = u.avatar_id WHERE u.id = ?", (user_id,)).fetchone()
    return dict(r) if r else None


def _asked(con, a: str, b: str) -> int:
    """How far a has said yes to with b, for the photo a has linked now."""
    r = con.execute("SELECT r.step FROM dating_photos r JOIN users u ON u.id = r.from_id JOIN avatars v ON v.id = u.avatar_id"
                    " WHERE r.from_id = ? AND r.to_id = ? AND r.avatar_id = u.avatar_id", (a, b)).fetchone()
    return r[0] if r else 0


def shared_step(con, a: str, b: str) -> int:
    return min(_asked(con, a, b), _asked(con, b, a))


def state(con, user_id: str, other_id: str) -> dict:
    """What a person may know: the step both reached, their own yes, and whether each has a photo at all. Not how far the other would go."""
    return {"step": shared_step(con, user_id, other_id), "mine": _asked(con, user_id, other_id), "steps": STEPS,
            "my_photo": _photo_of(con, user_id) is not None, "their_photo": _photo_of(con, other_id) is not None}


def picture(storage: Path, photo: dict, step: int) -> bytes | None:
    """The head and shoulders of the photo as a JPEG, no clearer than the step allows. None when the file is gone."""
    root = storage.resolve()
    path = (root / photo["photo_path"]).resolve()
    img = cv2.imread(str(path)) if path.is_relative_to(root) else None
    if img is None:
        return None
    h, w = img.shape[:2]
    faces = json.loads(photo["checks"]).get("faces") or [{"box": [0, 0, w, h]}]
    x, y, fw, fh = faces[0]["box"]
    side = int(max(1, min(w, h, 1.7 * max(fw, fh))))
    left = int(min(max(0, x + fw / 2 - side / 2), w - side))
    top = int(min(max(0, y + 0.55 * fh - side / 2), h - side))
    img = img[top:top + side, left:left + side]
    n = min(SIDE[step], side)
    img = cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA)
    if step < STEPS:
        img = cv2.resize(img, (SHOWN, SHOWN), interpolation=cv2.INTER_CUBIC)
    ok, out = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return out.tobytes() if ok else None


def _jpeg(data: bytes | None):
    if data is None:
        return _error(404, "no_photo", "This photo is not there any more.")
    return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


class StepIn(BaseModel):
    step: int = Field(ge=0, le=STEPS)


def _check(con, user_id: str, other_id: str, key: str | None):
    from .dating_matches import _not_matched  # it reads the step for its list, so it imports this file

    return _owner(con, user_id, key) or _not_matched(con, user_id, other_id)


@router.put("/{other_id}")
def ask(user_id: str, other_id: str, body: StepIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Says yes up to this step (one at a time), or goes back to an earlier one."""
    with db.connect(s.storage_dir) as con:
        if (err := _check(con, user_id, other_id, x_profile_key)) is not None:
            return err
        mine, theirs, now = _photo_of(con, user_id), _photo_of(con, other_id), shared_step(con, user_id, other_id)
        if body.step > 0 and (mine is None or theirs is None):
            return _error(409, "no_photo", "Both of you need an avatar made from a photo for this.")
        if body.step > now + 1:
            return _error(409, "one_step", "One step at a time.")
        if body.step < now:  # back, for both: nobody's old yes brings it forward again
            con.execute("UPDATE dating_photos SET step = MIN(step, ?) WHERE from_id = ? AND to_id = ?", (body.step, other_id, user_id))
        if mine is not None:
            con.execute("INSERT INTO dating_photos (from_id, to_id, step, avatar_id, at) VALUES (?,?,?,?,?) ON CONFLICT (from_id, to_id)"
                        " DO UPDATE SET step = excluded.step, avatar_id = excluded.avatar_id, at = excluded.at", (user_id, other_id, body.step, mine["id"], _now()))
        return state(con, user_id, other_id)


@router.get("/{other_id}")
def their_photo(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """The other's photo, as clear as the step both reached."""
    with db.connect(s.storage_dir) as con:
        if (err := _check(con, user_id, other_id, x_profile_key)) is not None:
            return err
        step, photo = shared_step(con, user_id, other_id), _photo_of(con, other_id)
    if step == 0 or photo is None:
        return _error(403, "not_yet", "Both of you say yes to a step before a photo shows.")
    return _jpeg(picture(s.storage_dir, photo, step))


@router.get("/{other_id}/preview")
def preview(user_id: str, other_id: str, step: int = Query(ge=1, le=STEPS), s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """One's own photo as the other would see it at this step."""
    with db.connect(s.storage_dir) as con:
        if (err := _check(con, user_id, other_id, x_profile_key)) is not None:
            return err
        photo = _photo_of(con, user_id)
    return _jpeg(picture(s.storage_dir, photo, step) if photo else None)
