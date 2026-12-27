// The small lion of light: what he does beyond walking and lying down (story/holo/lion.js). In his own metres, as big as in nature; body.js makes him small.
import { bump, smooth } from './blend.js';

/** Sitting: upright on his front legs, the hind paws under him, the tail round to one side. */
const SIT = {
  raise: [-0.43, 0.1], b: { hips: [-0.62, 0, 0], chest: [0.02, 0, 0], neck: [0.2, 0, 0], head: [0.36, 0, 0], tail1: [1.0, 0.5, 0], tail2: [0.62, 0.55, 0], tail3: [0.1, 0.5, 0] },
  f: { fl: { x: 0, y: 0, z: -0.05, bend: 0, toe: 0 }, fr: { x: 0, y: 0, z: -0.05, bend: 0, toe: 0 }, bl: { x: 0.07, y: 0, z: 0.36, bend: -1.2, toe: 0 }, br: { x: -0.07, y: 0, z: 0.36, bend: -1.2, toe: 0 } },
};
const more = (p, { b = {}, f = {}, ...rest }) => ({ ...p, ...rest, b: { ...p.b, ...b }, f: { ...p.f, ...f } });

export const LION_PET = {
  scale: 0.4, chest: [0, 0.4, 0.05], lines: 900, strength: 1.45, sit: SIT, love: 'sit',
  tricks: {
    sit: { seconds: 3.4, pose: () => SIT },
    paw: { seconds: 3, pose(t, calm) { const k = smooth(0.35, 0.8, t), s = calm ? 0 : 0.05 * Math.sin(t * 5); return more(SIT, { b: { neck: [0.2, 0, 0.06 * k], head: [0.3, 0.1 * k, 0.12 * k], chest: [0.02, 0, 0.05 * k] }, f: { fr: { x: 0.02 * k, y: (0.44 + s) * k, z: -0.05 + 0.3 * k, bend: -0.55 * k, toe: -0.2 * k } } }); } },
    spin: { seconds: 2.4, gait: 1.1, pose: (t, calm) => ({ turn: calm ? 0 : 2 * Math.PI * smooth(0.1, 2.2, t), b: { chest: [0, 0.22 * bump(0.1, 2.2, t), 0], neck: [0.1, 0.35 * bump(0.1, 2.2, t), 0] } }) },
    jump: { seconds: 1.6, pose(t, calm) {
      const down = bump(0, 0.5, t) + 0.8 * bump(1.0, 1.45, t), a = Math.max(0, Math.min(1, (t - 0.36) / 0.68)), h = calm ? 0 : 4 * a * (1 - a), tip = calm ? 0 : 0.42 * (a - 0.45) * (a > 0 && a < 1 ? 1 : 0);
      return { up: 0.62 * h, raise: [-0.16 * down, 0], b: { hips: [tip, 0, 0], neck: [-0.1 - tip * 0.5, 0, 0], head: [0.1, 0, 0], tail1: [-0.55 * h, 0, 0] }, f: { fl: { x: 0, y: 0.2 * h, z: 0.24 * h, bend: -0.5 * h, toe: 0 }, fr: { x: 0, y: 0.18 * h, z: 0.18 * h, bend: -0.5 * h, toe: 0 }, bl: { x: 0, y: 0.1 * h, z: -0.22 * h, bend: 0.5 * h, toe: 0.4 * h }, br: { x: 0, y: 0.08 * h, z: -0.26 * h, bend: 0.5 * h, toe: 0.4 * h } } };
    } },
    speak: { seconds: 2.4, pose(t, calm) { const k = bump(0.15, 2.1, t) ** 0.6, s = calm ? 0 : 0.03 * Math.sin(t * 15) * k; return { raise: [-0.03 * k, 0.03 * k], b: { neck: [-0.32 * k, 0, 0], head: [-0.12 * k + s, 0, 0], chest: [-0.05 * k, 0, 0], tail1: [-0.2 * k, 0, 0] } }; } },
    sleep: { seconds: 9, lie: true, pose: (t) => ({ b: { neck: [0.5 + 0.02 * Math.sin(t * 1.6), 0.25, 0], head: [0.05, 0.1, 0.12] } }) },
    love: { seconds: 3.6, pose(t, calm) { const s = calm ? 0.3 : 1; return more(SIT, { b: { neck: [0.02, 0.16 * s * Math.sin(t * 2.6), 0.1], head: [0.12, 0.12 * s * Math.sin(t * 2.6 + 0.4), 0.2 * s * Math.sin(t * 2.6)], tail2: [0.62, 0.55 + 0.3 * s * Math.sin(t * 3), 0] } }); } },
    happy: { seconds: 1.7, pose(t, calm) { const h = calm ? 0 : Math.abs(Math.sin(t * 5.6)) * bump(0, 1.7, t); return { up: 0.09 * h, b: { neck: [-0.18 * bump(0, 1.7, t), 0, 0], head: [0.05, 0, 0.1 * Math.sin(t * 5.6) * bump(0, 1.7, t)], tail1: [-0.3 * bump(0, 1.7, t), 0.25 * Math.sin(t * 6), 0] } }; } },
  },
};
