# Live rooms: avatars meeting over the network

Two people, each running Avatar Studio on their own computer, meet in a room. Each sees the other's avatar on their stage next to their own,
live: gestures, the lips and the voice when they use the Speak button or a microphone, moods and mirror mode once those are on the page, the
photo face if the other person allows it, and a chat.

## Using it

1. Both start Avatar Studio as usual (backend and frontend, see the README). The backend now also runs a small **room server** on port 8001.
2. One of you presses **🌐 Live room**, then **Start a room**. A code like `K7P 2QX` appears.
3. The other one presses **🌐 Live room**, types the room server's address under **Connection settings > Room server** (see below), then the code, and **Join**.
4. Each avatar now stands next to the other. Talk with the Speak box (its sound and lip sync go to the other side), or press
   **🎤 Talk with my microphone**. Type in the chat line at any time.
5. **Leave the room**, or close the page. The room stays open as long as one person is in it.

**Show my photo face to the other person** is off at first. While it is off, the other side gets the avatar without the photo (body, colours,
clothes and hair). When it is on, the face picture and its measurements are sent to their browser while you are in the room. Nothing is
stored there or on the room server.

### Letting the other computer reach the room server

The room server listens only on this computer at first (`ROOMS_HOST=127.0.0.1`). For someone else on the same network (home Wi-Fi, office):

1. On the computer that starts the room, add `ROOMS_HOST=0.0.0.0` to the git-ignored `.env` and restart the backend. Windows asks once whether
   Python may accept connections on private networks: allow it for private networks only.
2. The Live room panel then says which address others use, for example `192.168.1.20:8001`.
3. The other person types that address under **Connection settings > Room server**.

Only the room server is opened to the network, not the API with the photos: each person's photos stay on their own computer, and their own
browser shows their own app from `localhost`.

`ROOMS_PORT` changes the port (0 turns the room server off). The room server can also run on its own: `python -m app.rooms --host 0.0.0.0`.

## How it works

- **Room server** (`backend/app/rooms.py`): a WebSocket server on the Python standard library. It hands out room codes, lets at most two
  people into a room, and passes messages between them. It keeps nothing. uvicorn as installed for this project has no WebSocket support
  (that needs an extra package, `websockets` or `wsproto`), which is why it is not a FastAPI route and has a port of its own. It refuses pages
  from other web sites (the `Origin` check), messages over 64 KB, binary messages and floods (40 a second on average).
- **Direct line** (`frontend/src/rooms/peer.js`): WebRTC between the two browsers, set up through the room server. The one who was in the
  room first makes the offer. Two data channels: `state` (unordered, never resent: the avatar's mouth, talking and mirror mode's face, 20
  times a second) and `events` (reliable: gestures, moods, chat, the look of the avatar, the photo face in parts of 12,000 characters), and
  one audio line both ways. The audio line carries the Speak button's sound while it plays (taken from its audio element with
  `captureStream`) or the microphone; switching does not need a new handshake.
- **Without the direct line** (no WebRTC, or it fails twice): everything except the voice goes through the room server, 10 frames a second.
  The other person's Speak text is then said on your side by your own speech voices, with your lip sync.
- **Timing** (`timeline.js`): every frame carries the sender's clock. The quickest arrival seen lately gives the offset between the two
  clocks, and the other avatar is played that much later plus the time their voice waits in your browser's jitter buffer (read from
  WebRTC's statistics), less the lead their own lips had over the sound. So the lips open when the sound comes out of your speakers.
- **Their avatar** (`remote.js`): built from what they send, checked the way the app checks its own (`normalizeSpec`, `normalizeLook`),
  a body of its own (one loaded model cannot be shown twice). Yours stands on the left, theirs on the right, turned toward each other.
- **Yours** (`tap.js`): the avatar's interface is wrapped, not changed: `play`, `setMouth`, `setSpeaking`, and `setMood` and `setMirror`
  when the avatar has them. Every call still goes to the avatar.

### Moods, mirror mode and looking at each other

The pull requests for moods (`avatar.setMood`), mirror mode (`avatar.setMirror`) and the two-avatar conversation (`avatar.setLookAt`) were not
merged when this was written. This code uses them when the avatar has them and does nothing for them when it does not:

- a mood chosen on one side is set on the other side's copy (`setMood(name, { gesture })`), at the same moment as the voice;
- mirror mode's state (head turn, blinks, gaze, mouth, blendshape scores; numbers only, never the camera picture) goes in the frames and is
  given to the other side's copy with `setMirror`, and taken off again when it stops;
- with `setLookAt`, both avatars turn their heads toward each other.

Nothing else is needed once those are merged. Moods and reactions also arrive as gestures (`play('wave')`, `play('laugh')`).

## Across the internet

Not set up, and not needed at home or in an office. Two things stand in the way:

- **The room server must be reachable.** Over the internet that means forwarding port 8001 on the router of the computer that starts rooms.
  Think twice: anyone who finds the port can try codes. There is no password beyond the code.
- **The direct line needs to find a way through both routers.** On the same network the browsers connect without help. Across the internet
  they need a STUN server, which tells each browser its public address (a field under Connection settings; empty by default, because the
  project uses no outside services). Free public STUN servers exist. Behind strict company firewalls or some mobile networks even STUN is not
  enough, and a **TURN server** would have to pass the voice and the moves on; none is set up here and none is added that costs money.
  Without either, the room still works through the room server, just without the voice line.

## What was checked, and what was not

Checked:
- The room server with two and three simulated browsers over real sockets (`backend/tests/test_rooms.py`: joining, a full room, leaving,
  messages both ways, messages in parts, ping, bad frames, other web sites, floods, silent browsers). These tests need only the standard
  library and pytest: `python -m pytest --noconftest tests/test_rooms.py`.
- Two simulated pages meeting (`frontend/test/rooms.test.js`, part of `npm test`): gestures, mouth and talking played as late as the voice,
  the photo face only when allowed, chat, moods and mirror mode, the fallback through the room server, someone leaving, a third person.
- Two real headless Chrome pages on one computer (`tools/render-rooms.mjs`, workflow `render-rooms.yml`): direct connection, each seeing the
  other's avatar and photo face, chat, a gesture, the Speak button's sound over the voice line with the lips moving, Chrome's stand-in
  microphone, leaving, and a pair without WebRTC going through the room server; and that no request went anywhere but this computer.

Not checked:
- **Two real computers**, Windows' firewall prompt, Wi-Fi with "client isolation" (some guest networks block computers from reaching each
  other: then the room server is not reachable at all).
- **Across the internet**, STUN, any NAT or firewall in between. A TURN server was not set up.
- How the voice sounds and how well the lips match on real speakers, echo with loudspeakers and a microphone (the browser's echo cancelling
  is on), Bluetooth headphones.
- Moods, mirror mode and looking at each other together with their pull requests (only their hooks, with stand-ins in the tests).
- The fallback speech (their text said with your voices) in a real browser: only in the tests, because the test machine has no speech voices.
- Browsers other than Chrome. Firefox and Safari have WebRTC; `captureStream` on the audio element (for the Speak button's sound) is
  `mozCaptureStream` in Firefox and missing in Safari, where the other side then hears nothing from the Speak button (the microphone works).
