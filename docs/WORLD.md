# The avatar world

A garden square where people walk about as their avatars. Two who come near each other can agree to go somewhere together.

## Using it

1. Press **World** in the menu. You stand on the square. Walk with the arrow keys or W A S D, or click or touch the ground. Drag to look round.
2. Come near someone. Both are asked: **Would you like to go somewhere together?** Walking on, or **Not now**, ends it; the same two are not asked again for a minute.
3. If both say yes, each picks the beach, the mountains or a candlelit table. Neither sees the other's pick before both have picked.
4. Different picks: each is told the other's, and can go there instead or keep their own. If both keep theirs, both pick again.
5. You arrive together: talk, or type and your avatar says it.
   There are also stickers, voice messages (up to 30 seconds, played when one presses them), and **Selfie**: a picture of you both, taken only when both
   say yes. Each keeps it or throws it away on their own page. **Block** ends it and hides you from each other; **Back** goes to the square.

The signs at the bottom (wave, smile, heart, laugh, dance) are seen by everyone on the square.

**Keeping people away.** *Don't approach me*: you are never asked. *Mute*: their signs no longer reach you. *Block*: neither of you sees the other, also next time; they
are not told. Your photo face is never shown to someone met here, and the Record button is hidden.

## How it works

- `backend/app/lobby.py` has the rules; it runs in the room server (docs/ROOMS.md), one square per server, six people at once. Everything that protects people is decided there: who sees
  whom, who may be asked, how far one can move at a time, and that a pick is secret. Nothing is stored.
- When two agree, the server makes a room for exactly two, and both pages join it as they would any live room.
- `frontend/src/world/lobby.js` keeps what the server says and walks; `index.js` shows it. Our avatar stays in the middle of the stage and the square moves under it.
- `frontend/src/world/together.js` has the stickers, voice messages and the selfie. They go over the line for two that dates use; nothing is stored anywhere.
- `frontend/src/avatar/walk.js` is the walk: the pose follows from the distance gone, so the feet do not slide.
- Blocks are kept in the browser that blocked, as a tag of the other browser. Someone who clears their browser's data, or uses another browser, comes back as someone new.

## Checked, and not

Checked: the rules (`backend/tests/test_lobby.py`), our side (`frontend/test/world.test.js`), the walk (`frontend/test/walk.test.js`), and two real Chrome windows on one computer that
met, picked different places, agreed and went, one of them of phone size.

Measured on a laptop with integrated graphics (window 1366 x 768), six people walking: 60 pictures a second in both looks, 15 ms for one picture; alone on the square 10 ms.
Before far avatars were drawn more simply (docs/CARTOON_LOOK.md), the stylized look came to 26 with six.

Not checked: two real computers, a real phone, more than two real people at once.

Not there yet: blocks from Dating do not count here, there is no Report, and the time away is a plain room, without the question cards of a date (docs/DATING_DATE.md).
