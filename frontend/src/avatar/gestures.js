import { smoothstep } from './ease.js';

const TAU = Math.PI * 2;

/**
 * A breath, 0 (out) .. 1 (in), period 4.2 s: the chest fills in about 40% of the cycle, empties more slowly, and rests a moment before the
 * next breath. A plain sine reads as a machine.
 */
export function breath(time, period = 4.2) {
  const t = ((time / period) % 1 + 1) % 1;
  if (t < 0.4) { const x = t / 0.4; return x * x * (3 - 2 * x); }
  if (t < 0.9) { const x = (t - 0.4) / 0.5; return 1 - x * x * (3 - 2 * x); }
  return 0;
}
/** Slow wander that never repeats exactly: three sines at unrelated speeds, -1..1. */
export const wander = (time, seed = 0) => (Math.sin(0.53 * time + seed) * 0.5 + Math.sin(0.31 * time + 1.7 * seed + 1.3) * 0.33 + Math.sin(0.87 * time + 2.9 * seed + 0.4) * 0.17);

/** The face at rest: a slight smile, the corners up, that also reaches the cheeks and the lids, so nobody stares. A mood, a gesture's own face and speech go over it. */
export const REST_FACE = { smile: 0.6, cheek: 0.46, squint: 0.1, browUp: 0.13 };
/** Always-on layer: breathing and a slight sway, round a relaxed stance: the weight a little on one leg, the head a little to one side. */
export function idle(time, ctx) {
  const m = ctx.reduced ? 0.25 : 1;
  const sway = ctx.reduced ? 0 : 1;
  const b = breath(time) * 2 - 1; // -1 out .. 1 in
  const slow = wander(time, 0), drift = wander(time, 2.1), tilt = wander(time, 4.7);
  return {
    face: REST_FACE,
    rot: {
      hips: [0, 0, 0.012 * slow * sway],
      spine: [0.018 * b * m, 0, -0.01 * slow * sway],
      neck: [-0.008 * b * m, 0.03 * drift * sway, (0.022 + 0.008 * tilt) * sway],
      head: [-0.01 * b * m + 0.012 * wander(time, 6.3) * sway, 0.04 * drift * sway, (0.034 + 0.018 * tilt) * sway], // a slight nod and tilt now and then, as a head at rest is never still
      shoulder_l: [0, 0, 0.014 * b * m],
      shoulder_r: [0, 0, -0.014 * b * m],
      elbow_l: [-0.1, 0, 0],
      elbow_r: [-0.1, 0, 0],
    },
  };
}

const wave = {
  duration: 2.8, fadeIn: 0.4, fadeOut: 0.5,
  face: { smile: 0.92, cheek: 0.72, browUp: 0.35 }, faceMix: 0.7, // a friendly face (moods.js channels); faceMix: how far it takes over from the mood
  pose(t, ctx) {
    const a = ctx.reduced ? 0.4 : 1;
    const osc = Math.sin(TAU * 2.1 * t) * smoothstep(0.35, 0.8, t);
    return {
      rot: {
        shoulder_r: [0, 0, -1.35],
        elbow_r: [0, 0, -(0.95 + 0.4 * a * osc)],
        wrist_r: [0, 0, -0.25 * a * osc],
        spine: [0, -0.05, 0],
        head: [0, 0, -0.06],
      },
    };
  },
};

const nod = {
  duration: 1.7, fadeIn: 0.2, fadeOut: 0.35,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.5 : 1;
    const tt = Math.min(t, 1.25);
    const dip = 0.5 - 0.5 * Math.cos(TAU * 1.6 * tt); // two smooth nods, ends at 0
    return { rot: { head: [0.3 * a * dip, 0, 0], neck: [0.12 * a * dip, 0, 0] } };
  },
};

const think = {
  duration: 3.4, fadeIn: 0.65, fadeOut: 0.65,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.3 : 1;
    const tilt = Math.sin(TAU * t / 3.0) * a;
    return {
      rot: {
        shoulder_r: [-0.8, 0, 0.8],
        elbow_r: [-2.4, 0, 0.5],
        wrist_r: [-0.3, 0, 0],
        spine: [0.04, 0.04, 0],
        neck: [0.05, 0, 0.04],
        head: [0.1, 0.12 + 0.04 * tilt, 0.1 + 0.03 * tilt],
      },
    };
  },
};

const success = {
  duration: 3.2, fadeIn: 0.45, fadeOut: 0.65,
  pose(t, ctx) {
    const hopping = smoothstep(0.4, 0.6, t) * (1 - smoothstep(2.2, 2.4, t));
    const hop = ctx.reduced ? 0 : Math.abs(Math.sin(Math.PI * 2.2 * (t - 0.4))) * hopping;
    const bend = ctx.reduced ? 0 : 0.28 * (1 - hop) * hopping; // knees give on landing
    const cheer = ctx.reduced ? 0 : Math.sin(TAU * 3 * t) * 0.06 * hopping;
    return {
      rootY: 0.06 * hop,
      rot: {
        shoulder_l: [-0.05, 0, 2.75 + cheer],
        shoulder_r: [-0.05, 0, -(2.75 + cheer)],
        elbow_l: [0, 0, 0.15],
        elbow_r: [0, 0, -0.15],
        wrist_l: [0, 0, 0.1],
        wrist_r: [0, 0, -0.1],
        spine: [-0.06, 0, 0],
        head: [-0.15, 0, 0],
        hip_l: [-bend, 0, 0], hip_r: [-bend, 0, 0],
        knee_l: [2 * bend, 0, 0], knee_r: [2 * bend, 0, 0],
        ankle_l: [-bend, 0, 0], ankle_r: [-bend, 0, 0],
      },
    };
  },
};

// ---- fun moves: whole-body, on the beat (2 per second) ----
const swing = (t, per = 1) => Math.sin(TAU * per * t);
const steps = (t, a) => { // the weight goes from foot to foot, knees soft
  const s = swing(t), l = 0.32 * a * Math.max(0, s), r = 0.32 * a * Math.max(0, -s), soft = 0.1 * a;
  return { hip_l: [-l - soft, 0, 0], knee_l: [2 * (l + soft), 0, 0], ankle_l: [-l - soft, 0, 0], hip_r: [-r - soft, 0, 0], knee_r: [2 * (r + soft), 0, 0], ankle_r: [-r - soft, 0, 0] };
};
const dance = {
  duration: 8, fadeIn: 0.4, fadeOut: 0.6,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.35 : 1, s = swing(t), up = Math.abs(swing(t, 1)), side = Math.floor(t / 2) % 2 ? 1 : -1;
    return {
      rootY: ctx.reduced ? 0 : 0.012 * up,
      rot: {
        ...steps(t, a), hips: [0, 0.22 * a * s, 0.07 * a * s], spine: [0.04, -0.14 * a * s, -0.09 * a * s], neck: [0.05 * a * up, 0, 0.04 * a * s], head: [0.1 * a * up, 0.12 * a * side, 0.08 * a * s],
        shoulder_l: [-0.55 - 0.3 * a * s, 0, 0.55 + 0.25 * a * s], elbow_l: [-1.5 + 0.35 * a * s, 0, 0], shoulder_r: [-0.55 + 0.3 * a * s, 0, -0.55 + 0.25 * a * s], elbow_r: [-1.5 - 0.35 * a * s, 0, 0],
      },
    };
  },
};
const disco = {
  duration: 6, fadeIn: 0.35, fadeOut: 0.6,
  pose(t, ctx) { // one arm points to the ceiling, then across to the floor; the other hand on the hip
    const a = ctx.reduced ? 0.4 : 1, k = smoothstep(-0.35, 0.35, swing(t, 0.5));
    return {
      rot: {
        ...steps(t, 0.8 * a), hips: [0, 0.1 * a, 0.09 * a * swing(t)], spine: [0, lerpTo(-0.15, 0.2, k) * a, -0.08 * a * swing(t)], head: [lerpTo(0.12, -0.18, k) * a, lerpTo(0.2, -0.25, k) * a, 0],
        shoulder_r: [-0.35, 0, lerpTo(0.35, -2.55, k)], elbow_r: [-0.15, 0, 0], shoulder_l: [0.35, 0, 0.75], elbow_l: [-1.65, 0, 0],
      },
    };
  },
};
const bow = {
  duration: 2.8, fadeIn: 0.5, fadeOut: 0.6,
  pose(t, ctx) {
    const d = smoothstep(0.2, 0.9, t) * (1 - smoothstep(1.7, 2.3, t)) * (ctx.reduced ? 0.6 : 1);
    return { rot: { spine: [0.6 * d, 0, 0], neck: [0.18 * d, 0, 0], head: [0.15 * d, 0, 0], shoulder_r: [-0.75 * d, 0, 0.35 * d], elbow_r: [-1.75 * d, 0, 0], shoulder_l: [0.25 * d, 0, 0.3 * d] } };
  },
};
const robot = {
  duration: 6, fadeIn: 0.3, fadeOut: 0.5,
  pose(t, ctx) { // stops on every half beat, as a machine
    const a = ctx.reduced ? 0.4 : 1, n = Math.floor(t * 2), f = smoothstep(0, 0.25, t * 2 - n), at = (list) => lerpTo(list[(n + 3) % 4], list[n % 4], f);
    return {
      rot: {
        hips: [0, 0, 0], spine: [0, a * at([0.3, 0, -0.3, 0]), 0], head: [0, a * at([-0.4, 0.4, 0.4, -0.4]), 0],
        shoulder_l: [at([0, 0, -0.1, -0.1]), 0, 0.5], elbow_l: [at([-1.57, -0.2, -1.57, -2.1]), 0, 0], shoulder_r: [at([-0.1, -0.1, 0, 0]), 0, -0.5], elbow_r: [at([-0.2, -1.57, -2.1, -1.57]), 0, 0],
      },
    };
  },
};
const lerpTo = (a, b, k) => a + (b - a) * k;

// ---- talking: small hand beats on sentence ends and emphasised words (played by the speech code, not listed as buttons) ----
// pose(t, ctx, opts): opts.strength 0..1 scales the movement. The downstroke lands ~0.2 s in, which is where the speech
// code aims the stressed word (it fires beats slightly early).
const stroke = (t) => Math.exp(-(((t - 0.2) / 0.1) ** 2)); // 0..1 bump around the downstroke

function beatPose(sides) {
  return (t, ctx, opts = {}) => {
    const s = Math.max(0, Math.min(1, opts.strength ?? 0.7)) * (ctx.reduced ? 0.4 : 1);
    const d = stroke(t);
    const rot = { head: [0.07 * s * d, 0, 0] };
    for (const side of sides) {
      const k = side === 'l' ? 1 : -1; // left arm raises with +z, right with -z
      rot[`shoulder_${side}`] = [-0.45 * s, 0, k * 0.2 * s];
      rot[`elbow_${side}`] = [-(1.15 - 0.4 * d) * s - 0.1 * (1 - s), 0, k * 0.1 * s];
      rot[`wrist_${side}`] = [0.25 * s * d, 0, 0];
    }
    return { rot };
  };
}
const beat_r = { duration: 0.8, fadeIn: 0.14, fadeOut: 0.34, pose: beatPose(['r']) };
const beat_l = { duration: 0.8, fadeIn: 0.14, fadeOut: 0.34, pose: beatPose(['l']) };
const beat_both = { duration: 0.85, fadeIn: 0.14, fadeOut: 0.36, pose: beatPose(['l', 'r']) };

export const TALK_GESTURES = { beat_r, beat_l, beat_both };
export const TALK_GESTURE_NAMES = Object.keys(TALK_GESTURES);
export const GESTURES = { wave, nod, think, success, dance, disco, robot, bow, ...TALK_GESTURES };
export const GESTURE_NAMES = ['wave', 'nod', 'think', 'success', 'dance', 'disco', 'robot', 'bow']; // the buttons
