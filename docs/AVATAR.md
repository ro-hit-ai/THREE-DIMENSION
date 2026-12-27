# Avatar module design

Goal: swap the procedural stand-in for a photo-based avatar later without touching gestures.

## Interface (`frontend/src/avatar/index.js`)

| Member | Meaning |
| --- | --- |
| `object3d` | add to the Three.js scene |
| `joints` / `jointNames` | map and list of named joints (`hips, spine, neck, head, shoulder_l/r, elbow_l/r, wrist_l/r, hip_l/r, knee_l/r, ankle_l/r`) |
| `gestureNames` | `wave, nod, think, success` |
| `play(name)` | blends the gesture in; returns a Promise that resolves once the avatar is back at idle |
| `setReducedMotion(bool)` | smaller, calmer motion (no hop, no sway) |
| `update(dt)` | per frame |

A replacement avatar only has to provide `{ root, joints, rest }` for the same joint names (see `rig.js`).

## Gestures (`gestures.js`)

A gesture is `{ duration, fadeIn, fadeOut, pose(t, ctx) }`. `pose` returns rotation offsets (radians) per joint name,
plus an optional `rootY`. The animator always computes an idle layer (breathing, sway) and blends each active gesture over it
with eased weights, only on the joints the gesture names. Starting a new gesture fades the previous one out (0.3 s).

Conventions: avatar faces +Z, its left is +X, limbs hang along -Y. Details at the top of `gestures.js`.

## Standing (`stand.js`)

Someone who stands has the weight on one leg: hips tipped, the other knee soft, shoulders levelled, arms close, fingers a little curled
(`REST_FINGERS`). `standPose(side)` works the legs out from the feet, so the soles stay flat and in their places while the weight goes over;
`createStance` does that every 9 to 21 seconds, and not at all with reduced motion. It gives way to walking, sitting and gestures that use the legs.
`MANNER` holds what differs between a man and a woman.
The lean of spine and neck is added after the gestures, or a raised hand would tilt with it. A rig that can go sideways has `shift(x)` (metres).

The bodies are modelled with spread fingers. The sixth number of a hand (`fingers.js`) closes it: the fingers side by side, the thumb beside the
index. Resting hands are closed; a gesture that moves an arm without naming its fingers opens that hand, any other leaves it at rest.
Under a skirt the trousers' own surface is drawn in to legs (`slimLegs` in `outfit.js`), with other measures for him and for her; her hem is sewn to her
low shoes, so it stays on the shoe's edge and rises into the instep. Shoes are found by their place in the body's picture, never by colour.
A skirt goes with the thighs and, below the knee, with the shins; what a leg still reaches is moved out of its way (`keepOffLegs` in `tailored.js`, the same as for long coats). Standing with the weight on one leg, both thighs lean to one side; the skirt takes most of that back and hangs straight (`hangs`). The hem of a plain skirt is its own colour, a little deeper.

**Edges.** `shorten` in `tailored.js` takes his suit jacket up to the hip and in at the waist when it is loaded; the file stays as it was sewn. `hideUnder` in `outfit.js` keeps the shirt away from the edge of what lies over it: its collar lies over a waistcoat, inside a jacket, and nowhere under a closed collar. Chains and pearls lie on whatever closes the front (`frontOf`).

**Ready faces told apart.** `APART` in `faces.js` gives each ready face its own big shapes (length, jaw, chin, cheeks, nose, eyes, lips, some years), so that they differ with equal skin and hair too. It counts instead of the rows `HIS` and `HER`, which are kept: `TOLD_APART = false` brings every earlier face back exactly.

**Cloth.** `MADE_OF` in `tailored.js` says what each garment is made of: denim, wool, leather, silk, knit or cotton. `FABRIC_GLSL` gives each its weave and wear on top of the person's own colour, `FABRIC_LIGHT` its own way to take the lamps. Whatever is finer than two pixels fades out, so it does not shimmer. A new garment needs a line in `MADE_OF`.

Over a skirt, a kurta, a sherwani, an anarkali or an overcoat the arms hang further out (`armRoom`): a new wide garment needs a line there.

## Ready faces and builds
- **Ready faces** (`faces.js`, `spec.ready_face`): six for each body, and `''`, the classic one: the head as it was shipped. Each has bones of its own (weights of the ICT face model, `faceModel.js`), features (eyes, brows, lips, nose, cheeks, jaw), paint (brows, lips, iris, lash line) and a skin, hair and beard to start from, all of which can be changed afterwards. A new visitor starts with the first one (`standardSpec`). An avatar saved before there were ready faces keeps its face. A photo's face always covers a ready one; choosing a ready face turns the photo's face off.
- **Builds** (`build.js`, `spec.body_shape`): slim, athletic, strong or curvy, full. A part is made thicker across its bone where three.js multiplies each bone with its rest pose, so clothes and long hair take the shape too; the skeleton, hands, feet and gestures stay. `skeleton.boneInverses` keeps the shipped rest pose, so what is measured on the body is unchanged; picking a point by ray on a strong or full body is therefore off by up to a few centimetres.
- **Rounder outlines** (`refine.js`): when a body is loaded, bent edges are split once and the new points put on the curve the normals describe. The shipped points keep their numbers. Head about 10,000 to 11,500 triangles, body 9,500 to 10,700, 40 to 50 ms once.
- On the other body the face at the same place in the list comes (`faceOnBody`), and strong becomes curvy. Friends see the face and the build: they are on the card (`dating/look.js`, `backend/app/dating_look.py`).
- Pictures: `PICTURES=faces node tools/make-pictures.mjs http://localhost:5173/`. Tests: `test/faces.test.js`.

- **Eyes and lips** (`addEyes` in `maleRig.js`, both bodies): a painted eye has a catch light on the lamp's side, a faint one opposite, and light that falls through the iris and brightens its lower half. `lipShine` is how much the lips shine: 0.45 for him, 0.9 for her. A photo's face keeps its own eyes and lips.

## Hairline

The front edge of a built-in style is soft (`fuzzSoft` in `hairFuzz.js`): a wider, slightly uneven line, lighter roots, finer strands and short
single hairs before it (`addEdgeHairs` in `hairStyles.js`). Hair from a photo keeps the line measured there.
Her long hair starts a little above the fine hairs at her forehead (`high` in `herHair.js`), so that they show, and the parting is a fine dark line. Higher than about 33 degrees the short hair on her scalp comes into view.
The warm edge light of the realistic look (`drawing.js`) is left out where hair is seen from inside, or that hair is one flat grey.

## Rigs

`rig.js` is the mannequin (fallback). `styledRig.js` is the stylised character built from an AvatarSpec; both expose the same joints and rest pose.

## Known limits (M0)

- Pose correctness is unit-tested numerically (hand near chin, hands above head); visual quality is not judged by tests.
- Rotation offsets assume the rest pose of the stand-in (A-pose). A different skeleton needs its own `rest` and may need
  retargeting of offsets.

## Standing poses

`src/avatar/posing.js`: four poses for each figure (women: hand on the hip, hands together, an arm across the waist, easy; men: a hand laid on the hip over the pocket, hands together, both hands on the hips like that, easy). The first one is
the one the first screen opens with. They change when the weight goes over to the other leg (`stand.js`, every 9 to 21 seconds). Where the hands lie is worked out for this body in these clothes: `measureTrunk` takes the width
and depth of body and clothes, again when the clothes change. Over skirts and long coats the hands lie higher, and the arm across the waist hangs instead. Gestures, a cup, a dance, walking, sitting and mirror mode go over it.
`avatar.standAs(n)` chooses the first pose, so that people beside each other do not all stand alike (from an odd one on all of them are mirrored; `rooms/remote.js` gives everybody who comes in the next one); `avatar.standing` is its name. Arms crossed on the chest are left out: the sleeves pass through each other.
