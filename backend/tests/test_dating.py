"""Dating profiles (app/dating.py, docs/DATING_PROFILES.md): sign-up with the 18+ check, what is stored and what others see, the key, the
optional sensitive fields, the link to the avatar, and deleting everything."""

import sqlite3
from datetime import date

import pytest

from app import dating_options as opt
from app.dating import age_on
from conftest import make_image, to_bytes


def years_ago(n: int, days: int = 0) -> str:
    t = date.today()
    try:
        d = t.replace(year=t.year - n)
    except ValueError:  # 29 February
        d = t.replace(year=t.year - n, day=28)
    return date.fromordinal(d.toordinal() + days).isoformat()


def answers(n=opt.MIN_ANSWERS):
    out = []
    for q in opt.QUESTIONS[:n]:
        ids = [a["id"] for a in q["answers"]]
        out.append({"question_id": q["id"], "answer": ids[0], "accepted": ids[:2], "importance": "somewhat"})
    return out


def body(**over):
    b = {
        "display_name": "Asha", "birth_date": years_ago(25), "gender": "woman", "wants_genders": ["man"], "age_min": 22, "age_max": 32,
        "city": "Hyderabad", "travel_km": 30, "languages": ["en", "te"], "intent": "serious", "answers": answers(),
        "interests": ["music", "trekking"], "consent": True,
    }
    b.update(over)
    return b


@pytest.fixture
def sign_up(client):
    return lambda **over: client.post("/api/dating/profiles", json=body(**over))


def rows(storage, table):
    con = sqlite3.connect(storage / "avatars.db")
    try:
        return con.execute(f"SELECT * FROM {table}").fetchall()
    finally:
        con.close()


# ---------- the fixed lists ----------

def test_options_lists_questions_and_limits(client):
    o = client.get("/api/dating/options").json()
    assert 20 <= len(o["questions"]) <= 40
    assert o["limits"]["min_answers"] == 8 and o["limits"]["max_interests"] == 15 and o["limits"]["min_age"] == 18
    assert [i["id"] for i in o["importance"]] == ["not_at_all", "a_little", "somewhat", "very", "dealbreaker"]
    assert {i["id"] for i in o["intents"]} == {"serious", "casual", "friends_first"}
    assert "Hyderabad" in o["cities"] and len(o["interests"]) >= 15
    for q in o["questions"] + o["sensitive"]:
        ids = [a["id"] for a in q["answers"]]
        assert len(ids) >= 2 and len(set(ids)) == len(ids), q["id"]
    assert {q["id"] for q in o["sensitive"]} == {"religion", "politics"}
    assert not {q["id"] for q in o["questions"]} & {q["id"] for q in o["sensitive"]}


def test_the_personal_questions_may_be_left_out_and_taken_back(client):
    o = client.get("/api/dating/options").json()
    assert {q["id"] for q in o["questions"] if q["personal"]} == {"children", "marriage", "living_family"} == set(opt.PERSONAL)
    every = answers(len(opt.QUESTIONS))
    without = [a for a in every if a["question_id"] not in opt.PERSONAL]
    assert client.post("/api/dating/profiles", json=body(answers=without[:opt.MIN_ANSWERS])).status_code == 201
    r = client.post("/api/dating/profiles", json=body(answers=every)).json()
    url, key = f"/api/dating/profiles/{r['profile']['id']}", {"X-Profile-Key": r["key"]}
    assert client.put(url, json=body(answers=without), headers=key).status_code == 200
    kept = client.get(url, headers=key).json()
    kept = kept.get("profile", kept)["answers"]
    assert [a["question_id"] for a in kept] and not {a["question_id"] for a in kept} & set(opt.PERSONAL) and len(kept) == len(without)


def test_nothing_rates_or_describes_looks():
    words = ("look", "attractive", "beauty", "pretty", "handsome", "height", "weight", "body", "skin", "caste")
    text = repr(opt.options()).lower()
    assert not [w for w in words if w in text]


def test_age_on_counts_whole_years():
    assert age_on(date(2000, 6, 15), date(2018, 6, 14)) == 17
    assert age_on(date(2000, 6, 15), date(2018, 6, 15)) == 18


# ---------- sign-up ----------

def test_sign_up_stores_the_profile_and_returns_a_key(sign_up, storage):
    r = sign_up()
    assert r.status_code == 201, r.text
    b = r.json()
    p = b["profile"]
    assert len(b["key"]) >= 40 and len(p["id"]) == 32
    assert p["age"] == 25 and p["city"] == "Hyderabad" and p["has_place"] is True
    assert len(p["answers"]) == opt.MIN_ANSWERS and p["sensitive"] == []
    assert p["answers"][0] == answers()[0]
    assert len(rows(storage, "users")) == 1 and len(rows(storage, "profile_answers")) == opt.MIN_ANSWERS
    assert b["key"].encode() not in (storage / "avatars.db").read_bytes()  # only its hash is kept


def test_names_and_cities_are_cleaned(sign_up):
    p = sign_up(display_name="  Asha \x07  R ", city=" hyderabad ").json()["profile"]
    assert p["display_name"] == "Asha R" and p["city"] == "Hyderabad"
    other = sign_up(city="Nellore").json()["profile"]
    assert other["city"] == "Nellore" and other["has_place"] is False


def test_consent_is_needed(sign_up, storage):
    r = sign_up(consent=False)
    assert r.status_code == 400 and r.json()["error"]["code"] == "consent_required"
    assert not (storage / "avatars.db").exists() or rows(storage, "users") == []


def test_under_18_is_refused_and_nothing_is_kept(sign_up, storage):
    r = sign_up(birth_date=years_ago(18, days=1))
    assert r.status_code == 422 and r.json()["error"]["code"] == "under_18"
    assert rows(storage, "users") == [] and rows(storage, "profile_answers") == []
    assert sign_up(birth_date=years_ago(18)).status_code == 201  # 18 today


@pytest.mark.parametrize("over, field", [
    ({"birth_date": years_ago(-1)}, "birth_date"),
    ({"gender": "robot"}, "gender"),
    ({"wants_genders": []}, "wants_genders"),
    ({"wants_genders": ["man", "man"]}, "wants_genders"),
    ({"age_min": 30, "age_max": 25}, "age_range"),
    ({"age_min": 16}, "age_range"),
    ({"travel_km": 0}, "travel_km"),
    ({"languages": []}, "languages"),
    ({"languages": ["en", "klingon"]}, "languages"),
    ({"intent": "fling"}, "intent"),
    ({"interests": list(opt.INTERESTS)[:16]}, "interests"),
    ({"display_name": "   "}, "display_name"),
    ({"city": ""}, "city"),
    ({"answers": answers(opt.MIN_ANSWERS - 1)}, "answers"),
    ({"avatar_id": "../x"}, "avatar_id"),
])
def test_bad_fields_are_named(sign_up, storage, over, field):
    r = sign_up(**over)
    assert r.status_code == 422, r.text
    assert field in r.json()["fields"], r.json()
    assert rows(storage, "users") == []


def test_bad_answers_are_named():
    from app.dating import ProfileIn, validate
    good = answers()
    cases = [
        {**good[0], "question_id": "nope"},
        {**good[0], "answer": "nope"},
        {**good[0], "accepted": []},
        {**good[0], "accepted": ["nope"]},
        {**good[0], "importance": "huge"},
    ]
    for bad in cases:
        p = ProfileIn(**{**body(), "answers": [bad] + good[1:]})
        problems, _ = validate(p, date.today())
        assert "answers.0" in problems, bad
    p = ProfileIn(**{**body(), "answers": good + [good[0]]})
    assert f"answers.{opt.MIN_ANSWERS}" in validate(p, date.today())[0]


def test_every_level_of_importance_is_accepted():
    from app.dating import ProfileIn, validate
    for level in opt.IMPORTANCE:
        p = ProfileIn(**{**body(), "answers": [{**a, "importance": level} for a in answers()]})
        assert validate(p, date.today())[0] == {}, level


# ---------- what others see, and the key ----------

def test_others_see_only_the_public_part(sign_up, client):
    p = sign_up(sensitive=[{"question_id": "religion", "answer": "hindu", "accepted": ["hindu"], "importance": "very"}]).json()["profile"]
    public = client.get(f"/api/dating/profiles/{p['id']}").json()
    assert set(public) == {"id", "display_name", "age", "gender", "city", "intent", "languages", "interests", "has_avatar", "avatar_look", "intro", "intro_voice"}
    assert public["age"] == 25 and public["has_avatar"] is False


def test_the_key_opens_the_whole_profile(sign_up, client):
    b = sign_up().json()
    pid, key = b["profile"]["id"], b["key"]
    mine = client.get(f"/api/dating/profiles/{pid}", headers={"X-Profile-Key": key})
    assert mine.status_code == 200 and mine.json()["birth_date"] == years_ago(25) and len(mine.json()["answers"]) == opt.MIN_ANSWERS
    wrong = client.get(f"/api/dating/profiles/{pid}", headers={"X-Profile-Key": "nope"})
    assert wrong.status_code == 403 and wrong.json()["error"]["code"] == "wrong_key"
    assert client.get("/api/dating/profiles/" + "0" * 32).status_code == 404
    assert client.get("/api/dating/profiles/..%2F..").status_code == 404


def test_changing_a_profile_needs_its_key(sign_up, client):
    b = sign_up().json()
    pid, key = b["profile"]["id"], b["key"]
    new = {k: v for k, v in body(intent="friends_first", interests=["chess"]).items() if k != "consent"}
    assert client.put(f"/api/dating/profiles/{pid}", json=new).status_code == 401
    assert client.put(f"/api/dating/profiles/{pid}", json=new, headers={"X-Profile-Key": "nope"}).status_code == 403
    r = client.put(f"/api/dating/profiles/{pid}", json=new, headers={"X-Profile-Key": key})
    assert r.status_code == 200, r.text
    assert r.json()["intent"] == "friends_first" and r.json()["interests"] == ["chess"]
    bad = client.put(f"/api/dating/profiles/{pid}", json={**new, "birth_date": years_ago(17)}, headers={"X-Profile-Key": key})
    assert bad.status_code == 422
    assert client.get(f"/api/dating/profiles/{pid}").json()["intent"] == "friends_first"  # unchanged by the refused one


# ---------- sensitive fields ----------

def test_sensitive_fields_are_kept_only_when_turned_on(sign_up, client, storage):
    b = sign_up().json()
    assert [r for r in rows(storage, "profile_answers") if r[2] == 1] == []
    pid, key = b["profile"]["id"], b["key"]
    on = {k: v for k, v in body(sensitive=[{"question_id": "religion", "answer": "sikh", "accepted": ["sikh", "hindu"], "importance": "a_little"}]).items() if k != "consent"}
    r = client.put(f"/api/dating/profiles/{pid}", json=on, headers={"X-Profile-Key": key}).json()
    assert r["sensitive"] == [{"question_id": "religion", "answer": "sikh", "accepted": ["sikh", "hindu"], "importance": "a_little"}]
    assert len([x for x in rows(storage, "profile_answers") if x[2] == 1]) == 1
    off = {**on, "sensitive": []}
    assert client.put(f"/api/dating/profiles/{pid}", json=off, headers={"X-Profile-Key": key}).json()["sensitive"] == []
    assert [x for x in rows(storage, "profile_answers") if x[2] == 1] == []  # turned off: gone, not hidden


def test_a_sensitive_field_cannot_be_a_question(sign_up):
    r = sign_up(sensitive=[{"question_id": "children", "answer": "yes", "accepted": ["yes"], "importance": "very"}])
    assert r.status_code == 422 and "sensitive.0" in r.json()["fields"]


# ---------- the avatar ----------

def test_a_profile_links_an_existing_avatar(sign_up, upload, client):
    assert "avatar_id" in sign_up(avatar_id="a" * 32).json()["fields"]
    avatar = upload(to_bytes(make_image())).json()["id"]
    p = sign_up(avatar_id=avatar).json()["profile"]
    assert client.get(f"/api/dating/profiles/{p['id']}").json()["has_avatar"] is True, "its id would open the photo"
    client.delete(f"/api/avatars/{avatar}")
    assert client.get(f"/api/dating/profiles/{p['id']}").json()["has_avatar"] is False


# ---------- deleting ----------

def test_deleting_removes_everything_of_the_profile(sign_up, client, storage):
    keep = sign_up(display_name="Ravi").json()
    b = sign_up(sensitive=[{"question_id": "politics", "answer": "centre", "accepted": ["centre"], "importance": "a_little"}]).json()
    pid, key = b["profile"]["id"], b["key"]
    assert client.delete(f"/api/dating/profiles/{pid}").status_code == 401
    assert client.delete(f"/api/dating/profiles/{pid}", headers={"X-Profile-Key": key}).status_code == 204
    assert client.get(f"/api/dating/profiles/{pid}").status_code == 404
    for table in ("users", "dating_profiles", "profile_answers"):
        assert all(pid not in r for r in rows(storage, table)), table
    assert client.get(f"/api/dating/profiles/{keep['profile']['id']}").status_code == 200


def test_avatar_on_the_card(client, sign_up, storage):
    look = {"kind": "female", "skin_tone": "#C68F65", "hair_color": "#241a16", "hair_style": "long", "build": 1.05, "wear": {"topColor": "#E8A33D", "hat": "none", "earrings": "jhumka"}}
    extra = {"face_ratio": 0.9, "eye_spacing": 0.5, "photo": "x", "wear": {**look["wear"], "print": "call me", "odd": "x", "layer": "<b>", "neckColor": 3}}  # measured on the photo, free text, unknown: not kept
    made = sign_up(avatar_look={**look, **extra}).json()
    p = made["profile"]
    kept = {**look, "skin_tone": "#c68f65", "wear": {**look["wear"], "topColor": "#e8a33d"}}
    assert p["avatar_look"] == kept
    assert client.get(f"/api/dating/profiles/{p['id']}").json()["avatar_look"] == kept  # others see it
    key = {"X-Profile-Key": made["key"]}
    assert client.put(f"/api/dating/profiles/{p['id']}", json=body(), headers=key).json()["avatar_look"] is None  # off again
    assert "hair_style" not in sign_up(avatar_look={**look, "hair_style": "photo"}).json()["profile"]["avatar_look"]
    assert "avatar_look" in sign_up(avatar_look={"kind": "dragon"}).json()["fields"]


def test_database_from_before_the_avatar_on_the_card(client, sign_up, storage):
    sign_up()
    con = sqlite3.connect(storage / "avatars.db")
    for col in ("avatar_look", "intro", "intro_voice"):
        con.execute(f"ALTER TABLE dating_profiles DROP COLUMN {col}")
    con.commit()
    con.close()
    assert sign_up(avatar_look={"kind": "male"}).json()["profile"]["avatar_look"] == {"kind": "male", "wear": {}}


def test_the_hello_on_the_card(client, sign_up):
    made = sign_up(intro="  Hi, I'm Asha!\n I have 2 cats. ", intro_voice="piper:en_US-kristin-medium").json()["profile"]
    seen = client.get(f"/api/dating/profiles/{made['id']}").json()
    assert (seen["intro"], seen["intro_voice"]) == ("Hi, I'm Asha! I have 2 cats.", "piper:en_US-kristin-medium")
    none = sign_up(intro_voice="en+f2").json()["profile"]
    assert (none["intro"], none["intro_voice"]) == ("", None)
    sign_up(intro="నమస్తే, నేను ఆశ")  # any script
    assert sign_up(intro="Born in 1999, 24 treks since 2015!").status_code == 201


@pytest.mark.parametrize("intro", ["x" * (opt.MAX_INTRO + 1), "Call 98765 43210", "+91 (987) 654-3210", "asha@example.com", "I am @asha", "see https://x.y", "WWW.asha.in", "!!! 12"])
def test_a_hello_that_is_refused(sign_up, intro):
    r = sign_up(intro=intro)
    assert r.status_code == 422 and "intro" in r.json()["fields"]


def test_a_card_keeps_the_ready_face_and_the_build_and_nothing_unknown():
    from app.dating_look import clean_look

    out = clean_look({"kind": "male", "ready_face": "arjun", "body_shape": "slim"})
    assert out["ready_face"] == "arjun" and out["body_shape"] == "slim"
    odd = clean_look({"kind": "male", "ready_face": "<b>", "body_shape": ["slim"]})
    assert "ready_face" not in odd and "body_shape" not in odd
