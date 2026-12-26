"""/api/dating, step 2: who fits whom, likes and passes, matches with their messages, and blocking (docs/DATING_MATCHES.md).

Two people are suggested to each other only when they share a language and each is what the other asked for: gender, age, distance and every
dealbreaker, both ways. Distance leaves nobody out when one of the two came with an invite (app/friends.py): friends meet online. The fit is mostly how well each one's answers suit the other (weighted by how much each question matters to them), and a little
the interests, the distance and what they look for, so it is the same number on both sides. A few people are today's, one of them a wildcard. Nobody
sees another person's answers, is told that they were liked (unless they like back) or passed, or learns why someone is not suggested.

Every call is for one's own profile and needs its key (X-Profile-Key).
"""

from __future__ import annotations

import hashlib
import json
import math
from datetime import date, datetime, time, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import dating_learn, dating_photos, db
from . import dating_options as opt
from .config import Settings, get_settings
from .dating import ID_RE, _clean_text, _error, _now, _owner, _read, age_on

router = APIRouter(prefix="/api/dating/profiles/{user_id}", tags=["dating"])

MESSAGE_MAX = 1000
FIT_STEP = 5  # the fit is shown in steps of 5 %, so changing one answer of your own does not tell what someone else answered
SHARES = {"answers": 0.4, "interests": 0.4, "distance": 0.1, "intent": 0.1}  # what the score is made of
FEW_QUESTIONS = 1  # n questions in common count for n / (n + this): little is known from a few
OTHER_ANSWER = 0.5  # someone who did not say which answers they are fine with: another answer than their own counts half, the same one whole
NEAR_KM = 20  # the distance counts for e^(-km / this)
A_DAY = 5  # people a day, the last of them a wildcard; the page can still show the others when asked
CROWD_FREE, CROWD_STEP = 5, 0.1  # from the sixth like in a day on, each puts someone a little lower in everybody's list for the rest of that day
OPPOSITE = {frozenset(("serious", "casual"))}  # wishes that rarely go together: these people come last, they are not left out


# ---------- who fits whom (no database here) ----------

def distance_km(a: dict, b: dict) -> float | None:
    """Between the two city centres; None when a city is not in the fixed list."""
    if a["city"].lower() == b["city"].lower():
        return 0.0
    if None in (a["lat"], a["lon"], b["lat"], b["lon"]):
        return None
    la, lb = math.radians(a["lat"]), math.radians(b["lat"])
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin(math.radians(b["lon"] - a["lon"]) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def _far(a: dict, b: dict, km: float | None) -> bool:
    """Whether b lives farther away than a would travel."""
    return km is not None and km > a["travel_km"]


def _wants(a: dict, b: dict, km: float | None) -> bool:
    """Whether b is someone a asked to meet."""
    if b["gender"] not in a["wants_genders"] or not a["age_min"] <= b["age"] <= a["age_max"]:
        return False
    if _far(a, b, km) and not any(p.get("invited") or p.get("demo") for p in (a, b)):
        return False
    return all(b["answers"][q]["answer"] in mine["accepted"] for q, mine in a["answers"].items() if mine["importance"] == "dealbreaker" and q in b["answers"])


def suits(a: dict, b: dict) -> bool:
    if any(x.get("demo") and y.get("invited") for x, y in ((a, b), (b, a))):
        return False  # the made-up people (demo.py) are for testing on this computer, never for an invited friend
    km = distance_km(a, b)
    return bool(set(a["languages"]) & set(b["languages"])) and _wants(a, b, km) and _wants(b, a, km)


def _meets(question: str, mine: dict, theirs: str) -> float:
    """How well their answer meets mine, 0..1. What I said I accept is met or not. As long as I accept every answer I said nothing about it, so then the same answer
    counts more than another; not for the private fields, where nothing is taken for granted."""
    if theirs not in mine["accepted"]:
        return 0.0
    q = opt.QUESTION_IDS.get(question)
    said_nothing = q is not None and {x["id"] for x in q["answers"]} <= set(mine["accepted"])
    return OTHER_ANSWER if said_nothing and theirs != mine["answer"] else 1.0


def _satisfied(a: dict, b: dict, both: set[str]) -> float:
    """The share (0..1) of what matters to a that b's answers meet."""
    total = sum(opt.IMPORTANCE_WEIGHT[a["answers"][q]["importance"]] for q in both)
    met = sum(opt.IMPORTANCE_WEIGHT[a["answers"][q]["importance"]] * _meets(q, a["answers"][q], b["answers"][q]["answer"]) for q in both)
    return met / total if total else 1.0


def _alike(a: dict, b: dict) -> float:
    """The interests both have, as a share of all the two have."""
    mine, theirs = set(a["interests"]), set(b["interests"])
    return len(mine & theirs) / len(mine | theirs) if mine | theirs else 0.0


def score(a: dict, b: dict) -> float:
    """0..1, the same both ways: the answers (the geometric mean of the two shares, less the fewer questions in common), interests, distance and intent."""
    both, km = a["answers"].keys() & b["answers"].keys(), distance_km(a, b)
    known = len(both)
    parts = {
        "answers": math.sqrt(_satisfied(a, b, both) * _satisfied(b, a, both)) * known / (known + FEW_QUESTIONS),
        "interests": _alike(a, b),
        "distance": 0.5 if km is None else math.exp(-km / NEAR_KM),  # a city that is not in the list is neither near nor far
        "intent": 1.0 if a["intent"] == b["intent"] else 0.0 if _apart(a, b) else 0.5,
    }
    return sum(SHARES[k] * v for k, v in parts.items())


def fit(a: dict, b: dict) -> int | None:
    """The score as it is shown: 0..100 in steps. None without a question in common."""
    return FIT_STEP * round(100 * score(a, b) / FIT_STEP) if a["answers"].keys() & b["answers"].keys() else None


def _said(a) -> dict | None:
    """A stored answer as it counts. The five questions: only the answer, for the page no longer asks what one accepts of others or how much it matters. Older questions: not at all."""
    if a["question_id"] in opt.ASKED:
        return {"answer": a["answer"], "accepted": [x["id"] for x in opt.QUESTION_IDS[a["question_id"]]["answers"]], "importance": "somewhat"}
    return {"answer": a["answer"], "accepted": json.loads(a["accepted"]), "importance": a["importance"]} if a["question_id"] in opt.SENSITIVE_IDS else None


def _apart(a: dict, b: dict) -> bool:
    return frozenset((a["intent"], b["intent"])) in OPPOSITE


def in_order(me: dict, people: list[dict], likes: dict[str, int], seen: int, day: str, dates: list[tuple[dict, float]] = ()) -> tuple[list[dict], int, str | None]:
    """Everyone who suits, today's first; how many are today's; and which of those is the wildcard.

    likes: how many likes each got today; those with many come later, so that not everyone is shown the same few. The shown fit does not change:
    it would tell how many likes someone got. dates: `me`'s own, with how good each was (dating_learn.py). seen: how many `me` chose about today. The wildcard is picked by the day, so it stays the same all day.
    """
    rank = {p["id"]: (score(me, p) + dating_learn.nudge(p, dates)) / (1 + CROWD_STEP * max(0, likes.get(p["id"], 0) - CROWD_FREE)) for p in people}
    away = {p["id"]: km if _far(me, p, km := distance_km(me, p)) else 0 for p in people}  # invited friends who live farther than asked for: after the others, the nearest first
    people = sorted(people, key=lambda p: (_apart(me, p), away[p["id"]], -rank[p["id"]], p["id"]))
    left = min(max(0, A_DAY - seen), len(people))
    if not left or left == len(people):
        return people, left, None
    top, rest = people[:left - 1], people[left - 1:]
    pool = [p for p in rest if not _apart(me, p)] or rest
    wild = min(pool, key=lambda p: hashlib.sha256(f"{day} {me['id']} {p['id']}".encode()).digest())
    return [*top, wild, *(p for p in rest if p is not wild)], left, wild["id"]


# ---------- reading ----------

def _person(con, user_id: str, today: date) -> dict | None:
    r = con.execute("SELECT u.birth_date, p.* FROM users u JOIN dating_profiles p ON p.user_id = u.id WHERE u.id = ?", (user_id,)).fetchone()
    if r is None:
        return None
    rows = con.execute("SELECT question_id, answer, accepted, importance FROM profile_answers WHERE user_id = ?", (user_id,))
    return {
        "id": user_id, "age": age_on(date.fromisoformat(r["birth_date"]), today), "gender": r["gender"], "wants_genders": json.loads(r["wants_genders"]),
        "age_min": r["age_min"], "age_max": r["age_max"], "city": r["city"], "lat": r["lat"], "lon": r["lon"], "travel_km": r["travel_km"],
        "intent": r["intent"], "interests": json.loads(r["interests"]), "languages": json.loads(r["languages"]),
        "invited": con.execute("SELECT 1 FROM dating_invites WHERE user_id = ?", (user_id,)).fetchone() is not None,
        "demo": con.execute("SELECT 1 FROM dating_demo WHERE user_id = ?", (user_id,)).fetchone() is not None,
        "answers": {q: v for a in rows if (q := a["question_id"], v := _said(a))[1]},
    }


def _card(con, me: dict, them: dict, today: date) -> dict:
    """What `me` sees of them: the public profile, the fit and what the two share."""
    km = distance_km(me, them)
    return {
        **_read(con, them["id"], False, today), "fit": fit(me, them), "distance_km": None if km is None else round(km),
        "shared_interests": [i for i in me["interests"] if i in them["interests"]], "shared_languages": [x for x in me["languages"] if x in them["languages"]],
    }


def _blocked(con, a: str, b: str) -> bool:
    return con.execute("SELECT 1 FROM dating_blocks WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)", (a, b, b, a)).fetchone() is not None


def _likes(con, a: str, b: str) -> bool:
    return con.execute("SELECT 1 FROM dating_choices WHERE from_id = ? AND to_id = ? AND choice = 'like'", (a, b)).fetchone() is not None


def _matched(con, a: str, b: str) -> bool:
    return _likes(con, a, b) and _likes(con, b, a) and not _blocked(con, a, b)


def _part(con, a: str, b: str) -> None:
    """Whatever was between the two is gone: the choice of the one who leaves, and the messages, the answers after a date and the photo steps of both.
    How good a date was stays, as one number for each (dating_learn.py)."""
    for x, y in ((a, b), (b, a)):
        dating_learn.keep(con, x, y, dating_learn.outcome_now(con, x, y))
    con.execute("DELETE FROM dating_choices WHERE from_id = ? AND to_id = ?", (a, b))
    for table in ("dating_messages", "dating_again", "dating_photos", "dating_video", "dating_reveal"):
        con.execute(f"DELETE FROM {table} WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)", (a, b, b, a))


def _again(con, a: str, b: str) -> bool:
    """Both said they would meet again. One yes alone is never told."""
    return con.execute("SELECT COUNT(*) FROM dating_again WHERE again = 1 AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))", (a, b, b, a)).fetchone()[0] == 2


def _message(m, user_id: str) -> dict:
    return {"id": m["id"], "mine": m["from_id"] == user_id, "at": m["at"], "text": m["text"]}


# ---------- the calls ----------

class Choice(BaseModel):
    choice: Literal["like", "pass"]


class AgainIn(BaseModel):
    again: bool


class DateIn(BaseModel):
    """The date as this person's page measured it, in seconds: together, and how long each talked."""
    seconds: int = Field(ge=0, le=86400)
    mine: int = Field(ge=0, le=86400)
    theirs: int = Field(ge=0, le=86400)


class MessageIn(BaseModel):
    text: str


def _other(con, user_id: str, other_id: str):
    """The error when `other_id` is nobody this person can act on. A block by the other looks the same as a profile that is gone."""
    here = ID_RE.match(other_id) and con.execute("SELECT 1 FROM dating_profiles WHERE user_id = ?", (other_id,)).fetchone()
    if not here or other_id == user_id or _blocked(con, user_id, other_id):
        return _error(404, "not_found", "This person is not here any more.")
    return None


@router.get("/people")
def people(user_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Who to show: suggestions (the first `today` of them are today's), matches (newest message first), and whom this person blocked."""
    today = date.today()
    midnight = datetime.combine(today, time.min).astimezone(timezone.utc).isoformat(timespec="seconds")  # of this computer's day, written as `at` is
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        me = _person(con, user_id, today)
        mine = {r["to_id"]: r["choice"] for r in con.execute("SELECT to_id, choice FROM dating_choices WHERE from_id = ?", (user_id,))}
        suited, matches = [], []
        for (other,) in con.execute("SELECT user_id FROM dating_profiles WHERE user_id != ?", (user_id,)).fetchall():
            if _blocked(con, user_id, other):
                continue
            if _matched(con, user_id, other):
                last = con.execute("SELECT * FROM dating_messages WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id DESC LIMIT 1",
                                   (user_id, other, other, user_id)).fetchone()
                since = con.execute("SELECT MAX(at) FROM dating_choices WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)",
                                    (user_id, other, other, user_id)).fetchone()[0]
                unread = con.execute("SELECT COUNT(*) FROM dating_messages WHERE from_id = ? AND to_id = ? AND seen = 0", (other, user_id)).fetchone()[0]
                matches.append({**_card(con, me, _person(con, other, today), today), "matched_at": since, "unread": unread, "last": _message(last, user_id) if last else None,
                                "again": _again(con, user_id, other), "photos": dating_photos.state(con, user_id, other)})
            elif other not in mine and suits(me, them := _person(con, other, today)):
                suited.append(them)
        likes = dict(con.execute("SELECT to_id, COUNT(*) FROM dating_choices WHERE choice = 'like' AND at >= ? GROUP BY to_id", (midnight,)).fetchall())
        seen = con.execute("SELECT COUNT(*) FROM dating_choices WHERE from_id = ? AND at >= ?", (user_id, midnight)).fetchone()[0]
        dates = [(who, good) for other, good in dating_learn.dated(con, user_id) if (who := _person(con, other, today))]
        suited, todays, wildcard = in_order(me, suited, likes, seen, today.isoformat(), dates)
        suggestions = [_card(con, me, them, today) for them in suited]
        matches.sort(key=lambda c: (c["last"] or {}).get("at") or c["matched_at"], reverse=True)
        blocked = [dict(r) for r in con.execute(
            "SELECT u.id, u.display_name FROM dating_blocks b JOIN users u ON u.id = b.to_id WHERE b.from_id = ? ORDER BY b.at", (user_id,))]
    choices = list(mine.values())
    waiting = sum(1 for i, c in mine.items() if c == "like" and i not in {m["id"] for m in matches})
    return {"suggestions": suggestions, "today": todays, "wildcard": wildcard, "matches": matches, "blocked": blocked, "passed": choices.count("pass"), "liked": waiting}


@router.put("/choices/{other_id}")
def choose(user_id: str, other_id: str, body: Choice, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Like or pass. `matched` tells whether they like this person too; nothing is said when they do not (yet)."""
    today = date.today()
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _other(con, user_id, other_id)) is not None:
            return err
        if body.choice == "like" and not _likes(con, user_id, other_id) and not suits(_person(con, user_id, today), _person(con, other_id, today)):
            return _error(404, "not_found", "This person is not here any more.")  # not suggested (any more), without telling why
        if body.choice == "pass" and _matched(con, user_id, other_id):
            _part(con, user_id, other_id)
        con.execute("INSERT INTO dating_choices (from_id, to_id, choice, at) VALUES (?,?,?,?)"
                    " ON CONFLICT (from_id, to_id) DO UPDATE SET choice = excluded.choice, at = excluded.at", (user_id, other_id, body.choice, _now()))
        return {"choice": body.choice, "matched": _matched(con, user_id, other_id)}


@router.delete("/choices/{other_id}", status_code=204)
def take_back(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Undoes a pass. A like is not taken back here: once they like each other it is a match, and that is ended with a pass."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        con.execute("DELETE FROM dating_choices WHERE from_id = ? AND to_id = ? AND choice = 'pass'", (user_id, other_id))
    return Response(status_code=204)


@router.delete("/passes", status_code=204)
def see_again(user_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Everyone this person passed can be suggested again."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        con.execute("DELETE FROM dating_choices WHERE from_id = ? AND choice = 'pass'", (user_id,))
    return Response(status_code=204)


@router.put("/blocks/{other_id}", status_code=204)
def block(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Neither sees the other any more, and the messages between them are deleted. The other person is not told."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _other(con, user_id, other_id)) is not None:
            return err
        _part(con, user_id, other_id)
        con.execute("INSERT INTO dating_blocks (from_id, to_id, at) VALUES (?,?,?)", (user_id, other_id, _now()))
    return Response(status_code=204)


@router.delete("/blocks/{other_id}", status_code=204)
def unblock(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        con.execute("DELETE FROM dating_blocks WHERE from_id = ? AND to_id = ?", (user_id, other_id))
    return Response(status_code=204)


def _not_matched(con, user_id: str, other_id: str):
    return None if ID_RE.match(other_id) and _matched(con, user_id, other_id) else _error(403, "not_matched", "You can write to each other once you are connected.")


@router.get("/messages/{other_id}")
def messages(user_id: str, other_id: str, after: int = 0, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """The messages with one match, oldest first (`after`: only those newer than that id). Theirs count as seen from now on."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _not_matched(con, user_id, other_id)) is not None:
            return err
        rows = con.execute("SELECT * FROM dating_messages WHERE id > ? AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)) ORDER BY id",
                           (after, user_id, other_id, other_id, user_id)).fetchall()
        con.execute("UPDATE dating_messages SET seen = 1 WHERE from_id = ? AND to_id = ?", (other_id, user_id))
        return {"messages": [_message(m, user_id) for m in rows]}


@router.post("/messages/{other_id}", status_code=201)
def write(user_id: str, other_id: str, body: MessageIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    text = _clean_text(body.text)
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _not_matched(con, user_id, other_id)) is not None:
            return err
        if not 1 <= len(text) <= MESSAGE_MAX:
            return _error(422, "invalid_message", f"Write 1 to {MESSAGE_MAX} characters.")
        cur = con.execute("INSERT INTO dating_messages (from_id, to_id, at, text) VALUES (?,?,?,?)", (user_id, other_id, _now(), text))
        return _message(con.execute("SELECT * FROM dating_messages WHERE id = ?", (cur.lastrowid,)).fetchone(), user_id)


@router.put("/dates/{other_id}", status_code=204)
def dated(user_id: str, other_id: str, body: DateIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """A date is over. Used only for this person's own suggestions; the other's page sends its own."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _not_matched(con, user_id, other_id)) is not None:
            return err
        con.execute("INSERT INTO dating_dates (from_id, to_id, seconds, mine, theirs) VALUES (?,?,?,?,?) ON CONFLICT (from_id, to_id) DO UPDATE SET"
                    " seconds = excluded.seconds, mine = excluded.mine, theirs = excluded.theirs, outcome = NULL", (user_id, other_id, body.seconds, body.mine, body.theirs))
    return Response(status_code=204)


@router.put("/again/{other_id}")
def meet_again(user_id: str, other_id: str, body: AgainIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """After a date: would this person meet them again? `both` only when both said yes; a no is never passed on."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _not_matched(con, user_id, other_id)) is not None:
            return err
        con.execute("INSERT INTO dating_again (from_id, to_id, again, at) VALUES (?,?,?,?)"
                    " ON CONFLICT (from_id, to_id) DO UPDATE SET again = excluded.again, at = excluded.at", (user_id, other_id, int(body.again), _now()))
        return {"again": body.again, "both": _again(con, user_id, other_id)}


@router.delete("/again/{other_id}", status_code=204)
def new_evening(user_id: str, other_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """The two are together again: this person's answer after the last time is put aside, for they are asked anew. Each page does it for its own person.
    Otherwise an old yes of the one would be told as if it were about today. How good the last time was stays, as one number (dating_learn.py)."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key) or _not_matched(con, user_id, other_id)) is not None:
            return err
        dating_learn.keep(con, user_id, other_id, dating_learn.outcome_now(con, user_id, other_id))
        con.execute("DELETE FROM dating_again WHERE from_id = ? AND to_id = ?", (user_id, other_id))
    return Response(status_code=204)
