// The small elephant of light: what she does beyond walking (story/holo/elephant.js). In her own metres, as big as in nature; body.js makes her small.
import { bump, smooth } from './blend.js';

const trunk = (...x) => Object.fromEntries(x.map((v, i) => [`trunk${i + 1}`, Array.isArray(v) ? v : [v, 0, 0]]));
/** Sitting: the hind legs folded under her, the front ones straight, the trunk hanging. */
const SIT = {
  raise: [-0.98, 0.12], b: { hips: [-0.64, 0, 0], neck: [0.46, 0, 0], tail1: [0.7, 0.2, 0] },
  f: { fl: { x: 0, y: 0, z: -0.16, bend: 0, toe: 0 }, fr: { x: 0, y: 0, z: -0.16, bend: 0, toe: 0 }, bl: { x: 0.12, y: 0, z: 0.75, bend: -0.5, toe: 0 }, br: { x: -0.12, y: 0, z: 0.75, bend: -0.5, toe: 0 } },
};
const more = (p, b) => ({ ...p, b: { ...p.b, ...b } });

export const ELEPHANT_PET = {
  scale: 0.21, lines: 800, strength: 1.3, sit: SIT,
  tricks: {
    sit: { seconds: 3.6, pose: () => SIT },
    paw: { seconds: 3.2, pose(t, calm) { const k = smooth(0.2, 1.0, t), s = calm ? 0 : 0.08 * Math.sin(t * 3.4) * k; return { b: { neck: [-0.16 * k, 0, 0], ...trunk([-0.5 * k, 0, s], [-0.55 * k, 0, s], [-0.5 * k, 0, s], [-0.2 * k, 0, s], [0.4 * k, 0, 0]) } }; } }, // the trunk up: a greeting
    spin: { seconds: 3.4, gait: 1.2, pose: (t, calm) => ({ turn: calm ? 0 : 2 * Math.PI * smooth(0.1, 3.2, t), b: { neck: [0, 0.3 * bump(0.1, 3.2, t), 0] } }) },
    speak: { seconds: 2.6, pose(t, calm) { const k = bump(0.1, 2.4, t) ** 0.6, s = calm ? 0 : 0.03 * Math.sin(t * 14) * k; return { raise: [-0.05 * k, -0.05 * k], b: { neck: [-0.22 * k, 0, 0], ear_l: [0, 0.6 * k, 0], ear_r: [0, -0.6 * k, 0], ...trunk(-0.7 * k + s, -0.6 * k, -0.35 * k, -0.15 * k, -0.1 * k) } }; } },
    sleep: { seconds: 9, pose: (t) => more(SIT, { neck: [0.52 + 0.015 * Math.sin(t * 1.3), 0.1, 0], ear_l: [0, 0.02, 0], ear_r: [0, -0.02, 0], ...trunk(0.05, 0.05, 0.1, 0.3, 0.5) }) },
    love: { seconds: 3.6, pose(t, calm) { const s = calm ? 0.3 : 1; return { b: { neck: [-0.06, 0.12 * s * Math.sin(t * 2), 0.06 * s * Math.sin(t * 2)], ...trunk([-0.35, 0, 0.1 * s * Math.sin(t * 2.4)], [-0.3, 0, 0.12 * s * Math.sin(t * 2.4 - 0.4)], [0.1, 0, 0.14 * s * Math.sin(t * 2.4 - 0.8)], 0.4, 0.5) } }; } },
    happy: { seconds: 2, pose(t, calm) { const k = bump(0, 2, t), s = calm ? 0 : Math.sin(t * 7) * k; return { b: { neck: [-0.12 * k, 0, 0.05 * s], ear_l: [0, 0.35 * k + 0.2 * s, 0], ear_r: [0, -0.35 * k - 0.2 * s, 0], ...trunk(-0.3 * k, [-0.35 * k, 0, 0.1 * s], -0.3 * k, 0.1 * k, 0.4 * k) } }; } },
  },
};
