"""Ten made-up people to test with while nobody else is there (docs/DEMO_PEOPLE.md): four men and six women, in Friends and in the avatar world.

    ./start.sh demo        they come, and are there again after every start
    ./start.sh demo off    they go, and everything written with them

They are marked: every name ends in "(demo)", in Friends and over their heads. In Friends only profiles made on this computer meet them; people who came with an
invite are never shown one, for they would like and write to somebody who does not exist. The answers are ready-made sentences: no AI, nothing leaves the computer.

    python -m app.demo add | run | remove
"""

from __future__ import annotations

import asyncio
import json
import math
import os
import random
import re
import struct
import sys
from datetime import date, datetime, timezone

from . import db
from . import dating_options as opt
from .config import Settings, get_settings
from .dating import Answer, SignUp, _now, erase, sign_up
from .dating_matches import _blocked, _likes, _matched
from .lobby import SEATS, number

MARK = " (demo)"
LANGUAGES = ["en", "hi", "te"]  # every one of them, so that they share one with whoever tests

# id, gender, age, city, intent, interests, hello, how they look (the names of frontend/src/avatar), what they wear, what they say about themselves
_P = lambda *a: dict(zip(("slot", "gender", "age", "city", "intent", "interests", "intro", "look", "wear", "says"), a, strict=True))  # noqa: E731
PEOPLE = [
    _P("Rahul", "man", 27, "Hyderabad", "friends_first", ["cricket", "road_trips", "street_food", "bikes", "movies"], "Hi, I am Rahul. Ask me where the best biryani is.",
       {"ready_face": "mateo", "body_shape": "athletic"},
       {"layer": "jacket", "topColor": "#d9d6cf", "bottomColor": "#23262c", "shoeColor": "#2a211c", "layerColor": "#2a211d", "layerColor2": "#8d8a84", "wrist": "watch", "metal": "silver"},
       ["I went for a ride to Vikarabad last weekend.", "Biryani first, everything else later.", "I bowl better than I bat, honestly."]),
    _P("Imran", "man", 31, "Bengaluru", "serious", ["coding", "coffee", "chess", "podcasts", "running"], "Hello, Imran here. Coffee and a long talk, any day.",
       {"ready_face": "kabir", "body_shape": "standard"},
       {"layer": "blazer", "topColor": "#f1eee6", "bottomColor": "#1c2230", "shoeColor": "#2a1c14", "layerColor": "#24304a", "layerColor2": "#161d2e", "wrist": "watch", "metal": "gold"},
       ["I build apps for a living and break them for fun.", "I run in the mornings, slowly.", "Filter coffee beats everything."]),
    _P("Daniel", "man", 25, "Kochi", "casual", ["music", "beaches", "photography", "football", "travel"], "Hey, I am Daniel. I take my camera everywhere.",
       {"ready_face": "leo", "body_shape": "slim"},
       {"layer": "waistcoat", "topColor": "#e9eef2", "bottomColor": "#4a4038", "shoeColor": "#5a3a26", "layerColor": "#6b5844", "layerColor2": "#3a2f26", "wrist": "beads"},
       ["The light at Fort Kochi this morning was unreal.", "I am learning the guitar. My neighbours know.", "I would rather be at the beach."]),
    _P("Tenzin", "man", 29, "Guwahati", "friends_first", ["trekking", "nature", "tea", "badminton", "board_games"], "Hi, Tenzin. Mountains, tea and bad jokes.",
       {"ready_face": "kenji", "body_shape": "strong"},
       {"layer": "nehru", "topColor": "#efe8da", "bottomColor": "#e4dccb", "shoeColor": "#4a3222", "layerColor": "#2f4a40", "layerColor2": "#c9a24e"},
       ["I am planning a trek for the next long weekend.", "Tea is the answer. What was the question?", "I never lose at board games. Almost never."]),
    _P("Priya", "woman", 26, "Hyderabad", "friends_first", ["dancing", "movies", "cooking", "festivals", "coffee"], "Hi, I am Priya. I dance even when nobody asks.",
       {"ready_face": "meera", "body_shape": "standard"},
       {"layer": "anarkali", "topColor": "#efe8da", "bottomColor": "#efe8da", "shoeColor": "#7a5631", "layerColor": "#14595a", "layerColor2": "#d0a04e", "earrings": "jhumka", "wrist": "bangles"},
       ["I have a dance class on Saturdays.", "I just watched a film and cried, as usual.", "I make a very good dal."]),
    _P("Kavya", "woman", 24, "Chennai", "casual", ["music", "singing", "fashion", "travel", "animals"], "Hello, Kavya here. Tell me your favourite song.",
       {"ready_face": "ananya", "body_shape": "slim", "hair_style": "bob"},
       {"layer": "denim", "topColor": "#f3e9e4", "bottom": "skirt", "bottomColor": "#6a1f2c", "legs": "leggings", "legColor": "#1d1f26", "shoeColor": "#e6e3dc", "layerColor": "#5b7ea6", "layerColor2": "#c98f4a", "earrings": "hoops", "metal": "gold"},
       ["I have the same song on repeat since Monday.", "My cat runs this house.", "I sing in the car, loudly."]),
    _P("Maria", "woman", 30, "Goa", "serious", ["beaches", "yoga", "baking", "live_music", "photography"], "Hi, I am Maria. Sunsets, bread and good company.",
       {"ready_face": "sofia", "body_shape": "curvy"},
       {"topColor": "#b5523c", "bottom": "longskirt", "bottomColor": "#efe3cd", "shoeColor": "#7a5631", "earrings": "drops", "wrist": "bangles", "metal": "gold"},
       ["I baked bread today and the whole street noticed.", "Yoga at six, sea at seven.", "There is live music here tonight."]),
    _P("Elena", "woman", 28, "Mumbai", "friends_first", ["reading", "museums", "theatre", "tea", "design"], "Hello, I am Elena. I am always in the middle of a book.",
       {"ready_face": "elena", "body_shape": "standard"},
       {"layer": "overcoat", "topColor": "#f1eee6", "bottomColor": "#23262c", "shoeColor": "#2a1f1a", "layerColor": "#7a2f3a", "layerColor2": "#4a1c24", "earrings": "studs"},
       ["I am reading three books at once, badly.", "I design posters for a small theatre.", "Rain, tea and a window seat."]),
    _P("Grace", "woman", 32, "Pune", "serious", ["gym", "running", "startups", "podcasts", "cooking"], "Hi, Grace. Early runs, late laughs.",
       {"ready_face": "amara", "body_shape": "athletic"},
       {"layer": "sweater", "topColor": "#e2d8c3", "bottomColor": "#2b303a", "shoeColor": "#4a3222", "layerColor": "#c98a2c", "layerColor2": "#8a5a1a", "earrings": "hoops", "wrist": "watch", "metal": "gold"},
       ["Ten kilometres before breakfast. I am proud of it.", "I started a small company last year.", "I cook on Sundays for the whole week."]),
    _P("Mei", "woman", 23, "Kolkata", "casual", ["anime", "video_games", "painting", "street_food", "karaoke"], "Hey, I am Mei. Beat me at a game and we are friends.",
       {"ready_face": "yuna", "body_shape": "slim"},
       {"layer": "hoodie", "topColor": "#ffffff", "bottom": "skirt", "bottomColor": "#2b2f3a", "legs": "leggings", "legColor": "#1d1f26", "shoeColor": "#ffffff", "layerColor": "#8f7fc4", "layerColor2": "#3b3468", "earrings": "studs", "metal": "silver"},
       ["I drew all night and slept at noon.", "Karaoke is a sport.", "The rolls near College Street are the best."]),
]
# how the ready faces come (start in frontend/src/avatar/faces.js; test/demo.test.js holds them together)
STARTS = {
    "mateo": {"skin_tone": "#cf9a72", "hair_color": "#2a1b13", "hair_style": "curlytop", "facial_hair": "stubble"},
    "kabir": {"skin_tone": "#9c6a48", "hair_color": "#120d0b", "hair_style": "swept", "facial_hair": "beard"},
    "leo": {"skin_tone": "#e2b594", "hair_color": "#6b4a2e", "hair_style": "sidepart", "facial_hair": "none"},
    "kenji": {"skin_tone": "#e3b88f", "hair_color": "#120f0e", "hair_style": "sidepart", "facial_hair": "none"},
    "meera": {"skin_tone": "#c08a62", "hair_color": "#16100e", "hair_style": "longwavy"},
    "ananya": {"skin_tone": "#9a6748", "hair_color": "#100b0a", "hair_style": "long"},
    "sofia": {"skin_tone": "#dda57e", "hair_color": "#4a2e1d", "hair_style": "longwavy"},
    "elena": {"skin_tone": "#ecc3a4", "hair_color": "#a87f52", "hair_style": "bob"},
    "amara": {"skin_tone": "#744a34", "hair_color": "#0f0b0a", "hair_style": "curly"},
    "yuna": {"skin_tone": "#ecc49e", "hair_color": "#14100f", "hair_style": "long"},
}

LIKES_BACK = 0.8  # the others never answer a like: that has to be seen in the test as well
AFTER_LIKE, AFTER_TEXT = (15, 60), (5, 20)  # seconds before they like back and answer
READY = {
    ("how are you", "how r u", "how's it going", "how is it going"): ["I am good, thank you! And you?", "A bit tired, but good. How about you?"],
    ("your name", "who are you"): ["I am {name}. And I am a demo person, made for testing."],
    ("real", "bot", "fake", "robot", "are you human"): ["No, I am a demo person: made up, so this app can be tested."],
    ("where", "city", "from"): ["I am in {city}. Where are you?"],
    ("hobby", "hobbies", "free time", "like to do", "interests"): ["Mostly {interest} and {interest2}. What about you?"],
    ("meet", "world", "walk"): ["Come to the World! I walk about there now and then.", "Look for me in the World, I like the fountain."],
    ("bye", "good night", "see you"): ["Talk soon!", "Good night! Write to me tomorrow."],
    ("thank", "thanks"): ["Any time!", "You are welcome."],
    ("hello", "hi", "hey", "namaste", "hii"): ["Hey! Good to hear from you.", "Hi! How is your day going?", "Hello! I was hoping you would write."],  # last: a question behind the greeting is answered
}
FIRST = ["Hi! I liked your card.", "Hey, nice to meet you!", "Hello! What are you up to today?"]


def look_of(p: dict) -> dict:
    return {"kind": "male" if p["gender"] == "man" else "female", **STARTS[p["look"]["ready_face"]], **p["look"], "wear": p["wear"]}


def avatar_of(p: dict) -> dict:
    """As a page sends it to the avatar world."""
    look = look_of(p)
    return {"kind": look["kind"], "spec": {k: v for k, v in look.items() if k not in ("kind", "wear")}, "look": p["wear"]}


def sheet(p: dict, today: date) -> SignUp:
    pick = random.Random(p["slot"])  # the same answers every time
    said = [Answer(question_id=q["id"], answer=pick.choice(q["answers"])["id"], accepted=[a["id"] for a in q["answers"]], importance="somewhat") for q in map(opt.QUESTION_IDS.get, opt.ASKED)]
    return SignUp(consent=True, display_name=p["slot"] + MARK, birth_date=date(today.year - p["age"], 1, 1), gender=p["gender"], wants_genders=list(opt.GENDERS), age_min=opt.MIN_AGE,
                  age_max=opt.MAX_AGE, city=p["city"], travel_km=opt.MAX_TRAVEL_KM, languages=LANGUAGES, intent=p["intent"], interests=p["interests"], intro=p["intro"],
                  avatar_look=look_of(p), answers=said)


def here(s: Settings) -> dict[str, tuple[str, str]]:
    """slot -> (profile id, key) of those there are."""
    with db.connect(s.storage_dir) as con:
        return {r["slot"]: (r["user_id"], r["key"]) for r in con.execute("SELECT d.* FROM dating_demo d JOIN users u ON u.id = d.user_id")}


def add(s: Settings) -> int:
    """Makes those who are missing."""
    there, made = here(s), 0
    for p in PEOPLE:
        if p["slot"] in there:
            continue
        r = sign_up(sheet(p, date.today()), s)
        if not isinstance(r, dict):
            raise RuntimeError(f"{p['slot']}: {r.body.decode()}")
        with db.connect(s.storage_dir) as con:
            con.execute("INSERT OR REPLACE INTO dating_demo (slot, user_id, key) VALUES (?,?,?)", (p["slot"], r["profile"]["id"], r["key"]))
        made += 1
    return made


def remove(s: Settings) -> int:
    """Only those this file made: they are known by dating_demo, not by their names."""
    with db.connect(s.storage_dir) as con:
        ids = [r[0] for r in con.execute("SELECT user_id FROM dating_demo")]
        for i in ids:
            erase(con, i)
        con.execute("DELETE FROM dating_demo")
    return len(ids)


# ---------- Friends: liking back and answering ----------

def answer(p: dict, text: str, pick: random.Random) -> str:
    words = " " + " ".join("".join(c if c.isalnum() or c == "'" else " " for c in text.lower()).split()) + " "
    for keys, lines in READY.items():
        if any(f" {k} " in words for k in keys):
            return pick.choice(lines).format(name=p["slot"], city=p["city"], interest=opt.INTERESTS[p["interests"][0]].lower(), interest2=opt.INTERESTS[p["interests"][1]].lower())
    return pick.choice(p["says"]) + (" And you?" if text.rstrip().endswith("?") else "")


def _age(at: str) -> float:
    return (datetime.now(timezone.utc) - datetime.fromisoformat(at)).total_seconds()


HOME = re.compile(r"come over to my place\? The code is ([A-Z0-9]{3}) ?([A-Z0-9]{3})\.")  # frontend/src/dating/talk.js, homeInvitation
DATE = re.compile(r"go on a date with me\? A drive, then [^.]+\. The code is ([A-Z0-9]{3}) ?([A-Z0-9]{3})\.$")  # talk.js, dateNow
PLANNED = re.compile(r"go on a date with me on \d")  # talk.js, datePlan
OUT = ("Yes! I'll be at the door in a minute.", "I'd love to. Pick me up!", "Finally! Let me find my shoes.")
COMING = ("I'd love to. On my way!", "With pleasure! I'll be there in a minute.", "Yes! I'll bring something small.")


def friends_step(s: Settings, pick: random.Random, invited: list | None = None) -> int:
    """One look at what people did with the demo people. How long each waits, and who never likes back, follow from the two ids: the same however often it is asked.
    invited: who is asked to somebody's home or on a date is put in there, as (who, the room's code, whether it is a date)."""
    there, did = here(s), 0
    who = {there[p["slot"]][0]: p for p in PEOPLE if p["slot"] in there}
    with db.connect(s.storage_dir) as con:
        for i, p in who.items():
            for r in con.execute("SELECT from_id, at FROM dating_choices WHERE to_id = ? AND choice = 'like'", (i,)).fetchall():
                other, fixed = r["from_id"], random.Random(f"{i}{r['from_id']}")
                if other in who or _likes(con, i, other) or _blocked(con, i, other) or fixed.random() >= LIKES_BACK or _age(r["at"]) < fixed.uniform(*AFTER_LIKE):
                    continue
                con.execute("INSERT OR REPLACE INTO dating_choices (from_id, to_id, choice, at) VALUES (?,?,'like',?)", (i, other, _now()))
                if fixed.random() < 0.5:
                    con.execute("INSERT INTO dating_messages (from_id, to_id, at, text) VALUES (?,?,?,?)", (i, other, _now(), fixed.choice(FIRST)))
                did += 1
            for r in con.execute("SELECT from_id, MAX(id) AS last FROM dating_messages WHERE to_id = ? AND seen = 0 GROUP BY from_id", (i,)).fetchall():
                m = con.execute("SELECT * FROM dating_messages WHERE id = ?", (r["last"],)).fetchone()
                if not _matched(con, i, m["from_id"]) or _age(m["at"]) < random.Random(m["id"]).uniform(*AFTER_TEXT):
                    continue
                home, out = (r.search(m["text"]) if invited is not None else None for r in (HOME, DATE))
                con.execute("UPDATE dating_messages SET seen = 1 WHERE from_id = ? AND to_id = ?", (m["from_id"], i))
                con.execute("INSERT INTO dating_messages (from_id, to_id, at, text) VALUES (?,?,?,?)", (i, m["from_id"], _now(), pick.choice(COMING) if home else pick.choice(OUT) if out else "I would love to. See you then!" if PLANNED.search(m["text"]) else answer(p, m["text"], pick)))
                if home or out:
                    invited.append((p, "".join((home or out).groups()), bool(out)))
                did += 1
    return did


# ---------- the avatar world ----------

ROOM_FOR = 5  # with everybody: one of the six places always stays free for somebody real
MOST = 4
COMES, LETS = (5, 10), (30, 45)  # seconds before one of them joins somebody who is alone; longer while others who are real could
DRINKS, SIPS = ("espresso", "cappuccino", "chai", "iced", "chocolate"), (8, 14)  # frontend/src/world/doing.js: a coffee together
GIFTS = ("flowers", "sweets", "candle", "cactus")  # frontend/src/home/gifts.js
TEAS = ("chai", "green", "black", "coffee")  # tea at home (frontend/src/home/gifts.js)
DISHES = ("biryani", "pasta", "sushi", "dosa", "salad")  # and a dinner
GOALS, WISHES = ("beach", "mountains", "hotel", "cafe", "home", "club"), (15, 25)
STATIONS = {  # frontend/src/world/carMusic.js: riding along, one of them may put on some music, once
    "evening": "I put on something for the evening. Too loud?", "jazz": "A little jazz for the road. Okay with you?",
    "lofi": "I like quiet beats in the car.", "desi": "I put on some desi beats. Now it is a real drive!"}
MUSIC = (45, 75)
LINES = ((0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6))  # frontend/src/games/tictactoe.js
ARRIVES = ["Hey! Can I join you?", "Hi! Good to see you.", "Hello! What are we doing?"]
STAY = (120, 300)  # seconds one of them stays before another comes
INNER, OUTER, PACE, TICK = 3.0, 7.4, 1.05, 0.25  # they walk round the fountain, not through it


def wanted(real: int) -> int:
    """How many demo people may be in the world with so many real ones."""
    return max(0, min(MOST, ROOM_FOR - real))


def frame(data: bytes, opcode: int = 1) -> bytes:
    """One frame as a browser sends it: masked."""
    n, mask = len(data), os.urandom(4)
    size = bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack("!H", n)
    return bytes([0x80 | opcode]) + size + mask + bytes(b ^ mask[i & 3] for i, b in enumerate(data))


async def read(reader: asyncio.StreamReader) -> tuple[int, bytes]:
    a, n = await reader.readexactly(2)
    if n == 126:
        (n,) = struct.unpack("!H", await reader.readexactly(2))
    elif n == 127:
        (n,) = struct.unpack("!Q", await reader.readexactly(8))
    return a & 15, await reader.readexactly(n)


class Walker:
    """One of them on the square: strolls, stands, sits down, waves back. When somebody real is alone in a hangout or out in a car, one of them comes along (Beside)."""
    coming: set[str] = set()  # rooms one of them is on the way to, for all of them

    def __init__(self, p: dict, profile: tuple[str, str], port: int):
        self.p, self.profile, self.port, self.pick = p, profile, port, random.Random()
        self.me, self.people, self.seated, self.full, self.greeted = None, {}, None, False, set()
        self.beside, self.lonely = None, {}

    def real(self) -> int:
        return sum(1 for o in self.people.values() if not o["name"].endswith(MARK))

    def send(self, **msg) -> None:
        self.writer.write(frame(json.dumps(msg).encode()))

    def hear(self, m: dict) -> None:
        kind, who = m.get("type"), m.get("id")
        if kind == "lobby":
            self.me, self.people = m["you"], {p["id"]: p for p in m["people"]}
        elif kind == "lobby-in":
            self.people[m["person"]["id"]] = m["person"]
        elif kind == "lobby-out":
            self.people.pop(who, None)
        elif kind == "lobby-at" and who in self.people:
            self.people[who].update(x=m["x"], z=m["z"])
        elif kind == "lobby-sit" and self.me and who == self.me["id"]:
            self.seated = m.get("seat")
        elif kind == "lobby-sign" and who in self.people and not self.people[who]["name"].endswith(MARK) and self.pick.random() < 0.8:
            asyncio.get_running_loop().call_later(self.pick.uniform(0.8, 2.5), self.sign, m["sign"])
        elif kind == "lobby-said" and who in self.people and not self.people[who]["name"].endswith(MARK) and self.nearest(who):
            asyncio.get_running_loop().call_later(self.pick.uniform(1.5, 4), self.say, answer(self.p, str(m["text"]), self.pick))
        elif kind == "lobby-groups":
            self.lonely = {k: v for k, v in self.lonely.items() if v != "join"} | {g["room"]: "join" for g in m["groups"] if len(g["names"]) == 1 and not g["names"][0].endswith(MARK)}
        elif kind == "lobby-cars":
            self.lonely = {k: v for k, v in self.lonely.items() if v != "hop"} | {c["room"]: "hop" for c in m["cars"] if not c["name"].endswith(MARK)}
        elif kind == "lobby-group" or (kind == "lobby-go" and m.get("ticket")):
            self.beside = Beside(self)
            self.send(type="join", room=m["room"], ticket=m["ticket"])
        elif self.beside:
            self.beside.hear(m)
        elif kind == "error" and m.get("code") == "lobby_full":
            self.full = True

    def nearest(self, who: str) -> bool:
        """Whether we stand nearest to them of all the demo people: one answers, not all at once."""
        o = self.people[who]
        far = lambda p: math.hypot((number(p.get("x")) or 0) - (number(o.get("x")) or 0), (number(p.get("z")) or 0) - (number(o.get("z")) or 0))  # noqa: E731
        return self.me is not None and self.beside is None and all((far(self.me), self.me["id"]) < (far(p), i) for i, p in self.people.items() if p["name"].endswith(MARK))

    def say(self, text: str) -> None:
        if not self.writer.is_closing() and self.beside is None:
            self.send(type="lobby-say", text=text)

    def sign(self, s: str) -> None:
        if not self.writer.is_closing():
            self.send(type="lobby-sign", sign=s)

    async def listen(self) -> None:
        while True:
            opcode, data = await read(self.reader)
            if opcode == 8:
                return
            if opcode == 9:
                self.writer.write(frame(data, 10))
            elif opcode == 1:
                self.hear(json.loads(data))

    def step_to(self, x: float, z: float, most: float) -> bool:
        """A step nearer, round the fountain. True once there."""
        mx, mz = self.me["x"], self.me["z"]
        r, a, to_r, to_a = math.hypot(mx, mz), math.atan2(mx, mz), math.hypot(x, z), math.atan2(x, z)
        turn = math.remainder(to_a - a, math.tau)
        if abs(turn) > 0.5:  # along the round of the square; near the goal straight on
            r, a = r + max(-most / 3, min(most / 3, min(max(to_r, INNER), OUTER) - r)), a + math.copysign(most / max(r, 1), turn)
            nx, nz = r * math.sin(a), r * math.cos(a)
        else:
            d = math.hypot(x - mx, z - mz)
            if d < 0.05:
                return True
            k = min(1, most / d)
            nx, nz = mx + (x - mx) * k, mz + (z - mz) * k
        self.go(nx, nz, math.atan2(nx - mx, nz - mz))
        return False

    def go(self, x: float, z: float, yaw: float) -> None:
        self.me.update(x=x, z=z, yaw=yaw)
        self.send(type="lobby-move", x=round(x, 3), z=round(z, 3), yaw=round(yaw, 3))

    async def walk(self, x: float, z: float) -> None:
        for _ in range(240):
            if self.step_to(x, z, PACE * TICK):
                break
            await asyncio.sleep(TICK)

    async def stand(self, seconds: float) -> None:
        """Looks at somebody real who comes near, and greets them once."""
        for _ in range(int(seconds / 0.5)):
            near = [(math.hypot(o["x"] - self.me["x"], o["z"] - self.me["z"]), i, o) for i, o in self.people.items() if not o["name"].endswith(MARK) and number(o.get("x")) is not None]
            if near and (n := min(near, key=lambda t: t[0]))[0] < 2.6 and n[1] not in self.greeted and self.seated is None:
                self.greeted.add(n[1])
                self.go(self.me["x"], self.me["z"], math.atan2(n[2]["x"] - self.me["x"], n[2]["z"] - self.me["z"]))
                self.sign("wave")
                self.say(self.p["intro"])
            await asyncio.sleep(0.5)

    async def company(self) -> None:
        """Goes to somebody real who is alone, one of them at a time. Ends when they are back from it."""
        while True:
            await asyncio.sleep(1)
            room = next((r for r in self.lonely if r not in Walker.coming), None)
            if not room or self.me is None:
                continue
            Walker.coming.add(room)
            try:
                await asyncio.sleep(self.pick.uniform(*(LETS if self.real() else COMES)))
                if how := self.lonely.get(room):
                    self.send(type=f"lobby-{how}", room=room)
                    await asyncio.sleep(2)
                if self.beside:
                    await self.beside.stay()
                    return
            finally:
                Walker.coming.discard(room)

    async def live(self) -> None:
        while self.me is None:
            await asyncio.sleep(0.1)
        while True:
            if self.beside:  # away from the square
                await asyncio.sleep(1)
                continue
            if self.pick.random() < 0.25:
                n = self.pick.randrange(len(SEATS))
                x, z, yaw = SEATS[n]
                await self.walk(x + 0.6 * math.sin(yaw), z + 0.6 * math.cos(yaw))
                self.send(type="lobby-sit", seat=n)
                await self.stand(self.pick.uniform(20, 50))
                if self.seated is not None:
                    self.send(type="lobby-sit", seat=None)
                    self.seated = None
                    self.me.update(x=x, z=z)
            else:
                a, r = self.pick.uniform(0, math.tau), self.pick.uniform(INNER + 0.4, OUTER)
                await self.walk(r * math.sin(a), r * math.cos(a))
                if self.pick.random() < 0.15:
                    self.sign(self.pick.choice(["smile", "laugh", "dance"]))
                await self.stand(self.pick.uniform(4, 16))

    def arrive(self) -> list:
        self.send(type="lobby-enter", key=self.profile[0], name=self.p["slot"] + MARK, avatar=avatar_of(self.p), open=False, blocked=[], met=[],
                  profile={"id": self.profile[0], "key": self.profile[1]})
        return [self.live(), self.company()]

    async def run(self) -> None:
        """Until cancelled, or the room server goes away."""
        self.reader, self.writer = await asyncio.open_connection("127.0.0.1", self.port)
        try:
            self.writer.write(f"GET /rooms HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\n"
                              "Sec-WebSocket-Key: ZGVtby1wZW9wbGUtaGVyZQ==\r\n\r\n".encode())
            if b" 101 " not in await self.reader.readuntil(b"\r\n\r\n"):
                return
            parts = [asyncio.create_task(c) for c in (self.listen(), *self.arrive())]
            try:
                done, _ = await asyncio.wait(parts, return_when=asyncio.FIRST_COMPLETED)
                for t in done:
                    t.result()
            finally:
                for t in parts:
                    t.cancel()
        finally:
            self.writer.close()


class Guest(Walker):
    """One of them who was invited home, or asked out, in the Friends chat: straight to that room, not over the square."""

    def __init__(self, p: dict, profile: tuple[str, str], port: int, code: str, date: bool = False):
        super().__init__(p, profile, port)
        self.code, self.date = code, date

    def arrive(self) -> list:
        self.beside = Beside(self)
        self.beside.knocks, self.beside.date, self.beside.asks = not self.date, self.date, self.date
        self.send(type="join", room=self.code)
        return [self.knock(), self.beside.stay()]

    async def knock(self) -> None:
        while True:  # until the door opens (Beside.visiting)
            if self.beside.knocks and self.beside.others:
                self.beside.tell(type="date", data={"visit": {"come": True}})
            await asyncio.sleep(2)


class Beside:
    """One of them in a hangout or a car: seen there, answers what is written, and leaves after a while or when nobody else is left."""

    date = False  # on a date (frontend/src/world/evening.js): they stay until the goodbye

    def __init__(self, w: Walker):
        self.w, self.others, self.met = w, set(), False
        self.busy = False  # in the middle of something for two: nobody leaves then
        self.drinks = 0  # which coffee it is: one that is over is drunk no further
        self.visit = 0  # which visit it is
        self.tea = False  # at tea at home: they stay on their seat
        self.host = False  # at our place
        self.knocks = False  # invited to theirs, and the door is not open yet
        self.step = 0  # of the date
        self.game: list[int] | None = None  # tic-tac-toe: the fields in the order they were taken; the other one asked, so they begin the even rounds
        self.round = 0
        self.radio = False  # somebody chose the music already
        self.driving = False  # both sit in the car, and in no place
        self.asks = False  # riding along, they once say where they would like to go (frontend/src/world/goals.js)

    def tell(self, **event) -> None:
        self.w.send(type="relay", data={"k": "e", **event})

    def show(self) -> None:
        a = avatar_of(self.w.p)
        self.tell(type="profile", profile={"kind": a["kind"], "name": self.w.p["slot"] + MARK, "spec": a["spec"], "look": a["look"], "photo": None})

    def later(self, seconds: float, what, *a) -> None:
        asyncio.get_running_loop().call_later(seconds, lambda: None if self.w.writer.is_closing() else what(*a))

    def act(self, name: str) -> None:
        self.tell(type="gesture", t=None, name=name, strength=1, quiet=False)

    def hear(self, m: dict) -> None:
        kind, pick = m.get("type"), self.w.pick
        if kind == "joined":
            self.others, self.met = set(m["peers"]), bool(m["peers"])
            self.show()
            self.later(2.5, self.act, "wave")
            self.later(4, self.tell_line, pick.choice(ARRIVES))
        elif kind == "peer-joined":
            self.others.add(m["id"])
            self.show()
        elif kind == "peer-left":
            self.visit += 1
            self.busy = self.tea = False
            self.game = None
            self.others.discard(m["id"])
        elif kind == "relay" and isinstance(m.get("data"), dict):
            d = m["data"]
            ride = d["data"].get("ride") if d.get("type") == "date" and isinstance(d.get("data"), dict) else None
            music = d["data"].get("music") if d.get("type") == "date" and isinstance(d.get("data"), dict) else None
            self.radio = self.radio or isinstance(music, dict)
            if isinstance(ride, dict) and isinstance(ride.get("trip"), dict):
                self.driving = not ride["trip"].get("in")
            if not self.asks and isinstance(ride, dict) and isinstance(ride.get("trip"), dict):
                self.asks = True
                self.later(pick.uniform(*MUSIC), self.tune)
                if not ride["trip"].get("to") and not ride["trip"].get("auto") and not ride["trip"].get("in"):
                    self.later(pick.uniform(*WISHES), lambda: self.tell(type="date", data={"ride": {"wish": pick.choice(GOALS)}}))
            doing = d["data"].get("doing") if d.get("type") == "date" and isinstance(d.get("data"), dict) else None
            if isinstance(doing, dict):
                self.together(doing)
            data = d["data"] if d.get("type") == "date" and isinstance(d.get("data"), dict) else {}
            if isinstance(data.get("ttt"), dict):
                self.plays(data["ttt"])
            if isinstance(data.get("together"), dict) and data["together"].get("selfie") == "ask":
                self.later(pick.uniform(1.5, 3), lambda: self.tell(type="date", data={"together": {"selfie": "yes"}}))
            if self.date and isinstance(data.get("evening"), dict):
                self.evening(data["evening"])
            visit = d["data"].get("visit") if d.get("type") == "date" and isinstance(d.get("data"), dict) else None
            if isinstance(visit, dict):
                self.visiting(visit)
            if "rtc" in d and isinstance(d["rtc"], dict) and "sdp" in d["rtc"]:  # no direct line: through the room server
                self.w.send(type="relay", data={"rtc": {"none": True, "for": m["from"]}}, to=m["from"])
            elif d.get("type") in ("chat", "speech") and isinstance(d.get("text"), str):
                self.later(pick.uniform(2, 5), self.tell_line, answer(self.w.p, d["text"], pick))
            elif d.get("type") == "gesture" and d.get("name") in ("wave", "laugh", "dance"):
                self.later(pick.uniform(1, 2), self.act, d["name"])

    def evening(self, e: dict) -> None:
        """How far the date is (frontend/src/world/evening.js): a word about each step, and goodbye."""
        step = e.get("step")
        if step not in range(6) or step <= self.step:
            return
        self.step = step
        line = {1: ["Nice car! I was looking forward to this.", "Hi! I like your music already."], 3: ["It is lovely here.", "Good choice, I like this place."],
                4: ["This is nice. Tell me something you never tell anyone.", "I could stay here a while."], 5: ["That was a lovely evening. Thank you!", "Good night! I had a really good time."]}.get(step)
        if line:
            self.later(self.w.pick.uniform(2, 5), self.tell_line, self.w.pick.choice(line))
        if step == 5:
            self.later(3, self.act, "wave")
            self.later(40, lambda: setattr(self, "date", False))

    def plays(self, t: dict) -> None:
        """Tic-tac-toe (frontend/src/games/tictactoe.js): says yes and plays, not perfectly."""
        pick, wait = self.w.pick, lambda what: self.later(self.w.pick.uniform(1.6, 3.2), what)
        if t.get("ask"):
            self.game, self.round = [], 0
            wait(lambda: self.tell(type="date", data={"ttt": {"yes": 1}}))
        elif t.get("no"):
            self.game = None
        elif self.game is None:
            return
        elif "again" in t:
            self.game, self.round = [], self.round + 1
            if self.round % 2:
                wait(self.puts)
        elif t.get("cell") in range(9) and t["cell"] not in self.game:
            self.game.append(t["cell"])
            if not self.over():
                wait(self.puts)

    def over(self) -> bool:
        return len(self.game) == 9 or any(set(line) <= set(side) for side in (self.game[::2], self.game[1::2]) for line in LINES)

    def puts(self) -> None:
        if self.game is None or self.over() or len(self.game) % 2 == self.round % 2:
            return  # not their turn
        free, pick = [c for c in range(9) if c not in self.game], self.w.pick
        mine, theirs = self.game[len(self.game) % 2 :: 2], self.game[(len(self.game) + 1) % 2 :: 2]
        wins = lambda side: [c for c in free if any(c in ln and set(ln) - {c} <= set(side) for ln in LINES)]  # noqa: E731
        cell = pick.choice(wins(mine) or (pick.random() < 0.7 and wins(theirs)) or free)
        n = len(self.game)
        self.game.append(cell)
        self.tell(type="date", data={"ttt": {"cell": cell, "n": n, "round": self.round}})

    def tune(self) -> None:
        """Puts on a station, when nobody has and they are still driving."""
        if self.radio or not self.driving or not self.others:
            return
        self.radio, on = True, self.w.pick.choice(sorted(STATIONS))
        self.tell(type="date", data={"music": {"on": on, "at": 0, "n": 1}})
        self.later(1.5, self.tell_line, STATIONS[on])

    def visiting(self, d: dict) -> None:
        """Going to their place or having them at ours (frontend/src/world/visit.js): says yes, comes in, walks about; as a guest leaves something small."""
        pick, say = self.w.pick, lambda **x: self.tell(type="date", data={"visit": x})
        n = self.visit

        def then(low: float, high: float, what) -> None:
            self.later(pick.uniform(low, high), lambda: n == self.visit and what())

        def about() -> None:
            if not self.tea and self.game is None:
                self.tell(type="date", data={"walk": {"to": [round(pick.uniform(-3, 3), 2), round(pick.uniform(-1.5, 2), 2)]}})
            then(9, 18, about)

        if d.get("ask") in ("mine", "yours"):
            self.visit += 1
            n, self.host = self.visit, d["ask"] == "yours"

            def yes() -> None:
                self.busy = True
                say(yes=True)
                if self.host:
                    sample = {"sample": [p["slot"] for p in PEOPLE].index(self.w.p["slot"])}
                    say(part=0, room=sample, pieces=[])
                    say(part=1, room=sample, pieces=[])
                    say(ready=True)
                then(12, 18, about)

            then(1.5, 3, yes)
        elif d.get("part") == 1 and not self.host:
            say(ready=True)
            if self.knocks:
                self.knocks, self.busy = False, True
                then(8, 14, about)
            then(25, 40, lambda: say(gift=pick.choice(GIFTS)))
        elif isinstance(d.get("gift"), str) and self.host:
            say(put={"id": "gift", "kind": d["gift"][:20], "cover": 0, "x": 0.4, "z": 1.6, "turn": 0})
        elif d.get("stop") is True:
            self.visit += 1
            self.busy = False

    def together(self, d: dict) -> None:
        """Something to do for two (frontend/src/world/doing.js): says yes, picks a drink, sips, raises the cup too."""
        what, pick, say = d.get("is"), self.w.pick, lambda **x: self.tell(type="date", data={"doing": {"is": d["is"], **x}})
        if what not in ("coffee", "tea", "dinner", "sunset", "dance"):
            return
        if d.get("ask") is True:
            self.drinks += 1
            n = self.drinks

            def sip(left: int) -> None:
                if n == self.drinks and left:
                    say(sip=True)
                    self.later(pick.uniform(*SIPS), sip, left - 1)

            def yes() -> None:
                if n == self.drinks:
                    self.busy = True
                    say(yes=True)
                    if what == "sunset":  # beside them, on a free lounger
                        self.later(1, lambda: self.tell(type="date", data={"sit": 1}))
                        self.later(2, lambda: self.tell(type="date", data={"sit": 1}))
                    if what in ("coffee", "tea", "dinner"):
                        self.later(pick.uniform(2, 4), lambda: n == self.drinks and say(choice=pick.choice({"dinner": DISHES, "tea": TEAS}.get(what, DRINKS))))
                        self.tea = what == "tea"
                        self.later(pick.uniform(14, 20), sip, 8 if what == "dinner" else 6)

            self.later(pick.uniform(1.5, 3), yes)
        elif d.get("slow") == "ask":
            n = self.drinks

            def turn() -> None:
                if n == self.drinks:
                    say(turn=True)

            self.later(pick.uniform(1.5, 3), lambda: n == self.drinks and say(slow="yes"))
            self.later(pick.uniform(14, 20), turn)
        elif d.get("cheers") is True:
            self.later(pick.uniform(0.8, 1.6), lambda: say(cheers=True))
        elif d.get("stop") is True:
            self.busy = self.tea  # after tea they are still at home
            self.tea = False
            self.drinks += 1

    def tell_line(self, text: str) -> None:
        self.tell(type="chat", text=text)

    async def stay(self) -> None:
        ends = int(self.w.pick.uniform(*STAY))
        for n in range(ends + (3600 if self.date else 600)):  # at most ten minutes longer for a coffee, a dinner or a sunset
            if n >= ends and not self.busy and not self.date:
                break
            await asyncio.sleep(1)
            if not self.others and (self.met or n > 10):  # they have gone, or never got in
                break
            if n % 15 == 14:
                self.w.send(type="ping")
                self.act(self.w.pick.choice(["nod", "laugh", "wave"]))
        self.w.send(type="leave")
        await asyncio.sleep(0.3)


def whose_turn(inside: dict) -> list[str]:
    """Who may leave the square, whose time is up first. Not those who are out with somebody: they leave by themselves (Beside.stay)."""
    return sorted((k for k in inside if not inside[k][1].beside), key=lambda k: inside[k][2])


async def world(s: Settings) -> None:
    """Keeps the right number of them on the square, a different few every time."""
    inside: dict[str, tuple[asyncio.Task, Walker, float]] = {}
    clock, queue = asyncio.get_running_loop().time, [p["slot"] for p in PEOPLE]
    random.shuffle(queue)
    by = {p["slot"]: p for p in PEOPLE}
    try:
        while True:
            full = False
            for slot, (task, w, _) in list(inside.items()):
                if w.full or task.done():
                    full = True  # no place, or no server: not again at once
                    task.cancel()
                    if task.done() and not task.cancelled():
                        task.exception()
                    del inside[slot]
            real = max((w.real() for _, w, _ in inside.values()), default=0)
            most, now = wanted(real), clock()
            leaving = whose_turn(inside)
            for slot in leaving[:max(0, len(inside) - most)] or [k for k in leaving[:1] if inside[k][2] < now]:
                inside.pop(slot)[0].cancel()
            if full:
                await asyncio.sleep(20)
            elif len(inside) < most and (profiles := await asyncio.to_thread(here, s)):
                slot = next((k for k in queue if k not in inside and k in profiles), None)
                if slot:
                    queue.remove(slot)
                    queue.append(slot)
                    w = Walker(by[slot], profiles[slot], s.rooms_port)
                    inside[slot] = (asyncio.create_task(w.run()), w, now + random.uniform(*STAY))
            await asyncio.sleep(2)
    finally:
        for task, _, _ in inside.values():
            task.cancel()


async def friends(s: Settings) -> None:
    pick, invited, guests = random.Random(), [], set()
    while True:
        try:
            await asyncio.to_thread(friends_step, s, pick, invited)
        except db.sqlite3.OperationalError:  # somebody else is writing: next time
            pass
        while invited:
            p, code, date = invited.pop()
            t = asyncio.create_task(visit_home(Guest(p, here(s)[p["slot"]], s.rooms_port, code, date)))
            guests.add(t)
            t.add_done_callback(guests.discard)
        await asyncio.sleep(3)


async def visit_home(g: Guest) -> None:
    await asyncio.sleep(g.pick.uniform(2, 4))
    try:
        await g.run()
    except (OSError, asyncio.IncompleteReadError):  # the room is gone, or its server
        pass


async def both(s: Settings) -> None:
    await asyncio.gather(world(s), friends(s))


def main() -> int:
    s, what = get_settings(), (sys.argv[1:] or [""])[0]
    if what == "add":
        print(f"{add(s)} demo people made, {len(here(s))} there now.")
    elif what == "remove":
        print(f"{remove(s)} demo people are gone, with everything written with them.")
    elif what == "run":
        add(s)
        try:
            asyncio.run(both(s))
        except KeyboardInterrupt:
            pass
    else:
        print(__doc__, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
