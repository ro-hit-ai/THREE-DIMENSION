# Moonquill Academy

A school of magic of our own. **Every room has shut its door, and only the right spell opens it.** You write spells in the air with a quill of light, and Professor Wick, a candle, watches.
Opened with *Wonders* in the World. It is loaded only then. Its name, spells, rooms and people are ours and belong to no book or film.

## What one does

Four rooms in one visit, out of six and in another order each time. Look at what is wrong, find the right spell in the spellbook, and draw its sign in one line.

| Room | What is wrong | Spell | Its sign |
|---|---|---|---|
| The Frost Hall | the door is one block of ice | Kindle | triangle |
| The Broken Bridge | the bridge is in pieces | Mend | circle |
| The Wild Library | the books fly about | Hush | wave |
| The Heavy Room | a great stone lies in the way | Lift | spiral |
| The Room Without Light | it is dark | Glimmer | star |
| The Thorn Garden | thorns have taken the door | Bloom | heart |

A wrong spell does something harmless. After two, or after 22 seconds, Professor Wick gives a hint; it never names the spell.

## Three ways to cast

- **Finger or mouse:** draw on the picture. Begin anywhere, either way round.
- **Your hand:** *Use my hand*, then pinch thumb and first finger together, draw, and open them. The camera is asked for only then, and its picture stays on the device (the hand tracker of the Magic Mirror).
- **A button:** choose a spell in the book, then *Cast*. Everything can be played with the keyboard this way. Choosing also shows the sign to trace.

## Good to know

- A line is compared with each sign from every beginning, both ways round, a little turned, narrower and wider (`shapes.js`). It counts only when it is near one and clearly nearer than to any other.
- One wears a cape there. It is taken off at the door: the clothes chosen in *Dress up* are not changed.
- With reduced motion, what floats stands still.

## Files (`src/wonders/spells/`)

| File | What | Needs |
|---|---|---|
| `shapes.js` | the signs, and how a line is read | nothing |
| `rooms.js` | rooms, words, one visit | nothing |
| `quill.js` | the quill in the hand; the hand before the camera | three.js |
| `wick.js` | Professor Wick | three.js |
| `hall.js` | the halls and what is in the way | three.js |
| `index.js`, `spells.css` | the page | browser |

Tests: `frontend/test/spells.test.js`. While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'spells' }))`.
