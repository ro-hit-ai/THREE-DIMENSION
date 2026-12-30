# The Second Shadow

Wonders, then **The Second Shadow**. An attic at night, one lantern, a wall with seven small things on it, and your shadow. It copies you. Then it stops.

## How it goes
Three rounds, each the same shape:
1. **It copies you.** Without a camera you press Wave, Bow or Cheer and your avatar's shadow does it too.
2. **It comes loose.** Two eyes open. First it does what you did a moment ago, the wrong way round; the second time it grows tall; the third time it stands on the ceiling.
3. **It points** at one of the things on the wall. Touch that thing to see what it hides. A wrong one costs nothing.
4. **It runs** and hides, small, somewhere on the wall. Touch it while it stands still (its ring is whole then). In rounds two and three it slips away once.

After the third time it bows with you. If nothing happens for a while, a line of text helps.

## Your own shadow
**Use my own shadow** asks for the camera. Put the device down, step out of the picture for a few seconds while the empty room is learnt, and come back: your real outline is on the wall. You can now also catch the shadow by standing just as it stands. The buttons on the wall work as before.

- The picture is made small (80 x 96), compared with the empty room, and forgotten. Only the outline's last four seconds are held, in memory, while you play. Nothing is stored and nothing is sent. `test/shadow.test.js` checks that no file here can do either.
- There is no person-finding model in this; nothing is downloaded. The price is that the device must stand still. If it is moved, or the light changes much, the page says so and offers **Step out again**.
- No camera, or not allowed: the avatar's shadow plays on.
- The camera stops when you leave, press **Stop the camera**, or go to another tab.

## Files (`frontend/src/wonders/shadow/`)
| File | What |
|---|---|
| `tale.js` | the order of things, the seven things, the hiding places. No DOM, no three.js |
| `outline.js` | the outline from the camera's picture; how alike two outlines are |
| `film.js` | the last seconds of the shadow, from the camera or from the avatar |
| `camera.js` | opens and closes the camera |
| `place.js` | the attic and the shadow on the wall |
| `index.js`, `shadow.css` | the page |

With "reduced motion" the shadow does not sway and the feather hardly rises.

## Not checked
A real person before a real camera (tried with a made-up film of a figure in a room), a real phone, and how it does in poor light or with clothes the colour of the wall.
