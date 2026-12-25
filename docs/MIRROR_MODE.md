# Mirror mode

Press **📷 Mirror me** (under the gesture buttons) and the avatar copies your face through the webcam, live: head turns, nods and tilts,
blinks and winks, where the eyes look, smiles (each side on its own), the mouth opening, and a kiss. It works on the **Male** body and on
**Character > Female**, with or without a photo face. The view moves to the face; **Stop mirror** turns the camera off and gives the avatar
its own blinking and movement back.

- **Like a mirror** (on by default): you turn to your left, the avatar turns to its right, which is the same side of the screen, as in a mirror.
  Untick it to have the avatar do exactly what you do (your left eye, its left eye).
- **Re-centre**: the first part of a second after starting is taken as "straight ahead" (a webcam sits above or below the screen, so a face
  looking at the screen is seen from a little above or below). Press it after moving the camera or yourself.
- When no face is seen (you look away, or the light is poor), the avatar eases back to its own life and picks up again when the face is back.
- Gestures still play while mirroring. Speech still works too, but the mouth then follows yours.

## In a hangout

**🙂 My face** on a walk, a car ride, a hangout for two and in a group turns this on while one is away with others (`src/mirror/liveFace.js`). It is off until pressed, each time; the first
time it says what it does before the camera starts. While the camera is on, a sign with a red edge says so on top of everything, with one's own small picture and **Turn off**. It keeps off the faces: in a group on a phone it stands on top of the panel, beside a panel at the side below them, and on a walk or in the car at the top. It ends
by itself when one goes back, when the other person leaves, and when the camera is unplugged. The others see **🙂 live face** by the name.

What goes to the others are the numbers in `cleanMirror` (`src/rooms/protocol.js`): the head's turn, the eyes, and how far the lids, brows, smile and mouth are moved. Never a picture. They wait
for the voice like the lips do, and are eased between two frames (`src/rooms/timeline.js`). The face of someone muted is not shown moving.

The face is read in a worker (`src/mirror/tracker.worker.js`), at most 20 times a second from a small picture: one reading takes about 45 ms on this laptop, and on the page it held up the
drawing for that long. A browser that cannot do it in a worker reads on the page.

## Privacy

The camera picture stays in the browser. It is shown in the small preview, read by the face tracker frame by frame, and not stored or sent.
Every file the tracker needs is served by this app (nothing is fetched from the internet), and the check below fails if the page loads
anything from elsewhere. The browser asks for the camera the first time; that permission can be taken back in the address bar.

## How it works

- **Face tracker:** MediaPipe Face Landmarker (Google, Apache-2.0) in the browser, `src/mirror/tracker.js`. It reads 52 blendshape scores
  (ARKit names: `eyeBlinkLeft`, `jawOpen`, `mouthSmileRight`, ...) and the face's 4x4 transform. Program: npm package
  `@mediapipe/tasks-vision` **0.10.35, pinned on purpose**: from 1.0.0 on, the package sends usage figures (which task, the operating system,
  timings; no pictures) to a Google server every minute, which this project does not allow. Model: `frontend/public/models/face-tracker/face_landmarker.task`
  (3.76 MB, in the repository, see its README for source and checksum). It tries the graphics chip first and falls back to the CPU.
- **Mapping:** `src/avatar/mirror.js` (pure, tested in `test/mirror.test.js`). Head angles from the transform, in the joints' convention, shared
  35 / 65 between neck and head and held within what the model's neck does well (0.75 rad turn, 0.5 nod, 0.45 tilt). Lids follow a ramp
  between the person's own open and shut scores (the tracker rarely says 1 for a shut eye), smiles and the jaw lose the person's resting
  value, and a One Euro filter takes the jitter out without lag. The same numbers become the app's mouth signal (`open`, `widthFactor`) for
  faces whose mouth is drawn on the photo.
- **On the avatar:** `avatar.setMirror(state)` in `src/avatar/index.js`: the head turn replaces the head's own small movements, and the lids,
  eyes and mouth replace the blinker, the gaze and the lip sync (the rig is handed `expression.mirror`). `applyMirror` in `faceMorphs.js`, one
  line in each rig, takes each eye and each side of the mouth from it. With a photo face, a smile from the webcam moves the lips (the picture
  moves with them); the photo's own drawn eyes close together, with whichever lid closes most.

## Checks

- `npm test` (`test/mirror.test.js`): directions and sides, centring, smoothing, limits, losing and finding the face, morph weights, and that
  `setMirror` turns the head and gives it back.
- `.github/workflows/render-mirror.yml` runs `frontend/tools/render-mirror.mjs` in headless Chrome: a rendered face (the Male body's own face,
  no real person) takes known poses, the real tracker reads its picture, and a Male and a Character > Female avatar copy it. It checks each
  turn, nod, tilt, blink, wink, smile and the mouth, the mirrored sides, then runs the app itself with Chrome's fake camera playing those
  pictures, presses **Mirror me** and **Stop mirror**, and fails if anything is loaded from outside. Pictures and numbers go on the branch
  `render-shots-mirror` (`checks.txt`, `results.json`, `pose-*.png`, `app-*.png`).

## Not checked

- A real webcam and a real face: only rendered faces and Chrome's fake camera were tried. How it feels live (lag, jitter) and the frame
  rate on the owner's laptop (Intel graphics) are not measured.
- Firefox and Safari (the check runs in Chromium only).

## Limits

- Eyebrows are moved by the face's bones (`src/avatar/faceBones.js`): each side up on its own, both down together. With a photo face the picture moves with them.
- Leaning and moving sideways are not copied, only turning.
- A wink on a photo face closes both of the photo's drawn eyes (the photo has one closed-eyes picture); the lids themselves close one at a time.
- One face at a time: the nearest one the tracker finds.

## Setting it up on the laptop

`npm install` in `frontend/` once more adds the tracker (about 35 MB in `node_modules`; set `npm_config_cache` to `D:\avatar_tmp\npm-cache` as
usual). The model comes with the repository. Nothing else to download.
