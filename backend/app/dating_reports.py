"""Reporting someone (docs/DATING_SAFETY.md): the reason, a note and the last lines go into a list on this computer, which whoever runs the test reads with
scripts/dating_reports.py. The person who is reported is not told, and no page and no call shows a report to anyone.

A report is copied before the block deletes the messages. It stays when either of them deletes their profile, until it is deleted with the script.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field

from . import dating_learn, db
from . import dating_options as opt
from .config import Settings, get_settings
from .dating import ID_RE, _clean_text, _error, _now, _owner
from .dating_matches import _part

router = APIRouter(prefix="/api/dating/profiles/{user_id}", tags=["dating"])

LINES, LINE_MAX, NOTE_MAX, A_DAY = 20, 300, 500, 10


class Line(BaseModel):
    mine: bool
    text: str


class ReportIn(BaseModel):
    reason: str
    note: str = ""
    lines: list[Line] = Field(default=[], max_length=200)  # what was typed and said on the date, as the reporter's page has it
    block: bool = True


@router.post("/reports/{other_id}", status_code=201)
def report(user_id: str, other_id: str, body: ReportIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Works also when the other one has blocked them meanwhile: that must not stop a report."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        them = con.execute("SELECT display_name FROM users WHERE id = ?", (other_id,)).fetchone() if ID_RE.match(other_id) and other_id != user_id else None
        if them is None:
            return _error(404, "not_found", "This person is not here any more.")
        if body.reason not in opt.REPORT_REASONS:
            return _error(422, "invalid_report", "Pick a reason from the list.")
        note = _clean_text(body.note)
        if len(note) > NOTE_MAX:
            return _error(422, "invalid_report", f"Keep the note to {NOTE_MAX} characters.")
        now = _now()
        if con.execute("SELECT COUNT(*) FROM dating_reports WHERE from_id = ? AND substr(at, 1, 10) = ?", (user_id, now[:10])).fetchone()[0] >= A_DAY:
            return _error(429, "too_many", "That is a lot of reports for one day. You can still block people.")
        chat = con.execute("SELECT * FROM dating_messages WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id DESC LIMIT ?",
                           (user_id, other_id, other_id, user_id, LINES)).fetchall()[::-1]
        me = con.execute("SELECT display_name FROM users WHERE id = ?", (user_id,)).fetchone()
        said = [{"mine": x.mine, "text": t[:LINE_MAX]} for x in body.lines[-LINES:] if (t := _clean_text(x.text))]
        con.execute("INSERT INTO dating_reports (at, from_id, from_name, to_id, to_name, reason, note, chat, said) VALUES (?,?,?,?,?,?,?,?,?)",
                    (now, user_id, me["display_name"], other_id, them["display_name"], body.reason, note,
                     json.dumps([{"mine": m["from_id"] == user_id, "at": m["at"], "text": m["text"]} for m in chat]), json.dumps(said)))
        if body.block:
            _part(con, user_id, other_id)
            dating_learn.keep(con, user_id, other_id, 0.0)  # for the reporter's own suggestions: a date with them was no good one
            con.execute("INSERT OR IGNORE INTO dating_blocks (from_id, to_id, at) VALUES (?,?,?)", (user_id, other_id, now))
    return {"reported": True, "blocked": body.block}
