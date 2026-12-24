# Live rooms: avatars meeting over the network

Two people, or a group of up to six, each running Avatar Studio on their own computer, meet in a room. Each sees everyone else's avatar on
their stage with their own, live: gestures, the lips and the voice when they use the Speak button or a microphone, moods and mirror mode once those are on the page, the
photo face if the other person allows it, and a chat.

## Using it

1. Both start Avatar Studio as usual (backend and frontend, see the README). The backend now also runs a small **room server** on port 8001.
2. One of you presses **🌐 Live room**, then **Start a room**. A code like `K7P 2QX` appears. **Your name** (optional) is what the others
   see over your avatar and in the chat; without one you are "Guest" and a number, the same number on every page.
3. Each of the others presses **🌐 Live room**, types the room server's address under **Connection settings > Room server** (see below), then the code, and **Join**.
4. The avatars now stand together: two side by side, a group on a shallow arc with yours on the left (see "A group" below). Talk with the Speak box (its sound and lip sync go to the other side), or press
   **🎤 Talk with my microphone**. Type in the chat line at any time.
5. **Leave the room**, or close the page. The room stays open as long as one person is in it, and someone new can take a free place.

**Show my photo face to the other person** is off at first. While it is off, the other side gets the avatar without the photo (body, colours,
clothes and hair). When it is on, the face picture and its measurements are sent to their browser while you are in the room. Nothing is
stored there or on the room server.

## A group (three to six people)

- **Where everyone stands** (`group.js` `placeAll`): on a shallow arc that opens toward the camera, 0.8 m apart, each body turned a little
  toward the middle so faces still show. Yours is always first on the left; the others follow in the order they came into the room. The
  camera steps back as the group grows. With three or more, a small name tag floats over each of their avatars.
- **Who is talking** (`createFocus`): someone counts as talking while their avatar's lips move (the Speak button, or their microphone), and
  for 0.6 s after, so the gaps between words do not count as silence. When two talk at once, the one who started last is "the speaker".
  After everyone falls quiet the last speaker stays in focus for 2.5 s.
- **Turning to the speaker** (`looksFor`): everyone else turns their head toward the speaker, yours included, and the speaker looks at
  whoever spoke before them. Two people simply look at each other, as before. This uses the avatar's `setLookAt` (from the conversation
  work); an avatar without it keeps facing the middle, and everything else works.
- **Voices from the avatars** (`voice.js`): each person's voice is its own line, played through a stereo panner set by where their avatar
  stands in your picture (left, middle, right; never fully in one ear). Headphones make it clearest. **Play each voice from the side its
  avatar stands on** in the panel turns this off (every voice in the middle, as with two). Until the browser lets the page play sound (the
  first click on Start or Join does), voices play in the middle.
  While your microphone is on, voices also play in the middle (see "Microphone and echo").
- **The chat** shows who wrote each line.

## Microphone and echo

- **Two windows on one computer** (to try it alone) do not play each other's voices, because you would hear yourself a moment late, and the
  microphone would hear it again. Windows of one browser find each other (`near.js`, a BroadcastChannel), and only one of them can have the
  microphone on. A private window or another browser is found by the room server: a browser that came from this computer itself (the
  loopback address, asked for by a local name) is marked `here` for the others that did too.
- **Another device in the same room as you** (a phone on the table) still hears you and sends your voice back. Use headphones and keep the
  microphone on in one device only.
- **Background sounds** (`frontend/src/sound/microphone.js`, `public/audio/voice-gate.js`): after the browser's own noise and echo filters, the
  microphone goes through ours, on the browser's sound thread. It is 60 ms late, so beginnings of words are kept, and takes about 4 % of one
  processor core.
  - *Cleaning*: a steady background (a fan, traffic) is turned down by up to 19 dB in each pitch, also while you speak (log-spectral rule
    of Ephraim and Malah, with the background followed as the quietest of the last one to two seconds).
  - *Gate*: it opens for a sound over the background that lasts longer than a click, and stays open only while it hears a pitch, as voices
    have (passing cars have none: the first may get through for a second, then it is wary for a minute and few do). Once your own voice was heard, a voice more than 20 dB
    quieter stays out (a soft television across the room; not less, because Chrome makes the first words much louder than the later ones, which were cut); if you move away, that limit comes down 1 dB in 4 seconds. Shut, 2 % of the sound is left.
  - *Measured* in Chrome with a made voice, a fan and traffic, over the browser's filter and the earlier gate: not speaking -55 to -100 dB, with
    typing -51 to -88 dB, between words -50 to -53 dB, the words as loud as before.
  - *Words lost* to the gate, in Chrome with a made voice: 0 to 2 % of the loud moments, mostly the first instant of a word.
  - *Not solved*: someone close by or a television, above all while you speak (a television 12 to 18 dB quieter than you gets through); before your first words any voice opens it; whispering is
    cut after a moment. A headset helps. A browser without AudioWorklet sends the microphone as it is.
- **The wrong microphone**: once the microphone was allowed, the panel lists the microphones to choose from. A continuous stutter that starts with
  the microphone, even alone, can mean the computer's usual "microphone" is its own sound output (seen with Bluetooth earbuds on Linux):
  choose the real one, here or in the sound settings.
- **Two computers in one room**: use headphones. The browser can only cancel the sound of its own computer.
- **Lips** (`timeline.js` `createMicListener`): the quiet moments of the last 3 seconds are taken as the room's noise, and only sound 10 dB over it (more while
  someone else's voice is playing) counts as talking, held 0.35 s so short gaps do not flicker.

### Why every browser talks to every other one (full mesh), and why six

There are three ways to connect a group with WebRTC: every browser to every other one (a full mesh), every browser to one server that mixes or
forwards the sound (an MCU or SFU), or one browser forwarding for the others. A forwarding server is a service of its own that would have to
be hosted and paid for, which the project does not do, and one browser forwarding for all would make that person's upload and computer the
bottleneck. For a handful of people a mesh needs nothing but the room server already there:

- Each browser sends its voice once to each other person. A voice line is about 30 to 50 kbit/s, so with six people that is five lines, a
  quarter of a megabit up: fine on home Wi-Fi.
- The moves are tiny (a frame of a few numbers, 20 times a second, per person).
- The real cost is drawing: six bodies on one stage, and five voices to decode. Six is where an ordinary laptop with integrated graphics
  should still keep up. Over six the mesh's own cost grows with the square of the group (with eight, 28 lines in all), so the room server
  stops at six by default. `ROOMS_CAPACITY` in `.env` (2 to 8) changes it.

Whoever was in the room first makes the offer to each newcomer, so two browsers never both offer. Each handshake message goes through the
room server to that one person only (`relay` with `to`). When the direct line to someone is not up, what you send to them goes through the room
server in one message for everyone who lacks a line, 10 frames a second, so the room server's limit of 40 messages a second per browser holds
however big the room is. A browser without WebRTC says so, and the others stop waiting for it.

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

- **Room server** (`backend/app/rooms.py`): a WebSocket server on the Python standard library. It hands out room codes, lets up to six
  people into a room (`ROOMS_CAPACITY`), and passes messages between them, to everyone or to the ones named. It keeps nothing. uvicorn as installed for this project has no WebSocket support
  (that needs an extra package, `websockets` or `wsproto`), which is why it is not a FastAPI route and has a port of its own. It refuses pages
  from other web sites (the `Origin` check), messages over 64 KB, binary messages and floods (40 a second on average).
- **Direct line** (`frontend/src/rooms/peer.js`): WebRTC between each two browsers, set up through the room server. The one who was in the
  room first makes the offer. Two data channels: `state` (unordered, never resent: the avatar's mouth, talking and mirror mode's face, 20
  times a second) and `events` (reliable: gestures, moods, the face of one sentence, chat, the look of the avatar, the photo face in parts of 12,000 characters), and
  one audio line both ways. The audio line carries the Speak button's sound while it plays (taken from its audio element with
  `captureStream`) or the microphone; switching does not need a new handshake.
- **Without the direct line** (no WebRTC, or it fails twice): everything except the voice goes through the room server, 10 frames a second.
  The other person's Speak text is then said on your side by your own speech voices, with your lip sync.
- **Timing** (`timeline.js`): every frame carries the sender's clock. The quickest arrival seen lately gives the offset between the two
  clocks, and the other avatar is played that much later plus the time their voice waits in your browser's jitter buffer (read from
  WebRTC's statistics), less the lead their own lips had over the sound. So the lips open when the sound comes out of your speakers.
- **Their avatars** (`remote.js`): one per person, built from what they send, checked the way the app checks its own (`normalizeSpec`,
  `normalizeLook`), each a body of its own (one loaded model cannot be shown twice). Each has its own clock and buffer (`timeline.js`), so
  each person's lips are timed to their own voice.
- **Yours** (`tap.js`): the avatar's interface is wrapped, not changed: `play`, `setMouth`, `setSpeaking`, and `setMood` and `setMirror`
  when the avatar has them. Every call still goes to the avatar.

### Moods, mirror mode and looking at each other

Moods (`avatar.setMood`), mirror mode (`avatar.setMirror`) and the two-avatar conversation (`avatar.setLookAt`) were separate pull requests
when this was written; all three are in `main` now. This code uses them when the avatar has them and does nothing for them when it does not:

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
- The room server with two, four and six simulated browsers over real sockets (`backend/tests/test_rooms.py`: joining, a full room, leaving,
  messages both ways, to everyone or to some, messages in parts, ping, bad frames, other web sites, floods, silent browsers, six browsers
  sending frames through the server at once without being cut off).
- Groups of simulated pages (`frontend/test/rooms.test.js`): four pages each connected directly to the three others, one offer per pair from
  the one who was there first, handshake messages to one person each; a gesture, lips and chat reaching everyone once; the speaker found and
  handed to the stage; each voice placed where its avatar stands; one page without WebRTC reached through the room server while the others
  connect directly; six filling a room, a seventh turned away, one leaving and a newcomer taking the place. The places on the arc, who is
  talking, where each looks and the names, on their own.
- Three real headless Chrome pages in one room (`tools/render-rooms.mjs`): direct lines to both others, names, chat, a gesture, one person's
  speech heard by both on its own line with the lips moving, the listeners' heads turning to the one talking, a microphone heard from the
  side its avatar stands on, and one leaving (light
  stand-in bodies, because three pages drawing in software are slow). These tests need only the standard
  library and pytest: `python -m pytest --noconftest tests/test_rooms.py`.
- Two simulated pages meeting (`frontend/test/rooms.test.js`, part of `npm test`): gestures, mouth and talking played as late as the voice,
  the photo face only when allowed, chat, moods and mirror mode, the fallback through the room server, someone leaving, a third person.
- Two real headless Chrome pages on one computer (`tools/render-rooms.mjs`, workflow `render-rooms.yml`): direct connection, each seeing the
  other's avatar and photo face, chat, a gesture, the Speak button's sound over the voice line with the lips moving, Chrome's stand-in
  microphone, leaving, and a pair without WebRTC going through the room server; and that no request went anywhere but this computer.

Not checked:
- **A group on real computers**: whether six bodies and five voices keep a laptop with integrated graphics smooth (the limit of six is a
  reasoned guess, not measured), and five voice lines on real Wi-Fi.
- Whether Chrome's echo cancelling works as well for voices played through the stereo panner (Web Audio) as for plain audio elements, with
  loudspeakers and a microphone. The panner is therefore not used while the microphone is on. If there is still echo, use headphones.
- **Two real computers**, Windows' firewall prompt, Wi-Fi with "client isolation" (some guest networks block computers from reaching each
  other: then the room server is not reachable at all).
- **Across the internet**, STUN, any NAT or firewall in between. A TURN server was not set up.
- How the voice sounds and how well the lips match on real speakers, echo with loudspeakers and a microphone (the browser's echo cancelling
  is on), Bluetooth headphones.
- Moods, mirror mode and looking at each other together with their pull requests (only their hooks, with stand-ins in the tests).
- The fallback speech (their text said with your voices) in a real browser: only in the tests, because the test machine has no speech voices.
- Browsers other than Chrome. Firefox and Safari have WebRTC; `captureStream` on the audio element (for the Speak button's sound) is
  `mozCaptureStream` in Firefox and missing in Safari, where the other side then hears nothing from the Speak button (the microphone works).
