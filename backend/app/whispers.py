"""/api/whispers: the words people leave on the street of the Whisper City (docs/WHISPER_CITY.md).

Only what someone chose to leave comes here: a word or a few, never sound. It is kept in the same SQLite file as everything else, with the name they go by, where
on the street it hangs and when it was left, for KEEP_DAYS. Who left it is known by the key the browser already has for the avatar world, of which only the hash
(lobby.tag_of) is stored. What protects people is decided here and not in the page: who sees whom, how much one may leave, and that a phone number or a link is not taken.
"""

from __future__ import annotations

import math
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import db
from .config import Settings, get_settings
from .dating import CONTACT, _error, _now
from .lobby import KEY, TAG, UNSEEN, tag_of

router = APIRouter(prefix="/api/whispers", tags=["whispers"])

TEXT_MOST, WORDS_MOST, NAME_MOST = 40, 6, 40
LONG = 64.0  # metres of street (frontend/src/wonders/whisper/words.js has the same)
SHOWN, ANSWERS = 48, 8  # words that hang there at once, the newest; answers to one word
A_DAY, KEEP_DAYS, HIDES = 20, 60, 2  # words and answers one person can leave a day; days a word hangs; so many who report it take it away for everyone

TABLES = """
CREATE TABLE IF NOT EXISTS whispers (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    parent INTEGER,               -- the word this answers, or NULL
    tag    TEXT NOT NULL,         -- sha256 of the browser's key; the key itself is never stored
    name   TEXT NOT NULL,
    text   TEXT NOT NULL,
    spot   REAL NOT NULL,         -- metres along the street
    at     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS whisper_reports (whisper_id INTEGER NOT NULL, tag TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (whisper_id, tag));
CREATE TABLE IF NOT EXISTS whisper_blocks (tag TEXT NOT NULL, other TEXT NOT NULL, PRIMARY KEY (tag, other));
"""


class Me(BaseModel):
    key: str = Field(max_length=64)


class Look(Me):
    blocked: list[str] = Field(default=[], max_length=500)


class Leave(Me):
    name: str = Field(default="", max_length=200)
    text: str = Field(max_length=400)
    spot: float = 0.0
    to: int | None = None  # the word it answers


def _plain(text: str, most: int) -> str:
    return " ".join(UNSEEN.sub(" ", text).split())[:most].strip()


def _open(s: Settings):
    return db.connect(s.storage_dir)


def _ready(con) -> None:
    con.executescript(TABLES)


def _tag(key: str) -> str | None:
    return tag_of(key) if KEY.match(key) else None


NO_KEY = ("bad_key", "This browser has no key for the street.")


def _apart(con, tag: str) -> set[str]:
    """Whom they blocked, and who blocked them: neither sees the other's words."""
    return {r[0] for r in con.execute("SELECT other FROM whisper_blocks WHERE tag = ? UNION SELECT tag FROM whisper_blocks WHERE other = ?", (tag, tag))}


def _hidden(con, tag: str) -> set[int]:
    return {r[0] for r in con.execute("SELECT whisper_id FROM whisper_reports WHERE tag = ? UNION SELECT whisper_id FROM whisper_reports GROUP BY whisper_id HAVING COUNT(*) >= ?", (tag, HIDES))}


def _seen(con, tag: str, whisper: int):
    """The word, when this person can see it, and the word it answers as well."""
    r = con.execute("SELECT * FROM whispers WHERE id = ?", (whisper,)).fetchone()
    if r is None or r["tag"] in _apart(con, tag) or r["id"] in _hidden(con, tag):
        return None
    return r if r["parent"] is None or _seen(con, tag, r["parent"]) else None


def _shown(r, tag: str) -> dict:
    return {"id": r["id"], "text": r["text"], "name": r["name"], "at": r["at"], "spot": r["spot"], "mine": r["tag"] == tag}


@router.post("/look")
def look(body: Look, s: Settings = Depends(get_settings)):
    """The words on the street. A POST, so that the key is in no address."""
    tag = _tag(body.key)
    if tag is None:
        return _error(422, *NO_KEY)
    with _open(s) as con:
        _ready(con)
        old = (datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS)).isoformat(timespec="seconds")
        con.execute("DELETE FROM whispers WHERE at < ? OR parent IN (SELECT id FROM whispers WHERE at < ?)", (old, old))
        con.execute("DELETE FROM whisper_reports WHERE whisper_id NOT IN (SELECT id FROM whispers)")
        con.execute("DELETE FROM whisper_blocks WHERE tag = ?", (tag,))  # the list is the browser's own: what it no longer holds is over
        con.executemany("INSERT OR IGNORE INTO whisper_blocks (tag, other) VALUES (?,?)", [(tag, b) for b in body.blocked if TAG.match(b) and b != tag])
        apart, hidden = _apart(con, tag), _hidden(con, tag)
        rows = [r for r in con.execute("SELECT * FROM whispers ORDER BY id DESC") if r["tag"] not in apart and r["id"] not in hidden]
        roots = [r for r in rows if r["parent"] is None][:SHOWN]
        words = {r["id"]: {**_shown(r, tag), "answers": []} for r in roots}
        for r in reversed(rows):
            if r["parent"] in words:
                words[r["parent"]]["answers"].append(_shown(r, tag))
        return {"whispers": list(words.values())}


@router.post("", status_code=201)
def leave(body: Leave, s: Settings = Depends(get_settings)):
    tag, text = _tag(body.key), _plain(body.text, 400)
    if tag is None:
        return _error(422, *NO_KEY)
    if not text or not re.search(r"[^\W_]|[^\x00-\u2fff]", text):  # a letter or a number of any script, or an emoji
        return _error(422, "no_word", "There is no word to leave.")
    if len(text) > TEXT_MOST or len(text.split()) > WORDS_MOST:
        return _error(422, "too_long", f"A whisper is short: up to {WORDS_MOST} words.")
    if CONTACT.search(text):
        return _error(422, "contact", "Please leave no phone number, email or link on the street.")
    if not math.isfinite(body.spot):
        return _error(422, "no_spot", "That is not on the street.")
    with _open(s) as con:
        _ready(con)
        con.execute("BEGIN IMMEDIATE")  # two at once are counted one after the other
        since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(timespec="seconds")
        if con.execute("SELECT COUNT(*) FROM whispers WHERE tag = ? AND at > ?", (tag, since)).fetchone()[0] >= A_DAY:
            return _error(429, "enough", "That is enough whispers for one day. Come back tomorrow.")
        spot = max(0.0, min(LONG, body.spot))
        if body.to is not None:
            to = _seen(con, tag, body.to)
            if to is None or to["parent"] is not None:
                return _error(404, "gone", "That word is not there any more.")
            if con.execute("SELECT COUNT(*) FROM whispers WHERE parent = ?", (to["id"],)).fetchone()[0] >= ANSWERS:
                return _error(409, "full", "That word has all the answers it can carry.")
            spot = to["spot"]
        i = con.execute("INSERT INTO whispers (parent, tag, name, text, spot, at) VALUES (?,?,?,?,?,?)", (body.to, tag, _plain(body.name, NAME_MOST) or "Guest", text, round(spot, 2), _now())).lastrowid
        return {**_shown(con.execute("SELECT * FROM whispers WHERE id = ?", (i,)).fetchone(), tag), **({} if body.to is not None else {"answers": []})}


@router.post("/{whisper}/take-back", status_code=204)
def take_back(whisper: int, body: Me, s: Settings = Depends(get_settings)):
    """One's own word goes, with what others answered to it."""
    tag = _tag(body.key)
    with _open(s) as con:
        _ready(con)
        if tag is None or not con.execute("DELETE FROM whispers WHERE id = ? AND tag = ?", (whisper, tag)).rowcount:
            return _error(404, "gone", "That word is not there any more.")
        con.execute("DELETE FROM whispers WHERE parent = ?", (whisper,))
        con.execute("DELETE FROM whisper_reports WHERE whisper_id NOT IN (SELECT id FROM whispers)")
    return Response(status_code=204)


@router.post("/{whisper}/report", status_code=204)
def report(whisper: int, body: Me, s: Settings = Depends(get_settings)):
    """Gone for the one who reports it, and for everyone when HIDES people did. Who left it is not told."""
    tag = _tag(body.key)
    with _open(s) as con:
        _ready(con)
        r = _seen(con, tag, whisper) if tag else None
        if r is None or r["tag"] == tag:
            return _error(404, "gone", "That word is not there any more.")
        con.execute("INSERT OR IGNORE INTO whisper_reports (whisper_id, tag, at) VALUES (?,?,?)", (whisper, tag, _now()))
    return Response(status_code=204)


@router.post("/{whisper}/block")
def block(whisper: int, body: Me, s: Settings = Depends(get_settings)):
    """Whoever left it: neither sees the other any more. The browser keeps the tag, as for someone blocked on the square, and so blocks them there as well."""
    tag = _tag(body.key)
    with _open(s) as con:
        _ready(con)
        r = _seen(con, tag, whisper) if tag else None
        if r is None or r["tag"] == tag:
            return _error(404, "gone", "That word is not there any more.")
        con.execute("INSERT OR IGNORE INTO whisper_blocks (tag, other) VALUES (?,?)", (tag, r["tag"]))
        return {"tag": r["tag"], "name": r["name"]}
