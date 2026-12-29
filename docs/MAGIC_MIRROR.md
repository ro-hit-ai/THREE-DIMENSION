# Magic Mirror (try-on with the camera)

Try glasses and earrings on your own face, live. Open **Magic Mirror** from the top bar of the app, or go to `http://localhost:5173/magic-mirror.html`.
Press **Start the camera**. The picture is shown as a mirror, and what you pick sits on your face and moves with it.

Steps 1 to 3 of the plan are built: one pair of glasses (**Aurel**, in gold, silver, matte black, and gold with brown sun lenses) and one pair of
earrings (**Mira**, a stud with a pear-cut stone: emerald, ruby or sapphire), and a necklace (**Lyra**, below). All are our own designs, made in code (`src/tryon/items.js`).

## Using it

- **Glasses / Earrings** at the bottom: choose what to look at; tap a picture to wear it. Glasses and earrings can be worn together.
- **Swipe** across the picture (or the arrow keys) for the next or the one before.
- **Before / after**: a line across the picture; drag it. One side shows you without the pieces.
- **The round button** takes a photo of what you see. **Save** downloads it; **Share** (on phones that can) hands it to another app.
- `?debug` after the address shows frames a second and how long the tracker and the drawing take.

## Privacy

The camera picture stays in this browser. The face tracker (MediaPipe, the same one mirror mode uses) runs here, from files this app serves; no
picture is stored or sent. A photo exists only after the shutter is pressed, and leaves the page only when Save or Share is pressed.

## How it works (`frontend/src/tryon/`)

| File | What it does |
| --- | --- |
| `app.js` | The page: camera, the loop (read a frame, place the pieces, draw), picker, swipe, before/after, photo. |
| `scene.js` | Drawing (three.js): the camera frame as the background, the pieces, what hides them, the lamps. |
| `pose.js` | Maths without three.js: smoothing the face's place (One Euro filters), the light read from the face, the earrings' swing. |
| `items.js` | The shapes of Aurel and Mira, in the canonical face's centimetres. The catalogue. |
| `pieces.js` | The shapes in their materials: metal, lenses, the cut stone. |
| `faceCanon.js` | MediaPipe's canonical face (468 points, 898 triangles), read from `public/models/face-tracker/face_landmarker.task` by `tools/make-face-canon.mjs`. |

- **Placing.** For every frame the tracker gives a 4x4 transform that carries the canonical face onto the face it sees, in a camera with a
  vertical field of view of 63 degrees. The pieces are made in the canonical face's coordinates, so the same transform puts them on the face at its
  size, and a three.js camera with the same field of view draws them where the face is. The check measures how well this lands.
- **No lag.** The tracker gives back the very frame it read, and that frame is what is drawn, so the pieces never trail behind the picture.
- **Steady.** The place, the turn and the size are each smoothed with One Euro filters: still when the head is still, quick when it moves.
  If a frame or two is missed, the pieces stay where they were for a third of a second.
- **Behind the face.** The canonical face, an egg for the rest of the head, the ears and the neck are drawn into depth only, so a temple or an
  earring behind them is hidden. Ears are not tracked: their place is taken from the face's edge. Long hair over the ears is not followed.
- **Light.** Every few frames the cheeks, forehead and chin are sampled: which side is brighter sets the main lamp's side, the overall level the
  strength of the lamps and of the reflections, the face's colour a soft tint. The pieces cast soft shadows on the face.
- **Swing.** Each earring's stone hangs on a short link and swings when the head moves (a damped pendulum, `createSwing`).

## Step 2: realism (`realism.js`)

- **Your room in the shine.** About once a second a heavily blurred copy of the camera picture becomes the environment the metal and the
  stones reflect (the room behind you as the camera sees it; the same, mirrored, in front of you), with the main lamp measured on your face as a
  bright patch and a soft light overhead. Gold in a warm room looks warm; in a dim room the shine is dim.
- **Sparkle.** Each frame, every facet of a stone is checked against the lamps (the main lamp, the light overhead and the screen in front of
  you): where a facet mirrors one into the camera, a small star is drawn (`facetGlints`). The stones also split light a little into colours.
- **Shadows.** Soft (variance shadow maps, blurred), from the frame's front only, and a soft shade on the nose under each pad.
- **Steadier.** The tracker knows well where the face is in the picture and how big it looks, and less well how far away it is: from frame to
  frame the depth and the size wobble together. The face's place is now smoothed as the picture sees it, and its depth on its own, more
  strongly, so that wobble no longer makes the glasses grow and shrink. Turns are followed more closely than in step 1.

## Step 3: necklaces

**Lyra** is a 45 cm fine cable chain (each 1.3 mm link drawn) round the base of the neck, with an oval stone in a bezel at its lowest point:
gold and emerald, rose gold and ruby, silver and sapphire. The stone swings and sparkles as the earrings' do.

- **Where the neck is.** The tracker sees only the face, so the neck is placed from it (`pose.js bodyMatrix`): it stays where the head sits
  on it (the top of the spine, behind the jaw) and turns only a third as far as the head, since the shoulders seldom follow a head turn.
  Shoulders, a lean of the body and clothes are not seen: the chain lies over a collar as if on skin.
- **Behind the neck.** The neck is an oval column drawn into depth only, so the back of the chain is hidden; a faint shade lies under the front.
- **Room on the screen.** While the Necklaces tab is open the picture moves down as far as it can, so the chest shows above the picker. A
  tap on the picture puts the picker away (on a phone held upright it covers the chest), and another tap brings it back.

## Checks

- `npm test -- tryon`: the maths and the shapes (no browser), the smoothing against a made-up depth wobble, the glints.
- `.github/workflows/render-tryon.yml` (`tools/render-tryon.mjs`): rendered faces (no real person) turn, nod, tilt and shake in front of
  Chrome's fake camera; the real page follows them with the real tracker on a desktop window and a phone-sized one. Pictures go on the branch
  `render-shots-tryon` (`render-shots-tryon-realism` for step 2's branch). A still face with a webcam's grain measures how much the glasses
  shake, as drawn and as read. Its frame rates are those of software drawing on a cloud computer, not of a phone.

Not checked by these: a real face, a real camera, a real phone's speed, Safari and Firefox.
