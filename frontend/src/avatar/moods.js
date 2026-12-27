// Moods and reactions. A mood stays until another is chosen: a face (faceBones.js channels), a small change of posture that is added to the
// idle and talking movement, and where the eyes go. Choosing one also plays a short matching gesture. Reactions (wave, laugh) are one-off
// gestures with a face of their own. Pure logic (no DOM, no three.js).
//
//   const moods = createMoodMixer();
//   moods.set('happy');                       // or null for none; blends over FADE seconds from whatever was there
//   const { face, rot, gaze } = moods.update(dt, time, { reduced });
import { smoothstep } from './ease.js';
import { wander } from './gestures.js';

const TAU = Math.PI * 2;
export const FADE = 0.6; // seconds from one mood to the next
export const MOOD_NAMES = ['happy', 'surprised', 'angry', 'thinking'];
export const REACTION_NAMES = ['wave', 'laugh'];

/**
 * face: the channels at full mood. pose(time, ctx): joint rotations added to the idle ones (radians; small, so talking beats and gestures still
 * read). gaze: [yaw, pitch] added to where the eyes look (pitch > 0 is down). gesture: played once when the mood is chosen.
 */
export const MOODS = {
  happy: {
    face: { smile: 1, cheek: 0.88, squint: 0.24, browUp: 0.2 },
    gesture: 'mood_happy',
    pose: (t) => ({ spine: [-0.03, 0, 0], neck: [-0.015, 0, 0], head: [-0.04, 0, 0.015 + 0.015 * wander(t, 1.3)], shoulder_l: [0, 0, -0.03], shoulder_r: [0, 0, 0.03] }),
  },
  surprised: {
    face: { browUp: 1, eyeWide: 1, open: 0.32, round: 0.6 },
    gesture: 'mood_surprised',
    pose: () => ({ spine: [-0.05, 0, 0], neck: [-0.04, 0, 0], head: [-0.07, 0, 0], shoulder_l: [-0.1, 0, 0.1], elbow_l: [-0.45, 0, 0], shoulder_r: [-0.1, 0, -0.1], elbow_r: [-0.45, 0, 0] }),
  },
  angry: {
    face: { browDown: 1, frown: 0.55, squint: 0.4, press: 0.7, sneer: 0.35 },
    gesture: 'mood_angry',
    pose: () => ({ spine: [0.05, 0, 0], neck: [0.05, 0, 0], head: [0.08, 0, 0], shoulder_l: [0, 0, 0.07], elbow_l: [-0.35, 0, 0], shoulder_r: [0, 0, -0.07], elbow_r: [-0.35, 0, 0] }),
  },
  thinking: {
    face: { browUpL: 0.75, browDown: 0.25, side: 0.55, press: 0.3, squint: 0.15 },
    gesture: 'think', // the hand to the chin (the realistic bodies have their own arm for it)
    gaze: [0.06, -0.05], // up and to the side the head turns to
    pose: (t) => ({ spine: [0, 0.03, 0], neck: [0, 0.04, 0.03], head: [-0.05, 0.12 + 0.02 * wander(t, 3.1), 0.1] }),
  },
};

// ---- the gestures that go with them: played through avatar.play like any other (not buttons of their own) ----
const mood_happy = {
  duration: 1.8, fadeIn: 0.3, fadeOut: 0.5,
  face: { smile: 1.05, cheek: 0.95, squint: 0.32, browUp: 0.25 },
  pose(t, ctx) { // a little bounce with the hands opening out
    const a = ctx.reduced ? 0.35 : 1, bounce = ctx.reduced ? 0 : Math.abs(Math.sin(TAU * 1.25 * t)) * (1 - smoothstep(1.0, 1.4, t));
    return {
      rootY: 0.012 * bounce,
      rot: {
        shoulder_l: [-0.35 * a, 0, 0.75 * a], elbow_l: [-1.1 * a, 0, 0], wrist_l: [0, 0, 0.25 * a],
        shoulder_r: [-0.35 * a, 0, -0.75 * a], elbow_r: [-1.1 * a, 0, 0], wrist_r: [0, 0, -0.25 * a],
        spine: [-0.05 * a, 0, 0], head: [-0.06 * a, 0, 0.08 * a * Math.sin(TAU * 0.6 * t)],
        knee_l: [0.12 * bounce, 0, 0], knee_r: [0.12 * bounce, 0, 0], hip_l: [-0.06 * bounce, 0, 0], hip_r: [-0.06 * bounce, 0, 0], ankle_l: [-0.06 * bounce, 0, 0], ankle_r: [-0.06 * bounce, 0, 0],
      },
    };
  },
};
const mood_surprised = {
  duration: 1.6, fadeIn: 0.12, fadeOut: 0.6, // a quick start: surprise is sudden
  face: { browUp: 1.1, eyeWide: 1, open: 0.45, round: 0.7 },
  pose(t, ctx) { // a jolt back, hands come up in front of the chest
    const a = ctx.reduced ? 0.35 : 1, jolt = Math.exp(-(((t - 0.15) / 0.18) ** 2));
    return {
      rot: {
        spine: [-(0.08 + 0.05 * jolt) * a, 0, 0], neck: [-0.05 * a, 0, 0], head: [-(0.12 + 0.06 * jolt) * a, 0, 0],
        shoulder_l: [-0.55 * a, 0, 0.3 * a], elbow_l: [-1.55 * a, 0, 0], wrist_l: [0.35 * a, 0, 0],
        shoulder_r: [-0.55 * a, 0, -0.3 * a], elbow_r: [-1.55 * a, 0, 0], wrist_r: [0.35 * a, 0, 0],
      },
    };
  },
};
const mood_angry = {
  duration: 2.0, fadeIn: 0.25, fadeOut: 0.6,
  face: { browDown: 1, frown: 0.7, squint: 0.5, press: 0.8, sneer: 0.5 },
  pose(t, ctx) { // fists in front of the hips that shake, a short shake of the head and a stamp of the right foot
    const a = ctx.reduced ? 0.35 : 1, shake = ctx.reduced ? 0 : Math.sin(TAU * 2.6 * t) * Math.exp(-(((t - 0.7) / 0.35) ** 2)), fists = ctx.reduced ? 0 : 0.12 * Math.sin(TAU * 4 * t) * (1 - smoothstep(1.1, 1.5, t));
    const lift = ctx.reduced ? 0 : Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.25) / 0.45)))); // up and down again by 0.7 s
    return {
      rot: {
        spine: [0.08 * a, 0, 0], neck: [0.05 * a, 0, 0], head: [0.1 * a, 0.14 * shake, 0],
        shoulder_l: [(-0.3 + fists) * a, 0, 0.14 * a], elbow_l: [-1.25 * a, 0, 0], wrist_l: [0.25 * a, 0, 0],
        shoulder_r: [(-0.3 - fists) * a, 0, -0.14 * a], elbow_r: [-1.25 * a, 0, 0], wrist_r: [0.25 * a, 0, 0],
        hip_r: [-0.3 * lift, 0, 0], knee_r: [0.6 * lift, 0, 0], ankle_r: [-0.3 * lift, 0, 0],
      },
    };
  },
};
const laugh = {
  duration: 2.6, fadeIn: 0.25, fadeOut: 0.55,
  face: { smile: 1.1, cheek: 1, squint: 0.6, browUp: 0.25 },
  /** The mouth opens and closes with each "ha" (about 4.5 a second), on top of a wide smile. */
  faceAt: (t) => ({ open: 0.28 + 0.34 * Math.abs(Math.sin(Math.PI * 4.5 * t)) * (1 - smoothstep(1.9, 2.3, t)) }),
  pose(t, ctx) { // the head goes back, the shoulders shake with each "ha", a hand to the belly
    const a = ctx.reduced ? 0.35 : 1, ha = ctx.reduced ? 0 : Math.sin(TAU * 4.5 * t) * (1 - smoothstep(1.9, 2.3, t));
    const back = smoothstep(0, 0.4, t) * (1 - smoothstep(1.6, 2.2, t));
    return {
      rot: {
        spine: [(-0.06 * back + 0.03 * ha) * a, 0, 0], neck: [-0.04 * back * a, 0, 0], head: [(-0.18 * back + 0.04 * ha) * a, 0.06 * a, 0.05 * a],
        shoulder_l: [-0.4 * a, -0.45 * a, (0.12 + 0.03 * ha) * a], elbow_l: [-1.55 * a, 0, 0], wrist_l: [0.2 * a, 0, 0], // the hand on the belly
        shoulder_r: [0, 0, -(0.05 + 0.03 * ha) * a],
      },
    };
  },
};
export const MOOD_GESTURES = { mood_happy, mood_surprised, mood_angry, laugh };

/** The face of a gesture at time t (its face plus anything that moves, such as a laugh's mouth), or null. */
export const gestureFace = (g, t) => (g.face || g.faceAt ? { ...g.face, ...g.faceAt?.(t) } : null);

const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/**
 * Blends between moods. Each mood has its own share that moves towards 1 (the chosen one) or 0 at 1/FADE a second, eased in and out; the shares
 * of two moods crossing over always add up to one, so the face never sags through neutral on the way.
 */
export function createMoodMixer({ fade = FADE } = {}) {
  const k = Object.fromEntries(MOOD_NAMES.map((n) => [n, 0]));
  let target = null;
  return {
    set(name) {
      if (name !== null && !(name in MOODS)) throw new Error(`Unknown mood "${name}"`);
      target = name;
    },
    get mood() { return target; },
    /** The share of each mood now (0..1). */
    get shares() { return Object.fromEntries(MOOD_NAMES.map((n) => [n, easeInOut(k[n])])); },
    update(dt, time, ctx = {}) {
      const step = Math.max(0, dt) / fade;
      for (const n of MOOD_NAMES) k[n] = n === target ? Math.min(1, k[n] + step) : Math.max(0, k[n] - step);
      const face = {}, rot = {}, gaze = [0, 0], body = ctx.reduced ? 0.4 : 1;
      for (const n of MOOD_NAMES) {
        const w = easeInOut(k[n]);
        if (w <= 0) continue;
        const m = MOODS[n];
        for (const c in m.face) face[c] = (face[c] ?? 0) + w * m.face[c];
        for (const [j, v] of Object.entries(m.pose(time, ctx))) { const r = (rot[j] ??= [0, 0, 0]); for (let i = 0; i < 3; i++) r[i] += w * body * v[i]; }
        if (m.gaze) for (let i = 0; i < 2; i++) gaze[i] += w * m.gaze[i] * (ctx.reduced ? 0.5 : 1);
      }
      return { face, rot, gaze };
    },
  };
}
