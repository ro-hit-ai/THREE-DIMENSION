// Gestures that go with words (speech/act.js picks them), and pointing at something beside the avatar (the presenter). Not buttons in Moves.
// Same shape as gestures.js, and besides: fingers: { l, r } how far each finger is bent (fingers.js), and act: true: they carry meaning, so the
// small talking beats leave them alone. Pure logic.
import { smoothstep } from './ease.js';
import { GESTURES } from './gestures.js';

const TAU = Math.PI * 2;
const OPEN = [-0.1, -0.12, -0.1, -0.08, -0.05];
const k = (side) => (side === 'l' ? 1 : -1); // the left arm goes out with +z, the right with -z

/** The hand up beside the shoulder, palm to the viewer, with so many fingers up. */
function count(n) {
  const up = [n >= 5, n >= 1, n >= 2, n >= 3, n >= 4];
  const fingers = up.map((on, i) => (on ? -0.08 : i ? 1 : 1.1));
  return {
    act: true, duration: 1.7, fadeIn: 0.32, fadeOut: 0.4,
    pose(t, ctx) {
      const tap = ctx.reduced ? 0 : Math.exp(-(((t - 0.42) / 0.12) ** 2)); // a small tap in the air, on the word
      return { rot: { shoulder_r: [-0.42, 0, -0.32], elbow_r: [-2.02 + 0.12 * tap, 1.35, 0], wrist_r: [0.1, 0, 0], head: [0.03 * tap, -0.04, 0] }, fingers: { r: fingers } };
    },
  };
}

const shrug = {
  act: true, duration: 1.7, fadeIn: 0.28, fadeOut: 0.5,
  face: { browUp: 0.7, press: 0.35, frown: 0.25 }, faceMix: 0.7,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.6 : 1, lift = 1 + (ctx.reduced ? 0 : 0.12 * Math.exp(-(((t - 0.45) / 0.18) ** 2)));
    const arm = (s) => ({ [`shoulder_${s}`]: [-0.12 * a, k(s) * 0.55 * a, k(s) * 0.3 * a * lift], [`elbow_${s}`]: [-1.4 * a * lift, k(s) * 1.35 * a, 0], [`wrist_${s}`]: [0.2 * a, 0, 0] });
    return { rot: { ...arm('l'), ...arm('r'), spine: [-0.03, 0, 0], neck: [0.03, 0, 0.05 * a], head: [0.02, 0, 0.13 * a] }, fingers: { l: OPEN, r: OPEN } };
  },
};

const open = { // "welcome, everyone": both hands open towards the people
  act: true, duration: 2.1, fadeIn: 0.42, fadeOut: 0.6,
  face: { smile: 0.88, cheek: 0.68, browUp: 0.3 }, faceMix: 0.6,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.6 : 1, wide = smoothstep(0.1, 0.9, t);
    const arm = (s) => ({ [`shoulder_${s}`]: [-0.4 * a, k(s) * (0.2 + 0.3 * wide) * a, k(s) * (0.3 + 0.22 * wide) * a], [`elbow_${s}`]: [-0.95 * a, k(s) * 1.1 * a, 0], [`wrist_${s}`]: [0.15 * a, 0, 0] });
    return { rot: { ...arm('l'), ...arm('r'), spine: [-0.03, 0, 0], head: [-0.03, 0, 0.03] }, fingers: { l: OPEN, r: OPEN } };
  },
};

const shake = {
  act: true, duration: 1.3, fadeIn: 0.18, fadeOut: 0.35,
  pose(t, ctx) {
    const turn = Math.sin(TAU * 1.75 * Math.min(t, 1.143)) * (ctx.reduced ? 0.5 : 1); // two turns, ends at 0
    return { rot: { head: [0.02, 0.2 * turn, 0], neck: [0, 0.07 * turn, 0] } };
  },
};

/** The arm out to the side and a little up, the head halfway to what it shows; held for about 1.6 s. */
const point = (s) => ({
  act: true, duration: 2.65, fadeIn: 0.45, fadeOut: 0.6,
  pose(t, ctx) {
    const move = ctx.reduced ? 0 : 0.03 * Math.sin(TAU * 0.6 * t);
    return {
      rot: { [`shoulder_${s}`]: [-0.12, 0, k(s) * (1.5 + move)], [`elbow_${s}`]: [-0.1, 0, k(s) * 0.22], [`wrist_${s}`]: [0, 0, k(s) * -0.05], spine: [0, k(s) * 0.06, k(s) * -0.02], neck: [0, k(s) * 0.14, 0], head: [-0.02, k(s) * 0.34, 0] },
      fingers: { [s]: [0.55, -0.12, 0.8, 0.9, 0.95] },
    };
  },
});

export const ACT_GESTURES = {
  hello: { ...GESTURES.wave, act: true, duration: 2.1, fadeIn: 0.35 }, // a shorter wave: the talking goes on
  yes: { ...GESTURES.nod, act: true, duration: 1.0, fadeOut: 0.3 },
  shake, shrug, open, count_1: count(1), count_2: count(2), count_3: count(3), count_4: count(4), count_5: count(5), point_l: point('l'), point_r: point('r'),
};

/** Short feelings in the face while a sentence is said: moods.js channels. */
export const FEELINGS = {
  glad: { smile: 0.95, cheek: 0.8, squint: 0.18, browUp: 0.2 },
  sorry: { frown: 0.6, browUp: 0.35, press: 0.2, squint: 0.1 },
};
