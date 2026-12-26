"""/api/dating, the face reveal: late in a hangout both avatars fade into the two real faces, only when both are ready (docs/DATING_REVEAL.md).

Each says in private that they are ready and how they show themselves: the photo of their linked avatar, or their camera. This file keeps the two yeses. A yes
is private until the other says yes too: no answer here tells one of the other's. It lasts a few seconds and the page renews it, so a page that is closed or a
hangout that is left ends it. Going back ends it for both, and both must say yes again.
A photo is sent from here only while both are ready, and is stored nowhere else; the camera's picture goes straight from page to page and never comes here.
The photo steps (dating_photos.py) and the video after them (dating_video.py) are not needed for this and not changed by it.
"""

from __future__ import annotations

import time
from typing import Literal

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel

from . import db
from .config import Settings, get_settings
from .dating import _error
from .dating_photos import STEPS, _check, _jpeg, _photo_of, picture

router = APIRouter(prefix="/api/dating/profiles/{user_id}/reveal", tags=["dating"])

LEASE = 12  # seconds a yes lasts without being renewed


class Say(BaseModel):
    say: Literal["yes", "keep", "no"]  # keep: renews a yes that still counts, and never makes a new one
    how: Literal["photo", "camera"] | None = None  # with yes: how they show themselves


def _photo(con, a: str, b: str) -> dict | None:
    """The photo a could show b. None with somebody who came with an invite (friends.py): no saved photo goes to or comes from another computer, so there it is the camera."""
    away = con.execute("SELECT 1 FROM dating_invites WHERE user_id IN (?, ?)", (a, b)).fetchone()
    return None if away else _photo_of(con, a)


def _how(con, a: str, b: str, now: float) -> str | None:
    """How a shows themselves to b while their yes counts, else None. A yes with a photo counts for the photo it was given for."""
    r = con.execute("SELECT how, avatar_id FROM dating_reveal WHERE from_id = ? AND to_id = ? AND until > ?", (a, b, now)).fetchone()
    if r is None:
        return None
    if r["how"] == "photo" and ((photo := _photo(con, a, b)) is None or photo["id"] != r["avatar_id"]):
        return None
    return r["how"]


def _state(con, a: str, b: str, now: float) -> dict:
    """What a may know: their own yes, whether they have a photo to show, and whether both are ready. Never that the other alone is."""
    mine, theirs = _how(con, a, b, now), _how(con, b, a, now)
    both = mine is not None and theirs is not None
    return {"mine": mine is not None, "both": both, "my_photo": _photo(con, a, b) is not None} | ({"theirs_how": theirs} if both else {})


@router.get("/{other_id}")
def look(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    with db.connect(s.storage_dir) as con:
        return _check(con, user_id, other_id, x_profile_key) or _state(con, user_id, other_id, time.time())


@router.put("/{other_id}")
def say(user_id: str, other_id: str, body: Say, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    now = time.time()
    with db.connect(s.storage_dir) as con:
        if (err := _check(con, user_id, other_id, x_profile_key)) is not None:
            return err
        was = _state(con, user_id, other_id, now)
        if body.say == "yes":
            photo = _photo(con, user_id, other_id)
            if body.how is None:
                return _error(422, "how", "Choose your photo or your camera first.")
            if body.how == "photo" and photo is None:
                return _error(409, "no_photo", "There is no photo to show here. You can use your camera.")
            con.execute("INSERT INTO dating_reveal (from_id, to_id, until, how, avatar_id) VALUES (?,?,?,?,?) ON CONFLICT (from_id, to_id)"
                        " DO UPDATE SET until = excluded.until, how = excluded.how, avatar_id = excluded.avatar_id",
                        (user_id, other_id, now + LEASE, body.how, photo["id"] if body.how == "photo" else None))
        elif body.say == "keep" and was["mine"]:
            con.execute("UPDATE dating_reveal SET until = ? WHERE from_id = ? AND to_id = ?", (now + LEASE, user_id, other_id))
        else:
            con.execute("DELETE FROM dating_reveal WHERE from_id = ? AND to_id = ?", (user_id, other_id))
            if was["both"]:  # back to the avatars for both; a yes of the other that this person does not know of stays theirs
                con.execute("DELETE FROM dating_reveal WHERE from_id = ? AND to_id = ?", (other_id, user_id))
        return _state(con, user_id, other_id, now)


@router.get("/{other_id}/photo")
def their_photo(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """The other's photo, while both are ready and they chose it. Otherwise the same answer, whatever the reason."""
    with db.connect(s.storage_dir) as con:
        if (err := _check(con, user_id, other_id, x_profile_key)) is not None:
            return err
        shown = _state(con, user_id, other_id, time.time()).get("theirs_how") == "photo"
        photo = _photo(con, other_id, user_id) if shown else None
    return _jpeg(picture(s.storage_dir, photo, STEPS)) if photo else _error(403, "not_yet", "A face shows only while you are both ready.")


@router.get("/{other_id}/preview")
def preview(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """One's own photo as the other would see it."""
    with db.connect(s.storage_dir) as con:
        if (err := _check(con, user_id, other_id, x_profile_key)) is not None:
            return err
        photo = _photo(con, user_id, other_id)
    return _jpeg(picture(s.storage_dir, photo, STEPS) if photo else None)
