"""Tiny SQLite layer (standard library only). One short-lived connection per call."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS avatars (
    id         TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    status     TEXT NOT NULL,
    photo_path TEXT NOT NULL,   -- relative to the storage dir
    checks     TEXT NOT NULL,   -- JSON: image size, faces, check results
    spec       TEXT,            -- JSON: {spec, source, notes} once an AvatarSpec exists
    texture    TEXT             -- JSON: face texture info (landmark fractions, rotation) once built
)
"""

# Dating profiles (app/dating.py, docs/DATING_PROFILES.md). A user is one person in the friends test; their profile and answers are kept apart
# so matching (a later step) can read the answers without the rest. No photo is stored here: the avatar is linked by its id.
DATING_SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id           TEXT PRIMARY KEY,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    key_hash     TEXT NOT NULL,   -- sha256 of the key the person's browser keeps; the key itself is never stored
    consent_at   TEXT NOT NULL,   -- when they agreed the profile is stored on this computer
    display_name TEXT NOT NULL,
    birth_date   TEXT NOT NULL,   -- ISO date; only the age is shown to others
    avatar_id    TEXT             -- their avatar (avatars.id), if linked
);
CREATE TABLE IF NOT EXISTS dating_profiles (
    user_id       TEXT PRIMARY KEY,
    gender        TEXT NOT NULL,
    wants_genders TEXT NOT NULL,  -- JSON list
    age_min       INTEGER NOT NULL,
    age_max       INTEGER NOT NULL,
    city          TEXT NOT NULL,
    lat           REAL,           -- the city centre, only for cities in the fixed list
    lon           REAL,
    travel_km     INTEGER NOT NULL,
    languages     TEXT NOT NULL,  -- JSON list of language ids
    intent        TEXT NOT NULL,
    interests     TEXT NOT NULL,  -- JSON list of interest ids
    avatar_look   TEXT,           -- JSON: how their avatar looks on the card (app/dating_look.py), if they put it there
    intro         TEXT,           -- what the avatar says on the card, if anything
    intro_voice   TEXT            -- the voice they picked for it
);
CREATE TABLE IF NOT EXISTS profile_answers (
    user_id     TEXT NOT NULL,
    question_id TEXT NOT NULL,
    sensitive   INTEGER NOT NULL DEFAULT 0,  -- 1: an optional sensitive field the person turned on
    answer      TEXT NOT NULL,
    accepted    TEXT NOT NULL,               -- JSON list of answers they accept from a partner
    importance  TEXT NOT NULL,
    PRIMARY KEY (user_id, question_id)
);
-- step 2 (app/dating_matches.py): likes and passes, blocks, and the messages of a match
CREATE TABLE IF NOT EXISTS dating_choices (
    from_id TEXT NOT NULL,
    to_id   TEXT NOT NULL,
    choice  TEXT NOT NULL,        -- 'like' or 'pass'; two likes both ways are a match
    at      TEXT NOT NULL,
    PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS dating_blocks (
    from_id TEXT NOT NULL,
    to_id   TEXT NOT NULL,
    at      TEXT NOT NULL,
    PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS dating_messages (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    from_id TEXT NOT NULL,
    to_id   TEXT NOT NULL,
    at      TEXT NOT NULL,
    text    TEXT NOT NULL,
    seen    INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dating_video (  -- app/dating_video.py: who wants video on a date now; a yes runs out by itself
    from_id TEXT NOT NULL,
    to_id   TEXT NOT NULL,
    until   REAL NOT NULL,        -- seconds since 1970
    PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS dating_reveal (  -- app/dating_reveal.py: who is ready to show their face now, and how; a yes runs out by itself
    from_id   TEXT NOT NULL,
    to_id     TEXT NOT NULL,
    until     REAL NOT NULL,      -- seconds since 1970
    how       TEXT NOT NULL,      -- 'photo' or 'camera'
    avatar_id TEXT,               -- the photo they said yes for
    PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS dating_photos (  -- app/dating_photos.py: how far someone shows their photo to a match, if the match does too
    from_id   TEXT NOT NULL,
    to_id     TEXT NOT NULL,
    step      INTEGER NOT NULL,
    avatar_id TEXT NOT NULL,      -- the photo they said yes for
    at        TEXT NOT NULL,
    PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS dating_reports ( -- app/dating_reports.py: read with scripts/dating_reports.py; names are copied, for a profile can be gone by then
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    at        TEXT NOT NULL,
    from_id   TEXT NOT NULL,
    from_name TEXT NOT NULL,
    to_id     TEXT NOT NULL,
    to_name   TEXT NOT NULL,
    reason    TEXT NOT NULL,
    note      TEXT NOT NULL,
    chat      TEXT NOT NULL,      -- JSON: their last messages
    said      TEXT NOT NULL,      -- JSON: what was typed and said on the date
    done      INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dating_again (   -- after a date: would they meet this person again? Shown only when both said yes
    from_id TEXT NOT NULL,
    to_id   TEXT NOT NULL,
    again   INTEGER NOT NULL,
    at      TEXT NOT NULL,
    PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS dating_invites ( -- app/friends.py: each code makes one profile through the friends' entrance; the code itself is not kept
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    code_hash TEXT NOT NULL UNIQUE,
    made_at TEXT NOT NULL,
    used_at TEXT,
    user_id TEXT
);
CREATE TABLE IF NOT EXISTS dating_visits (  -- app/friends.py: the browsers an invite was opened in; only a hash of what the browser keeps
    token_hash TEXT PRIMARY KEY,
    invite_id INTEGER NOT NULL,
    at TEXT NOT NULL,
    last_at TEXT                  -- when it was last here, for the owner's page (app/admin.py)
);
CREATE TABLE IF NOT EXISTS dating_demo (    -- app/demo.py: the made-up people for testing. Their keys are kept, for a program of this computer plays them
    slot    TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    key     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dating_dates (   -- app/dating_learn.py: the last date as from_id's page measured it, for their own suggestions only
    from_id TEXT NOT NULL,
    to_id   TEXT NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 0,     -- together
    mine    INTEGER NOT NULL DEFAULT 0,     -- of these, how long from_id talked, and the other
    theirs  INTEGER NOT NULL DEFAULT 0,
    outcome REAL,                           -- set when the match ends: 0 to 1, all that stays of the date
    PRIMARY KEY (from_id, to_id)
);
"""


@contextmanager
def connect(storage_dir: Path, timeout: float = 5.0):  # seconds to wait while another call is writing
    storage_dir.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(storage_dir / "avatars.db", timeout=timeout)
    con.row_factory = sqlite3.Row
    try:
        con.execute(SCHEMA)
        con.executescript(DATING_SCHEMA)
        have = {r[1] for r in con.execute("PRAGMA table_info(avatars)")}
        for col in ("spec", "texture"):  # databases created by earlier milestones
            if col not in have:
                con.execute(f"ALTER TABLE avatars ADD COLUMN {col} TEXT")
        have = {r[1] for r in con.execute("PRAGMA table_info(dating_profiles)")}
        for col in ("avatar_look", "intro", "intro_voice"):  # the same
            if col not in have:
                con.execute(f"ALTER TABLE dating_profiles ADD COLUMN {col} TEXT")
        if "last_at" not in {r[1] for r in con.execute("PRAGMA table_info(dating_visits)")}:
            con.execute("ALTER TABLE dating_visits ADD COLUMN last_at TEXT")
        have = {r[1] for r in con.execute("PRAGMA table_info(dating_reports)")}
        for col, kind in (("from_name", "TEXT NOT NULL DEFAULT ''"), ("to_name", "TEXT NOT NULL DEFAULT ''"), ("note", "TEXT NOT NULL DEFAULT ''"),
                          ("chat", "TEXT NOT NULL DEFAULT '[]'"), ("said", "TEXT NOT NULL DEFAULT '[]'"), ("done", "INTEGER NOT NULL DEFAULT 0")):
            if col not in have:  # the first reports (API version 20) had only who, whom, why and when
                con.execute(f"ALTER TABLE dating_reports ADD COLUMN {col} {kind}")
        yield con
        con.commit()
    finally:
        con.close()


def row_to_dict(row: sqlite3.Row) -> dict:
    d = dict(row)
    d["checks"] = json.loads(d["checks"])
    d["spec"] = json.loads(d["spec"]) if d.get("spec") else None
    d["texture"] = json.loads(d["texture"]) if d.get("texture") else None
    return d
