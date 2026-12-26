"""Two made-up people you can be yourself, one in each window, to try Dating from the first like to the date (docs/FRIENDS_TEST.md).

    cd backend
    .venv/bin/python -m scripts.dating_pair add       (Windows: .venv\\Scripts\\python -m scripts.dating_pair add)
    .venv/bin/python -m scripts.dating_pair remove

`add` prints a link for each; whoever has a link can be that person, on this computer. It takes the pair of last time away first. The people of
scripts.dating_samples are others: nobody can open those.
"""

from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import dating_options as opt  # noqa: E402
from app.config import Settings, get_settings  # noqa: E402
from app.dating import SignUp, delete_profile, sign_up  # noqa: E402

PAGE = "http://localhost:5173/friends-test.html"
LOOKS = {
    "Asha": {"kind": "female", "skin_tone": "#c68f65", "hair_color": "#241a16", "hair_style": "long", "wear": {"topColor": "#e8a33d", "earrings": "jhumka"}},
    "Ravi": {"kind": "male", "skin_tone": "#a87450", "hair_color": "#1a1412", "hair_style": "short", "wear": {"topColor": "#35618e", "wrist": "watch"}},
}
PAIR = [  # name, gender, who they want to meet, interests, the hello
    ("Asha", "woman", ["man"], ["music", "trekking", "coffee"], "Hi, I'm Asha! I am here to try everything once."),
    ("Ravi", "man", ["woman"], ["music", "trekking", "chess"], "Hello, I'm Ravi. Ask me about my last trek."),
]


def _note(s: Settings) -> Path:
    return s.storage_dir / "dating_pair.json"  # who they are and their keys, so that they can be taken away again; storage/ is git-ignored


def remove(s: Settings) -> int:
    note = _note(s)
    pair = json.loads(note.read_text()) if note.exists() else []
    for p in pair:
        delete_profile(p["id"], s, p["key"])  # with everything between them and others
    note.unlink(missing_ok=True)
    return len(pair)


def add(s: Settings) -> list[dict]:
    remove(s)
    first = [{"question_id": q["id"], "answer": q["answers"][0]["id"], "accepted": [a["id"] for a in q["answers"]], "importance": "somewhat"} for q in map(opt.QUESTION_IDS.get, opt.ASKED)]
    pair = []
    for name, gender, wants, interests, hello in PAIR:
        r = sign_up(SignUp(display_name=f"{name} (test)", birth_date=date(date.today().year - 27, 1, 1), gender=gender, wants_genders=wants, age_min=opt.MIN_AGE,
                           age_max=opt.MAX_AGE, city="Hyderabad", travel_km=50, languages=["en", "te"], intent="serious", answers=first, interests=interests,
                           intro=hello, avatar_look=LOOKS[name], consent=True), s)
        if not isinstance(r, dict):
            raise RuntimeError(r.body.decode())
        pair.append({"name": name, "id": r["profile"]["id"], "key": r["key"]})
        _note(s).write_text(json.dumps(pair))
    return pair


if __name__ == "__main__":
    what = sys.argv[1:] or [""]
    if what[0] not in ("add", "remove"):
        sys.exit(__doc__)
    if what[0] == "remove":
        print(f"{remove(get_settings())} test people removed.")
    else:
        print("Open one link in a normal window and the other in a private (incognito) window:\n")
        for p in add(get_settings()):
            print(f"  {p['name']}:  {PAGE}#{p['id']}.{p['key']}\n")
