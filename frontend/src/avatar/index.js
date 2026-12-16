// Avatar module - the ONLY thing the rest of the app talks to.
//
//   const avatar = createAvatar();
//   scene.add(avatar.object3d);            // add to a Three.js scene
//   avatar.jointNames                      // ['hips', 'spine', ...] named joints
//   avatar.gestureNames                    // ['wave', 'nod', 'think', 'success']
//   avatar.play('wave')                    // Promise, resolves when the avatar is back at idle
//   avatar.setReducedMotion(true)          // honour prefers-reduced-motion
//   avatar.update(dtSeconds)               // call every frame
//   avatar.applySpec(spec)                 // styled rigs only: live-update colours and proportions
//   avatar.setPhotoFace({texture, landmarks} | null)  // styled rigs only: project the photo face
//   avatar.kind                            // 'mannequin' | 'styled'
//
// To swap the stand-in for a photo-based avatar, return the same shape from another
// factory (object3d + joints for JOINT_NAMES + rest). The gestures and animator stay as is.
import { buildRig, JOINT_NAMES } from './rig.js';
import { GESTURES, GESTURE_NAMES, idle } from './gestures.js';
import { easeInOutCubic, lerp } from './ease.js';
import { buildStyledRig } from './styledRig.js';

/** Convenience: an avatar with the stylised rig built from a spec. */
export const createStyledAvatar = (spec) => createAvatar(buildStyledRig(spec));

const INTERRUPT_FADE = 0.3;

export function createAvatar(rig = buildRig()) {
  const { root, joints, rest } = rig;
  const ctx = { reduced: false };
  let time = 0;
  let layers = [];

  function play(name) {
    const gesture = GESTURES[name];
    if (!gesture) return Promise.reject(new Error(`Unknown gesture "${name}"`));
    for (const l of layers) {
      if (l.state !== 'out') { l.state = 'out'; l.outRate = 1 / INTERRUPT_FADE; l.interrupted = true; }
    }
    return new Promise((resolve) => {
      layers.push({ gesture, t: 0, k: 0, state: 'in', outRate: 1 / gesture.fadeOut, interrupted: false, resolve });
    });
  }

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

    for (const layer of layers) {
      advance(layer, dt);
      const w = easeInOutCubic(Math.max(0, Math.min(1, layer.k)));
      const pose = layer.gesture.pose(layer.t, ctx);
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

    for (const n of JOINT_NAMES) {
      const r = rest[n];
      const v = rot[n];
      joints[n].rotation.set(r[0] + v[0], r[1] + v[1], r[2] + v[2]);
    }
    root.position.y = rootY;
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
    kind: rig.applySpec ? 'styled' : 'mannequin',
    applySpec(spec) { rig.applySpec?.(spec); },
    setPhotoFace(opts) { rig.setPhotoFace?.(opts); },
    get isPlaying() { return layers.length > 0; },
  };
}
