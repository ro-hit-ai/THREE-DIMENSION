# The Gravity Ring

A small world with one strange rule: **down is where you point.** You stand in the middle of a great ring over the clouds. Everything loose falls to where your arm points: sparks, a little flying car, and your own hair. Three rooms; in each, every lamp
wants a spark. At the end the ring lets go, and nothing is heavy any more. Opened with *Wonders* in the World. It is loaded only then.

## Pointing

| With | How |
|---|---|
| The picture | pull it: down is the way of the pull, and stays there when you let go |
| Keys | the arrow keys or W A S D, two together for a slant; it stays when they are let go within 120 ms of each other (`keys.js`) |
| *Arrows* | eight plain buttons with names, for whoever cannot pull. Every room can be solved with them (tested) |
| *Use my hand* | pinch thumb and first finger before the camera and move the hand |

**The camera** is asked for only when *Use my hand* is pressed. Its pictures are read on the device by the hand tracker that the Magic Mirror already has (no new download); nothing is kept or sent. It goes off with *Stop the camera*, at the end, when one leaves
and when the page is hidden. A small picture shows what it sees; its frame is blue when a hand is found and gold when it pinches. Without a camera, or when it is refused, the page says what else one can do. A page that is not on https or this computer has none.

## Files

| File | What | Needs |
|---|---|---|
| `src/wonders/door.js` | the way in, for this and later small worlds: `open-wonder` on the document, with the name | nothing |
| `src/wonders/gravity/fall.js` | the rules: what falls where, walls, holes, lamps, bars, the plate | nothing |
| `src/wonders/gravity/rooms.js` | the three puzzles and their words | nothing |
| `src/wonders/gravity/pinch.js` | from the 21 points of a hand to where down is | nothing |
| `src/wonders/gravity/camera.js` | the camera and the hand tracker in a worker | browser |
| `src/wonders/gravity/place.js` | the ring, the lamps, the car, the night | three.js |
| `src/wonders/gravity/ringHand.js` | the arm that points and the glowing ring | three.js |
| `src/wonders/gravity/hairFall.js` | hair that falls: roots stay, tips follow; works with every hair the avatar can wear | three.js |
| `src/wonders/gravity/index.js`, `gravity.css` | the page | browser |

A new room is an entry in `rooms.js`: degrees round the ring for `sparks`, `lamps`, `car`, `plate`, `fins` (walls, with their length) and `gaps` (holes, with half their width). `test/gravity.test.js` then checks that it can be solved with the eight buttons, and (from the second room on) not with one single pull.
While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'gravity' }))`, then `__gravity.begin(2)` for the third room.
