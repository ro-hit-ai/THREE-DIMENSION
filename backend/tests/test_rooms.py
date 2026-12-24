"""Live rooms (app/rooms.py): the room logic, and simulated browsers (two, and groups of up to six) talking to the real server over real sockets.
Standard library only, like the server: these run without FastAPI (python -m pytest --noconftest tests/test_rooms.py)."""

import asyncio
import base64
import json
import os
import struct

from app.rooms import CAPACITY, CODE_ALPHABET, MAX_CAPACITY, Hub, RoomServer, accept_key, clamp_capacity, normalize_code, on_this_computer, origin_allowed


def codes(*cs):
    it = iter(cs)
    return lambda: next(it)


# ---------- the room logic ----------

def test_create_and_join_with_a_typed_code():
    hub = Hub(new_code=codes("K7P2QX"))
    assert hub.create("a") == [("a", {"type": "joined", "room": "K7P2QX", "you": "a", "peers": []})]
    out = hub.join("b", " k7p-2qx ")
    assert ("b", {"type": "joined", "room": "K7P2QX", "you": "b", "peers": ["a"]}) in out
    assert ("a", {"type": "peer-joined", "id": "b"}) in out


def test_windows_on_the_servers_computer_are_marked_for_each_other():
    hub = Hub(new_code=codes("AAAAAA"))
    hub.here = {"a", "c"}
    hub.create("a")
    out = hub.join("b", "AAAAAA")  # someone from another computer
    assert ("a", {"type": "peer-joined", "id": "b"}) in out and "here" not in out[0][1]
    out = hub.join("c", "AAAAAA")
    assert ("c", {"type": "joined", "room": "AAAAAA", "you": "c", "peers": ["a", "b"], "here": ["a"]}) in out
    assert ("a", {"type": "peer-joined", "id": "c", "here": True}) in out
    assert ("b", {"type": "peer-joined", "id": "c"}) in out


def test_who_is_on_this_computer():
    assert on_this_computer("127.0.0.1", "localhost:8001") and on_this_computer("::1", "[::1]:8001") and on_this_computer("127.0.0.1", "127.0.0.1:8001")
    assert not on_this_computer("192.168.1.20", "192.168.1.5:8001")
    assert not on_this_computer("127.0.0.1", "rooms.example.org")  # a tunnel: everyone comes from here
    assert not on_this_computer("", None) and not on_this_computer("127.0.0.1", None)


def test_codes_are_unambiguous():
    hub = Hub()
    code = hub.create("a")[0][1]["room"]
    assert len(code) == 6 and set(code) <= set(CODE_ALPHABET)
    assert not set("ILO01") & set(CODE_ALPHABET)
    assert normalize_code("ab-cd ef") == "ABCDEF"


def test_full_missing_and_bad_rooms():
    hub = Hub(capacity=2, new_code=codes("AAAAAA"))
    hub.create("a")
    hub.join("b", "AAAAAA")
    assert hub.join("c", "AAAAAA")[0][1]["code"] == "room_full"
    assert hub.join("c", "BBBBBB")[0][1]["code"] == "no_room"
    assert hub.join("c", "AAA")[0][1]["code"] == "bad_code"
    assert hub.join("c", "AAAAA0")[0][1]["code"] == "bad_code"  # 0 is never in a code


def test_leaving_tells_the_other_and_empties_the_room():
    hub = Hub(new_code=codes("AAAAAA"))
    hub.create("a")
    hub.join("b", "AAAAAA")
    assert hub.leave("a") == [("b", {"type": "peer-left", "id": "a"})]
    assert hub.rooms == {"AAAAAA": ["b"]}
    assert hub.leave("b") == []
    assert hub.rooms == {} and hub.where == {}
    assert hub.join("c", "AAAAAA")[0][1]["code"] == "no_room"


def test_relay_reaches_only_the_other_person():
    hub = Hub(new_code=codes("AAAAAA", "BBBBBB"))
    hub.create("a")
    hub.join("b", "AAAAAA")
    hub.create("x")  # someone in another room
    assert hub.relay("a", {"sdp": 1}) == [("b", {"type": "relay", "from": "a", "data": {"sdp": 1}})]
    assert hub.relay("q", {}) == [("q", {"type": "error", "code": "not_in_room", "message": "Join a room first."})]


def test_a_group_joins_in_order_and_everyone_hears_of_each_newcomer():
    hub = Hub(new_code=codes("AAAAAA"))
    assert CAPACITY == 6
    hub.create("a")
    for i, who in enumerate("bcdef"):
        out = hub.join(who, "AAAAAA")
        joined = [m for to, m in out if to == who][0]
        assert joined["peers"] == list("abcdef"[: i + 1]), "the ones already there, in the order they came"
        assert sorted(to for to, m in out if m == {"type": "peer-joined", "id": who}) == list("abcdef"[: i + 1])
    assert hub.join("g", "AAAAAA")[0][1]["code"] == "room_full"
    assert hub.leave("c") == [(p, {"type": "peer-left", "id": "c"}) for p in "abdef"]
    assert hub.join("g", "AAAAAA")[0][1]["peers"] == list("abdef")


def test_relay_to_everyone_one_or_some():
    hub = Hub(new_code=codes("AAAAAA"))
    hub.create("a")
    for who in "bcd":
        hub.join(who, "AAAAAA")
    msg = lambda p: (p, {"type": "relay", "from": "a", "data": 1})
    assert hub.relay("a", 1) == [msg(p) for p in "bcd"]
    assert hub.relay("a", 1, "c") == [msg("c")]
    assert hub.relay("a", 1, ["d", "b", "a", "zz"]) == [msg("b"), msg("d")], "only people in the room, never back to the sender"
    assert hub.relay("a", 1, [1, 2])[0][1]["code"] == "bad_message"
    assert hub.relay("a", 1, ["x"] * 50)[0][1]["code"] == "bad_message"
    assert hub.handle("a", {"type": "relay", "data": 2, "to": ["c"]}) == [("c", {"type": "relay", "from": "a", "data": 2})]


def test_capacity_is_kept_between_two_and_eight():
    assert [clamp_capacity(n) for n in (0, 1, 2, 4, 8, 9, 100, "x", None)] == [2, 2, 2, 4, 8, 8, 8, CAPACITY, CAPACITY]
    assert MAX_CAPACITY == 8


def test_a_second_create_leaves_the_first_room():
    hub = Hub(new_code=codes("AAAAAA", "BBBBBB"))
    hub.create("a")
    hub.join("b", "AAAAAA")
    out = hub.create("a")
    assert ("b", {"type": "peer-left", "id": "a"}) in out
    assert hub.where["a"] == "BBBBBB"


def test_unknown_messages_get_an_error():
    hub = Hub()
    assert hub.handle("a", {"type": "nope"})[0][1]["code"] == "bad_message"
    assert hub.handle("a", "text")[0][1]["code"] == "bad_message"
    assert hub.handle("a", {"type": "ping"}) == [("a", {"type": "pong"})]


def test_origins():
    assert origin_allowed(None, "x:8001")
    assert origin_allowed("http://localhost:5173", "192.168.1.5:8001")  # someone's own app on their own computer
    assert origin_allowed("http://192.168.1.5:5173", "192.168.1.5:5173")  # through the page's own server
    assert not origin_allowed("https://evil.example", "192.168.1.5:8001")
    assert not origin_allowed("http://192.168.1.9:5173", "192.168.1.5:8001")


def test_accept_key_from_the_rfc():
    assert accept_key("dGhlIHNhbXBsZSBub25jZQ==") == "s3pPLMBiTxaQ9kYGzzhZRbK+xOo="


# ---------- simulated browsers over real sockets ----------

class Browser:
    """The WebSocket side of a browser, enough for the tests: masked frames, text messages."""

    def __init__(self, reader, writer):
        self.reader, self.writer = reader, writer

    @classmethod
    async def open(cls, port, origin="http://localhost:5173", path="/rooms"):
        reader, writer = await asyncio.open_connection("127.0.0.1", port)
        key = base64.b64encode(os.urandom(16)).decode()
        head = f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n"
        if origin:
            head += f"Origin: {origin}\r\n"
        writer.write((head + "\r\n").encode())
        reply = (await reader.readuntil(b"\r\n\r\n")).decode()
        b = cls(reader, writer)
        b.status = reply.split(" ")[1]
        if b.status == "101":
            assert f"Sec-WebSocket-Accept: {accept_key(key)}" in reply
        return b

    def frame(self, opcode, payload, fin=True, mask=True):
        n = len(payload)
        head = bytes([(0x80 if fin else 0) | opcode])
        m = 0x80 if mask else 0
        head += bytes([m | n]) if n < 126 else bytes([m | 126]) + struct.pack("!H", n) if n < 65536 else bytes([m | 127]) + struct.pack("!Q", n)
        if not mask:
            return head + payload
        key = os.urandom(4)
        return head + key + bytes(c ^ key[i % 4] for i, c in enumerate(payload))

    def send(self, msg):
        self.writer.write(self.frame(0x1, json.dumps(msg).encode()))

    async def recv(self, timeout=2.0):
        """The next frame: a dict for a text message, ('close', code) for a close frame."""
        b0, b1 = await asyncio.wait_for(self.reader.readexactly(2), timeout)
        n = b1 & 0x7F
        if n == 126:
            (n,) = struct.unpack("!H", await self.reader.readexactly(2))
        elif n == 127:
            (n,) = struct.unpack("!Q", await self.reader.readexactly(8))
        data = await self.reader.readexactly(n)
        op = b0 & 0x0F
        if op == 0x8:
            return ("close", struct.unpack("!H", data[:2])[0] if len(data) >= 2 else None)
        if op == 0xA:
            return ("pong", data)
        return json.loads(data)

    async def close(self):
        self.writer.close()


def run(coro):
    return asyncio.run(asyncio.wait_for(coro, 10))


async def serve(**kw):
    rs = RoomServer(port=0, **kw)
    server = await rs.start()
    return rs, server


def test_two_browsers_meet_and_pass_messages_both_ways():
    async def go():
        rs, server = await serve(hub=Hub(capacity=2))
        a = await Browser.open(rs.port)
        b = await Browser.open(rs.port)
        a.send({"type": "create"})
        joined = await a.recv()
        assert joined["type"] == "joined" and joined["peers"] == []
        b.send({"type": "join", "room": joined["room"].lower()})
        jb = await b.recv()
        assert jb["peers"] == [joined["you"]]
        assert await a.recv() == {"type": "peer-joined", "id": jb["you"], "here": True}
        a.send({"type": "relay", "data": {"sdp": {"type": "offer", "sdp": "v=0"}}})
        assert await b.recv() == {"type": "relay", "from": joined["you"], "data": {"sdp": {"type": "offer", "sdp": "v=0"}}}
        b.send({"type": "relay", "data": {"k": "e", "type": "chat", "text": "héllo"}})
        assert (await a.recv())["data"]["text"] == "héllo"
        # a third person cannot squeeze in
        c = await Browser.open(rs.port)
        c.send({"type": "join", "room": joined["room"]})
        assert (await c.recv())["code"] == "room_full"
        # the other one leaves by closing the page: the first is told, and the room has a free place again
        await b.close()
        assert await a.recv() == {"type": "peer-left", "id": jb["you"]}
        c.send({"type": "join", "room": joined["room"]})
        assert (await c.recv())["type"] == "joined"
        await a.close(); await c.close()
        server.close(); await server.wait_closed()
    run(go())


def test_a_long_message_in_parts_and_a_ping():
    async def go():
        rs, server = await serve()
        a = await Browser.open(rs.port)
        b = await Browser.open(rs.port)
        a.send({"type": "create"})
        room = (await a.recv())["room"]
        b.send({"type": "join", "room": room}); await b.recv(); await a.recv()
        big = json.dumps({"type": "relay", "data": {"part": "x" * 40000}}).encode()
        a.writer.write(a.frame(0x1, big[:20000], fin=False) + a.frame(0x0, big[20000:]))
        assert len((await b.recv())["data"]["part"]) == 40000
        a.writer.write(a.frame(0x9, b"hi"))
        assert await a.recv() == ("pong", b"hi")
        await a.close(); await b.close()
        server.close(); await server.wait_closed()
    run(go())


def test_bad_frames_close_the_connection():
    async def go():
        rs, server = await serve(max_message=1000)
        a = await Browser.open(rs.port)
        a.writer.write(a.frame(0x2, b"\x00\x01"))  # binary
        assert await a.recv() == ("close", 1003)
        b = await Browser.open(rs.port)
        b.writer.write(b.frame(0x1, b"x" * 2000))  # too big
        assert await b.recv() == ("close", 1009)
        c = await Browser.open(rs.port)
        c.writer.write(c.frame(0x1, b'{"type":"ping"}', mask=False))  # browsers always mask
        assert await c.recv() == ("close", 1002)
        d = await Browser.open(rs.port)
        d.writer.write(d.frame(0x1, b"not json"))
        assert (await d.recv())["code"] == "bad_message"
        for x in (a, b, c, d):
            await x.close()
        server.close(); await server.wait_closed()
    run(go())


def test_a_proxy_may_take_rooms_off_the_address():
    async def go():
        rs, server = await serve()
        assert (await Browser.open(rs.port, path="/")).status == "101"
        assert (await Browser.open(rs.port, path="/", origin="https://evil.example")).status == "403"
        reader, writer = await asyncio.open_connection("127.0.0.1", rs.port)
        writer.write(b"GET /info HTTP/1.1\r\nHost: x\r\n\r\n")
        assert (await reader.read()).startswith(b"HTTP/1.1 200")
        server.close()
    run(go())


def test_pages_from_elsewhere_and_other_paths_are_refused():
    async def go():
        rs, server = await serve()
        assert (await Browser.open(rs.port, origin="https://evil.example")).status == "403"
        assert (await Browser.open(rs.port, path="/other")).status == "404"
        reader, writer = await asyncio.open_connection("127.0.0.1", rs.port)
        writer.write(b"GET /rooms/info HTTP/1.1\r\nHost: x\r\n\r\n")
        reply = (await reader.read()).decode()
        assert reply.startswith("HTTP/1.1 200")
        info = json.loads(reply.split("\r\n\r\n", 1)[1])
        assert info == {"rooms": True, "port": rs.port, "capacity": CAPACITY, "open_to_network": False, "addresses": []}
        server.close(); await server.wait_closed()
    run(go())


def test_a_flood_is_dropped_with_one_warning(monkeypatch):
    monkeypatch.setattr("app.rooms.RATE", 0.0)  # nothing is earned back while a busy computer is slow to send
    async def go():
        rs, server = await serve()
        a = await Browser.open(rs.port)
        for _ in range(200):
            a.send({"type": "ping"})
        got = [await a.recv() for _ in range(121)]
        assert sum(g == {"type": "pong"} for g in got) == 120
        assert {"type": "error", "code": "too_fast", "message": "Too many messages; some were dropped."} in got
        await a.close()
        server.close(); await server.wait_closed()
    run(go())


def test_a_silent_browser_is_dropped():
    async def go():
        rs, server = await serve(idle=0.3)
        a = await Browser.open(rs.port)
        b = await Browser.open(rs.port)
        a.send({"type": "create"})
        room = (await a.recv())["room"]
        b.send({"type": "join", "room": room}); await b.recv(); await a.recv()
        seen = []
        for _ in range(8):  # a keeps talking, b says nothing
            await asyncio.sleep(0.1)
            a.send({"type": "ping"})
            seen.append((await a.recv())["type"])
            if "peer-left" in seen:
                break
        assert "peer-left" in seen
        await a.close(); await b.close()
        server.close(); await server.wait_closed()
    run(go())


def test_a_group_of_four_over_real_sockets():
    """Four browsers in one room: each learns who is there, a broadcast reaches the three others, a message for some reaches only
    them (the WebRTC handshakes go to one person each), someone leaving is told to all, and the room fills at its capacity."""
    async def go():
        rs, server = await serve(hub=Hub(capacity=4))
        people = [await Browser.open(rs.port) for _ in range(4)]
        a = people[0]
        a.send({"type": "create"})
        first = await a.recv()
        ids = [first["you"]]
        for i, p in enumerate(people[1:], 1):
            p.send({"type": "join", "room": first["room"]})
            j = await p.recv()
            assert j["peers"] == ids
            for q in people[:i]:
                assert await q.recv() == {"type": "peer-joined", "id": j["you"], "here": True}  # all on this computer
            ids.append(j["you"])
        a.send({"type": "relay", "data": {"k": "e", "type": "chat", "text": "hi all"}})
        for p in people[1:]:
            assert await p.recv() == {"type": "relay", "from": ids[0], "data": {"k": "e", "type": "chat", "text": "hi all"}}
        people[2].send({"type": "relay", "to": [ids[0], ids[3]], "data": {"rtc": {"sdp": {"type": "answer"}}}})
        assert (await people[0].recv())["from"] == ids[2]
        assert (await people[3].recv())["from"] == ids[2]
        with_nothing = asyncio.ensure_future(people[1].recv(timeout=0.3))
        try:
            await with_nothing
            assert False, "the one not named got the message"
        except asyncio.TimeoutError:
            pass
        late = await Browser.open(rs.port)
        late.send({"type": "join", "room": first["room"]})
        assert (await late.recv())["code"] == "room_full"
        await people[1].close()
        for p in (people[0], people[2], people[3]):
            assert await p.recv() == {"type": "peer-left", "id": ids[1]}
        late.send({"type": "join", "room": first["room"]})
        assert (await late.recv())["peers"] == [ids[0], ids[2], ids[3]]
        for p in (people[0], people[2], people[3], late):
            await p.close()
        server.close(); await server.wait_closed()
    run(go())


def test_six_browsers_send_frames_through_the_server_at_once():
    """The fallback with a full room of six: everyone sends 10 frames a second to the five others for a second. Nothing is refused
    as a flood and every frame arrives (each browser sends one message per frame, whatever the size of the room)."""
    async def go():
        rs, server = await serve()
        people = [await Browser.open(rs.port) for _ in range(6)]
        people[0].send({"type": "create"})
        room = (await people[0].recv())["room"]
        for i, p in enumerate(people[1:], 1):
            p.send({"type": "join", "room": room})
            await p.recv()
            for q in people[:i]:
                await q.recv()
        for t in range(10):
            for p in people:
                p.send({"type": "relay", "data": {"k": "f", "t": t}})
            await asyncio.sleep(0.1)
        for p in people:
            got = [await p.recv() for _ in range(50)]
            assert all(g["type"] == "relay" for g in got)
            assert len({g["from"] for g in got}) == 5
        for p in people:
            await p.close()
        server.close(); await server.wait_closed()
    run(go())
