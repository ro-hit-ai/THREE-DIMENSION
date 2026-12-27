# The realistic male body

The woman has her own page: [FEMALE_BODY.md](FEMALE_BODY.md).

**Route taken: Microsoft Rocketbox, character `Male_Adult_08`.** It is the default body now. The stylised body and the mannequin are still there as buttons.
The code-built body was not upgraded, because Rocketbox looks far better and is light: 7,364 triangles, against 83,686 for the MakeHuman sample in [MESH_TEST.md](MESH_TEST.md).

Of the 21 men in the library, 08 has the broadest shoulders and the clearest taper to the waist, a strong neck and jaw, short hair and neutral clothes.

## Check the speed yourself

```
cd D:\THREED\frontend
npx vite --config vite.meshtest.config.js
```

Open <http://localhost:5190/body-test.html> in Chrome. The frame rate is at the top left, the triangle count on the right. The counter cannot exceed the screen's refresh rate.
No frame rate is quoted here, because it was only run in an automated browser without a window.

## Source and licence

- Repository: https://github.com/microsoft/Microsoft-Rocketbox, commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9`, folder `Assets/Avatars/Adults/Male_Adult_08`.
- Licence: **MIT**, read in the repo's `LICENSE.md`. A copy is kept next to the model, which the licence requires: `frontend/public/models/male08/LICENSE.md`.
- The licence covers copyright. Whether the face is based on a real person is not stated.

Downloaded (43.9 MB, each file's hash matches GitHub's record):

| File | Bytes | SHA-256 |
|---|---|---|
| `Export/Male_Adult_08_facial.fbx` | 1,913,408 | `a736f359d8adb61436de72fd59ba0acac4b42d18751b22ac4d3e2b574d7a71e0` |
| `Textures/m014_head_color.tga` | 12,582,956 | `5d3723b8d6f6175b26adb1f2d46ade55b19630c2cee1bd2e43dbd293c6fa7d38` |
| `Textures/m014_body_color.tga` | 12,582,956 | `9b6cef05b86497ffca6f131842950341302fa170e5ce3de1c2446501be774b91` |
| `Textures/m014_opacity_color.tga` | 16,777,260 | `282684b09dd7e3b7b521387240855773f419a90c67ba58ff9ad478a7ec01cc93` |

The character's whole folder is 95.1 MB. The surface and shine maps were not needed.

## Conversion

Three.js can open the FBX directly, but the textures are uncompressed and there are 175 face shapes, so it is converted once. The result is 2.1 MB, in `frontend/public/models/male08`.

```
node tools/convert-rocketbox.mjs <Male_Adult_08_facial.fbx> public/models/male08/male08.glb        (from frontend)
..\backend\.venv\Scripts\python tools/convert-rocketbox-textures.py <folder with the tga files> public/models/male08
..\backend\.venv\Scripts\python -c "from PIL import Image; [Image.open(f'public/models/male08/{n}.jpg').save(f'public/models/male08/{n}.webp', quality=82, method=6) for n in ('head', 'body')]"  # half the size; then delete the two jpg
```

It uses only what the project already has. It keeps 9 face shapes, changes centimetres to metres, makes a mask of where skin is, and moves two pairs of bones:
Rocketbox hangs the thighs on the spine and the collar bones on the neck, so a nod would have moved the shoulders.

## How it fits the app

`src/avatar/maleRig.js` offers the same interface as the other bodies, so gestures, blinking and lip sync are the same code.

| Ours | Bone | Ours | Bone |
|---|---|---|---|
| hips | Bip01_Pelvis | spine | Bip01_Spine |
| neck | Bip01_Neck | head | Bip01_Head |
| shoulder_l / _r | Bip01_L / R_UpperArm | elbow_l / _r | Bip01_L / R_Forearm |
| wrist_l / _r | Bip01_L / R_Hand | hip_l / _r | Bip01_L / R_Thigh |
| knee_l / _r | Bip01_L / R_Calf | ankle_l / _r | Bip01_L / R_Foot |

- **Blink and mouth:** `AK_09/10_EyeBlink`, `AK_25_JawOpen`, pucker, funnel and stretch, renamed to the ARKit names.
- **Gestures:** wave, nod and success are the shared ones. "Think" has its own arm angles here; the shared ones folded this arm into the chest.
- **Skin tone:** changes head, neck, forearms and hands together.
  While the photo face is on, a picked colour far from the skin in the photo is only followed part of the way (`skinNearPhoto` in `spec.js`), because it would darken the photo too. "Use the skin from my photo" sets it back.
- **Photo face:** nose and mouth of the head first move to the photo's proportions (9 mm at most). Then the photo is drawn into a copy of the head texture, matched on five points.
  - Eyes: the eyeballs show the photo's own eyes. While the lids close, plain skin takes over, so a closed eye never shows an open one. The app looks for the iris near the detector's eye points and corrects them (`findEyes.js`).
  - The photo covers the whole face: from the hairline to the chin and back to just before the ears. `faceOutline.js` finds the outline and the hairline of the face in the photo and lays them on those of the model, so no wall shows at the sides. If the outline cannot be found (for example a skin-coloured wall), an average one is used.
  - Past the outline the photo has nothing more to show, so its edge colour is repeated and fades out before the ear.
  - Brows, moustache and beard come from the photo. Dark hair on the forehead or temples is replaced by skin; a brow is told from hair by the skin above it.
  - The photo area gets a little light of its own, because a photo already contains shadows.
  - With a low fringe the photo stops below it and the model's forehead shows above.
  - To see how far the photo reaches: body test page, "Show how far the photo reaches".
- **Fixed as shipped:** hair, clothes, body shape. Only skin and height have controls.
- If the files cannot be loaded, the app shows the stylised body and says so.

## How the eye correction works

`frontend/src/avatar/findEyes.js`, run once when a photo face is switched on. All sizes are shares of the distance between the two detected eyes.

1. It turns the face crop into brightness values.
2. Around each detected eye point it tries every spot up to 13% away, sideways and up or down.
3. At each spot it compares a small box (about 11% wide, the size of an iris) with two smaller boxes 13.5% to the left and right. The contrast is the darker of the two side boxes minus the middle, so both sides must be brighter. That is true for an iris between eye whites, not for a brow or a closed lid.
4. Spots further from the detected point lose some score, so the nearest good one wins.
5. Nothing moves if the contrast is under 0.08 (on a 0 to 1 scale) for either eye, or if the eye distance would change by 20% or more. Both eyes move, or neither.

Only the eye points change. Nose and mouth points stay as detected. Tests cover closed eyes, sunglasses, one hidden eye, brows only, and eyes that were already right.

## What makes the eyes read as real

`frontend/src/avatar/eyes.js`, used by `maleRig.js`. Numbers measured on the shipped head: eyeball radius 1.81 cm around the eye bones; the upper lid meets the eye 0.16 radii above its centre, the lower lid 0.30 below, the corners 0.55 to 0.8 to the side.

- **Where the iris is** (`findEyes.js`): a dark spot is looked for first, then a circle is fitted to the edge of the iris (left, right and below). The spot alone is pushed away by a lamp reflected in the eye, by a different amount in each eye: on one photo 13 px down and 8 px up, which put the eyes at different heights and ran one iris over the lower lid. The fit also gives the size of the iris, which the shader uses.
- **Iris on the lid:** the photo is moved up (at most 0.04 eye distances) so that the iris ends at the lower lid.
- **Lid shade:** the eyeball is darker under the upper lid (up to 38%), in the corners (22%) and along the lower lid (10%). With the photo on, it gets half of that, because the photo already has some. The reflection of the room on the eye is dimmed as well. The margin of the lids (the narrow ledge against the eyeball) is darkened: it faces the lamp and showed as a white line.
- **One live catchlight:** the photo's own highlight, of any size, is brought down to the colour the iris has at the same distance from its centre, at the sides and below. The only highlight left is the studio lamp. On a plain ball it would sit under the upper lid, so the surface over the iris bulges as a cornea does (`corneaNormal`); weaker lamps give only a faint sheen, and there is none on the white.
- **Iris:** fine radial fibres, a darker ring at the edge (the limbus) and a little more light, since the lids' shade comes on top of the photo's own. Only the dark of the iris changes, never a white.
- **Eyes turn in** 0.02 radians each, towards someone about 1.6 m in front. Parallel eyes look past the viewer.
- **Lids follow the gaze down:** looking down adds up to 0.15 to the blink shape (not the plain closed lids).
- **Blinks:** the lid speeds up as it closes (70 ms), stays shut for 20 ms and opens more slowly (160 ms), easing out. About one blink in eight stops short of closing. A glance away comes with a blink about 4 times in 10.

Checked by tests: the numbers above, the direction of the eyes' turn on the shipped model, the lids following the gaze, the blink timing. Looked at in Chrome (Intel graphics) against the version before: one real photo and one drawn face, front, 35 degrees to both sides, from above, glances, half-closed and closed; brown eyes only. Drawing time did not change (26 ms for a 1800x700 close-up). **Not checked:** light eyes, glasses, a photo with the iris half hidden, and the blink as it moves (only still pictures of it).

## Skin, light, hair and movement (render round on GitHub)

- **Oily skin:** the middle of the forehead, the ridge and tip of the nose and a little of the chin are smoother (roughness down to 0.3) and shine a little more (`SKIN_OIL_GLSL` in `surface.js`, in the head's own space). Light through the ears was tried and dropped: without the head's own shadow it lit the far ear orange.
- **Studio light:** the key softbox and the key light stand about 55 degrees to the side and 50 up, the fill is weaker (about 1 to 3) and the room itself dimmer, so the face has a light and a shadow side (`studio.js`). The key light's shadow normal bias is 0.005 (it was 0.02, which stopped nose and brows from casting shadows on the face). The overall brightness the app was tuned to has moved a little: check the skin match on a real photo.
- **Loose hairs:** combed-back photo hair gets about 320 single loose hairs that leave their lock in a slow arc up to 1.5 cm out (`addFlyaways` in `hairStyles.js`), never over the face, the ears or down the neck.
- **At rest:** breathing fills in 40% of a 4.2 s breath and empties more slowly with a pause; sway, nod and a slight head tilt wander without repeating (`breath`, `wander` in `gestures.js`). The eyes move between the viewer's two eyes (about 1.2 degrees) and now and then to the mouth (`faceAnim.js`).
- **Talking:** the mouth corners carry a trace of uneven smile that comes and goes (shipped face only; with the photo face the mouth is drawn in the texture and the smile shape would bend the photo).

**Render check:** `.github/workflows/render.yml` renders the body test page in headless Chrome on every push to `eyes-realism` (shipped face, combed-back photo hair, the two drawn test faces; front, three-quarter, both profiles, back and close-ups) and puts the pictures on the `render-shots` branch. Drawn test faces only: the repository is public. The movements were checked by tests only; stills do not show them.

## What is not perfect

- Face width, jaw width and eye spacing are measured from the photo; mouth and nose height and mouth width follow the landmarks. Chin shape and nose width cannot be measured from five landmarks (manual sliders only). Eye openings and ears stay the model's.
- From the side the cheek is plain skin in your tone: a front photo shows little of it. Ears, neck and the sides of the head are the model's, in your skin tone.
- With glasses, a strongly turned head or one-sided light in the photo, the result will be worse. Not tried.
- Very light skin tones look a little flat, because the texture's contrast is reduced to keep them from turning green.
- From behind and the side a few bluish flecks show in the hair at the crown.
- With the mouth open you see tongue but hardly any teeth.
- In "think" the hand is held just in front of the chin and does not touch it.
- "Oo" and "ee" differ less from "aa" than on a real face.

## The nose on the stylised body

With "Photo face" on, the modelled nose is now hidden, so there is no dot or second nose over the photo's. With it off, the nose is back.
Front and three-quarter look clean. **The side profile is flat**: the head is an egg, and nothing sticks out where the nose should be.

Suggestion, not added: raise the photo patch itself by 6 to 8 mm along the nose, fading to nothing at the nostrils and brow. The photo would stay in one piece, so nothing separate could show from the front;
from the side there would be a low ridge. A painted shadow would not help, because the outline is what is missing. The realistic body does not have the problem, since its nose is part of the head.

## Checks

- Run: 107 frontend tests (10 for this body, 8 for shape/hair/facial hair, 5 for the hair generator), 172 backend tests; production build; the whole app in an automated browser against a temporary backend with a **drawn** face: upload, build, photo face, all three bodies, speech, delete.
  No errors in the final runs. In one earlier run the browser lost its graphics memory and the head went black; the cause is unknown. The head is now repainted after that, tested by forcing it.
- Not checked: speed and look in a normal Chrome window, sound against mouth, any real photo with the current version (the first version looked poor with one, see git history), other browsers. Backend tests were not run, as no backend file changed.

## Likeness (Realistic mode)

- **Head shape**: six relative morph targets on the head (`headShape.js`): face width, jaw, chin, eye spacing, mouth width, nose width; face width also on the shipped hair. Weights come from the spec (`shapeWeights` in `spec.js`; 0 = head as shipped). The photo is painted in texture space, so it moves with the vertices. Sliders sit under **Fine-tune**; "Reset to values from the photo" restores every field including these.
  Measured from the photo: face width, eye spacing, mouth width, jaw width (from the face outline). Not measurable: chin, nose width (stay at 1.0).
- **Skin**: the backend reads cheek and forehead patches, then corrects for exposure with the eye whites as a reference (`exposure_gain` in `analysis.py`; capped at x4 in linear light). The corrected colour is the Skin swatch and the anchor for "skin stays near the photo".
- **Mouth on the photo face**: the mouth opens in the texture, not in the geometry (`mouthMap.js`, `MOUTH_GLSL` in `maleRig.js`). A local affine map between the photo coordinates and the head texture around the photo's own mouth landmarks (RANSAC fit, so stray vertices inside the mouth do not bend it) tells the head shader where the mouth is. Below the mouth line the picture slides down (lower lip and chin), the gap is a dark cavity with a faint line of teeth. With the mouth closed the shader reads the texture untouched, so the face equals the photo (checked: frames with the mouth code on and off are pixel-identical). The lip morphs (`jawOpen` etc.) are almost switched off on a photo face so the moustache is not dragged down. Lip thickness comes from the colour (redder than the skin) and falls back to average lips when not confident.
- **Shorten chin**: manual slider under Face shape, 0 to 0.5 cm, default 0.1 cm (`shape_length` morph). The old automatic chin-length fit is gone.
- **Hair**: `photo` (measured from the uploaded photo, see PHOTO_FACE.md), `short` (the default without a photo: faded sides, textured top), `wavy`, `quiff` (swept up), `swept` (combed back) and `cropped` (close-cut) are built in code on `HEAD_TOP`, an ellipsoid measured on this head's top: layers of fuzz on the head's own surface (`hairFuzz.js`), and for all but `cropped` ribbon strands on top (`hairStyles.js`, seeded, so always the same); `bald` hides hair. The shipped hair mesh is still in the model file but no longer shown. Facial hair (none, stubble, moustache, full beard: moustache, chin and jaw up to a sideburn) is painted into the head texture; with the photo on, hair in the photo that the choice does not have is lifted out, only where it is really dark.
- **Short cuts in locks**: `short`, `quiff` and `swept` use the engine of hair from a photo (`lyingCut` in `hairStyles.js`), fed with the numbers such a photo would give; hairline and sides stay the style's own.
- **Not offered any more**: spiky, mohawk and top knot (`UNLISTED_HAIR` in `spec.js`). Whoever wears one keeps it and sees it in the list, and it can be asked for in words.
- **Curly and afro** (`curls.js`; `round`: curls fall outwards from the crown, or they stand up there in a tuft): each curl has a middle line, and its 8 to 14 strands wind round it together. Coils cast no shadow: they are finer than the shadow map, and left specks on the forehead.
  `wavy` ("Medium wavy"), `bob`, `long` and `longwavy` are combed in locks by `herHair.js`, with cuts of his own (`HIS_HAIR`): parted, in a round arch beside the forehead, down to the cheekbones, the jaw or the shoulders. `swept`, `ponytail` and `topknot` are locks of `curls.js` (`LOCKS`) too: combed back, or pulled along the head to the tie. `sidepart` ("Side parting") and `curlytop` ("Curly top") have faded sides (fuzz) and locks or curls on the top only. The shipped head has a step across the forehead where its painted hair began; `smoothForehead` in `maleRig.js` rounds it when the head is loaded. Fair hair is nearly as light where it is cut short as where it is long (`fairness` in `maleRig.js`); the roots of dark hair lie in shade.
- **Warnings** (never reject a photo): backlit, underexposed, face too small, mouth open, head turned or tilted; each says how to fix it.
- Approximate: the exposure fix is a heuristic from the eye whites (needs both eyes visible, cannot tell very dark skin from an underexposed photo otherwise); mouth-open and facial-hair detection are simple colour rules; the procedural hair is stylised, not realistic, and the swept-up style is the roughest. Tested on drawn faces only, never a real photo.
