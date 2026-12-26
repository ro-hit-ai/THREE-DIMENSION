"""Sample people for trying Dating alone (docs/DATING_MATCHES.md). They are made up, and their names end in "(sample)".

    cd backend
    .venv/bin/python -m scripts.dating_samples add       (Windows: .venv\\Scripts\\python -m scripts.dating_samples add)
    .venv/bin/python -m scripts.dating_samples remove

Half of them already like everyone who has a profile when they are added, so a like can become a match. Nobody answers for them.
"""

from __future__ import annotations

import json
import random
import sys
import uuid
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import db  # noqa: E402
from app import dating_options as opt  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.dating import _now  # noqa: E402
from app.dating_look import clean_look  # noqa: E402

KEY = "sample"  # in place of a key's hash: no key opens these profiles, and this is how they are found again
PEOPLE = [  # name, gender, age, city, intent, interests, languages
    ("Ananya", "woman", 26, "Hyderabad", "serious", "music trekking coffee reading travel", "en te hi"),
    ("Meera", "woman", 29, "Hyderabad", "friends_first", "cooking movies yoga photography", "en te"),
    ("Kavya", "woman", 24, "Secunderabad", "serious", "dancing festivals street_food comedy", "te hi en"),
    ("Priya", "woman", 31, "Hyderabad", "casual", "running startups podcasts coffee", "en hi"),
    ("Nisha", "woman", 27, "Bengaluru", "serious", "tech board_games cycling music", "en kn"),
    ("Arjun", "man", 28, "Hyderabad", "serious", "cricket music road_trips cooking", "en te hi"),
    ("Rahul", "man", 30, "Hyderabad", "friends_first", "gym movies tech coffee", "en hi"),
    ("Kiran", "man", 25, "Secunderabad", "serious", "photography trekking reading chess", "te en"),
    ("Vikram", "man", 33, "Hyderabad", "casual", "football travel comedy street_food", "en te"),
    ("Aditya", "man", 27, "Bengaluru", "serious", "coding space board_games badminton", "en kn hi"),
    ("Sam", "nonbinary", 26, "Hyderabad", "friends_first", "painting anime karaoke animals", "en te"),
    ("Noor", "nonbinary", 29, "Hyderabad", "serious", "poetry theatre tea museums", "en ur hi"),
]
LOOKS = {  # the avatar on the card: body, skin, hair colour and style, clothes. Noor has none, as anyone may.
    "Ananya": ("female", "#c68f65", "#241a16", "long", {"topColor": "#e8a33d", "topPattern": "floral", "topColor2": "#ffffff", "earrings": "jhumka"}),
    "Meera": ("female", "#b57d55", "#1d1614", "bob", {"topColor": "#2f7f79", "necklace": "pendant"}),
    "Kavya": ("female", "#a56f49", "#1b1513", "longwavy", {"topColor": "#b8326b", "bottom": "longskirt", "bottomColor": "#5a2350", "wrist": "bangles"}),
    "Priya": ("female", "#d2a07a", "#3a2519", "ponytail", {"topColor": "#f2f2f0", "layer": "blazer", "layerColor": "#27324a"}),
    "Nisha": ("female", "#bd875f", "#2a1c17", "bob", {"topColor": "#6a5acd", "eyewear": "round"}),
    "Arjun": ("male", "#a87450", "#1a1412", "short", {"topColor": "#35618e", "wrist": "watch"}),
    "Rahul": ("male", "#c08a62", "#201713", "cropped", {"topColor": "#33363d", "layer": "hoodie", "layerColor": "#8a3b32"}),
    "Kiran": ("male", "#94623f", "#15100e", "curly", {"topColor": "#4d7a4a", "topPattern": "check", "topColor2": "#e9e4d4"}),
    "Vikram": ("male", "#b98259", "#1c1512", "quiff", {"topColor": "#f3f1ec", "layer": "jacket", "layerColor": "#2a2c33"}),
    "Aditya": ("male", "#cb966c", "#241a15", "cropped", {"topColor": "#7a4fa0", "eyewear": "square"}),
    "Sam": ("styled", "#b27b54", "#5b3a86", "bob", {}),
}
INTROS = {  # what they say on the card; Nisha and Vikram say nothing
    "Ananya": "Hi, I'm Ananya! Trekking on weekends, coffee every day, and I sing in the car.",
    "Meera": "Hello! I cook far too much food, so come hungry.",
    "Kavya": "Hi there! If there is a festival, I am already dancing.",
    "Priya": "Hey, I'm Priya. I run in the morning and talk about startups all evening.",
    "Arjun": "Hi, I'm Arjun! Cricket, long road trips, and a decent biryani.",
    "Rahul": "Hello! Gym first, then a movie. You pick the movie.",
    "Kiran": "Hi, I'm Kiran. I take photos on treks, and I always lose at chess.",
    "Aditya": "Hello! Board games, stars and too many side projects.",
    "Sam": "Hi, I'm Sam! I paint, and I will sing karaoke if you go first.",
    "Noor": "Hello, I'm Noor. Let's share a poem and a very strong tea.",
}


def look_of(name: str) -> str | None:
    if name not in LOOKS:
        return None
    kind, skin, hair, style, wear = LOOKS[name]
    return json.dumps(clean_look({"kind": kind, "skin_tone": skin, "hair_color": hair, "hair_style": style, "wear": wear}))


def remove(storage: Path) -> int:
    with db.connect(storage) as con:
        ids = [r[0] for r in con.execute("SELECT id FROM users WHERE key_hash = ?", (KEY,))]
        for i in ids:
            for table in ("dating_profiles", "profile_answers"):
                con.execute(f"DELETE FROM {table} WHERE user_id = ?", (i,))
            for table in ("dating_choices", "dating_blocks", "dating_messages", "dating_again", "dating_photos", "dating_dates", "dating_reports", "dating_video"):
                con.execute(f"DELETE FROM {table} WHERE from_id = ? OR to_id = ?", (i, i))
            con.execute("DELETE FROM users WHERE id = ?", (i,))
    return len(ids)


def add(storage: Path) -> int:
    remove(storage)
    rnd, now = random.Random(7), _now()
    with db.connect(storage) as con:
        real = [r[0] for r in con.execute("SELECT id FROM users")]
        for n, (name, gender, age, city, intent, interests, languages) in enumerate(PEOPLE):
            i, (lat, lon) = uuid.uuid4().hex, opt.CITIES[city]
            con.execute("INSERT INTO users (id, created_at, updated_at, key_hash, consent_at, display_name, birth_date, avatar_id) VALUES (?,?,?,?,?,?,?,NULL)",
                        (i, now, now, KEY, now, f"{name} (sample)", date(date.today().year - age, 1, 1).isoformat()))
            con.execute("INSERT INTO dating_profiles (user_id, gender, wants_genders, age_min, age_max, city, lat, lon, travel_km, languages, intent, interests, avatar_look, intro)"
                        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (i, gender, json.dumps(list(opt.GENDERS)), opt.MIN_AGE, opt.MAX_AGE, city, lat, lon, opt.MAX_TRAVEL_KM,
                                                             json.dumps(languages.split()), intent, json.dumps(interests.split()), look_of(name), INTROS.get(name, "")))
            for q in map(opt.QUESTION_IDS.get, opt.ASKED):
                ids = [a["id"] for a in q["answers"]]
                answer = rnd.choice(ids)
                accepted = [a for a in ids if a == answer or rnd.random() < 0.6]
                con.execute("INSERT INTO profile_answers (user_id, question_id, sensitive, answer, accepted, importance) VALUES (?,?,0,?,?,?)",
                            (i, q["id"], answer, json.dumps(accepted), rnd.choice(["a_little", "somewhat", "somewhat", "very"])))
            if n % 2 == 0:
                con.executemany("INSERT INTO dating_choices (from_id, to_id, choice, at) VALUES (?,?,'like',?)", [(i, r, now) for r in real])
    return len(PEOPLE)


if __name__ == "__main__":
    what = sys.argv[1:] or [""]
    if what[0] not in ("add", "remove"):
        sys.exit(__doc__)
    folder = get_settings().storage_dir
    print(f"{add(folder)} sample people added." if what[0] == "add" else f"{remove(folder)} sample people removed.")
