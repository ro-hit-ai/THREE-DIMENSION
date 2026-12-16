# Base mesh test: results

A separate test page that loads one sample character (MakeHuman/MPFB) and drives it with the app's own gestures, blinking and lip sync.
The main app, its settings and its packages are unchanged. Background: [BASE_MESH_OPTIONS.md](BASE_MESH_OPTIONS.md).

## Verdict

The mesh is a workable base: the 16 joints, the blink, the mouth and the face picture all work without new packages.
It is not ready to use as it is. The main problems are eyes that do not close, a clumsy "think" pose, and heavy assets.
Speed on the owner's laptop is still to be read by the owner (next section).

## How to run it

```
cd D:\THREED\frontend
npx vite --config vite.meshtest.config.js
```

Open <http://localhost:5190/mesh-test.html> in Chrome. It can run next to the main app. "Speak with sound" also needs the backend on port 8000.
Leave the page still for 10 seconds, read the counter at the top left, then tick "Turn slowly" and read it again. "Copy results" copies the numbers.

The counter cannot go above the screen's refresh rate (usually 60). Frame rate has not been reported here, because the checks ran in an automated
browser without a window.

## The model file

| | |
|---|---|
| File | `mpfb.glb`, 36,815,920 bytes, kept in `D:\avatar_tmp\mesh_test`, **not in git** |
| Source | `https://raw.githubusercontent.com/met4citizen/TalkingHead/6318ff8c798e4a661fcd70c9373c4ab789c822bb/avatars/mpfb.glb` |
| SHA-256 | `63c645a2a863b9972e9a9c2ed576a1de4c390b8475508e1473e69c87a3ee299c` |
| Git blob | `cd2ebbe1fe8bcbf3d5b2dfbf1262a7f76814e68f`, the same as GitHub lists on `main` (checked 2026-12-16) |
| Licence | CC0, stated in the project's README on `main`: "Example avatar "mpfb.glb" was created using Blender and MPFB Blender extension. The avatar is licensed under CC0." |

The licence sentence is not in the README at the commit of the link above (the file was added first, the sentence later). The file itself has not changed.
The same README says MakeHuman assets in general are CC0 or CC-BY, so check each piece of clothing and hair when we build our own character.

## Size

| | |
|---|---|
| Triangles | 83,686 (167,436 drawn per frame, because shadows draw the model a second time) |
| Draw calls | 17 |
| Textures | 7, about 181 MB of graphics memory once unpacked |
| Load time | about 6 s in the automated browser (5 s of that is the first picture); read your own on the page |

| Mesh | Triangles | Morph targets |
|---|---|---|
| Body | 21,380 | 66 |
| Eyelashes | 25,488 | 33 |
| Eyebrows | 17,622 | 23 |
| Teeth | 7,120 | 12 |
| Ponytail | 5,352 | 0 |
| Clothes | 4,236 | 0 |
| Eyes | 2,040 | 8 |
| Tongue | 448 | 13 |

Lashes and brows are half of all triangles. The largest texture is the clothes' surface map (4096 x 4096, about 85 MB in memory).
The rest are skin, clothes, ponytail and teeth at 2048 x 2048, and eye and tongue at 1024 x 1024. Both are easy savings.

## Joints

All 16 map.

| Ours | Bone | Ours | Bone |
|---|---|---|---|
| hips | Hips | spine | Spine |
| neck | Neck | head | Head |
| shoulder_l / shoulder_r | LeftArm / RightArm | elbow_l / elbow_r | LeftForeArm / RightForeArm |
| wrist_l / wrist_r | LeftHand / RightHand | hip_l / hip_r | LeftUpLeg / RightUpLeg |
| knee_l / knee_r | LeftLeg / RightLeg | ankle_l / ankle_r | LeftFoot / RightFoot |

`LeftShoulder` and `RightShoulder` are the collar bones, not our shoulders. The model stands with its arms out and elbows bent, so
`retarget.js` straightens the arms once and then copies our joint rotations.

All 67 bones: Hips, LeftUpLeg, LeftButtock, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg, RightButtock, RightLeg, RightFoot, RightToeBase, Spine, Spine1, LeftBreast, RightBreast, Spine2, LeftShoulder, LeftArm, LeftForeArm, LeftHand, LeftHandIndex1, LeftHandIndex2, LeftHandIndex3, LeftHandMiddle1, LeftHandMiddle2, LeftHandMiddle3, LeftHandPinky1, LeftHandPinky2, LeftHandPinky3, LeftHandRing1, LeftHandRing2, LeftHandRing3, LeftHandThumb1, LeftHandThumb2, LeftHandThumb3, Neck, Head, Jaw, LeftEye, LeftOrbicularisBottom, LeftOrbicularisTop, RightEye, RightOrbicularisBottom, RightOrbicularisTop, PonytailRoot, Ponytail1, Ponytail2, Ponytail3, RightShoulder, RightArm, RightForeArm, RightHand, RightHandIndex1, RightHandIndex2, RightHandIndex3, RightHandMiddle1, RightHandMiddle2, RightHandMiddle3, RightHandPinky1, RightHandPinky2, RightHandPinky3, RightHandRing1, RightHandRing2, RightHandRing3, RightHandThumb1, RightHandThumb2, RightHandThumb3.

## Morph targets

66 names:

- Jaw and mouth (27): mouthShrugLower, jawRight, mouthFunnel, mouthPressRight, mouthFrownLeft, mouthDimpleRight, jawForward, jawLeft, mouthShrugUpper, mouthLowerDownRight, mouthStretchLeft, mouthLowerDownLeft, mouthClose, mouthPressLeft, mouthPucker, mouthSmileRight, mouthDimpleLeft, mouthLeft, mouthRollUpper, mouthFrownRight, jawOpen, mouthUpperUpRight, mouthSmileLeft, mouthRollLower, mouthUpperUpLeft, mouthStretchRight, mouthRight
- Eyes (14): eyeSquintRight, eyeLookOutLeft, eyeWideLeft, eyeLookOutRight, eyeBlinkLeft, eyeLookUpLeft, eyeSquintLeft, eyeLookDownRight, eyeWideRight, eyeBlinkRight, eyeLookInRight, eyeLookDownLeft, eyeLookUpRight, eyeLookInLeft
- Brows, cheeks, nose, tongue (11): browDownRight, browDownLeft, tongueOut, cheekPuff, noseSneerLeft, browInnerUp, noseSneerRight, cheekSquintLeft, browOuterUpLeft, browOuterUpRight, cheekSquintRight
- Speech shapes (14): viseme_RR, viseme_FF, viseme_PP, viseme_DD, viseme_aa, viseme_kk, viseme_nn, viseme_TH, viseme_SS, viseme_E, viseme_I, viseme_U, viseme_O, viseme_CH

Used so far: `eyeBlinkLeft/Right`, `jawOpen`, `mouthPucker`, `mouthFunnel`, `mouthStretchLeft/Right`. The 14 speech shapes (`viseme_...`) are there for
better lip sync later; our audio only tells "aa", "oo" and "ee" apart today.

## What looks right

- The head and body hold up from every side. This is a real profile, with ears, jaw and neck, which our current avatar does not have.
- Wave and success read clearly. Wave can be used almost as it is.
- The jaw, lower teeth and tongue move together, and the mouth follows real speech from our backend.

## What looks wrong

**Broken**
- **Eyes do not close.** With the blink fully on, the eyeball pokes through the lid and a strip of white and iris stays visible. In a normal quick blink it is
  a flicker; with eyes held shut it is ugly. Not fixed here. Moving the eyeball back slightly during a blink is the first thing to try.
- **"Think" fails.** The upper arm sinks into the chest, skin shows through the shirt, the elbow pinches and the hand goes into the jaw. The gesture was made for a
  simpler body and needs new angles for this one.
- **Success tears at the shoulders.** The shirt folds sharply at the armpits and the collar crumples.

**Creepy**
- The stare: wide eyes that never move, dark red-brown irises with no highlight, and an empty expression. Small eye movements and a slight smile would help most.
- The lips are slightly open at rest and a line of teeth shows.
- With the mouth wide open only the lower teeth show, above a flat pink shape. "Oo" looks like a snarl, because the upper lip lifts instead of rounding forward.

**Stiff**
- With the arms down, the shoulders puff out square, like shoulder pads.
- The fingers keep one spread shape, and the ponytail does not swing.
- In the wave the palm faces sideways instead of forward. The page has an option for this: better palm, but the forearm narrows near the elbow.
  The collar-bone option makes raised arms look a little more natural, but does not cure the armpit folds.

**Plain**
- The hairline has a hard, saw-toothed edge. Brows look speckled from a distance. The feet are bare.

## Face picture

The picture is a face drawn by code; no real person and no image file. The five points (eyes, nose tip, mouth corners) are matched exactly and everything between is
bent smoothly. The result is written into a copy of the skin texture at the face's place, about 512 x 635 pixels.

- **Edge blending works.** No visible border from the front, three-quarter or side, and none of the picture's green backdrop or hair reaches the head.
  "Hard edge" on the page shows the same thing without blending, which looks like a mask.
- **It is a front-view projection.** The ruler grid stays even over the middle of the face and stretches along the sides of the nose and the cheeks. Past the cheekbone
  the picture has faded out, so from the side you see the model's own skin: likeness will be weak in profile.
- **Only colour transfers, not shape.** The face still has the model's nose, jaw and eyes. A photo alone will look like that person's make-up on somebody else. Shape needs MakeHuman's
  own sliders, which is what Blender and MPFB would be for.
- **Features appear twice.** The picture's brows do not line up with the model's brows, so both show. Either hide the model's or remove the picture's.
- **The eyes stay the model's.** The picture's green irises are lost; eye colour has to be set separately.
- **Skin matching is a compromise.** Moving the picture to the model's lighter skin makes it slightly grey. For a real photo it is better to recolour the body to the photo than the other way round.
- **The light in the picture is baked in**, as it will be with any photo lit from one side.
- **The lids use stretched skin from above the eye** when they close. Acceptable here; real photos with make-up or glasses will show it more.

These points come from a clean drawing. A real photo will be harder, and has not been tried.

## Checks

- Run: page loads with no errors, front, three-quarter, side and back views, turning past the back, wave, success, think, blink, mouth shapes, silent demo, real speech through
  the backend, all face-picture options. `npm test`: 78 pass, 8 of them new. The main app still builds and does not include the test page.
- Not checked: speed in a normal Chrome window, how the speech sounds and whether mouth and sound feel in step, mouse dragging by hand, "Copy results", other browsers, any real photo.

## If we go on

1. Read the frame rate on the laptop first. If it is below about 30, cut lashes, brows and textures before anything else.
2. Fix the blink and redo "think"; both are small.
3. Then decide on Blender and MPFB, which are needed for our own body shapes, hair and clothes.
