"""Group hangouts of the avatar world (docs/WORLD.md): someone starts one about an interest, for 3 to 10 people, and others on the square join it.

A group is a room of rooms.py that only opens with a ticket, which the square gives out. As in lobby.py: only the rules, every call returns the
(browser id, message) pairs to send, and what protects people is decided here, because a page can be changed by whoever runs it. Nothing is stored.

  on the square  browser -> server  lobby-start {interest, place, size} | lobby-join {room} | lobby-hangout {place | null}: into the fullest one with room, or a new one: nobody has to choose
                 server -> browser  lobby-groups {groups: [{room, interest, label, place, size, names}]} | lobby-group {room, ticket, place, label} | lobby-refused {message}
  in the room    browser -> server  join {room, ticket} | group-mute {id, on} | group-remove {id}, both only from who runs it | group-block {id}
                 server -> browser  group {room, label, place, size, host: id | null, names: {id: name}, muted: [id]} at every change
                                    group-out {why: removed | block} | group-blocked {id, tag, name, profile}
"""

from __future__ import annotations

import math
import secrets
from dataclasses import dataclass, field

from .dating_options import INTERESTS

SMALLEST, LARGEST = 3, 10
TOPICS = {"hangout": "Hangout", **INTERESTS}  # what a group is about; the first is about nothing in particular
PLACES = ("beach", "mountains", "rooftop")  # not the disco and the festival: the camera stands far back for a group, and things there would be in the way
GROUPS = 20  # at once
SEAT_KEPT = 60.0  # seconds a place is kept for someone on the way, or whose connection dropped
SEEN_KEPT = 3600.0  # how long after it ended someone in it can still be reported
SEEN_MOST = 300
TALK = ("chat", "speech", "date", "gesture", "pet")  # what someone muted cannot send; the pages do not play their voice line either


@dataclass
class Seat:
    ticket: str
    tag: str
    name: str
    profile: str | None
    blocked: set[str]
    parted: set[str]
    since: float
    starter: bool = False
    muted: bool = False
    cid: str | None = None


@dataclass
class Group:
    room: str
    interest: str
    place: str
    size: int
    seats: dict[str, Seat] = field(default_factory=dict)  # ticket -> seat, in the order they came
    out: set[str] = field(default_factory=set)  # tags and profiles that were removed
    seen: dict[str, tuple[str, str, str]] = field(default_factory=dict)  # browser id -> (tag, profile or '', name), for a report
    ended: float = math.inf

    def here(self) -> list[Seat]:
        return [s for s in self.seats.values() if s.cid]

    def host(self) -> Seat | None:
        """Who started it; while they are away, whoever has been here longest."""
        here = self.here()
        return next((s for s in here if s.starter), here[0] if here else None)

    def seat(self, cid: object) -> Seat | None:
        return next((s for s in self.seats.values() if s.cid == cid), None) if isinstance(cid, str) else None


def apart(a, b) -> bool:
    """Blocked, whoever did it (two of lobby.Person or Seat)."""
    return b.tag in a.blocked or a.tag in b.blocked or bool(a.profile and b.profile and (b.profile in a.parted or a.profile in b.parted))


Out = list[tuple[str, dict]]


class Groups:
    def __init__(self, hub):
        self.hub, self.all, self.ended = hub, {}, {}  # room -> Group; ended: only for reports

    @property
    def dating(self):
        return self.hub.lobby.dating

    # ---- on the square ----
    def _open_to(self, g: Group, p) -> bool:
        return p.tag not in g.out and p.profile not in g.out and not any(apart(p, s) for s in g.seats.values())

    def list_for(self, p) -> Out:
        """A group with someone they blocked, or who blocked them, is not in it."""
        shown = [{"room": g.room, "interest": g.interest, "label": TOPICS[g.interest], "place": g.place, "size": g.size, "names": [s.name for s in g.here()]}
                 for g in self.all.values() if g.here() and self._open_to(g, p)]
        return [(p.id, {"type": "lobby-groups", "groups": shown})]

    def _tell_square(self) -> Out:
        return [m for p in self.hub.lobby.people.values() for m in self.list_for(p)]

    def start(self, me, msg: dict) -> Out:
        interest, place, size = msg.get("interest"), msg.get("place"), msg.get("size")
        if not isinstance(interest, str) or interest not in TOPICS or place not in PLACES or type(size) is not int or not SMALLEST <= size <= LARGEST:
            return []
        self.tidy()
        if len(self.all) >= GROUPS:
            return self._refuse(me, "There are many group hangouts already. Join one of them, or try again later.")
        room = self.hub._code()
        self.hub.rooms[room] = []
        self.all[room] = Group(room, interest, place, size)
        return self._sit(me, self.all[room], me.parted, True)

    def hangout(self, me, msg: dict) -> Out:
        """One press: to where most people are, else a new one."""
        self.tidy()
        place = msg.get("place") if msg.get("place") in PLACES else None
        there = [g for g in self.all.values() if g.here() and len(g.seats) < g.size and (not place or g.place == place) and self._open_to(g, me)]
        if there:
            return self.ask(me, {"room": max(there, key=lambda g: len(g.here())).room})
        return self.start(me, {"interest": "hangout", "place": place or "rooftop", "size": 6})

    def ask(self, me, msg: dict) -> Out:
        """Someone on the square wants to join."""
        self.tidy()
        g = self.all.get(msg.get("room")) if isinstance(msg.get("room"), str) else None
        if not g:
            return self._refuse(me, "That hangout is over.")
        parted = self.dating.apart(me.profile) if self.dating and me.profile else me.parted  # a block can be new
        if parted is None:
            return self._refuse(me, "The avatar world is busy. Try again in a moment.")
        me.parted = parted
        if not self._open_to(g, me):
            return self._refuse(me, "You cannot join that hangout.")
        if len(g.seats) >= g.size:
            return self._refuse(me, "That hangout is full.")
        return self._sit(me, g, parted, False)

    def _refuse(self, me, message: str) -> Out:
        return [(me.id, {"type": "lobby-refused", "message": message}), *self.list_for(me)]

    def _sit(self, me, g: Group, parted: set[str], starter: bool) -> Out:
        s = Seat(secrets.token_urlsafe(16), me.tag, me.name, me.profile, set(me.blocked), set(parted), self.hub.now(), starter)
        g.seats[s.ticket] = s
        go = {"type": "lobby-group", "room": g.room, "ticket": s.ticket, "place": g.place, "label": TOPICS[g.interest]}
        return [(me.id, go), *self.hub.lobby.leave(me.id)]

    # ---- in the room ----
    def join(self, cid: str, g: Group, ticket: object) -> Out:
        s = g.seats.get(ticket) if isinstance(ticket, str) else None
        if not s:
            return [(cid, {"type": "group-out", "why": "over"})]
        if s.cid == cid:
            return []
        out = self.hub.leave(s.cid, False) if s.cid else []  # their old connection had not been noticed to be gone
        out += self.hub.leave(cid)
        s.cid = cid
        self.hub.rooms[g.room].append(cid)
        self.hub.where[cid] = g.room
        if len(g.seen) < SEEN_MOST:
            g.seen[cid] = (s.tag, s.profile or "", s.name)
        peers = [o.cid for o in g.here() if o is not s and not apart(s, o)]
        near = {p for p in peers if p in self.hub.here} if cid in self.hub.here else set()
        out += self.tell(g)  # the names first
        out.append((cid, self.hub._joined(cid, g.room, peers)))
        return out + [(p, {"type": "peer-joined", "id": cid, **({"here": True} if p in near else {})}) for p in peers] + self._tell_square()

    def tell(self, g: Group) -> Out:
        host, out = g.host(), []
        for s in g.here():
            known = [o for o in g.here() if o is s or not apart(s, o)]
            out.append((s.cid, {"type": "group", "room": g.room, "label": TOPICS[g.interest], "place": g.place, "size": g.size, "host": host.cid if host in known else None,
                                "names": {o.cid: o.name for o in known}, "muted": [o.cid for o in known if o.muted]}))
        return out

    def left(self, cid: str, g: Group, gone: bool) -> Out:
        """Called by Hub.leave. gone: they meant to; else their connection dropped, and their place is kept a while."""
        s = g.seat(cid)
        if not s:
            return []
        out: Out = [(o.cid, {"type": "peer-left", "id": cid}) for o in g.here() if o is not s and not apart(s, o)]
        s.cid, s.since = None, self.hub.now()
        if gone:
            del g.seats[s.ticket]
        self.tidy()
        return out + self.tell(g) + self._tell_square()

    def hears(self, cid: str, g: Group, data: object) -> list[str]:
        """Whom a relayed message may reach."""
        me = g.seat(cid)
        if not me or (me.muted and isinstance(data, dict) and data.get("k") == "e" and data.get("type") in TALK):
            return []
        return [o.cid for o in g.here() if o is not me and not apart(me, o)]

    def tidy(self) -> None:
        t = self.hub.now()
        for room, g in list(self.all.items()):
            g.seats = {k: s for k, s in g.seats.items() if s.cid or t - s.since < SEAT_KEPT}
            if not g.seats:
                g.ended = t
                self.ended[room] = self.all.pop(room)
                self.hub.rooms.pop(room, None)
        self.ended = {r: g for r, g in self.ended.items() if t - g.ended < SEEN_KEPT}

    # ---- keeping it pleasant ----
    def handle(self, cid: str, msg: dict) -> Out:
        g = self.all.get(self.hub.where.get(cid))
        me, them = (g.seat(cid), g.seat(msg.get("id"))) if g else (None, None)
        if not me or not them or me is them or apart(me, them):
            return []
        kind, runs = msg.get("type"), g.host() is me
        if kind == "group-mute" and runs and isinstance(msg.get("on"), bool):
            them.muted = msg["on"]
            return self.tell(g)
        if kind == "group-remove" and runs:
            g.out |= {them.tag, them.profile or them.tag}
            return self._put_out(g, them, "removed")
        if kind == "group-block":
            return self._block(g, me, them, runs)
        return []

    def _put_out(self, g: Group, s: Seat, why: str) -> Out:
        return [(s.cid, {"type": "group-out", "why": why}), *self.hub.leave(s.cid)]

    def _block(self, g: Group, me: Seat, them: Seat, runs: bool) -> Out:
        """They disappear for each other and both stay; but who runs it and someone blocked do not go together, so then the other one of the two leaves."""
        mine, theirs, hosts = me.cid, them.cid, g.host() is them
        both = bool(self.dating and me.profile and them.profile and me.profile != them.profile) and self.dating.block(me.profile, them.profile)
        out: Out = [(mine, {"type": "group-blocked", "id": theirs, "tag": them.tag, "name": them.name, "profile": them.profile if both else None})]
        if runs:
            g.out |= {them.tag, them.profile or them.tag}
            out += self._put_out(g, them, "removed")
        elif hosts:
            out += self._put_out(g, me, "block")
        else:
            out += [(mine, {"type": "peer-left", "id": theirs}), (theirs, {"type": "peer-left", "id": mine})]
        me.blocked.add(them.tag)
        if both:
            me.parted.add(them.profile)
        return out + self.tell(g) + self._tell_square()

    def two(self, room: object, who: object, tag: str):
        """((profile or '', name) of who reports, and of whom), when both were in this group; else (None, None)."""
        self.tidy()
        g = (self.all.get(room) or self.ended.get(room)) if isinstance(room, str) else None
        them = g.seen.get(who) if g and isinstance(who, str) else None
        me = next((p for p in reversed(g.seen.values()) if p[0] == tag), None) if g else None
        return (me[1:], them[1:]) if me and them and them[0] != tag else (None, None)
