// Avatar module - the ONLY thing the rest of the app talks to.
//
//   const avatar = createAvatar();
//   scene.add(avatar.object3d);            // add to a Three.js scene
//   avatar.jointNames                      // ['hips', 'spine', ...] named joints
//   avatar.gestureNames                    // ['wave', 'nod', 'think', 'success', 'dance', ...]
//   avatar.play('wave')                    // Promise, resolves when the avatar is back at idle
//   avatar.setReducedMotion(true)          // honour prefers-reduced-motion
//   avatar.update(dtSeconds)               // call every frame
//   avatar.setLookAt({yaw, pitch, eyes?} | null)  // turn the head (with neck and spine) by these radians, eased, and the eyes [yaw, pitch] further: to look at someone (conversation/)
//   avatar.applySpec(spec)                 // styled rigs only: live-update colours and proportions
//   avatar.setPhotoFace({texture, landmarks} | null)  // styled rigs only: project the photo face
//   avatar.faceShape()                     // realistic body: { used, reason } of the 3D face model fitted to the photo, or null
//   avatar.setSpeaking(on)                 // talking: small head movement (eased in/out)
//   avatar.setMouth({open, widthFactor, shape})  // 0..1 mouth opening from the audio; the face follows (styled rigs)
//   avatar.play(name, {strength, quiet})   // talking beats: 'beat_r' | 'beat_l' | 'beat_both'; quiet = never interrupt
//   avatar.setPhotoMatch(0..1)             // styled rigs: how far the photo's skin colour is moved to the body skin tone
//   avatar.wear(look)                      // realistic body: clothes, hats, jewellery, dyed hair (wardrobe.js); avatar.canWear says whether it can
//   avatar.kind                            // 'mannequin' | 'styled' | 'male' | 'female' (maleRig.js, femaleRig.js, loaded from files)
//   avatar.viewScale                       // how high the face is, 1 = the man at standard height: where the face view looks
//
// To swap the stand-in for a photo-based avatar, return the same shape from another
// factory (object3d + joints for JOINT_NAMES + rest). The gestures and animator stay as is.
import { buildRig, JOINT_NAMES } from './rig.js';
import { GESTURES, GESTURE_NAMES, idle } from './gestures.js';
import { easeInOutCubic, lerp } from './ease.js';
import { buildStyledRig } from './styledRig.js';
import { createBlinker, createGaze, talkingHead } from './faceAnim.js';

/** Convenience: an avatar with the stylised rig built from a spec. */
export const createStyledAvatar = (spec) => createAvatar(buildStyledRig(spec));

const INTERRUPT_FADE = 0.3;
const GLANCE_BLINK = 0.4; // share of glances away that come with a blink

export function createAvatar(rig = buildRig()) {
  const { root, joints, rest } = rig;
  const ctx = { reduced: false };
  const lookAt = { want: [0, 0], now: [0, 0], eyes: [0, 0] }; // setLookAt: yaw and pitch the head is turned to, on top of everything else; eyes: how much further the eyes look
  let time = 0;
  let layers = [];

  const talk = { target: 0, k: 0, mouth: { open: 0, widthFactor: 1, shape: 0 } };
  const blinker = createBlinker(), gaze = createGaze();

  function play(name, opts = {}) {
    const gesture = GESTURES[name];
    if (!gesture) return Promise.reject(new Error(`Unknown gesture "${name}"`));
    const quiet = !!opts.quiet;
    // a quiet gesture (a talking beat) never cuts off a gesture the user asked for; it is simply skipped
    if (quiet && layers.some((l) => !l.quiet && l.state !== 'out')) return Promise.resolve();
    for (const l of layers) {
      if (l.state !== 'out') { l.state = 'out'; l.outRate = 1 / (quiet ? 0.2 : INTERRUPT_FADE); l.interrupted = true; }
    }
    return new Promise((resolve) => {
      layers.push({ gesture, pose: rig.poses?.[name] ?? gesture.pose, opts, quiet, t: 0, k: 0, state: 'in', outRate: 1 / gesture.fadeOut, interrupted: false, resolve });
    });
  }

  // setLookAt: the eyes hold the one looked at as they would hold the viewer (they take the turned head and lookAt.eyes as their front)
  const ownGaze = gaze.update;
  gaze.update = (dt, head, reduced) => ownGaze(dt, [head[0] - lookAt.now[0] - lookAt.eyes[0], head[1] - lookAt.now[1] - lookAt.eyes[1]], reduced);

  function advance(layer, dt) {
    const g = layer.gesture;
    layer.t += dt;
    if (layer.state === 'in') {
      layer.k += dt / g.fadeIn;
      if (layer.k >= 1) { layer.k = 1; layer.state = 'hold'; }
    }
    if ((layer.state === 'in' || layer.state === 'hold') && layer.t >= g.duration - g.fadeOut) {
      layer.state = 'out';
    }
    if (layer.state === 'out') layer.k -= dt * layer.outRate;
  }

  function update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    time += dt;

    const base = idle(time, ctx);
    const rot = {};
    for (const n of JOINT_NAMES) rot[n] = base.rot[n] ? [...base.rot[n]] : [0, 0, 0];
    let rootY = 0;

    // talking: head movement, eased in and out
    talk.k += (talk.target - talk.k) * (1 - Math.exp(-dt / 0.25));
    const th = talkingHead(time, talk.k < 0.01 ? 0 : talk.k, talk.mouth.open, ctx.reduced);
    if (th) for (const n in th) for (let i = 0; i < 3; i++) rot[n][i] += th[n][i];

    for (const layer of layers) {
      advance(layer, dt);
      const w = easeInOutCubic(Math.max(0, Math.min(1, layer.k)));
      const pose = layer.pose(layer.t, ctx, layer.opts);
      for (const n in pose.rot) {
        const target = pose.rot[n];
        const cur = rot[n];
        if (!cur) continue;
        cur[0] = lerp(cur[0], target[0], w);
        cur[1] = lerp(cur[1], target[1], w);
        cur[2] = lerp(cur[2], target[2], w);
      }
      if (pose.rootY !== undefined) rootY = lerp(rootY, pose.rootY, w);
    }

    for (const layer of layers) {
      if (layer.state === 'out' && layer.k <= 0) layer.resolve();
    }
    layers = layers.filter((l) => !(l.state === 'out' && l.k <= 0));

    // looking at someone: added after the gestures, so a talking beat does not turn the head back to the front
    lookAt.now = lookAt.now.map((v, i) => v + (lookAt.want[i] - v) * (1 - Math.exp(-dt / 0.3)));
    const [ly, lp] = lookAt.now;
    if (Math.abs(ly) + Math.abs(lp) > 1e-5) {
      rot.spine[1] += 0.2 * ly; rot.neck[1] += 0.3 * ly; rot.head[1] += 0.5 * ly;
      rot.neck[0] += 0.4 * lp; rot.head[0] += 0.6 * lp;
    }

    for (const n of JOINT_NAMES) {
      const r = rest[n];
      const v = rot[n];
      joints[n].rotation.set(r[0] + v[0], r[1] + v[1], r[2] + v[2]);
    }
    root.position.y = rootY;
    const turned = (i) => ['spine', 'neck', 'head'].reduce((sum, n) => sum + rot[n][i], 0);
    const look = gaze.update(dt, [turned(1), turned(0)], ctx.reduced);
    if (gaze.jumped && Math.random() < GLANCE_BLINK) blinker.trigger(); // a glance away often comes with a blink
    rig.setExpression?.({ blink: blinker.update(dt), gaze: look, ...talk.mouth, talk: talk.k * (0.5 + 0.5 * Math.sin(time * 1.7) * Math.sin(time * 0.6)) });
  }

  update(0);

  return {
    object3d: root,
    joints,
    jointNames: [...JOINT_NAMES],
    gestureNames: [...GESTURE_NAMES],
    play,
    update,
    setReducedMotion(v) { ctx.reduced = !!v; },
    kind: rig.kind ?? (rig.applySpec ? 'styled' : 'mannequin'),
    applySpec(spec) { rig.applySpec?.(spec); },
    /** Per-channel linear gains (the colour cast correction at the chosen share) for the photo's face and eyes; null = none. */
    /** The hair measured in the photo (measurements.hair) for hair style 'photo'; null: none. */
    setPhotoHair(m) { rig.setPhotoHair?.(m); },
    setPhotoCast(gains) { rig.setPhotoCast?.(gains); },
    setPhotoFace(opts) { rig.setPhotoFace?.(opts); },
    /** Dress-up (wardrobe.js, realistic body only): clothes, hats, jewellery. */
    wear(look) { rig.wear?.(look); },
    canWear: !!rig.wear,
    setLookAt(angles) { lookAt.want = angles ? [angles.yaw ?? 0, angles.pitch ?? 0] : [0, 0]; lookAt.eyes = angles?.eyes ?? [0, 0]; },
    get viewScale() { return root.scale.y * (rig.faceHeight ?? 1); },
    /** Whether the 3D face model shapes the head ({ used, reason }), or null when there is no photo face (realistic body only). */
    faceShape() { return rig.faceShape?.() ?? null; },
    setPhotoMatch(strength) { rig.setPhotoMatch?.(strength); },
    setSpeaking(on) { talk.target = on ? 1 : 0; },
    setMouth(m) { talk.mouth = { open: m.open ?? 0, widthFactor: m.widthFactor ?? 1, shape: m.shape ?? 0, exact: !!m.exact }; },
    get isPlaying() { return layers.some((l) => !l.quiet); },
  };
}
