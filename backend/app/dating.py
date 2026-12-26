"""/api/dating: sign-up and dating profiles for the friends test (docs/DATING_PROFILES.md). Step 1 of the avatar-first dating plan.

Everything stays on this computer, in the same SQLite file as the avatars. A profile holds the basics, the intent, the values and lifestyle
answers (each with the answers accepted from a partner and how much it matters), interests, and optional sensitive fields that are off unless the
person turns them on. No field rates looks, and no photo is kept here: the profile only links the person's avatar by its id.

There are no accounts yet. Sign-up returns a key that the person's browser keeps; changing, reading in full or deleting the profile needs it.
Others (later: the matching and the date rooms) see only the public part: name, age, gender, city, intent, languages, interests, whether there is an
avatar, how it looks when they put it on their card, and the hello it says there.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, Header
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

from . import db
from . import dating_options as opt
from .config import Settings, get_settings
from .dating_look import clean_look

router = APIRouter(prefix="/api/dating", tags=["dating"])

ID_RE = re.compile(r"^[0-9a-f]{32}$")
NAME_MAX, CITY_MAX = 40, 60
CONTACT = re.compile(r"(?:\d[\s().+-]*){7,}|@\S|\S@|https?:|www\.", re.I)  # a phone number, an email or a link: not for people one has not matched with
VOICE_RE = re.compile(r"^[\w:+. -]{1,120}$")
CONTROL = re.compile(r"[\x00-\x1f\x7f]")


class Answer(BaseModel):
    question_id: str
    answer: str
    accepted: list[str]
    importance: str


class ProfileIn(BaseModel):
    display_name: str
    birth_date: date
    gender: str
    wants_genders: list[str]
    age_min: int
    age_max: int
    city: str
    travel_km: int
    languages: list[str]
    intent: str
    answers: list[Answer]
    interests: list[str] = []
    sensitive: list[Answer] = []  # only the fields the person turned on
    avatar_id: str | None = None
    intro: str = ""  # what their avatar says on the card; everyone who sees the card can read and hear it
    intro_voice: str | None = None  # a voice of /api/speech; None, or one that is gone: one that fits the avatar
    avatar_look: dict | None = None  # how their avatar looks on the card (dating_look.py); None: no avatar there


class SignUp(ProfileIn):
    consent: bool = False


def _error(status: int, code: str, message: str, **extra) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}, **extra})


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def age_on(birth: date, today: date) -> int:
    return today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))


def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def _clean_text(text: str) -> str:
    return " ".join(CONTROL.sub(" ", text).split())


def _avatar_exists(con, avatar_id: str | None) -> bool:
    return bool(avatar_id) and con.execute("SELECT 1 FROM avatars WHERE id = ?", (avatar_id,)).fetchone() is not None


def _check_answers(items: list[Answer], bank: dict, field: str, problems: dict) -> None:
    seen = set()
    for i, a in enumerate(items):
        q = bank.get(a.question_id)
        where = f"{field}.{i}"
        if q is None:
            problems[where] = f"There is no question '{a.question_id}'."
            continue
        if a.question_id in seen:
            problems[where] = f"'{a.question_id}' is answered twice."
        seen.add(a.question_id)
        ids = [x["id"] for x in q["answers"]]
        if a.answer not in ids:
            problems[where] = f"'{a.answer}' is not one of the answers to '{a.question_id}'."
        elif not a.accepted or any(x not in ids for x in a.accepted) or len(set(a.accepted)) != len(a.accepted):
            problems[where] = f"Pick at least one answer you accept for '{a.question_id}', each once, from its list."
        elif a.importance not in opt.IMPORTANCE:
            problems[where] = f"'{a.importance}' is not a level of importance."


def _subset(values: list[str], allowed, field: str, problems: dict, least: int, most: int, what: str) -> None:
    if len(set(values)) != len(values):
        problems[field] = f"Each {what} only once."
    elif any(v not in allowed for v in values):
        problems[field] = f"Pick {what}s from the list."
    elif not least <= len(values) <= most:
        problems[field] = f"Pick {least} to {most} {what}s." if least else f"Pick at most {most} {what}s."


def validate(p: ProfileIn, today: date) -> tuple[dict, dict]:
    """(problems by field, cleaned values). Nothing is stored unless problems is empty."""
    problems: dict[str, str] = {}
    name = _clean_text(p.display_name)
    if not 1 <= len(name) <= NAME_MAX:
        problems["display_name"] = f"Give a name of 1 to {NAME_MAX} characters."
    age = age_on(p.birth_date, today)
    if p.birth_date > today or age > 120:
        problems["birth_date"] = "That birth date cannot be right."
    elif age < opt.MIN_AGE:
        problems["birth_date"] = f"You must be {opt.MIN_AGE} or older."
    if p.gender not in opt.GENDERS:
        problems["gender"] = "Pick your gender from the list."
    _subset(p.wants_genders, opt.GENDERS, "wants_genders", problems, 1, len(opt.GENDERS), "gender")
    if not (opt.MIN_AGE <= p.age_min <= p.age_max <= opt.MAX_AGE):
        problems["age_range"] = f"The ages you want to meet must be from {opt.MIN_AGE} to {opt.MAX_AGE}, the lower one first."
    city = _clean_text(p.city)
    known = next((c for c in opt.CITIES if c.lower() == city.lower()), None)
    if not 1 <= len(city) <= CITY_MAX:
        problems["city"] = f"Give your city in 1 to {CITY_MAX} characters."
    if not 1 <= p.travel_km <= opt.MAX_TRAVEL_KM:
        problems["travel_km"] = f"How far you would travel must be 1 to {opt.MAX_TRAVEL_KM} km."
    _subset(p.languages, opt.LANGUAGES, "languages", problems, 1, opt.MAX_LANGUAGES, "language")
    if p.intent not in opt.INTENTS:
        problems["intent"] = "Pick what you are looking for from the list."
    _subset(p.interests, opt.INTERESTS, "interests", problems, 0, opt.MAX_INTERESTS, "interest")
    _check_answers(p.answers, opt.QUESTION_IDS, "answers", problems)
    if not opt.MIN_ANSWERS <= len(p.answers) <= len(opt.QUESTIONS) and "answers" not in problems:
        problems["answers"] = f"Answer at least {opt.MIN_ANSWERS} of the {len(opt.ASKED)} questions."
    _check_answers(p.sensitive, opt.SENSITIVE_IDS, "sensitive", problems)
    if p.avatar_id is not None and not ID_RE.match(p.avatar_id):
        problems["avatar_id"] = "That is not an avatar id."
    intro = _clean_text(p.intro)
    if len(intro) > opt.MAX_INTRO:
        problems["intro"] = f"Keep your hello to {opt.MAX_INTRO} characters."
    elif CONTACT.search(intro):
        problems["intro"] = "Leave phone numbers, emails and links out of your hello: everyone who sees your card can read it."
    elif intro and not re.search(r"[^\W\d_]", intro):
        problems["intro"] = "Your hello needs some words to say."
    if p.intro_voice is not None and not VOICE_RE.match(p.intro_voice):
        problems["intro_voice"] = "Pick a voice from the list."
    look = clean_look(p.avatar_look) if p.avatar_look is not None else None
    if p.avatar_look is not None and look is None:
        problems["avatar_look"] = "That is not an avatar for the card."
    lat, lon = opt.CITIES[known] if known else (None, None)
    return problems, {"display_name": name, "city": known or city, "lat": lat, "lon": lon, "age": age, "look": look, "intro": intro}


def _write(con, user_id: str, p: ProfileIn, clean: dict) -> None:
    con.execute("DELETE FROM dating_profiles WHERE user_id = ?", (user_id,))
    con.execute("DELETE FROM profile_answers WHERE user_id = ?", (user_id,))
    con.execute(
        "INSERT INTO dating_profiles (user_id, gender, wants_genders, age_min, age_max, city, lat, lon, travel_km, languages, intent, interests, avatar_look, intro, intro_voice)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (user_id, p.gender, json.dumps(p.wants_genders), p.age_min, p.age_max, clean["city"], clean["lat"], clean["lon"], p.travel_km,
         json.dumps(p.languages), p.intent, json.dumps(p.interests), json.dumps(clean["look"]) if clean["look"] else None, clean["intro"], p.intro_voice if clean["intro"] else None),
    )
    rows = [(user_id, a.question_id, 0, a.answer, json.dumps(a.accepted), a.importance) for a in p.answers]
    rows += [(user_id, a.question_id, 1, a.answer, json.dumps(a.accepted), a.importance) for a in p.sensitive]
    con.executemany("INSERT INTO profile_answers (user_id, question_id, sensitive, answer, accepted, importance) VALUES (?,?,?,?,?,?)", rows)


def _read(con, user_id: str, owner: bool, today: date) -> dict | None:
    u = con.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    p = con.execute("SELECT * FROM dating_profiles WHERE user_id = ?", (user_id,)).fetchone()
    if u is None or p is None:
        return None
    birth = date.fromisoformat(u["birth_date"])
    avatar = u["avatar_id"] if _avatar_exists(con, u["avatar_id"]) else None  # an avatar deleted since is no longer linked
    public = {
        "id": u["id"], "display_name": u["display_name"], "age": age_on(birth, today), "gender": p["gender"], "city": p["city"],
        "intent": p["intent"], "languages": json.loads(p["languages"]), "interests": json.loads(p["interests"]), "has_avatar": avatar is not None,  # not its id: that opens the photo (dating_photos.py)
        "avatar_look": json.loads(p["avatar_look"]) if p["avatar_look"] else None,
        "intro": p["intro"] or "", "intro_voice": p["intro_voice"],
    }
    if not owner:
        return public
    answers = con.execute("SELECT * FROM profile_answers WHERE user_id = ? ORDER BY rowid", (user_id,)).fetchall()
    shape = lambda a: {"question_id": a["question_id"], "answer": a["answer"], "accepted": json.loads(a["accepted"]), "importance": a["importance"]}  # noqa: E731
    return {
        **public, "avatar_id": avatar, "birth_date": u["birth_date"], "wants_genders": json.loads(p["wants_genders"]), "age_min": p["age_min"], "age_max": p["age_max"],
        "travel_km": p["travel_km"], "has_place": p["lat"] is not None,
        "answers": [shape(a) for a in answers if not a["sensitive"]], "sensitive": [shape(a) for a in answers if a["sensitive"]],
        "created_at": u["created_at"], "updated_at": u["updated_at"],
    }


def _owner(con, user_id: str, key: str | None):
    """None when the key opens this profile, else the error to return."""
    u = con.execute("SELECT key_hash FROM users WHERE id = ?", (user_id,)).fetchone() if ID_RE.match(user_id) else None
    if u is None:
        return _error(404, "not_found", "No such profile.")
    if not key:
        return _error(401, "key_required", "This needs the profile's key, which the browser that made it keeps.")
    if not hmac.compare_digest(u["key_hash"], _hash(key)):
        return _error(403, "wrong_key", "That key does not open this profile.")
    return None


def _invalid(problems: dict) -> JSONResponse:
    if set(problems) == {"birth_date"} and "older" in problems["birth_date"]:
        return _error(422, "under_18", problems["birth_date"], fields=problems)
    return _error(422, "invalid_profile", "Some answers need fixing: " + " ".join(problems.values()), fields=problems)


@router.get("/options")
def get_options() -> dict:
    return opt.options()


@router.post("/profiles", status_code=201)
def sign_up(body: SignUp, s: Settings = Depends(get_settings)):
    if not body.consent:
        return _error(400, "consent_required", "Please agree that your profile is stored on this computer first.")
    today = date.today()
    problems, clean = validate(body, today)
    with db.connect(s.storage_dir) as con:
        if body.avatar_id and "avatar_id" not in problems and not _avatar_exists(con, body.avatar_id):
            problems["avatar_id"] = "That avatar does not exist (any more)."
        if problems:
            return _invalid(problems)
        user_id, key, now = uuid.uuid4().hex, secrets.token_urlsafe(32), _now()
        con.execute(
            "INSERT INTO users (id, created_at, updated_at, key_hash, consent_at, display_name, birth_date, avatar_id) VALUES (?,?,?,?,?,?,?,?)",
            (user_id, now, now, _hash(key), now, clean["display_name"], body.birth_date.isoformat(), body.avatar_id),
        )
        _write(con, user_id, body, clean)
        profile = _read(con, user_id, True, today)
    return {"key": key, "profile": profile}


@router.get("/profiles/{user_id}")
def get_profile(user_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """The whole profile with its key; without one, only the part others may see."""
    with db.connect(s.storage_dir) as con:
        if x_profile_key is not None:
            if (err := _owner(con, user_id, x_profile_key)) is not None:
                return err
        found = _read(con, user_id, x_profile_key is not None, date.today()) if ID_RE.match(user_id) else None
    return found if found else _error(404, "not_found", "No such profile.")


@router.put("/profiles/{user_id}")
def update_profile(user_id: str, body: ProfileIn, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    today = date.today()
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        problems, clean = validate(body, today)
        if body.avatar_id and "avatar_id" not in problems and not _avatar_exists(con, body.avatar_id):
            problems["avatar_id"] = "That avatar does not exist (any more)."
        if problems:
            return _invalid(problems)
        con.execute("UPDATE users SET updated_at = ?, display_name = ?, birth_date = ?, avatar_id = ? WHERE id = ?",
                    (_now(), clean["display_name"], body.birth_date.isoformat(), body.avatar_id, user_id))
        _write(con, user_id, body, clean)
        return _read(con, user_id, True, today)


@router.delete("/profiles/{user_id}", status_code=204)
def delete_profile(user_id: str, s: Settings = Depends(get_settings), x_profile_key: str | None = Header(None)):
    """Deletes the person and everything of their profile. Their avatar stays: it is deleted in the Photo panel."""
    with db.connect(s.storage_dir) as con:
        if (err := _owner(con, user_id, x_profile_key)) is not None:
            return err
        erase(con, user_id)
    return Response(status_code=204)


def erase(con, user_id: str) -> None:
    for table, col in (("dating_demo", "user_id"), ("profile_answers", "user_id"), ("dating_profiles", "user_id"), ("users", "id")):
        con.execute(f"DELETE FROM {table} WHERE {col} = ?", (user_id,))
    for table in ("dating_choices", "dating_blocks", "dating_messages", "dating_again", "dating_photos", "dating_dates", "dating_video", "dating_reveal"):  # what they chose and wrote, and what others did about them
        con.execute(f"DELETE FROM {table} WHERE from_id = ? OR to_id = ?", (user_id, user_id))
