"""/api/dating, the last step of getting to know each other: video on a date (docs/DATING_VIDEO.md).

After both have shown their photo, a date can go on with their cameras, only while both want it. This file keeps the two yeses; the pictures go straight from
page to page and never come here. A yes is private until the other says yes too. It lasts a few seconds and the page renews it, so a page that is closed or a
date that is left ends it. Turning the video off ends it for both, and both must say yes again.
"""

from __future__ import annotations

import time
from typing import Literal

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel

from . import db
from .config import Settings, get_settings
from .dating import _error
from .dating_photos import STEPS, _check, shared_step

router = APIRouter(prefix="/api/dating/profiles/{user_id}/video", tags=["dating"])

LEASE = 12  # seconds a yes lasts without being renewed


class Say(BaseModel):
    say: Literal["yes", "keep", "no"]  # keep: renews a yes that still counts, and never makes a new one


def _wants(con, a: str, b: str, now: float) -> bool:
    return con.execute("SELECT 1 FROM dating_video WHERE from_id = ? AND to_id = ? AND until > ?", (a, b, now)).fetchone() is not None


def _state(con, a: str, b: str, now: float) -> dict:
    """What a may know: whether the photo step is reached, their own yes, and whether both want it. Not that the other alone said yes."""
    ready, mine = shared_step(con, a, b) == STEPS, _wants(con, a, b, now)
    return {"ready": ready, "mine": ready and mine, "both": ready and mine and _wants(con, b, a, now)}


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
        if body.say == "yes" and not was["ready"]:
            return _error(409, "photo_first", "Video comes after the photo: both of you say yes to that step first.")
        if body.say == "no" or not was["ready"]:
            con.execute("DELETE FROM dating_video WHERE from_id = ? AND to_id = ?", (user_id, other_id))
            if was["both"]:  # off for both; a yes of the other that this person does not know of stays theirs
                con.execute("DELETE FROM dating_video WHERE from_id = ? AND to_id = ?", (other_id, user_id))
        elif body.say == "yes" or was["mine"]:
            con.execute("INSERT INTO dating_video (from_id, to_id, until) VALUES (?,?,?) ON CONFLICT (from_id, to_id) DO UPDATE SET until = excluded.until",
                        (user_id, other_id, now + LEASE))
        return _state(con, user_id, other_id, now)
