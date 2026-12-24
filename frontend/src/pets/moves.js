// How a pet moves: numbers for the whole body at a moment (a "pose"), which rig.js puts on the bones. The feet are places on the ground, and the legs
// reach for them, so a sitting or walking animal stands on its feet. No three.js here. docs/PETS.md.
const TAU = 2 * Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (a, b, v) => (v <= a || v >= b ? 0 : Math.sin((Math.PI * (v - a)) / (b - a)) ** 2);

/** Everything a pose can say. Metres and radians, added to the animal standing at rest; a foot: x, y, z, and 0..1 how far it is drawn up to the body. */
export const REST = Object.freeze({
  y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, bend: 0, twist: 0, neck: 0, nod: 0, look: 0, tilt: 0, ears: 0, tail: 0, wag: 0, curl: 0, open: 1, mouth: 0, tongue: 0, up: 0, turn: 0, tumble: 0,
  fl: [0, 0, 0, 0], fr: [0, 0, 0, 0], bl: [0, 0, 0, 0], br: [0, 0, 0, 0],
});
const KEYS = Object.keys(REST);
/** a on its way to b: 0 is a, 1 is b. What b does not say stays as in a. */
export function mix(a, b, k) {
  if (k <= 0) return a;
  const out = { ...a };
  for (const n of KEYS) { if (b[n] === undefined) continue; out[n] = typeof a[n] === 'number' ? a[n] + (b[n] - a[n]) * k : a[n].map((v, i) => v + (b[n][i] - v) * k); }
  return out;
}

/**
 * The poses of one animal, from its measures: hips and front: heights of the hips and of the front legs' joint; back: how far the front legs stand before the hips;
 * drop: how much lower than the hips that joint is; leg: the length of a front leg; paw: how high a paw is; thick: from the hips' joint down to the belly.
 */
export function posesFor(m) {
  const low = m.thick * 0.78 - m.hips;
  let pitch = 0; // as upright as the front legs can reach the ground
  const joint = (p, y) => m.hips + y - m.drop * Math.cos(p) + m.back * Math.sin(p);
  while (pitch < 1.15 && joint(pitch + 0.01, low) - m.paw < m.leg * 0.985) pitch += 0.01;
  const ahead = m.back * Math.cos(pitch) + m.drop * Math.sin(pitch), fold = m.leg * 0.42;
  const sit = { ...REST, y: low, z: 0.1 * m.back, pitch: -pitch, neck: pitch * 0.55, nod: pitch * 0.4, tail: pitch - 0.8, fl: [0, 0, ahead + 0.1 * m.back - m.back, 0], fr: [0, 0, ahead + 0.1 * m.back - m.back, 0], bl: [0.35 * fold, 0, fold, 0], br: [-0.35 * fold, 0, fold, 0] };
  const down = m.thick * 0.9 - m.hips, lie = { ...REST, y: down, neck: -0.18, nod: 0.12, tail: -0.75, fl: [0, 0, m.leg * 0.8, 0], fr: [0, 0, m.leg * 0.8, 0], bl: [0.45 * fold, 0, fold * 0.9, 0], br: [-0.45 * fold, 0, fold * 0.9, 0] };
  const sleep = { ...lie, neck: 0.42, nod: 0.12, open: 0, ears: 0.25 };
  const beg = { ...sit, pitch: -1.28, neck: 0.75, nod: 0.45, tail: 0.5, fl: [0, 0, 0, 1], fr: [0, 0, 0, 1] };
  const tuck = [0, 0, 0, 0.75], air = { fl: tuck, fr: tuck, bl: tuck, br: tuck };

  /** name -> { seconds, base: what it does it from, pose (t, calm) }. calm: for people who asked for less motion. */
  const tricks = {
    sit: { seconds: 3.4, pose: () => sit },
    beg: { seconds: 3, pose: (t, calm) => ({ ...beg, nod: beg.nod + (calm ? 0 : 0.08 * Math.sin(t * 7)), wag: calm ? 0 : 0.5 * Math.sin(t * 14) }) },
    paw: { seconds: 3, pose(t, calm) { const k = smooth(0.35, 0.7, t), s = calm ? 0 : Math.sin(t * 9) * 0.12; return { ...sit, tilt: 0.16 * k, look: -0.1 * k, roll: 0.05 * k, wag: calm ? 0 : 0.6 * Math.sin(t * 13), fr: [0, m.leg * (0.5 + s) * k, sit.fr[2] + m.leg * 0.62 * k, 0] }; } },
    spin: { seconds: 1.9, gait: 1, pose: (t, calm) => ({ ...REST, turn: calm ? 0 : TAU * smooth(0.1, 1.75, t) * 2, twist: calm ? 0 : 0.35 * bump(0.1, 1.75, t), look: 0.35 * bump(0.1, 1.75, t), tail: 0.35, tongue: 0.7 }) },
    jump: { seconds: 1.5, pose(t, calm) {
      const crouch = bump(0, 0.42, t) + 0.7 * bump(0.92, 1.3, t), a = clamp((t - 0.3) / 0.62), h = calm ? 0 : 4 * a * (1 - a);
      return { ...mix({ ...REST, tail: 0.45, tongue: 0.6 }, { ...REST, ...air }, h * 0.8), y: -0.3 * m.leg * crouch, up: m.hips * 0.95 * h, pitch: (a > 0 && a < 1 ? 0.5 * (a - 0.45) : 0) * h, ears: 0.6 * h };
    } },
    roll: { seconds: 3.2, pose(t, calm) { const k = bump(0.55, 2.35, t) ** 0.4; return { ...mix(lie, { ...lie, neck: 0.8, nod: 0.25, fl: [0, 0, 0, 0.8], fr: [0, 0, 0, 0.8], bl: [0, 0, 0, 0.7], br: [0, 0, 0, 0.7] }, k), tumble: calm ? 0 : TAU * smooth(0.55, 2.35, t), tongue: 0.6 * k }; } },
    speak: { seconds: 1.7, pose(t) { const k = bump(0.2, 0.62, t) + bump(0.75, 1.17, t); return { ...REST, neck: -0.12 - 0.14 * k, nod: -0.2 * k, mouth: k, ears: 0.25 * k, bend: -0.05 * k, wag: 0.5 * Math.sin(t * 13), y: 0.012 * k }; } },
    sleep: { seconds: 9, pose: (t) => ({ ...sleep, bend: 0.03 * Math.sin(t * 1.9) }) },
    love: { seconds: 3.6, pose(t, calm) { const s = calm ? 0 : 1; return { ...mix(REST, sit, m.keen ? 0 : 1), neck: (m.keen ? 0 : sit.neck) - 0.12, nod: (m.keen ? 0 : sit.nod) - 0.2, tilt: 0.12 * Math.sin(t * 3.2), open: 0.25, ears: 0.55, yaw: 0.07 * s * Math.sin(t * 9), wag: 0.85 * s * Math.sin(t * 15), tail: m.keen ? 0.3 : -0.5, tongue: m.keen ? 0.8 : 0 }; } },
    happy: { seconds: 1.7, pose(t, calm) { const h = calm ? 0 : Math.abs(Math.sin(t * 7.4)) * bump(0, 1.7, t); return { ...REST, up: 0.1 * m.leg * h, pitch: -0.1 * h, wag: calm ? 0.2 : 0.9 * Math.sin(t * 17), tail: 0.4, tongue: 0.8, ears: 0.3 * h }; } },
  };
  return { sit, lie, sleep, tricks, still: { ...REST } };
}

/** The feet and the body of a walk. gone: metres; stride: metres for one round of the four feet; k: 0 stands, 1 walks. hop: both hind feet together, then both front feet. */
export function walk(gone, stride, k, { hop = false, lift = 0.05, calm = false } = {}) {
  const at = ((gone / stride) % 1 + 1) % 1, carry = hop ? 0.42 : 0.54, out = {}, b = hop ? Math.max(0, Math.sin(TAU * (at - 0.36))) : Math.abs(Math.sin(TAU * at)), s = calm ? 0.4 : 1;
  for (const [leg, late] of Object.entries(hop ? { bl: 0, br: 0.03, fl: 0.46, fr: 0.52 } : { fl: 0, br: 0.03, fr: 0.5, bl: 0.53 })) {
    const a = (at + late) % 1, reach = (stride * carry) / 2, f = (a - carry) / (1 - carry);
    out[leg] = a < carry ? [0, 0, (reach - (2 * reach * a) / carry) * k, 0] : [0, lift * Math.sin(Math.PI * f) * k, (-reach + 2 * reach * (f * f * (3 - 2 * f))) * k, 0]; // on the ground it stays where it is, then it swings forward
  }
  return { ...out, y: (hop ? 0 : 0.008 * b - 0.006) * k * s, up: (hop ? 0.05 * b : 0) * k * s, pitch: (hop ? 0.16 * Math.sin(TAU * (at - 0.3)) : 0) * k * s, roll: (hop ? 0 : 0.03 * Math.sin(TAU * at)) * k * s, twist: (hop ? 0 : 0.05 * Math.sin(TAU * at)) * k * s, nod: 0.05 * Math.sin(TAU * 2 * at) * k * s };
}
