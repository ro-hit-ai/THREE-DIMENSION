# The Heartbeat Door

Wonders, then **The Heartbeat Door**. An old house at night. Its three doors have no lock: they listen, and open only to a calm heart. Between them are two passages, and something in the dark that walks as your heart beats.

## How it goes
1. **At a door**: breathe with the ring, four seconds in and six out. While you are calm the lights round it fill; when they are full, it opens.
2. **In a passage**: hold **Hold to walk**. A quick heart draws the dark nearer, a calm one sends it back. Stand still when your heart runs.
3. If the dark reaches you, it is only cold: a lamp comes on and you go on from there. One cannot lose, and there is no sudden fright.
4. Behind the last door is a room full of lights. Yours beats there as your heart does.

Two to three minutes. Who waits long at a door is forgiven more and more, so nobody is stuck.

## Two hearts to play with
- **Made up** (from the start, no camera): hold the button while the ring grows, let go while it shrinks. Walking and the dark make this heart quicker, breathing with the ring calms it. The label says *made-up pulse*. Space, Enter or the up arrow work too.
- **Use my real heartbeat**: a fingertip over the camera, without pressing. On a phone it is the back camera, with its lamp on where the browser allows it. After about seven seconds your pulse is there. If the finger slips off in a passage, everything waits.

Calm means calm *for you*: the doors go by your own quietest pulse of the last minute and a half, not by a fixed number. A heart that is always quick opens them as well.

## Privacy, and what this is not
- The picture is made 24 x 18 points small, two numbers are taken from it (how red, how green), and it is forgotten. The last nine seconds of those numbers are held in memory while the finger is there. Nothing is stored, logged or sent; a test checks that no file here can.
- The camera stops with **Stop the camera**, on leaving, and when you go to another tab.
- **It is play, not a medical measurement.** The page says so, and says to take the finger off if the lamp gets warm.
- Lights change softly and never more than about two or three times a second. With "reduced motion" they do not flicker.

## Files (`frontend/src/wonders/heart/`)
| File | What |
|---|---|
| `pulse.js` | what is a fingertip, and the pulse from it. It must be like itself after one, two and three beats, and three of five answers must agree, or it says nothing |
| `night.js` | the breathing ring, the two hearts, the doors and the dark |
| `camera.js` | opens and closes the camera and its lamp |
| `place.js` | the house and the room of lights |
| `index.js`, `heart.css` | the page |

`src/story/sound.js` got two sounds: `beat` and `hinge`.

## How well it reads
With made-up signals of the strength a lit finger gives: right within 5 beats 9 times out of 10 or better, from 50 to 150 beats, at 15 and 30 pictures a second. With noise only, it names a pulse less than 8 times in 100. Through the whole page with a film of a red picture that beats 72 times a minute: 70 to 72.

## Not checked
A real finger on a real phone. How strong the signal is differs with the phone, the lamp, cold hands and skin, and that could not be tried here. Nor could the lamp, an iPhone, or how smoothly it runs on a phone.
