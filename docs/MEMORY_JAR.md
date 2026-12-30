# The Memory Jar

Wonders, then **The Memory Jar**. A glass jar on a table by the window at night. Every photo you put in becomes a small 3D copy of that moment, and you can walk inside any of them.

## Putting a moment in
- **Magic Mirror**: take a photo with the round button, then press **Keep in the jar**. **Open the jar** takes you there.
- **My avatar, now** (in the jar): your avatar waves, and that moment is kept, with the whole of the lifted arm. No camera needed.

Taking a photo alone does not put it in the jar: a photo is only kept if you say so. The jar holds 24.

## Looking at them
- **‹ ›**, the arrow keys or a tap choose a moment.
- **Shake the phone**, or press **Step inside**, and you stand before it as large as life. Walk with the arrows, or drag to look from the side. Shake again, or press **Back to the jar**.
- An iPhone must be asked first: **Let me shake the phone**. Shaking needs the page to be opened over https; the button always works.
- **Let it go** takes one out for good, after asking once.

## What is kept, and where
In this browser, on this device, in a store of its own (`memory-jar`, IndexedDB): a cut-out of the photo (at most 768 x 1024), which points of it are you, how deep each is, and the time. Nothing is sent. Another browser or phone has its own jar; clearing the browser's data empties it. A private window keeps nothing, and the page says so.

## How a photo gets its depth
The mirror's face tracker already measures 478 points of the face, with depth. From these, `shape.js` works out where the head and shoulders must be, looks at the colours there and in the room, and decides for each of 96 x 128 points whether it is you. The face is as deep as measured; hair and body are rounded. The room behind you is the same photo with your place filled from round about. No other model, and no download.

So it is a relief, not a whole body: from the side it is good, from behind there is nothing, and one cannot walk there. Hands before the face, a second person, or clothes the colour of the wall may come out wrong.

## Files (`frontend/src/wonders/jar/`)
| File | What |
|---|---|
| `shape.js` | the person and their depth from a photo; the room without them. Numbers only |
| `fromMirror.js` | from the mirror's photo to the jar |
| `snap.js` | the same for the avatar, with its real depth |
| `keep.js` | the store, the limit, the dates |
| `shake.js` | what is a shake |
| `moment.js` | one moment in 3D, small and large |
| `place.js` | the room with the jar |
| `index.js`, `jar.css` | the page |

Dark hair, a dark jacket and high or wide shoulders: only what no shoulders can reach counts as the room (`widest` in `shapeOf`), and dark colours are told apart more finely than light ones. Measured on 225 pictures of our own avatars (five looks, five views, nine walls) with the real tracker: hair, clothes and room wrong together fell from 17 % to 6 %. Still hard: a dark jacket in a dark room, arms on the hips (the gap is filled), and a wall as busy as the clothes.

A turned head: the hair, a ponytail and the shoulders are looked for behind the face (`skullOf`). Who is in a picture is worked out when it is kept, so a moment from before 30 December that is torn stays so: take it again.

## Not checked
A real face before a real camera (tried with drawn moving faces and the real tracker), shaking a real phone, an iPhone, and how smoothly a full jar runs on a phone.
