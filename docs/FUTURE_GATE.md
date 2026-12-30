# The Future Gate

A gate opens and you step out somewhere in 2090. Someone is waiting: **you, grown older.** The gate goes dark behind you, and you have to mend it to get home.
Opened with *Wonders* in the World. It is loaded only then.

## What happens

1. You land in one of three places, never the same one twice in a row.
2. Your future self tells you where you are. *Skip* goes straight to what is to be done.
3. You mend the gate:

| Place | What it is | How the gate is mended |
|---|---|---|
| Cloud City | a round terrace over the clouds, between towers | flip the mirrors until the beam reaches the crystal. Two rounds, 3 and 5 mirrors, and one that is not needed |
| The Glass Reef | under a glass roof on the sea floor | jellyfish of light sing: touch them in the same order. Three rounds, 3, 4 and 5 notes |
| Red Garden | among glass houses on Mars | water the plants that turn orange before they wilt. Two rounds, 5 and 7 plants |

4. Your future self asks what they should remember for you. Next time they tell you what it was. *Nothing, thank you* forgets it.
5. You walk home through the gate.

Nobody can lose. A wrong note plays the song again, more slowly; whoever waters too late gets more time. Whoever is stuck is shown the next step after 14 seconds, or at once with *Help me*.

## Good to know

- **The older one** has your own body, face, hair style and photo face. Only the hair is silver and the clothes are of 2090: the face is not made older.
- **The promise** is kept in this browser only (`localStorage`, `future-gate`), at most 80 characters. It is not sent anywhere.
- Everything can be played with the keyboard: what is touched in the picture is a button. With reduced motion the picture stands still.
- If the older one cannot be built, everything can still be played.

## Files (`src/wonders/future/`)

| File | What | Needs |
|---|---|---|
| `missions.js` | the rules of the three missions | nothing |
| `tale.js` | the places, what is said, the promise | nothing |
| `older.js` | the older one | avatar |
| `gate.js` | the gate and what hangs in it | three.js |
| `place.js` | the three places | three.js |
| `index.js`, `future.css` | the page | browser |

Tests: `frontend/test/future.test.js`. While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'future' }))`.
