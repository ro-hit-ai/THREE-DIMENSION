"""Live rooms: Avatar Studio pages meet in a room and see each other's avatars (docs/ROOMS.md). Two people, or a group of up to six.

The server only introduces the browsers to each other and passes messages between them. Once the browsers have found each other they
talk directly, each to each (WebRTC: the avatar's moves, face and voice), and only fall back to sending the moves and the chat through
here when they cannot. Nothing is stored: a room lives as long as someone is in it.

The WebSocket side is written on the standard library (asyncio), because uvicorn as installed for this project has no WebSocket support
(that needs an extra package, websockets or wsproto). So the room server listens on a port of its own (rooms_port, 8001), started together
with the backend (main.py), or on its own: python -m app.rooms --port 8001.

Protocol (JSON text messages):
  browser -> server  {"type": "create"} | {"type": "join", "room": "K7P2QX"} | {"type": "leave"} | {"type": "ping"}
                     {"type": "relay", "data": ..., "to"?: "p3" | ["p3", "p5"]}: to everyone else in the room, or only to those named
  server -> browser  {"type": "joined", "room", "you", "peers": [...]} | {"type": "peer-joined", "id"} | {"type": "peer-left", "id"}
                     {"type": "relay", "from", "data"} | {"type": "left"} | {"type": "pong"} | {"type": "error", "code", "message"}
  GET /rooms/info    {"rooms": true, "port", "capacity", "open_to_network", "addresses": [...]}: where others on the network can join
  lobby-...          the avatar world, where two people can agree on a room of their own: lobby.py
  group-...          its group hangouts, rooms that open with a ticket ("join" with "ticket"): groups.py
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import ipaddress
import json
import logging
import re
import secrets
import socket
import struct
import time
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from .cars import Cars
from .groups import LARGEST, SEAT_KEPT, Groups
from .lobby import Lobby

log = logging.getLogger("avatar.rooms")

CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no I, L, O, 0, 1: a code read out loud or copied by hand is not misread
CODE_LEN = 6
CODE_RE = re.compile(f"^[{CODE_ALPHABET}]{{{CODE_LEN}}}$")
CAPACITY = 6  # people in one room. Every browser holds a direct line to every other one (a full mesh, docs/ROOMS.md), so each
# sends its voice once per person; six is where an ordinary laptop's upload and drawing six bodies still keep up
MAX_CAPACITY = 8  # the most rooms_capacity may be set to
MAX_MESSAGE = 64 * 1024  # bytes of one message; the browsers cut larger things (a photo face) into parts
RATE = 40.0  # messages a second one browser may send on average ...
BURST = 120  # ... and at most in one go (the first offer and its network addresses come together)
IDLE_SECONDS = 75.0  # a browser pings every 20 s; one that says nothing for this long is gone
QUEUE = 256  # messages waiting for a slow browser; beyond that new ones are dropped (the moves come again 20 times a second)
RESERVED_SECONDS = 60.0  # how long a room made for two people of the avatar world waits for the first of them
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"  # RFC 6455


def normalize_code(text: object) -> str:
    """A code as typed: any case, spaces and dashes ignored."""
    return re.sub(r"[\s-]", "", str(text or "")).upper()


def error(code: str, message: str) -> dict:
    return {"type": "error", "code": code, "message": message}


@dataclass
class Hub:
    """Rooms and who is in them. No networking: every call returns the (browser id, message) pairs to send."""

    capacity: int = CAPACITY
    new_code: object = None  # () -> str, for tests
    rooms: dict[str, list[str]] = field(default_factory=dict)
    where: dict[str, str] = field(default_factory=dict)
    here: set[str] = field(default_factory=set)  # browsers on the computer this server runs on (they must not play each other's voices)
    reserved: dict[str, float] = field(default_factory=dict)  # rooms for two from the avatar world -> when they were made
    now: object = time.monotonic
    lobby: Lobby = None
    dating: object = None  # lobby_dating.py, for the avatar world

    def __post_init__(self):
        self.lobby = self.lobby or Lobby(self.reserve, now=self.now, dating=self.dating)
        self.groups = self.lobby.groups = Groups(self)
        self.cars = self.lobby.cars = Cars(self)
        self.lobby.inside = lambda room: len(self.rooms.get(room, []))

    def reserve(self) -> str:
        """An empty room for two, for those who are given its code."""
        t = self.now()
        for code, at in list(self.reserved.items()):
            if t - at > RESERVED_SECONDS and not self.rooms.get(code):
                self.rooms.pop(code, None)
                del self.reserved[code]
        code = self._code()
        self.rooms[code], self.reserved[code] = [], t
        return code

    def _code(self) -> str:
        for _ in range(1000):
            code = self.new_code() if self.new_code else "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))
            if code not in self.rooms:
                return code
        raise RuntimeError("no free room code")

    def create(self, cid: str) -> list[tuple[str, dict]]:
        out = self.leave(cid)
        code = self._code()
        self.rooms[code] = [cid]
        self.where[cid] = code
        return out + [(cid, {"type": "joined", "room": code, "you": cid, "peers": []})]

    def _joined(self, cid: str, code: str, peers: list[str]) -> dict:
        msg = {"type": "joined", "room": code, "you": cid, "peers": peers}
        beside = [p for p in peers if p in self.here] if cid in self.here else []
        return {**msg, "here": beside} if beside else msg

    def join(self, cid: str, room: object, ticket: object = None) -> list[tuple[str, dict]]:
        code = normalize_code(room)
        if not CODE_RE.match(code):
            return [(cid, error("bad_code", f"A room code is {CODE_LEN} letters and digits, like K7P2QX."))]
        if code in self.groups.all:
            return self.groups.join(cid, self.groups.all[code], ticket)
        if code in self.cars.all:
            return self.cars.join(cid, self.cars.all[code], ticket)
        if ticket is not None:  # a group that is over
            return [(cid, {"type": "group-out", "why": "over"})]
        if self.where.get(cid) == code:
            return [(cid, self._joined(cid, code, [p for p in self.rooms[code] if p != cid]))]
        members = self.rooms.get(code)
        if members is None:
            return [(cid, error("no_room", f"There is no room {code}. Check the code, or ask the other person to start the room again."))]
        capacity = 2 if code in self.reserved else self.capacity
        if len(members) >= capacity:
            return [(cid, error("room_full", f"Room {code} already has {capacity} people in it."))]
        out = self.leave(cid)
        peers = list(members)
        members.append(cid)
        self.where[cid] = code
        beside = {p for p in peers if p in self.here} if cid in self.here else set()
        return out + [(cid, self._joined(cid, code, peers))] + [(p, {"type": "peer-joined", "id": cid, **({"here": True} if p in beside else {})}) for p in peers] + self.lobby.ride_news(code)

    def leave(self, cid: str, gone: bool = True) -> list[tuple[str, dict]]:
        code = self.where.pop(cid, None)
        if code is None:
            return []
        members = self.rooms.get(code, [])
        if cid in members:
            members.remove(cid)
        if code in self.groups.all:
            return self.groups.left(cid, self.groups.all[code], gone)
        if code in self.cars.all:
            return self.cars.left(cid, self.cars.all[code], gone)
        if not members:
            self.rooms.pop(code, None)
            self.reserved.pop(code, None)
        return [(p, {"type": "peer-left", "id": cid}) for p in members] + self.lobby.ride_news(code)

    def seats_free(self) -> list[tuple[str, dict]]:
        """Places kept for a dropped connection (SEAT_KEPT) that nobody came back to: the square hears that they are free."""
        self.cars.tidy()
        self.groups.tidy()
        return self.cars.tell_square() + self.groups.tell_square()

    def relay(self, cid: str, data: object, to: object = None) -> list[tuple[str, dict]]:
        code = self.where.get(cid)
        if code is None:
            return [(cid, error("not_in_room", "Join a room first."))]
        if isinstance(to, str):
            to = [to]
        if to is not None and (not isinstance(to, list) or len(to) > max(MAX_CAPACITY, LARGEST) or not all(isinstance(t, str) for t in to)):
            return [(cid, error("bad_message", "relay 'to' is one id or a list of ids."))]
        known = self.groups.hears(cid, self.groups.all[code], data) if code in self.groups.all else self.rooms[code]
        others = [p for p in known if p != cid and (to is None or p in to)]
        return [(p, {"type": "relay", "from": cid, "data": data}) for p in others]

    def handle(self, cid: str, msg: object) -> list[tuple[str, dict]]:
        """One message from a browser."""
        kind = msg.get("type") if isinstance(msg, dict) else None
        if kind == "create":
            return self.create(cid)
        if kind == "join":
            return self.join(cid, msg.get("room"), msg.get("ticket"))
        if kind == "leave":
            return self.leave(cid) + [(cid, {"type": "left"})]
        if kind == "relay":
            return self.relay(cid, msg.get("data"), msg.get("to"))
        if kind == "ping":
            return [(cid, {"type": "pong"})]
        if isinstance(kind, str) and kind.startswith("lobby-"):
            return self.lobby.handle(cid, msg)
        if isinstance(kind, str) and kind.startswith("group-"):
            return self.groups.handle(cid, msg)
        if isinstance(kind, str) and kind.startswith("ride-"):
            return self.cars.handle(cid, msg)
        return [(cid, error("bad_message", "Unknown message."))]


# ---------- WebSocket (RFC 6455), server side ----------

class ProtocolError(Exception):
    def __init__(self, code: int, reason: str):
        super().__init__(reason)
        self.code, self.reason = code, reason


def accept_key(key: str) -> str:
    return base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()


def valid_key(key: str) -> bool:
    try:
        return len(base64.b64decode(key, validate=True)) == 16
    except ValueError:
        return False


def encode_frame(opcode: int, payload: bytes = b"") -> bytes:
    """A server frame: never masked, never fragmented."""
    n = len(payload)
    head = bytes([0x80 | opcode])
    if n < 126:
        head += bytes([n])
    elif n < 1 << 16:
        head += bytes([126]) + struct.pack("!H", n)
    else:
        head += bytes([127]) + struct.pack("!Q", n)
    return head + payload


async def read_frame(reader: asyncio.StreamReader, limit: int = MAX_MESSAGE) -> tuple[bool, int, bytes]:
    """(fin, opcode, payload) of one frame from a browser. Browser frames must be masked."""
    b0, b1 = await reader.readexactly(2)
    if b0 & 0x70:
        raise ProtocolError(1002, "reserved bits set")
    fin, opcode, masked, n = bool(b0 & 0x80), b0 & 0x0F, bool(b1 & 0x80), b1 & 0x7F
    if not masked:
        raise ProtocolError(1002, "frames from the browser must be masked")
    if n == 126:
        (n,) = struct.unpack("!H", await reader.readexactly(2))
    elif n == 127:
        (n,) = struct.unpack("!Q", await reader.readexactly(8))
    if opcode >= 8 and (n > 125 or not fin):
        raise ProtocolError(1002, "bad control frame")
    if n > limit:
        raise ProtocolError(1009, "message too big")
    mask = await reader.readexactly(4)
    data = bytearray(await reader.readexactly(n))
    for i in range(n):
        data[i] ^= mask[i & 3]
    return fin, opcode, bytes(data)


def origin_allowed(origin: str | None, host: str | None) -> bool:
    """Pages of this app only: served from this computer (localhost), or from the address the room server was reached at.
    Stops a web page from elsewhere joining rooms in the background. A browser always sends Origin; other programs may not."""
    if not origin:
        return True
    try:
        parts = urlsplit(origin)
    except ValueError:
        return False
    if parts.hostname in ("localhost", "127.0.0.1", "::1"):
        return True
    return bool(host) and parts.netloc.lower() == host.strip().lower()


def on_this_computer(address: object, host: str | None) -> bool:
    """Whether a browser runs on the computer of this server: it came from the loopback address and asked for it by a local name.
    (Through a tunnel or proxy everyone comes from the loopback address, but asks for another name.)"""
    try:
        name = urlsplit(f"//{(host or '').strip()}").hostname
        return ipaddress.ip_address(str(address)).is_loopback and name in ("localhost", "127.0.0.1", "::1")
    except ValueError:
        return False


def lan_addresses() -> list[str]:
    """This computer's addresses on the local network (best effort; nothing is sent anywhere)."""
    found = set()
    try:
        for a in socket.gethostbyname_ex(socket.gethostname())[2]:
            found.add(a)
    except OSError:
        pass
    try:  # the address the computer would send from: connecting a UDP socket sends no packet
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))  # TEST-NET-1, never routed
            found.add(s.getsockname()[0])
    except OSError:
        pass
    return sorted(a for a in found if not a.startswith("127.") and a != "0.0.0.0")


class Client:
    """One browser: a queue of messages to send, written by its own task so a slow browser never holds up the others."""

    def __init__(self, cid: str, writer: asyncio.StreamWriter):
        self.cid, self.writer = cid, writer
        self.queue: asyncio.Queue[bytes | None] = asyncio.Queue(QUEUE)
        self.tokens, self.at = float(BURST), time.monotonic()
        self.warned = False

    def send(self, msg: dict) -> None:
        self.raw(encode_frame(0x1, json.dumps(msg, separators=(",", ":")).encode()))

    def raw(self, frame: bytes | None) -> None:
        try:
            self.queue.put_nowait(frame)
        except asyncio.QueueFull:
            pass  # dropped: the browser is not keeping up

    def allow(self) -> bool:
        now = time.monotonic()
        self.tokens = min(BURST, self.tokens + (now - self.at) * RATE)
        self.at = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True

    async def pump(self) -> None:
        while (frame := await self.queue.get()) is not None:
            self.writer.write(frame)
            await self.writer.drain()


class RoomServer:
    def __init__(self, hub: Hub | None = None, *, host: str = "127.0.0.1", port: int = 8001, idle: float = IDLE_SECONDS, max_message: int = MAX_MESSAGE):
        self.hub = hub or Hub()
        self.host, self.port, self.idle, self.max_message = host, port, idle, max_message
        self.clients: dict[str, Client] = {}
        self._n = 0

    def info(self) -> dict:
        open_to_network = self.host not in ("127.0.0.1", "localhost", "::1")
        return {"rooms": True, "port": self.port, "capacity": self.hub.capacity, "open_to_network": open_to_network,
                "addresses": lan_addresses() if open_to_network else []}

    def _deliver(self, out: list[tuple[str, dict]]) -> None:
        for cid, msg in out:
            c = self.clients.get(cid)
            if c:
                c.send(msg)

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            await self._handle(reader, writer)
        except (asyncio.IncompleteReadError, ConnectionError, asyncio.TimeoutError, asyncio.LimitOverrunError, ValueError):
            pass
        finally:
            writer.close()

    async def _handle(self, reader, writer) -> None:
        head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 10)
        if len(head) > 8192:
            return
        lines = head.decode("latin-1").split("\r\n")
        try:
            method, target, _ = lines[0].split(" ", 2)
        except ValueError:
            return
        headers = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()
        path = urlsplit(target).path.rstrip("/") or "/"
        if path in ("/", "/info"):  # through the friends' address (docs/FRIENDS_ONLINE.md) the proxy may have taken /rooms off
            path = "/rooms" + path.rstrip("/")

        def respond(status: str, body: bytes, ctype="application/json") -> None:
            writer.write(f"HTTP/1.1 {status}\r\nContent-Type: {ctype}\r\nContent-Length: {len(body)}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".encode() + body)

        upgrade = headers.get("upgrade", "").lower() == "websocket"
        if method == "GET" and path == "/rooms/info" and not upgrade:
            respond("200 OK", json.dumps(self.info()).encode())
            await writer.drain()
            return
        if method != "GET" or path != "/rooms" or not upgrade or "upgrade" not in headers.get("connection", "").lower():
            respond("404 Not Found", b'{"error": "not found"}')
            await writer.drain()
            return
        key = headers.get("sec-websocket-key", "")
        if headers.get("sec-websocket-version") != "13" or not valid_key(key):
            respond("400 Bad Request", b'{"error": "bad websocket request"}')
            await writer.drain()
            return
        if not origin_allowed(headers.get("origin"), headers.get("host")):
            respond("403 Forbidden", b'{"error": "this page may not join rooms"}')
            await writer.drain()
            return
        writer.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      f"Sec-WebSocket-Accept: {accept_key(key)}\r\n\r\n").encode())
        await writer.drain()

        self._n += 1
        cid = f"p{self._n}"
        client = Client(cid, writer)
        self.clients[cid] = client
        if on_this_computer((writer.get_extra_info("peername") or ("",))[0], headers.get("host")):
            self.hub.here.add(cid)
        pump = asyncio.create_task(client.pump())
        try:
            await self._session(reader, writer, client)
        finally:
            if self.hub.where.get(cid) in {**self.hub.cars.all, **self.hub.groups.all}:
                asyncio.get_running_loop().call_later(SEAT_KEPT + 1, lambda: self._deliver(self.hub.seats_free()))
            self._deliver(self.hub.lobby.leave(cid) + self.hub.leave(cid, False))
            self.hub.here.discard(cid)
            self.clients.pop(cid, None)
            client.raw(None)
            try:
                await asyncio.wait_for(pump, 2)
            except (asyncio.TimeoutError, ConnectionError):
                pump.cancel()

    async def _session(self, reader, writer, client: Client) -> None:
        parts: list[bytes] = []
        text = False
        while True:
            try:
                fin, opcode, data = await asyncio.wait_for(read_frame(reader, self.max_message), self.idle)
            except ProtocolError as e:
                client.raw(encode_frame(0x8, struct.pack("!H", e.code) + e.reason.encode()[:100]))
                return
            if opcode == 0x8:  # close: answer and end
                client.raw(encode_frame(0x8, data[:2]))
                return
            if opcode == 0x9:  # ping
                client.raw(encode_frame(0xA, data))
                continue
            if opcode == 0xA:
                continue
            if opcode == 0x2:
                client.raw(encode_frame(0x8, struct.pack("!H", 1003) + b"text only"))
                return
            if opcode == 0x1:
                parts, text = [data], True
            elif opcode == 0x0 and text:
                parts.append(data)
            else:
                client.raw(encode_frame(0x8, struct.pack("!H", 1002)))
                return
            if sum(map(len, parts)) > self.max_message:
                client.raw(encode_frame(0x8, struct.pack("!H", 1009) + b"message too big"))
                return
            if not fin:
                continue
            raw, parts, text = b"".join(parts), [], False
            if not client.allow():
                if not client.warned:
                    client.send(error("too_fast", "Too many messages; some were dropped."))
                    client.warned = True
                continue
            try:
                msg = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                client.send(error("bad_message", "Messages are JSON text."))
                continue
            self._deliver(self.hub.handle(client.cid, msg))

    async def start(self) -> asyncio.Server:
        server = await asyncio.start_server(self.handle, self.host, self.port, limit=16384)
        if self.port == 0:
            self.port = server.sockets[0].getsockname()[1]
        log.info("rooms: listening on %s:%s", self.host, self.port)
        return server


def clamp_capacity(n: object) -> int:
    try:
        return max(2, min(MAX_CAPACITY, int(n)))
    except (TypeError, ValueError):
        return CAPACITY


async def start_room_server(host: str, port: int, capacity: int = CAPACITY, dating: object = None) -> asyncio.Server:
    return await RoomServer(Hub(capacity=clamp_capacity(capacity), dating=dating), host=host, port=port).start()


def main() -> None:
    p = argparse.ArgumentParser(description="Avatar Studio room server (docs/ROOMS.md)")
    p.add_argument("--host", default="127.0.0.1", help="0.0.0.0 lets other computers on the network join")
    p.add_argument("--port", type=int, default=8001)
    p.add_argument("--capacity", type=int, default=CAPACITY, help=f"people in one room, 2 to {MAX_CAPACITY}")
    a = p.parse_args()
    logging.basicConfig(level=logging.INFO)

    async def run():
        server = await start_room_server(a.host, a.port, a.capacity)
        async with server:
            await server.serve_forever()

    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
