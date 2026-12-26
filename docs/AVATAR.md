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
The lean of spine and neck is added after the gestures, or a raised hand would tilt with it. A rig that can go sideways has `shift(x)` (metres).

The bodies are modelled with spread fingers. The sixth number of a hand (`fingers.js`) closes it: the fingers side by side, the thumb beside the
index. Resting hands are closed; a gesture that moves an arm without naming its fingers opens that hand, any other leaves it at rest.
Under a skirt the trousers' own surface is drawn in to legs (`slimLegs` in `outfit.js`), with other measures for him and for her; her hem is sewn to her
low shoes, so it stays on the shoe's edge and rises into the instep. Shoes are found by their place in the body's picture, never by colour.
Over a skirt, a kurta, a sherwani, an anarkali or an overcoat the arms hang further out (`armRoom`): a new wide garment needs a line there.

## Hairline

The front edge of a built-in style is soft (`fuzzSoft` in `hairFuzz.js`): a wider, slightly uneven line, lighter roots, finer strands and short
single hairs before it (`addEdgeHairs` in `hairStyles.js`). Hair from a photo keeps the line measured there.

## Rigs

`rig.js` is the mannequin (fallback). `styledRig.js` is the stylised character built from an AvatarSpec; both expose the same joints and rest pose.

## Known limits (M0)

- Pose correctness is unit-tested numerically (hand near chin, hands above head); visual quality is not judged by tests.
- Rotation offsets assume the rest pose of the stand-in (A-pose). A different skeleton needs its own `rest` and may need
  retargeting of offsets.
