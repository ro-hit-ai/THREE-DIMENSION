// Noor: a grown male lion, 1.2 m high at the shoulder, with a full dark mane. Only his build, his colours and how he moves; animals.js makes him.
import * as THREE from 'three';
import { ball, both, legsOf, limb, steps } from './build.js';

const C = { fur: '#b08048', back: '#8f6233', belly: '#d9bd8c', light: '#e6d2a8', maneIn: '#b0702c', maneOut: '#4e2a12', tuft: '#33200f', nose: '#4a2a24', dark: '#23140c', eye: '#ffb02e' };
const mixed = (a, b, t) => ({ hex: `#${new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).getHexString()}` });

const { joints: feet, parents: legParents, pieces: legPieces } = legsOf({
  front: { on: 'chest', at: [[0.145, 0.90, 0.44], [0.17, 0.60, 0.34], [0.155, 0.25, 0.45], [0.155, 0.055, 0.475]], thick: [0.145, 0.1, 0.067, 0.063] },
  back: { on: 'hips', at: [[0.115, 0.87, -0.50], [0.155, 0.565, -0.34], [0.14, 0.30, -0.68], [0.14, 0.055, -0.605]], thick: [0.165, 0.096, 0.052, 0.057] },
  paw: ([x, , z], leg) => [ball(`${leg}_paw`, [x, 0.056, z + 0.045], [0.082, 0.055, 0.112], 0.03), ...[-0.06, -0.021, 0.021, 0.06].map((d) => ball(`${leg}_paw`, [x + d, 0.04, z + (Math.abs(d) < 0.03 ? 0.158 : 0.132)], [0.026, 0.038, 0.042], 0.012))],
});
const joints = {
  hips: [0, 0.90, -0.42], chest: [0, 0.90, 0.14], ribs: [0, 0.84, 0.18], neck: [0, 1.02, 0.60], head: [0, 1.23, 0.93], ear_l: [0.10, 1.37, 0.98], ear_r: [-0.10, 1.37, 0.98],
  eyes: [0, 1.299, 1.176], maw: [0, 1.176, 1.271], // both eyes, to close them; the open mouth, which is not there until he roars
  tail1: [0, 0.96, -0.74], tail2: [0, 0.74, -0.92], tail3: [0, 0.46, -0.99], ...feet,
};
const parents = { hips: null, chest: 'hips', ribs: 'chest', neck: 'chest', head: 'neck', ear_l: 'head', ear_r: 'head', eyes: 'head', maw: 'head', tail1: 'hips', tail2: 'tail1', tail3: 'tail2', ...legParents };

const mane = [
  ball('neck', [0, 1.13, 0.76], [0.235, 0.29, 0.21], 0.1), ball('neck', [0, 1.33, 0.86], [0.15, 0.13, 0.17], 0.08), ball('neck', [0, 0.95, 0.76], [0.19, 0.24, 0.13], 0.1), ball('chest', [0, 0.82, 0.62], [0.16, 0.2, 0.14], 0.1),
  ...both((s, x) => [ball('neck', [0.13 * x, 1.17, 0.9], [0.085, 0.17, 0.11], 0.06)]),
];
const body = [
  ball('chest', [0, 0.87, 0.40], [0.205, 0.29, 0.31]), ball('ribs', [0, 0.85, 0.10], [0.215, 0.255, 0.36]), limb('hips', [0, 0.90, -0.10], [0, 0.90, -0.42], 0.185, 0.17), ball('hips', [0, 0.88, -0.54], [0.175, 0.215, 0.235]),
  limb('chest', [0, 1.09, 0.46], [0, 1.02, 0.05], 0.085, 0.09, 0.12), limb('hips', [0, 1.01, -0.1], [0, 0.99, -0.55], 0.08, 0.085, 0.12), limb('neck', [0, 1.0, 0.55], [0, 1.2, 0.88], 0.18, 0.14, 0.12),
  ...legPieces, ...mane,
];
const tail = [
  limb('tail1', [0, 0.97, -0.72], [0, 0.74, -0.92], 0.042, 0.029, 0.05), limb('tail2', [0, 0.74, -0.92], [0, 0.46, -0.99], 0.029, 0.023, 0.02), limb('tail3', [0, 0.46, -0.99], [0, 0.31, -1.05], 0.023, 0.026, 0.02), ball('tail3', [0, 0.27, -1.065], [0.044, 0.085, 0.044], 0.04),
];
const grown = (p) => { const f = 1.1, o = [0, 1.22, 0.93], g = (q) => q.map((v, i) => o[i] + (v - o[i]) * f); return { ...p, k: p.k * f, ...(p.c ? { c: g(p.c), r: p.r.map((v) => v * f) } : { a: g(p.a), b: g(p.b), ra: p.ra * f, rb: p.rb * f }) }; }; // a lion's head is big
const head = [
  ball('head', [0, 1.285, 1.0], [0.128, 0.115, 0.155]), limb('head', [0, 1.335, 1.09], [0, 1.268, 1.275], 0.062, 0.046, 0.05), // skull, and the long straight nose
  limb('head', [0, 1.225, 1.10], [0, 1.205, 1.245], 0.09, 0.066, 0.05), ...both((s, x) => [
    ball('head', [0.036 * x, 1.2, 1.268], [0.047, 0.045, 0.055], 0.018), ball('head', [0.088 * x, 1.245, 1.07], [0.05, 0.06, 0.09], 0.05), limb('head', [0.04 * x, 1.345, 1.135], [0.085 * x, 1.33, 1.09], 0.026, 0.026, 0.03), // lips, cheekbones, brows
    limb(`ear_${s}`, [0.108 * x, 1.375, 1.0], [0.142 * x, 1.418, 0.99], 0.05, 0.046, 0.03, { flat: 0.45 }),
  ]),
  ball('head', [0, 1.135, 1.225], [0.05, 0.036, 0.06], 0.025), limb('head', [0, 1.155, 1.04], [0, 1.14, 1.2], 0.075, 0.046, 0.04), limb('neck', [0, 1.14, 0.85], [0, 1.24, 0.98], 0.13, 0.12, 0.05),
].map(grown);

/** The mane: rows of narrow leaves round the neck, from the face to behind the shoulders; short at the face, long under the throat. */
function* hair(onSkin) {
  let seed = 7; const some = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // [z, y of the middle, how far out, how many, how long]: the first two stand round the face, on the head itself
  const rows = [[1.05, 1.24, 0.2, 36, 0.15], [1.0, 1.24, 0.24, 38, 0.2], [0.93, 1.21, 0.3, 46, 0.25], [0.85, 1.17, 0.34, 52, 0.28], [0.77, 1.1, 0.36, 54, 0.3], [0.68, 1.04, 0.38, 54, 0.3], [0.59, 0.99, 0.38, 46, 0.28], [0.5, 0.97, 0.34, 32, 0.25]];
  for (const [row, [z, y, r, n, reach]] of rows.entries()) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * (row % 2) + 0.6 * (some() - 0.5)) / n) * 2 * Math.PI, up = Math.cos(a), sx = Math.sin(a); if (row > 5 && up > 0.2 && some() < 0.3) continue; if (!row && up < -0.55) continue; if (row < 3 && Math.abs(Math.abs(sx) - 0.58) < 0.13 && up > 0.5) continue; // the ears stand free
      const { point: p, normal: m } = onSkin([sx * r, y + up * r * 1.15, z + 0.04 * (some() - 0.5)]), throat = Math.max(0, -up), long = reach * (0.75 + 0.5 * some()) * (1 + 0.3 * throat * (row > 1 ? 1 : 0)) * (row < 2 && up > 0.45 ? 0.72 : 1), crown = row < 3 ? Math.max(0, up - 0.45) * 1.6 : 0, swirl = (0.3 + 0.9 * crown) * (some() - 0.5);
      const flow = new THREE.Vector3(m[0] * 0.55 + sx * 0.15 + swirl * up, m[1] * 0.4 - 0.36 - 0.3 * throat + (row < 2 ? 0.16 * Math.max(0, up) : 0), m[2] * 0.15 - (row < 2 ? 0.8 : 0.55) + 0.32 * throat).normalize();
      const v = (t, lift, sag) => [p[0] + flow.x * long * t + m[0] * lift, p[1] + flow.y * long * t + m[1] * lift - sag, p[2] + flow.z * long * t + m[2] * lift], high = (0.024 + 0.022 * some()) * (1 - 0.45 * crown);
      const root = mixed(C.maneIn, C.maneOut, row / 6 + throat * 0.3 + 0.3 * (some() - 0.5)).hex, tip = mixed(root, C.fur, 0.2 + 0.45 * some()).hex;
      yield { normal: m, wide: row < 2 ? 0.045 : 0.062 + 0.03 * some(), line: [v(-0.1, -0.012, 0), v(0.35, high, 0), v(0.72, high * 0.9, long * 0.07), v(1, 0.004, long * 0.22)], paint: (t) => mixed(root, tip, t) };
    }
  }
  // the tuft of the tail
  for (let i = 0; i < 22; i++) { const a = i * 2.4, y = 0.34 - 0.08 * some(), n = [Math.sin(a), 0.1, Math.cos(a)]; yield { normal: n, wide: 0.024, line: [[n[0] * 0.02, y, -1.045 + n[2] * 0.02], [n[0] * 0.045, y - 0.09, -1.065 + n[2] * 0.04], [n[0] * 0.02, y - 0.19, -1.08 + n[2] * 0.02]], paint: () => C.tuft }; }
}

export const LION = {
  light: 'noor', shine: { lines: 380 }, scale: 1 / 3, soft: 0.034, speed: 1.05, gaze: [0, 1.28, 1.1], turns: 1.25, quick: 2.4, lies: true, joints, parents, legs: ['fl', 'fr', 'bl', 'br'],
  skins: [{ pieces: body, cell: 0.053 }, { pieces: head, cell: 0.0255 }, { pieces: tail, cell: 0.026 }], roots: [...body, ...head].filter((p) => !p.bone.startsWith('ear')), hair,
  paint(p, n) {
    const f = 1.1, z0 = p[2]; if (z0 > 0.93 && p[1] > 1.05) p = [p[0] / f, 1.22 + (p[1] - 1.22) / f, 0.93 + (z0 - 0.93) / f]; // the head is painted before it is grown
    const [x, y, z] = p, side = Math.abs(x);
    if (z > 0.93 && y > 1.08) { // the head
      if (z > 1.302 && y > 1.222 && y < 1.262 && side < 0.034 - (1.262 - y) * -0.1) return C.nose;
      const eye = Math.hypot((side - 0.066) / 1.5, y - 1.292); if (z > 1.11 && eye < 0.018) return mixed(C.fur, C.dark, 0.1);
      if (z > 1.2 && y < 1.215) return C.light; if (z > 1.1 && y < 1.28 && eye < 0.042) return mixed(C.fur, C.light, 0.35);
      if (y > 1.38 && side > 0.08) return n[2] > 0.2 ? mixed(C.fur, C.belly, 0.4) : mixed(C.fur, C.dark, 0.5); return mixed(C.fur, C.belly, (z - 1.1) * 3 * (1 - Math.min(1, Math.abs(y - 1.28) * 9)));
    }
    if (z < -1.0 && y < 0.36) return C.tuft; if (z > 0.48 && y > 0.7 && !(side > 0.12 && y < 0.8)) return mixed(C.maneOut, C.maneIn, (z - 0.55) * 1.4);
    return n[1] > 0 ? mixed(C.fur, C.back, n[1] * 0.8) : mixed(C.fur, C.belly, -n[1] * 1.2);
  },
  parts() {
    const out = []; let bone = 'head'; const put = (geometry, paint, ...m) => { for (const [k, ...a] of m) geometry[k](...a); geometry.translate(0, -1.22, -0.93).scale(1.1, 1.1, 1.1).translate(0, 1.22, 0.93); out.push({ bone, geometry, paint: (p) => paint([p[0] / 1.1, 1.22 + (p[1] - 1.22) / 1.1, 0.93 + (p[2] - 0.93) / 1.1]) }); };
    bone = 'maw'; put(new THREE.SphereGeometry(1, 10, 7), (p) => (p[2] > 1.262 && p[1] < 1.128 ? '#8a3a36' : '#1c0807'), ['scale', 0.05, 0.05, 0.062], ['translate', 0, 1.135, 1.262]); // dark, with the tongue in it, the jaw below and two teeth
    put(new THREE.SphereGeometry(1, 10, 5), () => C.light, ['scale', 0.055, 0.02, 0.07], ['rotateX', 0.25], ['translate', 0, 1.088, 1.25]); for (const s of [1, -1]) put(new THREE.ConeGeometry(0.0075, 0.034, 4, 1, true), () => '#f3ead6', ['rotateX', Math.PI], ['translate', 0.026 * s, 1.158, 1.312]);
    bone = 'eyes'; for (const s of [1, -1]) {
      // a calm amber eye: the ball, a round pupil on it, and the dark line of the lid above
      const at = [0.064 * s, 1.292, 1.154], to = new THREE.Vector3(0.38 * s, 0.02, 1).normalize().multiplyScalar(0.0145);
      put(new THREE.SphereGeometry(0.0195, 12, 9), () => ({ hex: C.eye, lift: 1.35 }), ['translate', ...at]); put(new THREE.SphereGeometry(0.0082, 8, 6), () => '#050302', ['translate', at[0] + to.x, at[1] + to.y, at[2] + to.z]);
      const lid = [-1, -0.5, 0, 0.5, 1].map((t) => new THREE.Vector3(at[0] + 0.0215 * t + 0.3 * s * 0.012, at[1] + 0.0145 * (1 - t * t) - 0.003 - 0.003 * t * s * -1, at[2] + 0.0165 * Math.sqrt(1 - 0.75 * t * t) - 0.006 * t * s)); put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lid), 8, 0.0052, 4), () => C.dark);
    }
    bone = 'head'; put(new THREE.SphereGeometry(1, 12, 8), () => C.nose, ['scale', 0.034, 0.02, 0.016], ['rotateX', 0.35], ['translate', 0, 1.243, 1.318]);
    const line = (pts, r) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 10, r, 4), () => C.dark);
    line([[0, 1.228, 1.326], [0, 1.2, 1.322], [0, 1.176, 1.312]], 0.0035); line([[0.075, 1.17, 1.215], [0.045, 1.163, 1.285], [0, 1.177, 1.314], [-0.045, 1.163, 1.285], [-0.075, 1.17, 1.215]], 0.004);
    return out;
  },
  move(pose, { time, gone, walk, lie, listen, look, calm }) {
    const breath = Math.sin(time * (1.5 - 0.4 * lie)), way = (gone / 1.55) * 2 * Math.PI, w = walk * (calm ? 0.5 : 1), idle = 1 - walk, sway = Math.sin(time * 0.9) * idle + Math.sin(way) * walk;
    pose.raise(-0.012 * walk + 0.012 * w * Math.cos(way * 2) - 0.545 * lie + 0.004 * breath, 0.05 * lie);
    pose.set('hips', 0.02 * w * Math.sin(way * 2) - 0.02 * lie, 0.05 * w * Math.sin(way), 0.045 * w * Math.sin(way) + 0.05 * lie); pose.set('chest', 0.02 * lie, -0.07 * w * Math.sin(way), -0.05 * w * Math.sin(way) - 0.05 * lie); pose.size('ribs', 1 + 0.018 * breath);
    // walking he carries his head low and level; listening he lifts it and holds still
    const up = 0.26 * walk * (1 - listen) - 0.16 * listen - 0.1 * lie + 0.02 * breath, nod = 0.035 * w * Math.sin(way * 2 + 0.6);
    pose.set('neck', up + nod + look[1] * 0.4, look[0] * 0.5 + 0.03 * w * Math.sin(way), 0); pose.set('head', -up * 0.75 - nod + look[1] * 0.6 + 0.03 * Math.sin(time * 0.6) * idle, look[0] * 0.5, 0.1 * listen * Math.sin(time * 0.35) - 0.12 * look[0]);
    const flick = Math.max(0, Math.sin(time * 0.77) - 0.94) * 14; pose.set('ear_l', -0.25 * listen, 0.35 * listen + 0.3 * flick * Math.sin(time * 9), 0); pose.set('ear_r', -0.25 * listen, -0.35 * listen, 0);
    pose.set('tail1', 0.18 * walk + 0.75 * lie, 0.16 * sway + 0.5 * lie, 0); pose.set('tail2', -0.15 * walk + 0.35 * lie, 0.22 * Math.sin(time * 0.9 - 0.7) * idle + 0.2 * Math.sin(way - 0.8) * walk + 0.5 * lie, 0); pose.set('tail3', -0.5 * walk - 0.3 * lie, 0.3 * Math.sin(time * 0.9 - 1.5) + 0.4 * lie, 0);
    const f = steps(gone, walk * (1 - lie), { stride: 1.55, stands: 0.62, lift: 0.085, fold: 0.75 }), down = { fl: { x: 0.02, z: 0.5, bend: -1.15, toe: 0 }, fr: { x: -0.02, z: 0.44, bend: -1.15, toe: 0 }, bl: { x: 0.09, z: 0.33, bend: -1.25, toe: 0 }, br: { x: -0.09, z: 0.33, bend: -1.25, toe: 0 } };
    if (lie > 0) for (const n of Object.keys(down)) { const a = f[n], b = down[n], lifted = Math.sin(Math.PI * lie) * 0.06; f[n] = { x: b.x * lie, y: (a.y ?? 0) + lifted, z: a.z + (b.z - a.z) * lie, bend: a.bend + (b.bend - a.bend) * lie, toe: 0 }; }
    return f;
  },
};
