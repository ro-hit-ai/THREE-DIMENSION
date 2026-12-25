# Chapter 6: Live rooms and multiplayer

**Commits:** `148290b` (23 December), groups `99509b8`, echo and noise `37af5a9`, `0ba2a40`, `3bae08a`
**The one idea to take away:** do not send what the avatar *looks like*. Send what it *does*, and let every computer draw it.

## 1. What was asked for

**Recorded** (`docs/ROOMS.md`). Two people on two computers see and hear each other's avatars, live. Less than an hour later: a group. No paid service, no server on the internet.

## 2. How the requirement was analysed

**Recorded.** Split by what each kind of message needs:

| Kind | Example | Late is … | Lost is … |
| --- | --- | --- | --- |
| State | mouth 40% open | useless | harmless, the next one comes in 50 ms |
| Event | "wave", a chat line | acceptable | not acceptable |
| Voice | sound | bad | a small crackle |

One kind of connection cannot be right for all three. That table explains the whole design.

## 3. How it was broken into parts

| Part | File |
| --- | --- |
| Room server: codes, who is in, passing on | `backend/app/rooms.py` |
| Line to the server | `frontend/src/rooms/signal.js` |
| Direct line to one person | `peer.js` |
| Who is here, everything per person | `meet.js` |
| Timing | `timeline.js` |
| What may arrive | `protocol.js` |
| Our avatar → messages | `tap.js` |
| Messages → their avatars | `remote.js` |

## 4. What code was studied first

**Recorded.** The installed `uvicorn` was checked and had no WebSocket support. The avatar's interface was read, and `tap.js` *wraps* it: each call still goes to the avatar and is also sent.
No line in the avatar had to change.

## 5. Why this technology, and 6. what else

**Recorded.**

| Choice | Alternative | Why not |
| --- | --- | --- |
| WebRTC, browser to browser | everything through our server | voice would load the owner's laptop; direct is quicker |
| Full mesh, up to six | a forwarding server (SFU) or a mixing one (MCU) | needs a hosted, paid service |
| Full mesh | one browser forwards for all | that person's upload and computer become the bottleneck |
| WebSocket written on Python's standard library | the `websockets` package | a new package needs the owner's permission; the whole room server is 486 lines today |

## 7. How it was built: the mechanisms

### How two browsers find each other

Two browsers at home do not know each other's address. They need one place both can reach, once: the room server.

1. Asha starts a room and gets a code such as `K7P 2QX`. (No I, L, O, 0 or 1: a code read aloud is not misheard.)
2. Ravi joins with it. The server tells Asha.
3. Asha's browser makes an *offer*: what it can do and where it might be reached. The server passes it on. Ravi's browser *answers*.
4. Both try the addresses. When one works, they talk directly, and the server is no longer in between.

Whoever was there first makes the offer. If both did, the offers would cross ("glare"). A rule both sides can work out alone is better than a repair.

### Two channels, two characters

`state` is unordered and never repeated: 20 times a second. `events` is reliable and in order. If one `state` message is lost and were repeated, the old mouth position would arrive late and block newer ones.

### Playing it at the right moment

Asha's computer says 12:00:05, Ravi's 12:00:00. Each message carries the *sender's* time. How does Ravi know the difference? He cannot measure the way of a message in one direction. But
the quickest message in a while had almost no waiting in it. So the *smallest* (arrival − stamp) counts as the difference of the clocks.

**Measured** with the app's own `createClockSync`: real difference 5 s, network delay varying between 40 and 120 ms. It found 5.040 s: the difference plus the quickest way. The average would have given 5.082 s and would shift
with every slow message.

Then everything is played a little later still: as long as the voice waits in the browser's own sound buffer. So lips and voice come out together. Between two messages the mouth is eased. **Measured:** 0 at 0 ms and 1 at 50 ms gives 0.40 at
20 ms.

### When it does not work

If there is no direct line, moves go through the server at 10 a second. The voice cannot; then the *text* of a sentence is sent and spoken by the other side's own voice.

## 8. Which files, and why

`protocol.js` deserves a visit. Whatever arrives is checked field by field, as if a stranger had typed it: one has. The server has its own limits: 64 KB a message, 40 messages a second with room for 120 at once, no pages
from other web sites.

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| The other avatar moves its lips, and there is no sound | [B-014](../debugging.md#b-014) |
| Trying it alone gives an echo | [B-015](../debugging.md#b-015) |
| The noise filter eats words | [B-016](../debugging.md#b-016) |

## 12. How it was tested

In four layers: rules as pure functions; the server over real sockets with six pretend browsers at once; four pretend pages that connect to each other; and real Chrome pages on GitHub. The last one failed in 11
of 15 runs. Often the *check* was too slow for the free machine, which had to draw three 3D pages in software, and not the feature (`a94d806`, `302dc1c`, `ea4fb5a`). In a group test at last 42 of 42 checks passed (pull request 31).

**Not tested at the time:** two real computers. The document says so.

## 13. From the first version to today

Two people → six on an arc, each voice from its side → hangouts for friends → the World and its rides, groups and games. All of these use the same line. What began as "two avatars talk" became the floor the
social app stands on.

## 14. What to learn from it

1. **Sort messages by what losing one would mean.**
2. **Send causes, not results.** "Wave" is one word; the video of a wave is a megabyte.
3. **Agree on rules instead of repairing collisions.**
4. **Treat every message as written by a stranger.**
5. **Say where it ends.** Across the internet this needs more: a way through routers (STUN), sometimes a relay (TURN). `docs/ROOMS.md` says so instead of hoping.

## Try it yourself

1. Open two windows, start a room, and look at `chrome://webrtc-internals`. Find the two data channels.
2. In `timeline.js`, use the average instead of the smallest offset, and imitate a slow network in the browser's tools.
3. Six people, full mesh: how many lines? How many with eight? (15 and 28.) Now you see why there is a limit.

## Sources

`148290b`, `eb26be0`, `a94d806`, `302dc1c`, `ea4fb5a`, `99509b8`, `37af5a9`, `0ba2a40`, `3bae08a`, `f0fcd97`; `docs/ROOMS.md`; pull requests 30 and 31; the runs of "Live rooms in two browsers".
