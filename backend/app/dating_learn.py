"""What someone's own dates say about whom to suggest next (docs/DATING_MATCHES.md, "Learning from dates").

It learns only from what this person may know anyway: their own answer after the date, a yes that both gave, the photo step both reached, and how long
the two were together and how evenly they talked. The other's no, or a yes that was not returned, is never used: the order of the suggestions could give
it away. It changes only the order a person sees, by a little, and never the fit.
"""

from __future__ import annotations

import math

from .dating_photos import STEPS, shared_step

NUDGE = 0.15  # the most it adds to or takes from a score of 0..1
CALM = 2  # n dates count for n / (n + this), so that one evening does not decide
LONG = 15 * 60  # seconds together that count as a long date
TALKED = 20  # seconds of talk below which nothing is said about the balance (they may have typed)


def outcome(again: bool, both: bool, step: int, seconds: int, mine: int, theirs: int) -> float:
    """How good a date was for one of the two, 0..1. With a yes it is at least half, with a no always under it."""
    balance = min(mine, theirs) / max(mine, theirs) if mine + theirs >= TALKED else 0.5
    return 0.5 * again + 0.15 * (again and both) + 0.1 * step / STEPS + 0.15 * balance + 0.1 * min(1.0, seconds / LONG)


def alike(a: dict, b: dict) -> float:
    """0..1, from what everyone sees on a card: interests, what they look for, age. No answers, and no looks."""
    mine, theirs = set(a["interests"]), set(b["interests"])
    shared = len(mine & theirs) / len(mine | theirs) if mine | theirs else 0.0
    return 0.6 * shared + 0.2 * (a["intent"] == b["intent"]) + 0.2 * math.exp(-abs(a["age"] - b["age"]) / 5)


def nudge(person: dict, dates: list[tuple[dict, float]]) -> float:
    """What to add to this person's score: more when they are like the good dates, less when like the bad ones."""
    return NUDGE * sum(alike(person, who) * (2 * good - 1) for who, good in dates) / (len(dates) + CALM)


def outcome_now(con, me: str, other: str) -> float | None:
    """From what is stored about the two; when they are no longer matched, what was kept then. None: no date, or no answer after it."""
    date = con.execute("SELECT * FROM dating_dates WHERE from_id = ? AND to_id = ?", (me, other)).fetchone()
    said = dict(con.execute("SELECT from_id, again FROM dating_again WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)", (me, other, other, me)).fetchall())
    if me not in said:
        return date["outcome"] if date else None
    seconds, mine, theirs = (date["seconds"], date["mine"], date["theirs"]) if date else (0, 0, 0)
    return outcome(bool(said[me]), bool(said[me] and said.get(other)), shared_step(con, me, other), seconds, mine, theirs)


def keep(con, me: str, other: str, good: float | None) -> None:
    """The match ends: only this one number stays, and only for `me`."""
    if good is not None:
        con.execute("INSERT INTO dating_dates (from_id, to_id, outcome) VALUES (?,?,?) ON CONFLICT (from_id, to_id)"
                    " DO UPDATE SET outcome = excluded.outcome, seconds = 0, mine = 0, theirs = 0", (me, other, good))


def dated(con, me: str) -> list[tuple[str, float]]:
    ids = con.execute("SELECT to_id FROM dating_dates WHERE from_id = ? UNION SELECT to_id FROM dating_again WHERE from_id = ?", (me, me)).fetchall()
    return [(other, good) for (other,) in ids if (good := outcome_now(con, me, other)) is not None]
