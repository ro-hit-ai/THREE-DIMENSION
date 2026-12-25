"""What the avatar world (lobby.py) needs from Dating: who a browser's profile is, whom they blocked, and the match when two go on a date from the square.

The lobby gives a profile's id only to someone it has just become a match with, or who has just blocked it; Dating shows them that id as well. Keys are only checked here.
"""

from __future__ import annotations

import json
import logging
import sqlite3
from pathlib import Path

from . import dating_learn, db
from . import dating_options as opt
from .dating import ID_RE, _clean_text, _now, _owner
from .dating_matches import _blocked, _part
from .dating_reports import LINE_MAX, LINES, NOTE_MAX

WAIT = 0.5  # seconds, not the usual five: every live room waits meanwhile
log = logging.getLogger("avatar.rooms")


class LobbyDating:
    def __init__(self, storage_dir: Path):
        self.storage_dir = storage_dir

    def _do(self, what, default):
        try:
            with db.connect(self.storage_dir, WAIT) as con:
                return what(con)
        except sqlite3.Error as e:
            log.warning("avatar world: the dating database could not be used (%s)", type(e).__name__)
            return default

    def who(self, profile: object) -> tuple[str, str] | None:
        """(id, name) when {id, key} opens a dating profile."""
        i, key = (profile.get("id"), profile.get("key")) if isinstance(profile, dict) else (None, None)
        if not isinstance(i, str) or not isinstance(key, str) or not ID_RE.match(i) or not key.isascii():
            return None

        def read(con):
            if _owner(con, i, key) is not None:
                return None
            r = con.execute("SELECT u.display_name FROM users u JOIN dating_profiles p ON p.user_id = u.id WHERE u.id = ?", (i,)).fetchone()
            return r and (i, r["display_name"])
        return self._do(read, None)

    def apart(self, i: str) -> set[str] | None:
        """Everyone this person blocked, or who blocked them. None: it could not be read."""
        return self._do(lambda con: {x for r in con.execute("SELECT from_id, to_id FROM dating_blocks WHERE from_id = ? OR to_id = ?", (i, i)) for x in r} - {i}, None)

    def friends(self, i: str) -> set[str]:
        """Everyone this person is connected with: both chose the other, and neither blocked."""
        return self._do(lambda con: {r[0] for r in con.execute("SELECT a.to_id FROM dating_choices a JOIN dating_choices b ON b.from_id = a.to_id AND b.to_id = a.from_id"
                                                              " WHERE a.from_id = ? AND a.choice = 'like' AND b.choice = 'like'", (i,)) if not _blocked(con, i, r[0])}, set())

    def match(self, a: str, b: str) -> bool:
        """Both said yes: they like each other. False when one of them blocked the other meanwhile, or is gone."""
        def write(con):
            con.execute("BEGIN IMMEDIATE")
            here = con.execute("SELECT COUNT(*) FROM dating_profiles WHERE user_id IN (?, ?)", (a, b)).fetchone()[0]
            if here != 2 or _blocked(con, a, b):
                return False
            for x, y in ((a, b), (b, a)):  # an older pass is replaced: they just said yes
                con.execute("INSERT INTO dating_choices (from_id, to_id, choice, at) VALUES (?,?,'like',?) ON CONFLICT (from_id, to_id) DO UPDATE"
                            " SET choice = 'like', at = excluded.at WHERE choice != 'like'", (x, y, _now()))
            return True
        return self._do(write, False)

    def block(self, a: str, b: str) -> bool:
        def write(con):
            _part(con, a, b)
            con.execute("INSERT OR IGNORE INTO dating_blocks (from_id, to_id, at) VALUES (?,?,?)", (a, b, _now()))
            return True
        return self._do(write, False)

    def unblock(self, a: str, b: str) -> None:
        self._do(lambda con: con.execute("DELETE FROM dating_blocks WHERE from_id = ? AND to_id = ?", (a, b)), None)

    def report(self, me: tuple[str, str], them: tuple[str, str], msg: dict) -> bool:
        """Into the list of dating_reports.py. me, them: (profile id or '', name); without a profile there is only the name they gave themselves."""
        reason, note, lines = msg.get("reason"), msg.get("note"), msg.get("lines")
        if not isinstance(reason, str) or reason not in opt.REPORT_REASONS:
            return False
        note = _clean_text(note)[:NOTE_MAX] if isinstance(note, str) else ""
        said = [{"mine": x["mine"], "text": t[:LINE_MAX]} for x in (lines[-LINES:] if isinstance(lines, list) else [])
                if isinstance(x, dict) and isinstance(x.get("mine"), bool) and isinstance(x.get("text"), str) and (t := _clean_text(x["text"]))]

        def write(con):
            con.execute("INSERT INTO dating_reports (at, from_id, from_name, to_id, to_name, reason, note, chat, said) VALUES (?,?,?,?,?,?,?,'[]',?)",
                        (_now(), me[0], me[1], them[0], them[1], reason, f"[avatar world] {note}".strip(), json.dumps(said)))
            if me[0] and them[0]:
                dating_learn.keep(con, me[0], them[0], 0.0)
            return True
        return self._do(write, False)
