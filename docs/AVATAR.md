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

## Rigs

`rig.js` is the mannequin (fallback). `styledRig.js` is the stylised character built from an AvatarSpec; both expose the same joints and rest pose.

## Known limits (M0)

- Pose correctness is unit-tested numerically (hand near chin, hands above head); visual quality is not judged by tests.
- Rotation offsets assume the rest pose of the stand-in (A-pose). A different skeleton needs its own `rest` and may need
  retargeting of offsets.
