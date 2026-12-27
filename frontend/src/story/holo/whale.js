// The whale under the roof of the circus: a humpback, 11 m long, with its long white flippers. Its middle is at 0. Only its build, its colours and how it swims; animals.js makes it.
import * as THREE from 'three';
import { ball, both, leaf, limb } from './build.js';

const C = { back: '#5f7386', side: '#7f93a4', belly: '#dfe3e2', fin: '#e9ecea', dark: '#2c3944', eye: '#20160e' };
const mixed = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).getHexString()}`;
const joints = { mid: [0, 0, 0.6], head: [0, 0, 2.1], back1: [0, 0.05, -1.1], back2: [0, 0.1, -2.5], stock: [0, 0.12, -3.8], fluke: [0, 0.12, -4.75], fin_l: [0.88, -0.42, 1.65], fin_r: [-0.88, -0.42, 1.65] };
const parents = { mid: null, head: 'mid', back1: 'mid', back2: 'back1', stock: 'back2', fluke: 'stock', fin_l: 'mid', fin_r: 'mid' };
const body = [
  ball('mid', [0, 0, 1.0], [1.06, 1.02, 2.5], 0.4), limb('back1', [0, 0.02, -0.3], [0, 0.08, -2.4], 0.9, 0.5, 0.5), limb('back2', [0, 0.08, -2.4], [0, 0.12, -3.8], 0.5, 0.25, 0.3), limb('stock', [0, 0.12, -3.8], [0, 0.12, -4.75], 0.25, 0.13, 0.2),
  ball('head', [0, 0.02, 2.75], [0.84, 0.58, 1.6], 0.3), limb('head', [0, 0.02, 3.4], [0, -0.17, 4.95], 0.44, 0.15, 0.3), ball('head', [0, -0.4, 2.5], [0.93, 0.62, 1.7], 0.3), limb('head', [0, -0.42, 3.5], [0, -0.31, 4.98], 0.44, 0.16, 0.2), // the narrow upper jaw, and the full lower one
  limb('back1', [0, 0.72, -1.15], [0, 0.98, -1.62], 0.2, 0.06, 0.25), ...both((s, x) => [limb('mid', [0.72 * x, -0.4, 1.7], [0.98 * x, -0.48, 1.55], 0.3, 0.2, 0.2)]),
];

export const WHALE = {
  light: 'pale', shine: { lines: 95 }, scale: 1 / 9, soft: 0.42, speed: 1.1, gaze: [0, 0, 3.6], turns: 0.4, quick: 0.5, joints, parents,
  skins: [{ pieces: body, cell: 0.165 }],
  paint: (p, n) => mixed(mixed(C.side, C.back, n[1] * 1.6), C.belly, (-n[1] - 0.05) * 1.8 * Math.min(1, Math.max(0, (p[2] + 2.6) / 1.6))),
  parts(onSkin) {
    const out = [];
    for (const [bone, x] of [['fin_l', 1], ['fin_r', -1]]) { // the flippers: a third of its length, bumps along the front edge
      const at = (u, v, up) => { const wide = 0.62 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.76 * u)) ** 0.7 + 0.05, bump = 0.045 * Math.sin(u * 30) ** 2 * (v > 0.9 ? 1 : 0), thick = 0.11 * (1 - 0.75 * u) * Math.sin(Math.PI * v); return [x * (0.82 + 2.75 * u - 0.25 * u * u), -0.46 - 0.62 * u - 0.12 * u * u + up * thick, 1.62 - 1.0 * u * u - 0.25 * u + wide * (v - 0.55) + bump]; };
      for (const up of [1, -1]) out.push({ bone, geometry: leaf(18, 6, (u, v) => at(u, v, up), up * x < 0), paint: (p) => (up > 0 && Math.abs(p[0]) < 1.5 ? C.side : C.fin) });
      const e = new THREE.SphereGeometry(0.075, 10, 8).translate(0.86 * x, -0.12, 2.75); out.push({ bone: 'head', geometry: e, paint: () => C.eye });
    }
    // the fluke: two swept halves with a notch between them
    for (const up of [1, -1]) out.push({ bone: 'fluke', geometry: leaf(24, 5, (a, v) => { const u = a * 2 - 1, s = Math.abs(u), front = -4.5 - 1.0 * s ** 1.35, back = -5.28 - 0.3 * s ** 2 - 0.34 * Math.sin(Math.PI * Math.min(1, s * 1.25)) * (s < 0.8 ? 1 : 0) + (s < 0.08 ? 0.22 : 0), k = Math.min(1, (1 - s) * 6); return [1.75 * u, 0.12 + up * 0.075 * Math.sin(Math.PI * v) * (1 - s * 0.7) - 0.1 * s * s, front + ((back - front) * k + (-0.12) * (1 - k)) * v]; }, up < 0), paint: () => (up > 0 ? C.back : C.fin) });
    // the folds under the throat, from the chin to the middle, and the line of the mouth: narrow dark strips on the skin
    const strip = (n, wide, line) => out.push({ bone: 'head', geometry: leaf(n, 1, (u, v) => { const [at, off] = line(u), { point: p, normal: m } = onSkin([at[0] + off[0] * (v - 0.5) * wide, at[1] + off[1] * (v - 0.5) * wide, at[2]]); return p.map((q, i) => q + m[i] * 0.008); }), paint: () => C.dark });
    for (let i = -6; i <= 6; i++) { const a = i * 0.19; strip(18, 0.04, (u) => { const z = 4.55 - 3.5 * u - 0.05 * Math.abs(i) * u, k = 0.35 + 0.65 * Math.min(1, u * 3.2); return [[Math.sin(a) * 1.1 * k, -0.4 - Math.cos(a) * 0.75 * k, z], [Math.cos(a), Math.sin(a)]]; }); }
    for (const x of [1, -1]) strip(18, 0.05, (u) => [[x * (0.05 + 0.95 * Math.min(1, u * 2.2)), -0.24 + 0.1 * Math.sin(Math.PI * u) - 0.3 * Math.max(0, u - 0.8) * 5 * 0.4, 5.0 - 2.15 * u], [0, 1]]);
    return out;
  },
  move(pose, { time, gone, walk, look, calm }) {
    const beat = gone * 1.15 + time * 0.35, k = (0.05 + 0.13 * walk) * (calm ? 0.5 : 1), wave = (late) => Math.sin(beat - late), drift = Math.sin(time * 0.31);
    pose.raise(0.1 * Math.sin(time * 0.4) + 0.1 * k * wave(0)); pose.set('mid', 0.28 * k * wave(0.4) + 0.02 * drift, 0, 0.05 * Math.sin(time * 0.23)); pose.set('head', -0.3 * k * wave(0.2) + look[1] * 0.5, look[0] * 0.6, 0);
    pose.set('back1', 0.6 * k * wave(1.0), -look[0] * 0.15, 0); pose.set('back2', 1.0 * k * wave(1.7), -look[0] * 0.2, 0); pose.set('stock', 1.3 * k * wave(2.3), 0, 0); pose.set('fluke', 2.1 * k * wave(3.0), 0, 0);
    const fin = 0.16 * Math.sin(time * 0.5) + 0.1 * walk; pose.set('fin_l', 0.12 * drift, -0.12 * walk, fin); pose.set('fin_r', 0.12 * drift, 0.12 * walk, -fin);
  },
};
