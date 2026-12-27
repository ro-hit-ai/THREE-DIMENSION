// The elephants of the circus: a grown African cow, 2.9 m high at the shoulder. Only her build, her colours and how she moves; animals.js makes her.
import * as THREE from 'three';
import { ball, both, leaf, legsOf, limb, steps } from './build.js';

const C = { skin: '#a39b90', back: '#8a8278', belly: '#beb4a6', ear: '#b9aea2', tusk: '#f6ecd6', dark: '#3a342e', eye: '#6b4a26' };
const { joints: feet, parents: legParents, pieces: legPieces } = legsOf({
  front: { on: 'chest', at: [[0.42, 1.95, 0.80], [0.46, 1.28, 0.72], [0.45, 0.60, 0.80], [0.45, 0.21, 0.82]], thick: [0.40, 0.26, 0.205, 0.215] },
  back: { on: 'hips', at: [[0.38, 1.80, -0.86], [0.45, 1.10, -0.70], [0.44, 0.54, -0.95], [0.44, 0.205, -0.92]], thick: [0.44, 0.27, 0.19, 0.205] },
  paw: ([x, , z], leg) => [ball(`${leg}_paw`, [x, 0.17, z + 0.03], [0.245, 0.13, 0.265], 0.06)],
});
const TRUNK = [[0, 2.28, 2.02], [0, 1.72, 2.36], [0, 1.16, 2.42], [0, 0.68, 2.36], [0, 0.34, 2.30], [0, 0.2, 2.42]], THICK = [0.26, 0.185, 0.14, 0.11, 0.088, 0.07];
const joints = { hips: [0, 1.95, -0.75], chest: [0, 1.95, 0.35], ribs: [0, 1.8, 0.1], neck: [0, 2.25, 1.20], ear_l: [0.40, 2.42, 1.62], ear_r: [-0.40, 2.42, 1.62], tail1: [0, 2.2, -1.50], tail2: [0, 1.55, -1.72], ...feet };
TRUNK.slice(0, 5).forEach((p, i) => { joints[`trunk${i + 1}`] = p; });
const parents = { hips: null, chest: 'hips', ribs: 'chest', neck: 'chest', ear_l: 'neck', ear_r: 'neck', trunk1: 'neck', trunk2: 'trunk1', trunk3: 'trunk2', trunk4: 'trunk3', trunk5: 'trunk4', tail1: 'hips', tail2: 'tail1', ...legParents };

const body = [
  ball('chest', [0, 1.98, 0.62], [0.66, 0.80, 0.74], 0.25), ball('ribs', [0, 1.86, -0.05], [0.78, 0.84, 1.0], 0.25), ball('hips', [0, 1.98, -0.85], [0.66, 0.76, 0.72], 0.25),
  limb('chest', [0, 2.52, 0.62], [0, 2.6, -0.1], 0.24, 0.26, 0.3), limb('hips', [0, 2.6, -0.1], [0, 2.38, -1.05], 0.26, 0.26, 0.3), limb('neck', [0, 2.2, 0.9], [0, 2.4, 1.6], 0.55, 0.42, 0.25),
  ...legPieces,
];
const head = [
  ball('neck', [0, 2.5, 1.68], [0.40, 0.44, 0.42], 0.2), ...both((s, x) => [ball('neck', [0.15 * x, 2.74, 1.72], [0.2, 0.2, 0.27], 0.14), ball('neck', [0.26 * x, 2.3, 1.86], [0.17, 0.26, 0.24], 0.12), limb('neck', [0.17 * x, 2.18, 1.98], [0.2 * x, 1.96, 2.2], 0.12, 0.095, 0.08)]), // the two domes, the cheeks, and where the tusks come out
  limb('neck', [0, 2.12, 1.7], [0, 1.92, 2.02], 0.17, 0.1, 0.1), ball('neck', [0, 2.52, 2.02], [0.24, 0.3, 0.14], 0.15), ...TRUNK.slice(1).map((p, i) => limb(`trunk${i + 1}`, TRUNK[i], p, THICK[i], THICK[i + 1], i ? 0.05 : 0.14)),
];

const tail = [limb('tail1', [0, 2.3, -1.45], [0, 1.55, -1.72], 0.09, 0.065, 0.12), limb('tail2', [0, 1.55, -1.72], [0, 1.02, -1.76], 0.065, 0.075, 0.06)];

export const ELEPHANT = {
  light: 'pale', shine: { lines: 190 }, scale: 1 / 5.4, soft: 0.1, speed: 0.95, gaze: [0, 2.45, 1.9], turns: 0.6, quick: 1.1, joints, parents, legs: ['fl', 'fr', 'bl', 'br'],
  skins: [{ pieces: body, cell: 0.131 }, { pieces: head, cell: 0.083 }, { pieces: tail, cell: 0.06 }],
  paint: (p, n) => (p[2] < -1.6 && p[1] < 1.2 ? C.dark : n[1] > 0.3 ? C.back : n[1] < -0.3 ? C.belly : C.skin),
  parts() {
    const out = [];
    for (const [bone, x] of [['ear_l', 1], ['ear_r', -1]]) {
      // an ear like a map of Africa: broad above, narrow below
      out.push({ bone, paint: (p) => (Math.abs(p[0]) > 0.95 ? C.skin : C.ear), geometry: leaf(12, 8, (u, v) => {
        // it leaves the head at the temple, goes out sideways and hangs: the upper edge a soft bow that falls outward, the lowest point near the cheek
        const round = Math.sqrt(1 - u ** 3.5), mid = 2.36 - 0.12 * u, top = mid + (0.27 + 0.14 * Math.sin(Math.PI * Math.min(1, u * 1.3))) * round, low = mid - (0.24 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.74))) * round, wide = 1.12 * (0.66 + 0.34 * Math.sin(Math.PI * (0.12 + 0.7 * v)));
        return [x * (0.34 + 0.84 * u * wide - 0.05 * Math.sin(3 * Math.PI * v) * u), low + (top - low) * v, 1.68 - 0.42 * u * wide - 0.16 * u * u + 0.07 * Math.sin(Math.PI * u)];
      }) });
      const tusk = new THREE.CatmullRomCurve3([[0.2, 2.03, 2.14], [0.235, 1.8, 2.36], [0.265, 1.66, 2.62], [0.25, 1.66, 2.86]].map(([a, b, c]) => new THREE.Vector3(a * x, b, c))), g = new THREE.TubeGeometry(tusk, 12, 1, 7), P = g.attributes.position, mid = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { const t = Math.floor(i / 8) / 12; tusk.getPointAt(t, mid); const r = 0.056 * (1 - t ** 2.2) + 0.004; P.setXYZ(i, mid.x + (P.getX(i) - mid.x) * r, mid.y + (P.getY(i) - mid.y) * r, mid.z + (P.getZ(i) - mid.z) * r); }
      out.push({ bone: 'neck', geometry: g, paint: () => ({ hex: C.tusk, lift: 1.25 }) });
      const at = [0.375 * x, 2.44, 1.98], e = new THREE.SphereGeometry(0.042, 10, 8).translate(...at); out.push({ bone: 'neck', geometry: e, paint: (p) => (p[1] > at[1] + 0.018 || Math.abs(p[0]) < Math.abs(at[0]) + 0.01 ? C.dark : { hex: C.eye, lift: 1.6 }) });
    }
    return out;
  },
  move(pose, { time, gone, walk, listen, look, calm }) {
    const way = (gone / 2.1) * 2 * Math.PI, w = walk * (calm ? 0.5 : 1), idle = 1 - walk, slow = Math.sin(time * 0.55), breath = Math.sin(time * 0.9);
    pose.raise(-0.03 * walk + 0.02 * w * Math.cos(way * 2)); pose.set('hips', 0, 0.02 * w * Math.sin(way), 0.03 * w * Math.sin(way) + 0.012 * slow * idle); pose.set('chest', 0, -0.03 * w * Math.sin(way), -0.03 * w * Math.sin(way)); pose.size('ribs', 1 + 0.012 * breath);
    pose.set('neck', 0.05 * w * Math.sin(way * 2) + 0.03 * slow * idle + look[1] * 0.6 - 0.1 * listen, look[0] * 0.8 + 0.02 * w * Math.sin(way), 0);
    const flap = calm ? 0.1 * slow : 0.16 * Math.sin(time * 1.3) + 0.1 * Math.sin(time * 0.43); pose.set('ear_l', 0, (0.42 + flap) * (1 - listen) - 0.1 * listen, 0); pose.set('ear_r', 0, -(0.42 + flap) * (1 - listen) + 0.1 * listen, 0); // listening she spreads them
    for (let i = 1; i <= 5; i++) { const late = i * 0.55; pose.set(`trunk${i}`, 0.05 * i * (0.4 * Math.sin(time * 0.7 - late) * idle + 0.5 * Math.sin(way * 2 - late) * w) - 0.09 * listen * i, 0, 0.028 * i * (Math.sin(time * 0.5 - late) * idle + Math.sin(way - late) * w)); }
    pose.set('tail1', 0.06 * walk, 0, 0.12 * Math.sin(time * 0.8)); pose.set('tail2', 0, 0, 0.18 * Math.sin(time * 0.8 - 0.8));
    return steps(gone, walk, { stride: 2.1, stands: 0.7, lift: 0.14, fold: 0.42 });
  },
};
