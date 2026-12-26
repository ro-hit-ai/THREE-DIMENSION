"""Open cars of the avatar world (docs/WORLD.md): somebody drives off at once, alone, and whoever is on the square can hop in with one press.

A car is a room of rooms.py for two that only opens with a ticket, as a group hangout does (groups.py). Only the rules: every call returns the (browser id, message)
pairs to send. Someone blocked, by either, never sees the car nor gets into it. Nothing is stored. A ride that two agreed on before (lobby.py invite) is not one of these.

  on the square  browser -> server  lobby-drive {} | lobby-hop {room}
                 server -> browser  lobby-cars {cars: [{room, name}]}: those with a free seat | lobby-go {room, ticket, place: drive, driver, with, tag, open: true} | lobby-no {why: car}
  in the car     browser -> server  join {room, ticket} | ride-block {}
                 server -> browser  ride-with {name, tag}: who sits beside you now
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass, field

from .groups import SEAT_KEPT, Seat, apart

CARS = 20  # at once

Out = list[tuple[str, dict]]


@dataclass
class Car:
    room: str
    open: bool  # whoever does not want to be approached drives alone
    seats: dict[str, Seat] = field(default_factory=dict)  # ticket -> seat

    def here(self) -> list[Seat]:
        return [s for s in self.seats.values() if s.cid]


class Cars:
    def __init__(self, hub):
        self.hub, self.all = hub, {}  # room -> Car

    @property
    def lobby(self):
        return self.hub.lobby

    # ---- on the square ----
    def _free_for(self, car: Car, p) -> bool:
        """One is driving, the other seat is nobody's, and none of the two blocked the other."""
        return car.open and len(car.here()) == 1 and len(car.seats) == 1 and not apart(p, car.here()[0])

    def list_for(self, p) -> Out:
        return [(p.id, {"type": "lobby-cars", "cars": [{"room": c.room, "name": c.here()[0].name} for c in self.all.values() if self._free_for(c, p)]})]

    def _tell_square(self) -> Out:
        return [m for p in self.lobby.people.values() for m in self.list_for(p)]

    def start(self, me, msg: dict) -> Out:
        self.tidy()
        if len(self.all) >= CARS:
            return [(me.id, {"type": "lobby-no", "why": "car"})]
        room = self.hub._code()
        self.hub.rooms[room], self.all[room] = [], Car(room, me.open)
        return self._sit(me, self.all[room], me.parted, None)

    def hop(self, me, msg: dict) -> Out:
        self.tidy()
        car = self.all.get(msg.get("room")) if isinstance(msg.get("room"), str) else None
        dating = self.lobby.dating
        parted = dating.apart(me.profile) if dating and me.profile else me.parted  # a block can be new
        me.parted = me.parted if parted is None else parted
        if parted is None or not car or not self._free_for(car, me):
            return [(me.id, {"type": "lobby-no", "why": "car"}), *self.list_for(me)]
        return self._sit(me, car, parted, car.here()[0]) + self._tell_square()

    def _sit(self, me, car: Car, parted: set[str], beside: Seat | None) -> Out:
        s = Seat(secrets.token_urlsafe(16), me.tag, me.name, me.profile, set(me.blocked), set(parted), self.hub.now())
        car.seats[s.ticket] = s
        self.lobby.on_trip(car.room, s, beside)
        go = {"type": "lobby-go", "room": car.room, "ticket": s.ticket, "place": "drive", "open": True, "driver": beside is None, "with": beside.name if beside else "", "tag": beside.tag if beside else "",
              "date": None, "profile": None}
        return [(me.id, go), *self.lobby.leave(me.id)]

    # ---- in the car ----
    def join(self, cid: str, car: Car, ticket: object) -> Out:
        s = car.seats.get(ticket) if isinstance(ticket, str) else None
        if not s:
            return [(cid, {"type": "error", "code": "no_room", "message": "That ride is over."})]
        if s.cid == cid:
            return []
        out = self.hub.leave(s.cid, False) if s.cid else []  # their old connection had not been noticed to be gone
        out += self.hub.leave(cid)
        s.cid = cid
        self.hub.rooms[car.room].append(cid)
        self.hub.where[cid] = car.room
        others = [o for o in car.here() if o is not s]
        out += [(o.cid, {"type": "ride-with", "name": s.name, "tag": s.tag}) for o in others]  # before their avatar comes
        out.append((cid, self.hub._joined(cid, car.room, [o.cid for o in others])))
        near = {o.cid for o in others if o.cid in self.hub.here} if cid in self.hub.here else set()
        return out + [(o.cid, {"type": "peer-joined", "id": cid, **({"here": True} if o.cid in near else {})}) for o in others] + self._tell_square()

    def left(self, cid: str, car: Car, gone: bool) -> Out:
        """Called by Hub.leave. gone: they meant to; else their connection dropped, and their seat is kept a while."""
        s = next((s for s in car.seats.values() if s.cid == cid), None)
        if not s:
            return []
        s.cid, s.since = None, self.hub.now()
        if gone:
            del car.seats[s.ticket]
        self.tidy()
        return [(o.cid, {"type": "peer-left", "id": cid}) for o in car.here()] + self._tell_square()

    def handle(self, cid: str, msg: dict) -> Out:
        """ride-block: the page that blocks leaves the car by itself; here the block is also written into Friends when both have a profile."""
        car = self.all.get(self.hub.where.get(cid))
        two = car.here() if car else []
        me, them = next((s for s in two if s.cid == cid), None), next((s for s in two if s.cid != cid), None)
        if msg.get("type") != "ride-block" or not me or not them:
            return []
        me.blocked.add(them.tag)
        if self.lobby.dating and me.profile and them.profile and me.profile != them.profile and self.lobby.dating.block(me.profile, them.profile):
            me.parted.add(them.profile)
        return []

    def tidy(self) -> None:
        t = self.hub.now()
        for room, car in list(self.all.items()):
            car.seats = {k: s for k, s in car.seats.items() if s.cid or t - s.since < SEAT_KEPT}
            if not car.seats:
                del self.all[room]
                self.hub.rooms.pop(room, None)
