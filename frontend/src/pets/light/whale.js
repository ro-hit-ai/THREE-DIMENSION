// The small whale of light (story/holo/whale.js): it does not walk but swims along, at the height of one's shoulder, and comes down to the hand to be stroked. In its own metres; body.js makes it small.
import { bump, smooth } from './blend.js';

const beat = (t, k) => ({ back1: [0.2 * k * Math.sin(t * 5), 0, 0], back2: [0.3 * k * Math.sin(t * 5 - 0.7), 0, 0], stock: [0.36 * k * Math.sin(t * 5 - 1.3), 0, 0], fluke: [0.5 * k * Math.sin(t * 5 - 2), 0, 0] });
export const WHALE_PET = {
  scale: 0.085, lines: 1100, strength: 1.35, floats: 1.32, hand: 0.98,
  tricks: {
    paw: { seconds: 3, pose(t, calm) { const k = smooth(0.1, 0.6, t), s = calm ? 0 : 0.28 * Math.sin(t * 5); return { b: { mid: [-0.12 * k, 0, 0.22 * k], fin_l: [0, -0.2 * k, (0.75 + s) * k], fin_r: [0, 0.1 * k, -0.1 * k] } }; } }, // a fin up
    spin: { seconds: 3, pose: (t, calm) => ({ turn: calm ? 0 : 2 * Math.PI * smooth(0.1, 2.8, t), b: { mid: [0, 0, -0.35 * bump(0.1, 2.8, t)], back1: [0, 0.3 * bump(0.1, 2.8, t), 0], ...(calm ? {} : beat(t, bump(0.1, 2.8, t))) } }) },
    roll: { seconds: 3.2, pose: (t, calm) => ({ tumble: calm ? 0 : 2 * Math.PI * smooth(0.2, 2.8, t), b: { fin_l: [0, 0, -0.35 * bump(0.1, 2.9, t)], fin_r: [0, 0, 0.35 * bump(0.1, 2.9, t)] } }) },
    jump: { seconds: 2.4, pose(t, calm) { const a = Math.max(0, Math.min(1, (t - 0.35) / 1.75)), h = calm ? 0 : 4 * a * (1 - a), tip = calm ? 0 : Math.cos(a * Math.PI) * bump(0.2, 2.25, t) ** 0.5; return { up: 4.2 * h - (calm ? 0 : 1.2 * bump(0, 0.7, t)), b: { mid: [-0.85 * tip, 0, 0], ...beat(t, 0.7 * bump(0, 1.4, t)) } }; } },
    speak: { seconds: 3, pose(t) { const k = bump(0.1, 2.8, t); return { b: { mid: [-0.2 * k, 0, 0], head: [-0.14 * k, 0.05 * Math.sin(t * 2) * k, 0], fin_l: [0, 0, 0.3 * k], fin_r: [0, 0, -0.3 * k] } }; } },
    sleep: { seconds: 9, pose: (t) => ({ up: -2.5 * smooth(0, 2.5, t) * smooth(9, 7, t), b: { mid: [0.12, 0, 0.05 * Math.sin(t * 0.8)], fin_l: [0, 0, -0.35], fin_r: [0, 0, 0.35], back1: [0.08, 0, 0], back2: [0.1, 0, 0] } }) },
    love: { seconds: 3.6, pose(t, calm) { const s = calm ? 0.3 : 1; return { b: { mid: [-0.06, 0, 0.3 * s * Math.sin(t * 1.9)], fin_l: [0, 0, 0.2], fin_r: [0, 0, -0.2] } }; } },
    happy: { seconds: 2, pose(t, calm) { const k = bump(0, 2, t); return { up: calm ? 0 : 0.7 * Math.sin(t * 6) * k, b: { mid: [-0.1 * k, 0, 0.2 * (calm ? 0 : Math.sin(t * 6)) * k], fin_l: [0, 0, 0.45 * k], fin_r: [0, 0, -0.45 * k], ...(calm ? {} : beat(t, 0.6 * k)) } }; } },
  },
};
