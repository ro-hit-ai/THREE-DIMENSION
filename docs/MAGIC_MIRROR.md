# Magic Mirror (try-on with the camera)

Try glasses, earrings and necklaces on your own face, and rings and watches on your hand, live. Open **Magic Mirror** from the top bar of the app, or go to `http://localhost:5173/magic-mirror.html`.
Press **Start the camera**. The picture is shown as a mirror, and what you pick sits on your face and moves with it.

Steps 1 to 4 of the plan are built: one pair of glasses (**Aurel**, in gold, silver, matte black, and gold with brown sun lenses) and one pair of
earrings (**Mira**, a stud with a pear-cut stone: emerald, ruby or sapphire), and a necklace (**Lyra**, below). All are our own designs, made in code (`src/tryon/items.js`).
What you try on can then be worn by your avatar in the World (step 4, below).

## Using it

- **Glasses / Earrings** at the bottom: choose what to look at; tap a picture to wear it. Glasses and earrings can be worn together.
- **Swipe** across the picture (or the arrow keys) for the next or the one before.
- **Before / after**: a line across the picture; drag it. One side shows you without the pieces.
- **The round button** takes a photo of what you see. **Save** downloads it; **Share** (on phones that can) hands it to another app. **Keep in the jar** makes a small 3D copy of it in this browser (docs/MEMORY_JAR.md).
- **Wear it in the world** (bottom right, once something is on): your avatar puts on what you are wearing in the mirror, and the app opens the
  World with it, where your friends see it on you.
- `?debug` after the address shows frames a second and how long the tracker and the drawing take.

It is on the friends' page too (`npm run build:friends`, docs/FRIENDS_ONLINE.md): that build makes `magic-mirror.html` as well, and the
face tracker's files are already there for mirror mode. A friend's camera picture stays on the friend's own device.

## Privacy

The camera picture stays in this browser. The face tracker (MediaPipe, the same one mirror mode uses) runs here, from files this app serves; no
picture is stored or sent. A photo exists only after the shutter is pressed, and leaves the page only when Save or Share is pressed. With Keep in the jar a copy stays in this browser until it is let go there.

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

## Step 4: wear it in the world

**Wear it in the world** puts the very pieces you tried on onto your avatar and walks it into the World.

- **The hand-over.** The mirror leaves a short note in this browser (localStorage `avatar-studio-from-mirror`) with the ids of what is worn,
  and opens `/?go=world`. The app reads the note once as it starts (`src/main.js`, `src/tryon/toWorld.js`), adds the pieces to the look Dress
  up keeps, removes the note, and presses World as soon as the avatar is there. A kind with nothing on keeps what the avatar wore before. A
  note older than ten minutes is dropped. Nothing else passes through it, and nothing is sent.
- **The same pieces.** Aurel, Mira and Lyra are choices in Dress up too (Extras > Glasses; Jewellery > Necklace, Earrings, marked 🪞), so
  they can be taken off or put on again there, and others in the World see them as they see any other piece of the look.
- **On the avatar** (`src/avatar/mirrorWear.js`): the glasses' front keeps its shape, scaled so that its eyes are the avatar's and its bridge
  rests on the avatar's nose; the temples are stretched back to its ears and kept just off the side of its head. The earrings hang straight
  from its ear lobes. Lyra's chain follows the line round the neck that the avatar's other necklaces follow, over the collar of what it wears,
  with the pendant at its lowest point. The avatar is seen from further away than a face in a mirror, so the earrings and pendant are drawn
  15% larger and the chain's links a little thicker; the stones let no light through there (that costs a drawing pass the World cannot spare).

## Step 5: rings and watches

**Sol** is a ring: a slim rounded band (2.4 mm wide) with one 6.2 mm round stone held up in four claws: gold and diamond, rose gold and ruby,
silver and sapphire. **Tide** is a watch: a round 38 mm case with a polished bezel on a 19 mm leather strap, in steel with a navy dial and
brown leather, gold with a cream dial and tan leather, and all black. Its hands show the real time, the seconds hand ticking. Our own designs,
made in code (`items.js` SOL, TIDE; `pieces.js` makeRing, makeWatch).

- **The hand tracker.** Google's MediaPipe Hand Landmarker (`public/models/hand-tracker/hand_landmarker.task`, 7.8 MB, Apache-2.0; downloaded
  with Rohith's OK). It is loaded only when a ring or a watch is chosen or its tab is opened, and it reads the same frame as the face tracker,
  in a worker of its own (`src/mirror/aside.js`), so the face goes on being followed while the hand's is loading; once it has found a hand, the
  picture waits for both, so the hand never lags behind it either. It runs on the processor, not the graphics card, whose first start held up the
  whole mirror. One hand at a time.
- **Where the hand is** (`hand.js`, maths only). The tracker gives 21 points of the hand in the picture, with their depth against the wrist,
  and the same points in metres (the hand's true shape). The lengths of the palm's bones, as seen and as they are, give how far the hand is;
  with that, every point is put in the camera's space in centimetres, where the face's pieces are drawn too.
- **The ring** sits on the ring finger's first segment, 30% of the way from the knuckle, its stone on the back of the hand, sized to the
  finger (the finger's width taken as 0.29 of the palm's width across the knuckles). The finger, and the middle and little fingers beside it,
  are drawn into depth only, so the back of the band is hidden behind the finger.
- **The watch** sits about 1.5 cm up the arm from the wrist point (a fifth of a palm), just above the wrist's joint and its bone, where
  people wear one and where a bent wrist does not yet turn the arm away from the hand's line, the dial on the back of the wrist, turned
  nine tenths of the way from the back of the hand's way towards the camera, as people turn a wrist to see a watch. Its size and
  place come from the arm as the picture shows it: along a line across the arm through the watch, the arm's two edges are found where the
  colour stops being the arm's (hand.js armEdges, on a small copy of the frame). The watch goes on the arm's middle, its strap round an oval
  wrist that wide (as deep as about seven tenths of its width), and the whole watch is sized to that wrist as a 38 mm case is to a 57 mm
  adult wrist, two thirds of it, as the tracker's own centimetres can be a quarter out either way. An edge that disagrees too much with the
  palm (an arm against a background of its own colour) is not believed, and the palm's guess is used. The width is eased over frames.
- **The strap** is one piece of leather from the spring bar between one pair of lugs, down the side of the wrist, all the way round under it,
  and up the other side to the other bar; the lugs curve down from the case's side to the bars (47 mm lug to lug). The arm is drawn into
  depth only, so the strap goes behind it where it goes round the back. 12 o'clock points across the wrist to the little finger, so the
  crown is towards the hand on a left wrist and towards the elbow on a right one, as people wear them. The arm is taken to go on straight
  from the hand; a bent wrist is not followed.
- **Back or palm.** The tracker says which hand it sees. Its guide says it names hands as if the picture were a selfie, but on the camera's
  own frames, as the mirror gives them to it, its "Left" is a left hand: the check with a rendered left hand seen from its back shows it
  (`isLeft`). From that and the knuckles' turn, the back of the hand is known, also when the palm faces the camera (then the stone and the
  dial are behind the hand, and hidden).
- **Steady.** The ring's and the watch's places are each smoothed (One Euro filters, quicker than the face's, as a hand moves quicker).
- **Wear it in the world.** Sol goes onto the avatar's left ring finger and Tide onto its left wrist, where its own rings and watch go
  (`avatar/mirrorWear.js` mirrorRing, mirrorWatch; `outfit.js`), sized to its finger and wrist; they are choices in Dress up too (Jewellery >
  Rings and Wrist, marked 🪞). The avatar's watch shows the time it was put on.
- **Not followed:** a hand held edge on (the tracker loses the finger), two hands at once, rings on other fingers, a sleeve over the wrist.

## Checks

- `npm test -- mirrorwear`: the pieces on the male and female avatars (each where it belongs) and the hand-over.
- `npm test -- tryon`: the maths and the shapes (no browser), the smoothing against a made-up depth wobble, the glints.
- `npm test -- hand`: step 5's maths (made-up hands, left and right, back or palm to the camera): the hand found again in the camera's space,
  the ring on its finger with its stone on the back of the hand, the watch on the wrist with 12 o'clock to the little finger, the hands' time; the strap from one spring bar all the way round to the other, the arm's edges found in a made-up picture.
- `.github/workflows/render-tryon.yml` (`tools/render-tryon.mjs`): rendered faces (no real person) turn, nod, tilt and shake in front of
  Chrome's fake camera; the real page follows them with the real tracker on a desktop window and a phone-sized one. Pictures go on the branch
  `render-shots-tryon` (`-realism`, `-necklaces` and `-world` for the later steps' branches). Step 4: Aurel, Mira and Lyra are put on,
  **Wear it in the world** is pressed, and the app is checked to open the World with them in the avatar's look and in Dress up. A still face with a webcam's grain measures how much the glasses
  shake, as drawn and as read. Its frame rates are those of software drawing on a cloud computer, not of a phone. Step 5: a rendered left hand
  (the Male's), seen close from its back and turning, is the camera: the hand tracker must find it, see it as a left hand, draw the ring on
  the ring finger with its stone towards the camera, and the watch's dial towards the camera with 12 o'clock to the little finger. The watch
  is measured against the arm in the frame (drawn with it and without it): its strap must be seen down to the arm's edge on both sides and
  not stick out past it, the case on the arm's middle and about two thirds of its width.

Not checked by these: a real face, a real hand, a real camera, a real phone's speed (two trackers at once), Safari and Firefox.
