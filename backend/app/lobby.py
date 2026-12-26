"""The avatar world's lobby (docs/WORLD.md): people walk about as avatars; two who come near each other may agree to go somewhere together.

Only the rules, no networking: every call returns the (browser id, message) pairs to send, as Hub in rooms.py does. What protects people is decided
here and not in the pages, which anyone can change: who sees whom, who may be asked, and that nobody goes anywhere without a yes.
Nothing is stored here. Where people stand and what they suggest is forgotten when they leave.

More than two can meet in a group hangout about an interest: groups.py. Two with a Dating profile go on a date: when they go, they become a match (lobby_dating.py). If one has none it is only a walk, and neither is told why.

  browser -> server  lobby-enter {key, name, avatar, open, blocked: [tag], met: [tag], profile: {id, key} | null} | lobby-leave | lobby-move {x, z, yaw} | lobby-sign {sign} | lobby-say {text}: to everyone on the square
                     lobby-sit {seat: its number | null: stands up}
                     lobby-pet {act, id: whose pet, when it is stroked}
                     lobby-open {open} | lobby-mute {id, on} | lobby-block {id} | lobby-unblock {tag, id}
                     lobby-answer {yes}
                     lobby-invite {id, place}: asks someone, from afar or when they met; they answer with lobby-answer, or suggest another place with a lobby-invite of their own | lobby-rejoin {room}: back into the car one got out of
                     lobby-report {key, id | room | room and who, reason, note, lines}: someone on the square, whom one went for a walk with, or someone of a group
  server -> browser  lobby {you, people, dating, signs} | lobby-in {person} | lobby-out {id} | lobby-at {id, x, z, yaw} | lobby-sign {id, sign} | lobby-said {id, text} | lobby-pet {id, of, act}
                     lobby-sit {id, seat | null, taken}
                     lobby-near {id, date} | lobby-go {room, place, with, tag, date: their profile id | null, and for a drive: driver, profile}
                     lobby-invited {id, place, date, mine} | lobby-no {} (cannot be asked now) | lobby-ride {room | null, with}: the car one got out of is still on the road
                     lobby-drive, lobby-hop, lobby-cars: cars.py; lobby-start, lobby-join, lobby-hangout, lobby-groups: groups.py
                     lobby-over {why} | lobby-blocked {tag, name, id} | lobby-reported {ok}
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import time
from dataclasses import dataclass, field

from .groups import apart

PEOPLE = 6  # in the lobby at once: each is a whole body to draw, and with six an ordinary laptop still keeps up (measured, docs/WORLD.md)
RADIUS = 9.0  # metres from the middle one can walk
STEP = 1.5  # metres one message can move someone: walking, not jumping up to people
NEAR, APART = 1.4, 2.6  # closer than NEAR asks both; further than APART ends the question
AGAIN = 60.0  # seconds before the same two are asked again
AVATAR_MAX = 12000  # characters of how someone looks
PLACES = ("beach", "mountains", "candle", "drive")
WALKS = ("beach", "mountains", "drive")  # the candlelit table is for a date
MET_MOST = 200  # people a browser remembers having been away with
REPORTS_A_DAY, TRIP_KEPT, DAY = 10, 3600.0, 86400.0  # a walk can be reported for an hour after it began
SIGNS = ("wave", "smile", "heart", "laugh", "dance")
SIT = 1.6  # metres one can be from a seat to sit down on it
TRICKS = ("sit", "paw", "spin", "jump", "beg", "roll", "speak", "sleep")  # what one tells one's own pet; "love" is stroking it, and that others may do as well
REACH, PET_EVERY = 3.5, 0.4  # metres one can be from someone whose pet one strokes; seconds between two such messages
SAY_MOST, SAY_EVERY, SAY_BURST = 200, 1.0, 5  # characters of a line on the square; seconds between two lines, over a few at once
KEY = re.compile(r"^[\w-]{16,64}$")
TAG = re.compile(r"^[0-9a-f]{32}$")
UNSEEN = re.compile(r"[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]")


def _seat(n: int) -> tuple[float, float, float]:
    """Place n on the square, x, z and yaw: eight benches and couches round the edge, two places on each (frontend/src/world/seats.js has the same)."""
    a = (n // 2) / 8 * math.tau
    turn, side = a + math.pi, 0.37 if n % 2 else -0.37
    return round(8.6 * math.sin(a) + side * math.cos(turn), 2), round(8.6 * math.cos(a) - side * math.sin(turn), 2), round(math.remainder(turn, math.tau), 3)


SEATS = [_seat(n) for n in range(16)]


def tag_of(key: str) -> str:
    """What a browser remembers of someone it blocked: it knows them again, and says nothing about their key."""
    return hashlib.sha256(f"avatar-lobby:{key}".encode()).hexdigest()[:32]


def number(v: object) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


@dataclass
class Person:
    id: str
    tag: str
    name: str
    avatar: dict
    open: bool
    x: float
    z: float
    yaw: float
    blocked: set[str] = field(default_factory=set)  # tags
    muted: set[str] = field(default_factory=set)  # ids
    profile: str | None = None  # their Dating profile; the others are not told
    parted: set[str] = field(default_factory=set)  # profiles: blocked in Dating, by either
    seat: int | None = None
    friends: set[str] = field(default_factory=set)  # profiles they are connected with in Friends: only between these two a profile's id is told
    met: set[str] = field(default_factory=set)  # tags of people they were away with before; only they are told
    petted: float = -math.inf  # when they last did something with a pet
    said: float = -math.inf  # what they wrote on the square is paid for until then: nobody floods it

    def shown(self, to: Person | None = None) -> dict:
        """to: who is told; they hear that they were away with this one before."""
        return {**({"met": True} if to and self.tag in to.met else {}), **({"friend": self.profile} if to and self.profile and self.profile in to.friends else {}), "id": self.id, "name": self.name, "avatar": self.avatar, "open": self.open, "x": self.x, "z": self.z, "yaw": self.yaw, "seat": self.seat}


@dataclass
class Meeting:
    pair: tuple[str, str]
    date: bool = False  # both have a Dating profile
    stage: str = "ask"  # ask: they met, nothing is suggested yet -> invite: `by` suggested `place` -> gone
    by: str = ""
    place: str = ""

    def other(self, cid: str) -> str:
        return self.pair[1] if self.pair[0] == cid else self.pair[0]


Out = list[tuple[str, dict]]


@dataclass
class Lobby:
    reserve: object  # () -> str: a room of their own for two (rooms.py Hub.reserve)
    now: object = time.monotonic
    dating: object = None  # lobby_dating.LobbyDating, or None: only walks, no reports
    people: dict[str, Person] = field(default_factory=dict)
    meetings: dict[str, Meeting] = field(default_factory=dict)  # both ids -> the same meeting
    asked: dict[frozenset, float] = field(default_factory=dict)  # tags of two -> when their last meeting ended
    rides: set[str] = field(default_factory=set)  # those of the trips that are a car ride: one can get back in
    inside: object = None  # (room) -> how many are in it, or 0; set by rooms.py Hub
    trips: dict[str, tuple[float, dict]] = field(default_factory=dict)  # room of a walk -> when, and tag -> (profile or '', name): for a report
    reports: dict[str, list[float]] = field(default_factory=dict)  # tag -> when they reported
    groups: object = None  # groups.Groups, set by rooms.py Hub
    cars: object = None  # cars.Cars, likewise

    # ---- who sees whom ----
    def _apart(self, a: Person, b: Person) -> bool:
        """Blocked, whoever did it: neither sees the other, and neither is told why."""
        return apart(a, b)

    def _seers(self, p: Person) -> list[Person]:
        return [o for o in self.people.values() if o.id != p.id and not self._apart(p, o)]

    def _blocks_now(self, *two: Person) -> tuple[bool, Out]:
        """Reads the blocks of Dating again, for one can be made there while both are here. Whether they could be read, and who disappears for whom."""
        a, b = two
        before = self._apart(a, b)
        now = {p.id: self.dating.apart(p.profile) for p in two}
        for p in two:
            p.parted = p.parted if now[p.id] is None else now[p.id]
        gone = self._apart(a, b) and not before
        return None not in now.values(), [(a.id, {"type": "lobby-out", "id": b.id}), (b.id, {"type": "lobby-out", "id": a.id})] if gone else []

    @staticmethod
    def _tags(v: object, most: int) -> set[str]:
        return {t for t in v[:most] if isinstance(t, str) and TAG.match(t)} if isinstance(v, list) else set()

    # ---- coming and going ----
    def enter(self, cid: str, msg: dict) -> Out:
        key, avatar, tags = msg.get("key"), msg.get("avatar"), msg.get("blocked")
        if not isinstance(key, str) or not KEY.match(key) or not isinstance(avatar, dict) or len(json.dumps(avatar)) > AVATAR_MAX:
            return [(cid, {"type": "error", "code": "bad_message", "message": "The avatar world could not read your avatar."})]
        out = self.leave(cid)
        if len(self.people) >= PEOPLE:
            return out + [(cid, {"type": "error", "code": "lobby_full", "message": f"The avatar world is full: {PEOPLE} people are in it. Try again in a moment."})]
        name = msg.get("name")
        name = " ".join(UNSEEN.sub("", name).split())[:24] if isinstance(name, str) else ""
        who = self.dating.who(msg.get("profile")) if self.dating else None
        parted = self.dating.apart(who[0]) if who else set()
        if parted is None:  # whom they blocked is not known now: better nobody than someone they blocked
            return out + [(cid, {"type": "error", "code": "busy", "message": "The avatar world is busy. Try again in a moment."})]
        n = int(re.sub(r"\D", "", cid) or 0)  # everyone comes in at another spot of the edge, looking at the middle
        a = n * 2.399963
        me = Person(cid, tag_of(key), name or f"Guest {n}", avatar, msg.get("open") is not False, round(6 * math.sin(a), 2), round(6 * math.cos(a), 2), round(math.remainder(a + math.pi, math.tau), 3),
                    self._tags(tags, 500), profile=who[0] if who else None, parted=parted, met=self._tags(msg.get("met"), MET_MOST))
        if who:
            me.name = who[1]  # as in Dating
        self.people[cid] = me
        seers = self._seers(me)
        if me.profile:
            me.friends = self.dating.friends(me.profile)
            for p in seers:  # they may have connected, or ended it, since these came in
                (p.friends.add if p.profile in me.friends else p.friends.discard)(me.profile)
        return out + [(cid, {"type": "lobby", "you": me.shown(), "people": [p.shown(me) for p in seers], "dating": bool(who), "signs": list(SIGNS)})] + [
            (p.id, {"type": "lobby-in", "person": me.shown(p)}) for p in seers] + self._ride_of(me)

    def leave(self, cid: str) -> Out:
        me = self.people.get(cid)
        if not me:
            return []
        out = self._end(cid, "left") + [(p.id, {"type": "lobby-out", "id": cid}) for p in self._seers(me)]
        del self.people[cid]
        for p in self.people.values():
            p.muted.discard(cid)
        return [(to, m) for to, m in out if to != cid]

    # ---- walking ----
    def move(self, me: Person, msg: dict) -> Out:
        x, z, yaw = number(msg.get("x")), number(msg.get("z")), number(msg.get("yaw"))
        if x is None or z is None or yaw is None or me.seat is not None:  # one stands up first
            return []
        dx, dz = x - me.x, z - me.z
        far = math.hypot(dx, dz)
        if far > STEP:
            dx, dz = dx * STEP / far, dz * STEP / far
        x, z = me.x + dx, me.z + dz
        out_by = math.hypot(x, z) / RADIUS
        if out_by > 1:
            x, z = x / out_by, z / out_by
        me.x, me.z, me.yaw = round(x, 2), round(z, 2), round(math.remainder(yaw, math.tau), 3)
        out: Out = [(p.id, {"type": "lobby-at", "id": me.id, "x": me.x, "z": me.z, "yaw": me.yaw}) for p in self._seers(me)]
        return out + self._look_round(me)

    def sit(self, me: Person, msg: dict) -> Out:
        """Sits down on a free seat within reach, or stands up. Someone blocked is not seen, so their seat is not said to be taken either."""
        n = msg.get("seat")
        if n is None:
            if me.seat is None:
                return []
            me.seat = None
            return [(p.id, {"type": "lobby-sit", "id": me.id, "seat": None}) for p in self._seers(me)]
        if isinstance(n, bool) or not isinstance(n, int) or not 0 <= n < len(SEATS):
            return []
        x, z, yaw = SEATS[n]
        taken = any(p.seat == n for p in self._seers(me))
        if taken or math.hypot(me.x - x, me.z - z) > SIT:
            return [(me.id, {"type": "lobby-sit", "id": me.id, "seat": me.seat, "taken": taken})]
        me.seat, me.x, me.z, me.yaw = n, x, z, yaw
        return [(p.id, {"type": "lobby-sit", "id": me.id, "seat": n}) for p in [me, *self._seers(me)]] + self._look_round(me)

    def _look_round(self, me: Person) -> Out:
        """Whether someone is now near enough to be asked, or too far to go on being asked."""
        meeting = self.meetings.get(me.id)
        if meeting:
            o = self.people[meeting.other(me.id)]
            return self._end(me.id, "apart") if meeting.stage == "ask" and math.hypot(me.x - o.x, me.z - o.z) > APART else []
        if not me.open:
            return []
        free = [(math.hypot(me.x - o.x, me.z - o.z), o) for o in self._seers(me) if o.open and o.id not in self.meetings]
        free = [(d, o) for d, o in free if d < NEAR and self.now() - self.asked.get(frozenset((me.tag, o.tag)), -math.inf) >= AGAIN]
        if not free:
            return []
        o = min(free, key=lambda f: f[0])[1]
        date = bool(me.profile and o.profile and me.profile != o.profile)
        if date:
            read, gone = self._blocks_now(me, o)
            if gone or not read:  # not read: asked at the next step
                return gone
        self.meetings[me.id] = self.meetings[o.id] = Meeting((me.id, o.id), date)
        return [(me.id, {"type": "lobby-near", "id": o.id, "date": date}), (o.id, {"type": "lobby-near", "id": me.id, "date": date})]

    # ---- asking someone from afar ----
    def invite(self, me: Person, msg: dict) -> Out:
        """Asks one person to come along to a place. Whatever is in the way (not now, muted, busy, asked a moment ago), one hears only that it does not work now."""
        o, place = self.people.get(msg.get("id")) if isinstance(msg.get("id"), str) else None, msg.get("place")
        m = self.meetings.get(me.id)
        if m:
            return self._suggest(m, me, place) if isinstance(place, str) and msg.get("id") == m.other(me.id) else []
        if place not in WALKS:
            return []
        no: Out = [(me.id, {"type": "lobby-no"})]
        if not o or o is me or self._apart(me, o) or not o.open or me.id in o.muted or o.id in self.meetings or self.now() - self.asked.get(frozenset((me.tag, o.tag)), -math.inf) < AGAIN:
            return no
        date = bool(me.profile and o.profile and me.profile != o.profile)
        if date:
            read, gone = self._blocks_now(me, o)
            if gone or not read:
                return gone + no
        self.meetings[me.id] = self.meetings[o.id] = m = Meeting((me.id, o.id), date, "invite", me.id, place)
        return self._invited(m)

    # ---- getting back into the car ----
    def _ride_of(self, me: Person) -> Out:
        """The car they got out of, while the other one is still in it."""
        for room in reversed(list(self.trips)):
            if (them := self._waits(me, room)) is not None:
                return [(me.id, {"type": "lobby-ride", "room": room, "with": them[2]})]
        return []

    def on_trip(self, room: str, s, beside) -> None:
        """Someone sits in an open car (cars.py): for a report. Several can hop in one after the other, so the page says whom it means."""
        t = self.now()
        self.trips = {r: trip for r, trip in self.trips.items() if t - trip[0] < TRIP_KEPT}
        was = self.trips.get(room, (t, {}))[1]
        now = {x.tag: (x.profile or "", x.name) for x in (beside, s) if x}
        self.trips[room] = (t, {**now, **{k: v for k, v in list(was.items())[:50] if k not in now}})

    def _waits(self, me: Person, room: object) -> tuple[str, str, str] | None:
        """(tag, profile, name) of whoever sits alone in that car, when this one got out of it and neither blocked the other."""
        if not isinstance(room, str) or room not in self.rides or room not in self.trips or not self.inside or self.inside(room) != 1:
            return None
        t, two = self.trips[room]
        other = next(((tag, *v) for tag, v in two.items() if tag != me.tag), None)
        if me.tag not in two or not other or self.now() - t > TRIP_KEPT or other[0] in me.blocked or (other[1] and other[1] in me.parted):
            return None
        return other

    def ride_news(self, room: str) -> Out:
        """Someone got into or out of a car: whoever may get back in hears whether they still can."""
        if room not in self.rides or room not in self.trips:
            return []
        out: Out = []
        for p in self.people.values():
            if p.tag in self.trips[room][1]:
                them = self._waits(p, room)
                out.append((p.id, {"type": "lobby-ride", "room": room if them else None, "with": them[2] if them else ""}))
        return out

    def rejoin(self, me: Person, msg: dict) -> Out:
        room = msg.get("room")
        if self.dating and me.profile and isinstance(room, str) and room in self.rides:
            now = self.dating.apart(me.profile)  # a block can be new
            if now is None:
                return [(me.id, {"type": "lobby-no"})]
            me.parted = now
        them = self._waits(me, room)
        if not them:
            return [(me.id, {"type": "lobby-ride", "room": None, "with": ""})]
        self.trips[room] = (self.now(), self.trips[room][1])
        go = {"type": "lobby-go", "room": room, "place": "drive", "with": them[2], "tag": them[0], "date": None, "driver": False, "profile": them[1] or None}
        return self._end(me.id, "left") + [(me.id, go)] + self.leave(me.id)

    # ---- two people meeting ----
    def _end(self, cid: str, why: str) -> Out:
        meeting = self.meetings.get(cid)
        if not meeting:
            return []
        a, b = meeting.pair
        del self.meetings[a], self.meetings[b]
        t = self.now()
        self.asked = {k: at for k, at in self.asked.items() if t - at < AGAIN}
        self.asked[frozenset((self.people[a].tag, self.people[b].tag))] = t
        return [(p, {"type": "lobby-over", "why": why}) for p in (a, b)]

    def answer(self, me: Person, msg: dict) -> Out:
        """No ends it, at any stage. Yes is for the one who was asked: both go where the other one suggested."""
        m = self.meetings.get(me.id)
        if not m or not isinstance(msg.get("yes"), bool):
            return []
        if not msg["yes"]:
            return self._end(me.id, "no")
        return self._go(m, m.place) if m.stage == "invite" and m.by != me.id else []

    def _suggest(self, m: Meeting, me: Person, place: str) -> Out:
        """Two who met, or one who was asked: a place is suggested, and the other one says yes or suggests another."""
        if place not in (PLACES if m.date else WALKS) or m.by == me.id:
            return []
        if m.stage == "invite" and m.place == place:
            return self._go(m, place)  # both want the same
        m.stage, m.by, m.place = "invite", me.id, place
        return self._invited(m)

    def _invited(self, m: Meeting) -> Out:
        return [(p, {"type": "lobby-invited", "id": m.other(p), "place": m.place, "date": m.date, "mine": p == m.by}) for p in m.pair]

    def _go(self, m: Meeting, place: str) -> Out:
        a, b = (self.people[p] for p in m.pair)
        if m.date and not self.dating.match(a.profile, b.profile):  # blocked in Dating meanwhile, or a profile is gone
            return self._end(a.id, "left") + self._blocks_now(a, b)[1]
        room, t = self.reserve(), self.now()
        self.trips = {r: trip for r, trip in self.trips.items() if t - trip[0] < TRIP_KEPT}
        self.rides &= set(self.trips)
        if place == "drive":
            self.rides.add(room)
        drive, date = place == "drive", m.date and place != "drive"  # a drive is shown by the World itself, also for two with a profile
        if not date:  # a date has its own report, in Dating
            self.trips[room] = (t, {p.tag: (p.profile or "", p.name) for p in (a, b)})
        out: Out = [(p.id, {"type": "lobby-go", "room": room, "place": place, "with": o.name, "tag": o.tag, "date": o.profile if date else None,
                                **({"driver": p is a, "profile": o.profile if m.date else None} if drive else {})}) for p, o in ((a, b), (b, a))]
        self._end(m.pair[0], "gone")
        for p in m.pair:
            out += [(to, msg) for to, msg in self.leave(p) if to not in m.pair]
        return out

    # ---- keeping people away ----
    def set_open(self, me: Person, msg: dict) -> Out:
        if not isinstance(msg.get("open"), bool) or msg["open"] == me.open:
            return []
        me.open = msg["open"]
        out: Out = [(p.id, {"type": "lobby-in", "person": me.shown(p)}) for p in self._seers(me)]
        return out + (self._look_round(me) if me.open else self._end(me.id, "no"))

    def block(self, me: Person, msg: dict) -> Out:
        o = self.people.get(msg.get("id")) if isinstance(msg.get("id"), str) else None
        if not o or o.id == me.id or self._apart(me, o):
            return []
        m = self.meetings.get(me.id)
        out = self._end(me.id, "left") if m and m.other(me.id) == o.id else []
        me.blocked.add(o.tag)
        both = bool(self.dating and me.profile and o.profile and me.profile != o.profile) and self.dating.block(me.profile, o.profile)
        if both:
            me.parted.add(o.profile)
        return out + [(me.id, {"type": "lobby-out", "id": o.id}), (o.id, {"type": "lobby-out", "id": me.id}), (me.id, {"type": "lobby-blocked", "tag": o.tag, "name": o.name, "id": o.profile if both else None})]

    def unblock(self, me: Person, msg: dict) -> Out:
        tag = msg.get("tag")
        if not isinstance(tag, str) or tag not in me.blocked:
            return []
        me.blocked.discard(tag)
        if self.dating and me.profile and isinstance(msg.get("id"), str):  # blocked in Dating as well, from here
            self.dating.unblock(me.profile, msg["id"])
            now = self.dating.apart(me.profile)
            me.parted = me.parted if now is None else now
        out: Out = []
        for o in self._seers(me):
            if o.tag == tag:
                out += [(me.id, {"type": "lobby-in", "person": o.shown(me)}), (o.id, {"type": "lobby-in", "person": me.shown(o)})]
        return out

    def mute(self, me: Person, msg: dict) -> Out:
        if msg.get("id") in list(self.people):
            (me.muted.add if msg.get("on") is True else me.muted.discard)(msg["id"])
        return []

    def sign(self, me: Person, msg: dict) -> Out:
        s = msg.get("sign")
        return [(p.id, {"type": "lobby-sign", "id": me.id, "sign": s}) for p in self._seers(me) if me.id not in p.muted] if s in SIGNS else []

    def say(self, me: Person, msg: dict) -> Out:
        """A line to everyone who sees them and has not muted them. It is passed on and kept nowhere."""
        text, t = msg.get("text"), self.now()
        text = " ".join(UNSEEN.sub(" ", text).split())[:SAY_MOST] if isinstance(text, str) else ""
        if not text or me.said - t > SAY_EVERY * (SAY_BURST - 1):
            return []
        me.said = max(me.said, t) + SAY_EVERY
        return [(p.id, {"type": "lobby-said", "id": me.id, "text": text}) for p in self._seers(me) if me.id not in p.muted]

    def pet(self, me: Person, msg: dict) -> Out:
        """A trick of one's own pet, or stroking one: ours, or that of someone we see and stand near. How a pet looks came with its owner's avatar."""
        act, of = msg.get("act"), msg.get("id", me.id)
        o = self.people.get(of) if isinstance(of, str) else None
        if not o or not isinstance(o.avatar.get("pet"), dict) or act not in (("love", *TRICKS) if o is me else ("love",)) or self.now() - me.petted < PET_EVERY:
            return []
        if o is not me and (self._apart(me, o) or me.id in o.muted or math.hypot(me.x - o.x, me.z - o.z) > REACH):
            return []
        me.petted = self.now()
        return [(p.id, {"type": "lobby-pet", "id": me.id, "of": o.id, "act": act}) for p in self._seers(me) if me.id not in p.muted and (p is o or not self._apart(p, o))]

    def report(self, cid: str, msg: dict) -> Out:
        """Who reports is known by their key, so it works from the square and after a walk. The other one is not told."""
        no, key, t = [(cid, {"type": "lobby-reported", "ok": False})], msg.get("key"), self.now()
        if not self.dating or not isinstance(key, str) or not KEY.match(key):
            return no
        tag, room, i = tag_of(key), msg.get("room"), msg.get("id")
        me = them = None
        if isinstance(room, str) and room in self.trips and t - self.trips[room][0] < TRIP_KEPT:
            two = self.trips[room][1]
            whom = msg.get("tag")
            me, them = two.get(tag), next((v for k, v in two.items() if k != tag and (whom is None or k == whom)), None)
        elif room is not None and self.groups:
            me, them = self.groups.two(room, msg.get("who"), tag)
        elif isinstance(i, str) and i in self.people:
            o, mine = self.people[i], next((p for p in self.people.values() if p.tag == tag), None)
            if mine and o.tag != tag and not self._apart(mine, o):
                me, them = (mine.profile or "", mine.name), (o.profile or "", o.name)
        self.reports = {k: v for k, v in self.reports.items() if t - v[-1] < DAY}
        mine_ = [at for at in self.reports.get(tag, []) if t - at < DAY]
        if not me or not them or len(mine_) >= REPORTS_A_DAY or not self.dating.report(me, them, msg):
            return no
        self.reports[tag] = [*mine_, t]
        return [(cid, {"type": "lobby-reported", "ok": True})]

    def handle(self, cid: str, msg: dict) -> Out:
        kind = msg.get("type")
        if kind == "lobby-report":
            return self.report(cid, msg)
        if kind == "lobby-enter":
            return self.enter(cid, msg) + self._groups_for(cid)
        if kind == "lobby-leave":
            return self.leave(cid)
        me = self.people.get(cid)
        act = {"lobby-move": self.move, "lobby-sit": self.sit, "lobby-sign": self.sign, "lobby-say": self.say, "lobby-pet": self.pet, "lobby-open": self.set_open, "lobby-mute": self.mute, "lobby-block": self.block,
               "lobby-unblock": self.unblock, "lobby-answer": self.answer, "lobby-invite": self.invite, "lobby-rejoin": self.rejoin,
               **({"lobby-start": self.groups.start, "lobby-join": self.groups.ask, "lobby-hangout": self.groups.hangout} if self.groups else {}),
               **({"lobby-drive": self.cars.start, "lobby-hop": self.cars.hop} if self.cars else {})}.get(kind)
        if not me or not act:
            return []
        return act(me, msg) + (self._groups_for(cid) if kind in ("lobby-block", "lobby-unblock") else [])

    def _groups_for(self, cid: str) -> Out:
        me = self.people.get(cid)
        return (self.groups.list_for(me) if self.groups and self.groups.all else []) + (self.cars.list_for(me) if self.cars and self.cars.all else []) if me else []
