// The furniture of a flat (docs/MY_PLACE.md), built in code from soft and hard blocks. Every piece is made in the room's own light (places/kit.js) and hung in a
// group of its own, so that it can be moved. The front is +z; y = 0 is the floor, for things on a wall their middle.
import * as THREE from 'three';
import { createKit, paint, pipe, seeded, soft as spot, strip } from '../places/kit.js';
import { COVERS, PIECES } from './pieces.js';
import { stand } from './plan.js';
import { codeOf } from './stuff.js';

const smoothed = new THREE.Vector3(), core = new THREE.Vector3();
/** A block with round edges; puff: how far its broad sides swell, as a cushion does. */
export function block(w, h, d, r = 0.03, puff = 0, n = 3) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const cuts = (long) => { const free = Math.max(1, Math.min(n, Math.round(long / 0.12))); return [0, 0.29 * r, r, ...Array.from({ length: free - 1 }, (_, i) => r + ((long - 2 * r) * (i + 1)) / free), long - r, long - 0.29 * r, long].map((v) => v - long / 2); };
  const X = cuts(w), Y = cuts(h), Z = cuts(d), g = new THREE.BoxGeometry(1, 1, 1, X.length - 1, Y.length - 1, Z.length - 1), at = g.attributes.position, nor = g.attributes.normal, grid = (v, C) => C[Math.round((v + 0.5) * (C.length - 1))];
  for (let i = 0; i < at.count; i++) {
    const x = grid(at.getX(i), X), y = grid(at.getY(i), Y), z = grid(at.getZ(i), Z);
    core.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, z)));
    smoothed.set(x, y, z).sub(core).normalize(); let [px, py, pz] = [core.x + smoothed.x * r, core.y + smoothed.y * r, core.z + smoothed.z * r];
    if (puff) { // along the thinnest way
      const [a, b, c] = w <= h && w <= d ? [0, 1, 2] : h <= d ? [1, 0, 2] : [2, 0, 1], S = [w, h, d], P = [px, py, pz], N = smoothed.toArray(), u = (2 * P[b]) / S[b], v = (2 * P[c]) / S[c], f = (1 - u * u) * (1 - v * v), side = P[a] / (S[a] / 2);
      P[a] += side * puff * f; N[b] += Math.abs(side) * ((puff * 4 * u) / S[b]) * (1 - v * v); N[c] += Math.abs(side) * ((puff * 4 * v) / S[c]) * (1 - u * u); [px, py, pz] = P; smoothed.fromArray(N).normalize();
    }
    at.setXYZ(i, px, py, pz); nor.setXYZ(i, smoothed.x, smoothed.y, smoothed.z);
  }
  return g;
}
/** Many small leaves in one shape: list of [x, y, z, angle, lift, long, wide]. */
function foliage(list) {
  const at = [], index = [];
  list.forEach(([x, y, z, a, up, l, w], i) => {
    const c = Math.cos(a), s = Math.sin(a), f = Math.cos(up), q = [x + 0.5 * l * f * c, y + 0.5 * l * Math.sin(up) + 0.12 * l, z + 0.5 * l * f * s];
    at.push(x, y, z, q[0] - s * w, q[1] - 0.15 * w, q[2] + c * w, q[0] + s * w, q[1] - 0.15 * w, q[2] - c * w, x + l * f * c, y + l * Math.sin(up), z + l * f * s); index.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 1, 4 * i + 3, 4 * i + 2);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}

const ART = [
  (g, w, h, r) => { // two suns over the sea
    g.fillStyle = '#e8dcc5'; g.fillRect(0, 0, w, h); const m = Math.min(w, h);
    g.fillStyle = '#b5502f'; g.beginPath(); g.arc(w * 0.44, h * 0.36, m * 0.25, 0, 7); g.fill(); g.fillStyle = 'rgba(28,48,64,0.92)'; g.beginPath(); g.arc(w * 0.6, h * 0.62, m * 0.31, 0, Math.PI, true); g.fill();
    g.fillStyle = '#d7a45a'; g.fillRect(w * 0.12, h * 0.635, w * 0.76, h * 0.02); g.fillStyle = 'rgba(28,48,64,0.92)'; for (let i = 0; i < 5; i++) g.fillRect(w * (0.22 + 0.05 * i), h * (0.69 + 0.042 * i), w * (0.56 - 0.1 * i), h * 0.014);
  },
  (g, w, h, r) => { // hills one behind the other
    g.fillStyle = '#ddd0b9'; g.fillRect(0, 0, w, h); g.fillStyle = '#cf8a55'; g.beginPath(); g.arc(w * 0.7, h * 0.32, h * 0.11, 0, 7); g.fill();
    ['#bfae95', '#98947e', '#6d7462', '#465349', '#2c3a37'].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, h * (0.44 + 0.115 * k) + h * 0.075 * Math.sin((x / w) * (3.2 + k) + 1.9 * k) + h * 0.03 * Math.sin((x / w) * 9 + 4 * k)); g.lineTo(w, h); g.fill(); });
  },
  (g, w, h, r) => { // a few strokes of a broad brush
    g.fillStyle = '#eee6d6'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = 0; k < 26; k++) { const o = (k - 13) * h * 0.0062; g.strokeStyle = `rgba(30,28,27,${0.3 + 0.6 * r()})`; g.lineWidth = h * (0.003 + 0.007 * r()); g.beginPath(); g.moveTo(w * 0.2 + o * 0.4, h * 0.24 + o); g.bezierCurveTo(w * 0.62, h * 0.08 + o, w * 0.92 - o, h * 0.4, w * 0.56 - o * 0.7, h * 0.56 + o); g.bezierCurveTo(w * 0.24 - o * 0.5, h * 0.68 + o, w * 0.3 + o, h * 0.86 - o * 0.4, w * (0.62 + 0.2 * r()), h * 0.8 + o * 0.6); g.stroke(); }
    g.fillStyle = '#a8432b'; g.fillRect(w * 0.76, h * 0.86, h * 0.045, h * 0.045);
  },
];
const BOOKS = ['#8c4a33', '#d8c9ab', '#3d4c56', '#6f7556', '#b98b4c', '#e4dccb', '#54382c', '#9a9a90'];

function couch(b, c, k, n, w, d, h, [q1, q2]) {
  const arm = 0.17, seatW = (w - 2 * arm) / n; k.feet(w - 0.24, d - 0.2, 0.07, 0.022);
  b(block(w, 0.2, d - 0.04, 0.05, 0, 6), c[1], c[2], { at: [0, 0.17, 0] }); b(block(w - 0.02, h - 0.12, 0.2, 0.08, 0.01, 6), c[1], c[2], { at: [0, (h - 0.12) / 2 + 0.1, -d / 2 + 0.12] });
  for (const s of [-1, 1]) b(block(arm, 0.5, d - 0.02, 0.075, 0.012, 4), c[1], c[2], { at: [s * (w / 2 - arm / 2), 0.33, 0] });
  for (let i = 0; i < n; i++) { const x = -w / 2 + arm + (i + 0.5) * seatW; b(block(seatW - 0.014, 0.19, d - 0.23, 0.045, 0.026, 6), c[1], c[2], { at: [x, 0.35, 0.1], tint: k.seam([0, 1, 0.5]) }); b(block(seatW - 0.024, 0.42, 0.2, 0.06, 0.045, 6), c[1], c[2], { at: [x, 0.625, -d / 2 + 0.29], turn: [-0.2, 0, 0], tint: k.seam([0, 0.45, 1]) }); }
  b(block(0.46, 0.46, 0.13, 0.055, 0.05, 4), q1[0], q1[1], { at: [-w / 2 + arm + 0.24, 0.655, -d / 2 + 0.44], turn: [-0.34, 0.28, 0.1] }); b(block(0.42, 0.42, 0.12, 0.05, 0.045, 4), q2[0], q2[1], { at: [w / 2 - arm - 0.23, 0.635, -d / 2 + 0.45], turn: [-0.36, -0.3, -0.13] });
}
/** The hands that build: b(shape, colour, stuff, { at, turn, size }). */
const MAKE = {
  sofa: (b, c, k) => couch(b, c, k, 3, 2.35, 0.98, 0.74, [['#a4502d', 'velvet'], ['#dfd2ba', 'boucle']]),
  loveseat: (b, c, k) => couch(b, c, k, 2, 1.62, 0.9, 0.76, [['#c9a35c', 'velvet'], ['#dfd2ba', 'linen']]),
  lounge: (b, c, k) => { // a frame of walnut, two loose cushions, leaning back
    const wood = '#5d3a25'; for (const s of [-1, 1]) {
      b(pipe([[s * 0.34, 0.02, 0.36], [s * 0.345, 0.3, 0.33], [s * 0.35, 0.535, 0.29]], 0.017, 8, 10), wood, 'woody'); b(pipe([[s * 0.34, 0.02, -0.36], [s * 0.345, 0.3, -0.27], [s * 0.345, 0.555, -0.2]], 0.017, 8, 10), wood, 'woody');
      b(block(0.062, 0.026, 0.68, 0.012, 0, 4), wood, 'woodz', { at: [s * 0.348, 0.555, 0.04], turn: [0.03, 0, 0] }); b(block(0.026, 0.05, 0.64, 0.01), wood, 'woodz', { at: [s * 0.315, 0.27, 0], turn: [0.09, 0, 0] });
    }
    b(block(0.62, 0.05, 0.026, 0.01), wood, 'woodx', { at: [0, 0.3, 0.3] }); b(block(0.62, 0.05, 0.026, 0.01), wood, 'woodx', { at: [0, 0.74, -0.35] });
    b(block(0.6, 0.14, 0.64, 0.05, 0.022, 5), c[1], c[2], { at: [0, 0.355, 0.03], turn: [0.09, 0, 0] }); b(block(0.6, 0.56, 0.13, 0.05, 0.026, 5), c[1], c[2], { at: [0, 0.6, -0.29], turn: [-0.3, 0, 0] });
    for (const y of [-0.12, 0.1]) b(block(0.602, 0.006, 0.02, 0.003), '#2a1a12', 'plain', { at: [0, 0.6 + y, -0.225 - 0.31 * y], turn: [-0.3, 0, 0] });
  },
  round: (b, c, k) => { // one curved back round a deep seat
    const steps = 18, at = [], index = []; const rows = [[0.3, 0.1], [0.4, 0.09], [0.425, 0.2], [0.425, 0.52], [0.405, 0.64], [0.365, 0.685], [0.32, 0.66], [0.3, 0.58], [0.295, 0.3]];
    for (let i = 0; i <= steps; i++) { const a = -2.12 + (4.24 * i) / steps, fall = 0.16 * Math.max(0, Math.abs(a) - 0.9) ** 1.6; for (const [r, y] of rows) at.push(r * Math.sin(a), Math.min(y, Math.max(0.42, y - (y > 0.35 ? fall : 0))), -r * 0.94 * Math.cos(a)); }
    const m = rows.length; for (let i = 0; i < steps; i++) for (let j = 0; j < m - 1; j++) { const q = i * m + j; index.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); }
    for (const e of [0, steps]) { const o = e * m; for (let j = 1; j < m - 1; j++) index.push(...(e ? [o, o + j, o + j + 1] : [o, o + j + 1, o + j])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); b(g, c[1], c[2]);
    b(new THREE.CylinderGeometry(0.385, 0.36, 0.2, 28, 1), c[1], c[2], { at: [0, 0.18, 0] }); const top = new THREE.SphereGeometry(1, 28, 14); top.scale(0.355, 0.085, 0.365); b(top, c[1], c[2], { at: [0, 0.36, 0.02] }); b(new THREE.CylinderGeometry(0.355, 0.36, 0.14, 28, 1, true), c[1], c[2], { at: [0, 0.29, 0.02] });
    b(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 24), '#2b2320', 'woody', { at: [0, 0.04, 0] });
  },
  chair: (b, c) => { // a bent top rail, a woven seat
    for (const s of [-1, 1]) { b(pipe([[s * 0.19, 0, 0.21], [s * 0.185, 0.45, 0.19]], 0.015, 8, 4), c[1], 'woody'); b(pipe([[s * 0.2, 0, -0.23], [s * 0.19, 0.42, -0.17], [s * 0.2, 0.75, -0.2]], 0.015, 8, 10), c[1], 'woody'); }
    b(block(0.45, 0.035, 0.42, 0.014), c[1], 'woodx', { at: [0, 0.435, 0.01] }); b(block(0.4, 0.035, 0.37, 0.016, 0.006, 4), '#cbb489', 'linen', { at: [0, 0.457, 0.01] });
    b(pipe([[-0.235, 0.745, 0.03], [-0.225, 0.755, -0.12], [-0.12, 0.765, -0.225], [0, 0.77, -0.245], [0.12, 0.765, -0.225], [0.225, 0.755, -0.12], [0.235, 0.745, 0.03]], 0.021, 8, 24), c[1], 'woodx');
  },
  pouf: (b, c) => { const g = new THREE.SphereGeometry(1, 32, 18), at = g.attributes.position; for (let i = 0; i < at.count; i++) { const y = at.getY(i), a = Math.atan2(at.getZ(i), at.getX(i)), f = (1 - 0.035 * Math.abs(Math.cos(4 * a)) ** 6) * (1 - y * y * y * y) ** 0.02; at.setXYZ(i, at.getX(i) * f, Math.sign(y) * Math.abs(y) ** 0.75, at.getZ(i) * f); } g.computeVertexNormals(); b(g, c[1], c[2], { at: [0, 0.2, 0], size: [0.28, 0.2, 0.28] }); b(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 16), c[1], c[2], { at: [0, 0.398, 0] }); },
  bed: (b, c, k) => {
    b(block(1.76, 1.0, 0.14, 0.06, 0, 8), c[1], c[2], { at: [0, 0.5, -1.01] }); for (const x of [-0.44, 0.44]) b(block(0.85, 0.62, 0.09, 0.04, 0.035, 5), c[1], c[2], { at: [x, 0.66, -0.915], tint: k.seam([0, 0.3, 1]) });
    b(block(1.72, 0.2, 1.98, 0.03, 0, 4), '#5d3a25', 'woodz', { at: [0, 0.17, 0.06] }); b(block(1.64, 0.2, 1.92, 0.07, 0, 4), '#ece4d6', 'linen', { at: [0, 0.35, 0.07] });
    const over = block(1.78, 0.16, 1.42, 0.075, 0.03, 14), at = over.attributes.position, folds = (x, z) => 0.012 * Math.sin(5.1 * x + 3.2 * z + 1.4 * Math.sin(4 * z)) + 0.008 * Math.sin(11 * x - 7 * z); for (let i = 0; i < at.count; i++) if (at.getY(i) > 0.02) at.setY(i, at.getY(i) + folds(at.getX(i), at.getZ(i))); over.computeVertexNormals();
    b(over, '#e3d8c4', 'linen', { at: [0, 0.44, 0.38] }); b(block(1.79, 0.05, 0.3, 0.025, 0.004, 8), '#efe7d9', 'linen', { at: [0, 0.525, -0.27] });
    const throwOver = block(1.815, 0.2, 0.5, 0.075, 0, 14), t = throwOver.attributes.position; for (let i = 0; i < t.count; i++) if (t.getY(i) > 0.02) { const x = t.getX(i), z = t.getZ(i); t.setY(i, t.getY(i) + folds(x, z + 0.27) + 0.03 * Math.max(0, 1 - (x / 0.89) ** 2) * Math.max(0, 1 - ((z + 0.27) / 0.71) ** 2) + 0.006); } throwOver.computeVertexNormals(); b(throwOver, '#7f7d60', 'boucle', { at: [0, 0.437, 0.65] });
    for (const x of [-0.41, 0.41]) { b(block(0.7, 0.44, 0.16, 0.075, 0.055, 6), '#f0e9dc', 'linen', { at: [x, 0.65, -0.77], turn: [-0.42, 0, 0] }); b(block(0.6, 0.38, 0.14, 0.065, 0.05, 6), x < 0 ? '#ddd0ba' : '#ddd0ba', 'linen', { at: [x * 0.98, 0.62, -0.6], turn: [-0.5, 0, 0] }); }
    b(block(0.5, 0.3, 0.12, 0.055, 0.045, 5), '#a4502d', 'velvet', { at: [0, 0.6, -0.44], turn: [-0.55, 0, 0] });
  },
  sidelamp: (b, c, k, o) => { b(new THREE.CylinderGeometry(0.21, 0.21, 0.028, 32), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0, 0.5, 0] }); b(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 32), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0, 0.2, 0] }); for (let i = 0; i < 3; i++) { const a = i * 2.094; b(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), c[1], 'woody', { at: [0.17 * Math.cos(a), 0.25, 0.17 * Math.sin(a)] }); }
    b(k.turned([[0.001, 0], [0.07, 0], [0.085, 0.05], [0.075, 0.12], [0.03, 0.17], [0.016, 0.19], [0.001, 0.19]], 24), '#e0d6c5', 'glaze', { at: [0, 0.514, 0] }); k.shade([0, 0.82, 0], 0.1, 0.155, 0.19, o); b(block(0.13, 0.022, 0.18, 0.004), '#8c4a33', 'linen', { at: [0.1, 0.221, 0.02], turn: [0, 0.4, 0] }); },
  screen: (b, c) => { const w = 1.7, n = 22; b(block(w, 0.05, 0.1, 0.008), c[1], 'woodx', { at: [0, 0.025, 0] }); b(block(w, 0.045, 0.07, 0.008), c[1], 'woodx', { at: [0, 2.078, 0] }); for (let i = 0; i < n; i++) b(new THREE.BoxGeometry(0.03, 2.01, 0.055, 1, 8, 1), c[1], 'woody', { at: [-w / 2 + 0.03 + (i * (w - 0.06)) / (n - 1), 1.05, 0] }); },
  coffee: (b, c, k) => { for (const [x, z, r, h, s] of [[-0.18, 0, 0.375, 0.4, 0], [0.33, 0.1, 0.225, 0.31, 1]]) { b(k.turned([[0.001, 0], [r - 0.012, 0], [r, 0.01], [r, 0.026], [r - 0.012, 0.035], [0.001, 0.035]], 44), s ? '#2b2725' : c[1], s ? 'metal' : c[2] === 'wood' ? 'woodx' : c[2], { at: [x, h - 0.035, z] }); b(new THREE.CylinderGeometry(r * 0.32, r * 0.42, h - 0.035, 28), s ? '#2b2725' : c[1], s ? 'metal' : c[2] === 'wood' ? 'woody' : c[2], { at: [x, (h - 0.035) / 2, z] }); }
    k.books(-0.3, 0.4, 0.06, 0.5, 2); k.vase(-0.08, 0.4, -0.12, 0.16); b(k.turned([[0.001, 0], [0.05, 0], [0.085, 0.03], [0.082, 0.034], [0.04, 0.012], [0.001, 0.01]], 24), '#b08a4a', 'metal', { at: [0.33, 0.31, 0.1] }); },
  low: (b, c, k) => { b(block(1.2, 0.05, 0.62, 0.02, 0, 8), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0, 0.335, 0] }); for (const s of [-1, 1]) b(block(0.05, 0.31, 0.5, 0.02), c[1], c[2] === 'wood' ? 'woody' : c[2], { at: [s * 0.46, 0.155, 0] }); k.books(0.3, 0.36, 0.05, -0.2, 3); k.vase(-0.32, 0.36, 0, 0.2); },
  dining: (b, c, k) => { const g = new THREE.CylinderGeometry(1, 1, 1, 56, 1), st = c[2] === 'wood' ? 'woodx' : c[2]; for (const [w, d, h, y] of [[0.8, 0.46, 0.024, 0.738], [0.775, 0.435, 0.018, 0.717]]) b(g.clone(), c[1], st, { at: [0, y, 0], size: [w, h, d] }); g.dispose();
    for (const s of [-1, 1]) { b(new THREE.CylinderGeometry(0.11, 0.17, 0.71, 24, 6), c[1], c[2] === 'wood' ? 'woody' : c[2], { at: [s * 0.36, 0.355, 0] }); } k.bowl(0, 0.75, 0); },
  desk: (b, c, k, o) => { b(block(1.25, 0.032, 0.58, 0.012, 0, 6), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0, 0.734, 0] }); b(block(0.5, 0.1, 0.5, 0.01), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0.32, 0.665, 0] }); for (const x of [-0.57, 0.57]) for (const z of [-0.24, 0.24]) b(block(0.034, 0.72, 0.034, 0.008), '#26241f', 'metal', { at: [x, 0.36, z] });
    b(new THREE.CylinderGeometry(0.075, 0.08, 0.02, 24), '#b08a4a', 'metal', { at: [-0.42, 0.76, -0.12] }); b(pipe([[-0.42, 0.76, -0.12], [-0.42, 1.02, -0.13], [-0.42, 1.09, -0.06], [-0.42, 1.07, 0.03]], 0.008, 8, 14), '#b08a4a', 'metal'); b(new THREE.SphereGeometry(0.075, 20, 10, 0, 7, 0, 1.6), '#b08a4a', 'metal', { at: [-0.42, 1.03, 0.06] }); k.bulb([-0.42, 1.02, 0.06], 0.04, o); k.books(0.38, 0.75, -0.08, 0.15, 3); k.vase(0.08, 0.75, -0.16, 0.12); },
  sideboard: (b, c, k) => { b(block(1.6, 0.52, 0.42, 0.012, 0, 6), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0, 0.43, 0] }); for (let i = 0; i < 33; i++) b(new THREE.CylinderGeometry(0.0185, 0.0185, 0.46, 6, 2, true), c[1], c[2] === 'wood' ? 'woody' : c[2], { at: [-0.745 + i * 0.0465, 0.43, 0.208] }); for (const x of [-0.66, 0.66]) for (const z of [-0.14, 0.14]) b(new THREE.CylinderGeometry(0.014, 0.011, 0.17, 8), '#b08a4a', 'metal', { at: [x, 0.085, z] });
    k.vase(-0.52, 0.69, 0, 0.2); k.books(0.02, 0.69, 0, 0.1, 3); b(new THREE.TorusGeometry(0.095, 0.028, 12, 32), '#2b2725', 'stone', { at: [0.5, 0.812, 0], turn: [0, 0.5, 0] }); b(block(0.12, 0.02, 0.08, 0.004), '#d9cdb8', 'stone', { at: [0.5, 0.7, 0] }); },
  shelf: (b, c, k, o, r) => { const st = (a) => (c[2] === 'wood' ? a : c[2]); for (const s of [-1, 1]) b(block(0.03, 1.96, 0.34, 0.006, 0, 4), c[1], st('woody'), { at: [s * 0.635, 0.98, 0] }); b(new THREE.BoxGeometry(1.25, 1.9, 0.012, 4, 8, 1), c[1], st('woody'), { at: [0, 0.99, -0.162] });
    const levels = [0.08, 0.45, 0.82, 1.19, 1.56, 1.945]; for (const y of levels) b(block(1.26, 0.028, 0.325, 0.006, 0, 5), c[1], st('woodx'), { at: [0, y, 0] });
    levels.slice(0, 5).forEach((y, j) => { let x = -0.6 + 0.12 * r(); const stop = [0.6, 0.12, 0.6, 0.0, 0.45][j]; if (j === 3) x = -0.1; while (x < (j === 3 ? 0.58 : stop)) { const w = 0.018 + 0.028 * r(), h = 0.2 + 0.09 * r(); if (r() < 0.07) { x += 0.06; continue; } b(new THREE.BoxGeometry(w, h, 0.17 + 0.05 * r()), BOOKS[Math.floor(r() * 8)], 'linen', { at: [x + w / 2, y + 0.014 + h / 2, 0.02] }); x += w + 0.002; } });
    k.vase(0.38, 0.464, 0.02, 0.2); k.vase(-0.38, 1.204, 0.02, 0.24, false); },
  arc: (b, c, k, o) => { const L = -0.55; b(k.turned([[0.001, 0], [0.2, 0], [0.2, 0.045], [0.185, 0.06], [0.001, 0.06]], 36), '#dcd6cc', 'stone', { at: [L, 0, 0] }); b(pipe([[L, 0.05, 0], [L, 0.9, 0], [L + 0.05, 1.45, 0], [L + 0.3, 1.88, 0], [L + 0.68, 2.03, 0], [L + 1.0, 1.95, 0], [L + 1.1, 1.8, 0]], 0.011, 10, 48), c[1], c[2]);
    b(new THREE.SphereGeometry(0.17, 32, 14, 0, 7, 0, 1.57), c[1], c[2], { at: [L + 1.1, 1.64, 0] }); b(new THREE.SphereGeometry(0.163, 28, 12, 0, 7, 0, 1.57), '#ffdca6', 'plain', { at: [L + 1.1, 1.64, 0], glow: o.lit ? 0.95 : 0.7 }); k.bulb([L + 1.1, 1.66, 0], 0.055, o); },
  lantern: (b, c, k, o) => { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; b(pipe([[0.05 * Math.cos(a), 0.86, 0.05 * Math.sin(a)], [0.2 * Math.cos(a), 0, 0.2 * Math.sin(a)]], 0.009, 7, 2), c[1], c[2]); } k.paper([0, 0.98, 0], 0.2, 0.37, o); },
  pendant: (b, c, k, o) => { b(new THREE.CylinderGeometry(0.004, 0.004, 0.62, 6), '#26241f', 'plain', { at: [0, 2.49, 0] }); b(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), c[1], c[2], { at: [0, 2.79, 0] }); const dome = k.turned([[0.001, 0.27], [0.17, 0.208], [0.262, 0.096], [0.298, 0], [0.305, 0], [0.27, 0.1], [0.18, 0.222], [0.07, 0.29], [0.001, 0.3]], 44); b(dome, c[1], c[2], { at: [0, 1.88, 0], tint: (q, p, n) => { if (o.lit && n.y < -0.05) q.set('#ffd9a0').multiplyScalar(1.25); } }); k.bulb([0, 1.96, 0], 0.06, o); },
  rug: (b, c, k) => { b(block(3.0, 0.012, 2.0, 0.006, 0, 22), c[1], c[2], { at: [0, 0.006, 0], tint: (q, p) => { const [x, z] = k.local(p), e = Math.min(1.5 - Math.abs(x), 1 - Math.abs(z)); if (e > 0.09 && e < 0.125) q.set(c[3]); } }); for (const s of [-1, 1]) for (let i = 0; i < 62; i++) b(new THREE.BoxGeometry(0.055, 0.004, 0.009), c[1], 'linen', { at: [s * 1.5, 0.004, -0.98 + i * 0.0321], turn: [0, 0.3 * Math.sin(i * 7), 0] }); },
  roundrug: (b, c) => { b(new THREE.RingGeometry(0.93, 1, 64, 1).rotateX(-Math.PI / 2), c[3], c[2], { at: [0, 0.011, 0] }); b(new THREE.RingGeometry(0.001, 0.94, 64, 8).rotateX(-Math.PI / 2), c[1], c[2], { at: [0, 0.011, 0] }); },
  olive: (b, c, k, o, r) => { k.pot(0.2, 0.36, c); const tips = [[0.05, 1.25, 0.05], [-0.2, 1.42, 0.05], [0.24, 1.5, -0.06], [0, 1.68, 0], [-0.1, 1.3, -0.2], [0.14, 1.36, 0.22], [-0.24, 1.58, 0.16], [0.2, 1.7, 0.14], [-0.06, 1.8, -0.12]]; b(pipe([[0, 0.3, 0], [0.03, 0.6, 0.02], [-0.02, 0.9, 0], [0.01, 1.15, 0]], 0.02, 8, 12), '#7a6b58', 'woody'); tips.forEach(([x, y, z]) => b(pipe([[0, 1.02, 0], [x * 0.5, (1.02 + y) / 2 + 0.03, z * 0.5], [x, y, z]], 0.0055, 5, 6), '#7a6b58', 'plain'));
    const list = []; for (const [x, y, z] of tips) for (let i = 0; i < 90; i++) { const t = 0.25 + 0.85 * r() ** 0.7, a = r() * 6.28, f = 0.15 * r() ** 0.6, e = r() * 6.28; list.push([x * t + f * Math.cos(e), 1.03 + (y - 1.05) * t + 0.2 * (r() - 0.4), z * t + f * Math.sin(e), a, 1.2 * r() - 0.3, 0.075 + 0.04 * r(), 0.0125]); } b(foliage(list), '#7f8b67', 'leaf', { thin: true, tint: (q, p) => q.multiplyScalar(0.75 + 0.5 * Math.abs(Math.sin(p.x * 90 + p.y * 70))) }); },
  leaves: (b, c, k, o, r) => { k.pot(0.19, 0.32, c); for (let i = 0; i < 13; i++) { const a = i * 2.4 + 0.3 * r(), far = 0.13 + 0.15 * r(), h = 0.38 + 0.46 * r(), pts = Array.from({ length: 9 }, (_, j) => { const t = j / 8; return [far * t * Math.cos(a) * 1.02, 0.28 + h * (1.5 * t - 0.6 * t * t), far * t * Math.sin(a) * 1.02]; }); b(strip(pts, (t) => (t < 0.45 ? 0.012 : 0.19 * Math.sin(Math.PI * Math.min(1, (t - 0.42) / 0.6)) ** 0.8 + 0.003), [-Math.sin(a), 0, Math.cos(a)]), ['#3f6243', '#4f744c', '#2f4f3a'][i % 3], 'leaf', { thin: true }); } },
  picture: (b, c, k, o) => k.frame(0.94, 1.24, o.cover), wide: (b, c, k, o) => k.frame(1.4, 0.86, o.cover),
  mirror: (b, c, k, o) => { const y0 = k.y; b(new THREE.TorusGeometry(0.385, 0.015, 10, 64), c[1], c[2], { at: [0, 0, 0] }); const g = new THREE.CircleGeometry(0.38, 48); b(g, k.night ? '#7d6a5b' : '#c9ccca', 'plain', { at: [0, 0, 0.002], glow: 1, tint: (q, p, n) => { const [x] = k.local(p); q.multiplyScalar(0.72 + 0.5 * Math.max(0, 1 - Math.abs(0.9 * x + 0.5 * (p.y - y0) - 0.05) * 3)); } }); },
  ledge: (b, c, k) => { b(block(1.1, 0.035, 0.24, 0.008, 0, 5), c[1], c[2] === 'wood' ? 'woodx' : c[2], { at: [0, -0.19, 0] }); k.vase(-0.38, -0.172, 0.01, 0.2); k.books(0.02, -0.172, 0, 0, 2); k.pot(0.06, 0.1, ['', '#ddd5c6', 'glaze'], [0.36, -0.172, 0]); const list = []; for (let i = 0; i < 46; i++) { const a = i * 2.4; list.push([0.36 + 0.025 * Math.cos(a), -0.08 + 0.05 * (i % 5) / 5, 0.025 * Math.sin(a), a, 0.9 - 0.03 * i, 0.09, 0.014]); } b(foliage(list), '#5f7a55', 'leaf', { thin: true }); },
  // ---- what guests leave (gifts.js) ----
  flowers: (b, c, k, o, r) => {
    b(k.turned([[0.001, 0], [0.042, 0], [0.05, 0.012], [0.056, 0.05], [0.044, 0.11], [0.036, 0.14], [0.043, 0.165], [0.038, 0.163], [0.03, 0.135], [0.001, 0.13]], 28), o.cover === 1 ? '#5f7a74' : '#e6dccb', 'glaze'); const list = [], n = [7, 6, 9][o.cover] ?? 7;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.4, far = i ? 0.045 + 0.03 * Math.sqrt(i / n) : 0, tall = 0.335 - 0.75 * far + 0.018 * r(), end = [far * Math.cos(a), tall, far * Math.sin(a)], lean = [0.6 * Math.sin(a) * far * 9, 0, -0.6 * Math.cos(a) * far * 9], put = (g, colour, y = 0, more = {}) => b(g, colour, 'leaf', { at: [end[0], end[1] + y, end[2]], turn: lean, ...more });
      b(pipe([[0.012 * Math.cos(a), 0.14, 0.012 * Math.sin(a)], [0.6 * end[0], 0.24, 0.6 * end[2]], end], 0.0028, 5, 6), '#5d7a48', 'leaf');
      if (o.cover === 0) { // tulips: a cup of petals, darker below
        const cup = k.turned([[0.001, -0.004], [0.017, 0.002], [0.025, 0.02], [0.023, 0.04], [0.014, 0.056], [0.01, 0.05], [0.001, 0.03]], 14), at = cup.attributes.position; for (let v = 0; v < at.count; v++) if (at.getY(v) > 0.045) at.setY(v, at.getY(v) + 0.008 * Math.cos(3 * Math.atan2(at.getZ(v), at.getX(v)))); cup.computeVertexNormals(); put(cup, c[1], 0, { tint: (q, p) => q.multiplyScalar(0.72 + 0.4 * Math.min(1, Math.max(0, (p.y - k.y - tall) / 0.05))) });
      } else if (o.cover === 1) { // peonies: many round petals
        for (let j = 0; j < 9; j++) { const e = j * 2.4, d = j ? 0.02 : 0; const g = new THREE.SphereGeometry(0.021, 10, 7); g.scale(1, 0.85, 1); g.translate(d * Math.cos(e), 0.018 - 0.008 * (j % 3), d * Math.sin(e)); put(g, j % 3 ? c[1] : '#f1b9c1', 0); }
      } else { // daisies
        for (let j = 0; j < 12; j++) { const e = (j / 12) * 2 * Math.PI, g = new THREE.SphereGeometry(1, 6, 4); g.scale(0.0125, 0.0022, 0.0048); g.translate(0.0165, 0, 0); g.rotateZ(0.12); g.rotateY(e); put(g, c[1], 0.004); } const eye = new THREE.SphereGeometry(0.0078, 10, 6); eye.scale(1, 0.6, 1); put(eye, '#d9a22f', 0.006);
      }
    }
    for (let i = 0; i < 12; i++) { const a = i * 2.4; list.push([0.02 * Math.cos(a), 0.15 + 0.008 * (i % 4), 0.02 * Math.sin(a), a, 0.75 + 0.35 * (i % 3), 0.085 + 0.02 * r(), 0.011]); } b(foliage(list), '#6a8752', 'leaf', { thin: true });
  },
  sweets: (b, c, k) => { // open, its lid leaning on it, a ribbon on the lid
    const W = 0.22, D = 0.145, z0 = 0.03, wall = (w, d, x, z) => b(block(w, 0.034, d, 0.002), c[1], c[2], { at: [x, 0.017, z0 + z] }); b(new THREE.BoxGeometry(W, 0.005, D), c[1], c[2], { at: [0, 0.004, z0] }); for (const s of [-1, 1]) { wall(W, 0.004, 0, s * (D / 2 - 0.002)); wall(0.004, D, s * (W / 2 - 0.002), 0); }
    b(new THREE.BoxGeometry(W - 0.01, 0.002, D - 0.01), '#f0e2c4', 'linen', { at: [0, 0.012, z0] });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = (i - 2) * 0.041, z = z0 + (j - 1) * 0.043, q = (i * 2 + j * 3) % 5, dark = ['#4a2a1b', '#6b3d22', '#efe0c6', '#3a1f16', '#8a5530'][q]; b(new THREE.CylinderGeometry(0.0185, 0.0145, 0.014, 14, 1, true), '#c9a35c', 'metal', { at: [x, 0.02, z] });
      if (q % 2) b(block(0.025, 0.02, 0.025, 0.005), dark, 'glaze', { at: [x, 0.028, z], turn: [0, 0.3 * q, 0] }); else { const g = new THREE.SphereGeometry(0.015, 14, 9); g.scale(1, 0.85, 1); b(g, dark, 'glaze', { at: [x, 0.027, z] }); } b(q === 2 ? new THREE.SphereGeometry(0.004, 7, 5) : new THREE.BoxGeometry(0.02, 0.0014, 0.003), q === 2 ? '#a8332f' : q % 2 ? '#e9d3a8' : '#f3e6cc', 'glaze', { at: [x, q === 2 ? 0.0415 : q % 2 ? 0.0388 : 0.04, z], turn: [0, 0.7, 0] }); }
    const tip = [-1.12, 0, 0], on = (g, colour, stuff, x, up, out) => b(g, colour, stuff, { at: [x, 0.048 + up * Math.cos(0.45) + out * 0.43, -0.068 - up * Math.sin(0.45) + out * 0.9], turn: [tip[0] + Math.PI / 2 - 0.9, 0, 0] });
    on(block(W + 0.006, 0.096, 0.012, 0.002), c[1], c[2], 0, 0, 0); on(new THREE.BoxGeometry(0.014, 0.0965, 0.0145), '#d9b06a', 'velvet', 0.045, 0, 0); on(new THREE.BoxGeometry(W + 0.007, 0.012, 0.0145), '#d9b06a', 'velvet', 0, 0.01, 0);
    for (const s of [-1, 1]) { const g = new THREE.TorusGeometry(0.013, 0.0035, 7, 16); g.scale(1.25, 0.75, 1); g.rotateZ(0.5 * s); g.translate(s * 0.014, 0, 0); on(g, '#e3bd78', 'velvet', 0.045, 0.012, 0.011); } on(new THREE.SphereGeometry(0.0055, 8, 6), '#e3bd78', 'velvet', 0.045, 0.012, 0.012);
  },
  candle: (b, c, k) => { // wax in coloured glass on a small brass plate; it burns in the evening
    const night = k.night; b(k.turned([[0.001, 0], [0.06, 0], [0.066, 0.007], [0.063, 0.0095], [0.05, 0.0075], [0.001, 0.0075]], 32), '#b08a4a', 'metal');
    b(k.turned([[0.001, 0.005], [0.036, 0.005], [0.041, 0.011], [0.0425, 0.092], [0.0405, 0.094], [0.0385, 0.092], [0.038, 0.074]], 32), c[1], c[2], { tint: (q, p) => { if (night) q.multiplyScalar(1 + 1.5 * Math.max(0, 1 - Math.abs(p.y - k.y - 0.066) / 0.05)); } });
    b(new THREE.CircleGeometry(0.0385, 28).rotateX(-Math.PI / 2), '#f3e6cb', 'plain', { at: [0, 0.074, 0], ...(night && { glow: 1.15 }) }); b(block(0.036, 0.03, 0.002, 0.0008), '#f1e8d6', 'linen', { at: [0, 0.042, 0.0418] }); for (const [w, y] of [[0.022, 0.048], [0.014, 0.041], [0.018, 0.035]]) b(new THREE.BoxGeometry(w, 0.0016, 0.001), '#4a3a2c', 'plain', { at: [0, y, 0.0431] });
    b(new THREE.CylinderGeometry(0.0009, 0.0009, 0.014, 6), '#2a211b', 'plain', { at: [0, 0.08, 0] }); if (night) { const f = k.turned([[0.0005, 0], [0.0048, 0.006], [0.0056, 0.012], [0.0034, 0.023], [0.0004, 0.034]], 12); b(f, '#ffdf9a', 'plain', { at: [0, 0.083, 0], glow: 1.7 }); k.halo([0, 0.1, 0], 0.42, '#ff9f4a', 0.6); }
  },
  cactus: (b, c, k) => {
    k.pot(0.056, 0.082, c); for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.044 * Math.sqrt((i + 0.5) / 16); b(new THREE.IcosahedronGeometry(0.0055, 0), i % 3 ? '#a89a84' : '#d8ccb6', 'stone', { at: [d * Math.cos(a), 0.074, d * Math.sin(a)] }); }
    const body = (w, tall, x, y, z) => { const ribs = 10, g = new THREE.SphereGeometry(1, 40, 18), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), f = 0.9 + 0.1 * Math.cos(ribs * a); q.setX(i, q.getX(i) * f); q.setZ(i, q.getZ(i) * f); } g.scale(w, tall / 2, w); g.computeVertexNormals(); b(g, '#5f8a5a', 'leaf', { at: [x, y + tall / 2, z], tint: (e, p) => { const [lx, lz] = k.local(p); e.multiplyScalar(0.8 + 0.28 * Math.cos(ribs * Math.atan2(lz - z, lx - x))); } });
      for (let i = 0; i < ribs; i++) for (let j = 0; j < 5; j++) { const a = (i / ribs) * 2 * Math.PI, u = -0.55 + 0.32 * j, s = Math.sqrt(1 - u * u); for (const t of [-0.5, 0.5]) b(new THREE.ConeGeometry(0.0007, 0.0085, 3).translate(0, 0.004, 0), '#f3ead2', 'plain', { at: [x + w * s * Math.cos(a), y + tall / 2 + (u * tall) / 2, z + w * s * Math.sin(a)], turn: [Math.sin(a) * 1.4 + t * 0.5, 0, -Math.cos(a) * 1.4 + t * 0.4] }); } };
    body(0.037, 0.108, -0.006, 0.07, 0); body(0.019, 0.05, 0.034, 0.072, 0.016);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * Math.PI, g = new THREE.SphereGeometry(1, 6, 5); g.scale(0.01, 0.0026, 0.0048); g.translate(0.009, 0, 0); g.rotateZ(0.65); g.rotateY(a); b(g, '#e5628a', 'leaf', { at: [-0.006, 0.178, 0] }); } b(new THREE.SphereGeometry(0.0045, 8, 6), '#f3cf5a', 'leaf', { at: [-0.006, 0.181, 0] });
  },
};

/**
 * One piece, standing where the plan says. light: for createKit; material: stuff.js; lit: whether its lamp is on.
 * Returns { group, dispose }: the group is at the piece's place, so moving it moves the piece (its light is made anew when it is put down).
 */
export function buildPiece(p, { light, material, lit }) {
  const at = stand(p), kind = PIECES[p.kind], wall = kind.on === 'wall', small = kind.on === 'small', y = wall ? p.y : small ? at.low : 0, inside = { at: [at.x, y, at.z], turn: [0, at.turn, 0] }, kit = createKit(light), codes = [], r = seeded([...p.id].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7) % 99991);
  const cover = COVERS[kind.cover][p.cover] ?? COVERS[kind.cover][0], o = { lit: lit && !!kind.lamp, cover: p.cover };
  const b = (g, colour, stuff, more = {}) => { codes.push([g.attributes.position.count, codeOf(stuff)]); kit.add(g, colour, { inside, floor: !wall, ...more }); };
  const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, at.turn, 0)), main = new THREE.Vector3();
  /** Tint of a cushion: its broad side is light, its edges go into the seam. way: the broad side, in the piece. */
  const seam = (way) => { const m = main.clone().set(...way).normalize().applyQuaternion(q0); return (c, p, n) => c.multiplyScalar(0.3 + 0.7 * Math.min(1, Math.max(0, n.dot(m)) * 1.2)); };
  const toWorld = (x, h, z) => [at.x + x * Math.cos(at.turn) + z * Math.sin(at.turn), y + h, at.z + z * Math.cos(at.turn) - x * Math.sin(at.turn)];
  const k = {
    seam, y, night: lit, turned: kit.turned, halo: (q, size, colour, strength) => kit.halo(toWorld(...q), size, colour, strength), local: (q) => { const x = q.x - at.x, z = q.z - at.z; return [x * Math.cos(at.turn) - z * Math.sin(at.turn), x * Math.sin(at.turn) + z * Math.cos(at.turn)]; },
    feet(w, d, h, t) { for (const i of [-1, 1]) for (const j of [-1, 1]) b(new THREE.CylinderGeometry(t, t * 0.8, h, 10), '#3b2a20', 'woody', { at: [(i * w) / 2, h / 2, (j * d) / 2] }); },
    books(x, h, z, turn, n) { let up = h; for (let i = 0; i < n; i++) { const t = 0.022 + 0.016 * r(), w = 0.25 - 0.035 * i; b(block(w * 0.74, t, w, 0.003), BOOKS[Math.floor(r() * 8)], 'linen', { at: [x, up + t / 2, z], turn: [0, turn + 0.25 * (r() - 0.5), 0] }); up += t; } },
    vase(x, h, z, tall, sprig = true) {
      b(kit.turned([[0.001, 0], [0.2, 0], [0.36, 0.22], [0.34, 0.5], [0.14, 0.78], [0.13, 0.92], [0.18, 1], [0.13, 0.99], [0.1, 0.9], [0.001, 0.88]], 28), ['#cdb99a', '#e2d8c8', '#6a5344'][Math.floor(r() * 3)], 'glaze', { at: [x, h, z], size: tall });
      if (sprig) { const list = []; for (let i = 0; i < 5; i++) { const a = r() * 6.28, l = tall * (1 + 0.5 * r()), end = [x + 0.32 * l * Math.cos(a), h + tall + 0.85 * l, z + 0.32 * l * Math.sin(a)]; b(pipe([[x, h + tall * 0.8, z], [x + 0.1 * l * Math.cos(a), h + tall + 0.4 * l, z + 0.1 * l * Math.sin(a)], end], 0.0025, 4, 6), '#8a7350', 'plain'); for (let j = 0; j < 9; j++) { const t = 0.3 + 0.08 * j; list.push([x + (end[0] - x) * t * t, h + tall + 0.85 * l * t, z + (end[2] - z) * t * t, a + (j % 2 ? 1.2 : -1.2), 0.6, 0.045, 0.011]); } } b(foliage(list), '#b9a06a', 'leaf', { thin: true }); }
    },
    bowl(x, h, z) { b(kit.turned([[0.001, 0], [0.07, 0], [0.1, 0.012], [0.17, 0.075], [0.165, 0.08], [0.09, 0.025], [0.001, 0.02]], 36), '#6a5344', 'glaze', { at: [x, h, z] }); for (const [a, c] of [[0, '#c8763a'], [2.1, '#d19a3f'], [4.2, '#c2672f']]) b(new THREE.SphereGeometry(0.037, 14, 10), c, 'glaze', { at: [x + 0.05 * Math.cos(a), h + 0.058, z + 0.05 * Math.sin(a)] }); },
    pot(w, h, c, [x, y0, z] = [0, 0, 0]) { b(kit.turned([[0.001, 0], [w * 0.72, 0], [w * 0.8, h * 0.08], [w, h * 0.95], [w * 0.98, h], [w * 0.88, h], [w * 0.86, h * 0.88], [0.001, h * 0.88]], 32), c[1], c[2], { at: [x, y0, z], tint: (q, p) => { const [lx, lz] = k.local(p); if (p.y - y - y0 > h * 0.86 && Math.hypot(lx - x, lz - z) < w * 0.8) q.set('#33261d'); } }); },
    bulb(q, size, s) { b(new THREE.SphereGeometry(size, 16, 10), s.lit ? '#ffe2b0' : '#e9e0cf', 'plain', { at: q, ...(s.lit && { glow: 1.5 }) }); if (s.lit) kit.halo(toWorld(...q), 0.95, '#ff9f4a', 0.42); },
    shade(q, r0, r1, h, s) { b(new THREE.CylinderGeometry(r0, r1, h, 32, 4, true), s.lit ? '#ffd29a' : '#e8dcc6', 'linen', { at: q, ...(s.lit && { glow: 1, tint: (c, p) => c.multiplyScalar(0.8 + 0.42 * (1 - Math.min(1, Math.abs(p.y - y - q[1] + 0.02) / (h * 0.6)))) }) }); if (s.lit) kit.halo(toWorld(...q), 1.0, '#ff9f4a', 0.4); },
    paper(q, w, h, s) { const g = new THREE.SphereGeometry(1, 36, 30), v = g.attributes.position; for (let i = 0; i < v.count; i++) { const f = 1 + 0.018 * Math.cos(v.getY(i) * 40); v.setX(i, v.getX(i) * f); v.setZ(i, v.getZ(i) * f); } g.computeVertexNormals(); b(g, s.lit ? '#ffe0b2' : '#ece4d4', 'plain', { at: q, size: [w, h, w], ...(s.lit && { glow: 1, tint: (c, p, n) => c.multiplyScalar(0.84 + 0.26 * (1 - Math.min(1, Math.abs(p.y - q[1]) / h)) + 0.05 * Math.sin(p.y * 105)) }) }); if (s.lit) kit.halo(toWorld(...q), 1.5, '#ffa552', 0.42); },
    frame(w, h, n) {
      for (const [a, c, x, v] of [[w, 0.022, 0, h / 2 - 0.011], [w, 0.022, 0, -h / 2 + 0.011], [0.022, h, w / 2 - 0.011, 0], [0.022, h, -w / 2 + 0.011, 0]]) b(new THREE.BoxGeometry(a, c, 0.045), '#6e4a2f', a > c ? 'woodx' : 'woody', { at: [x, v, 0] });
      const m = kit.sheet(new THREE.PlaneGeometry(w - 0.04, h - 0.04, 6, 6), paint(Math.round(360 * w), Math.round(360 * h), (g, W, H, rand) => { const e = 0.07 * W; g.fillStyle = '#efe8da'; g.fillRect(0, 0, W, H); g.save(); g.translate(e, e); g.beginPath(); g.rect(0, 0, W - 2 * e, H - 2 * e); g.clip(); ART[n](g, W - 2 * e, H - 2 * e, rand); g.restore(); for (let i = 0; i < 30; i++) spot(g, rand() * W, rand() * H, W * 0.2, i % 2 ? '255,255,255' : '60,40,20', 0.03); }), { at: [0, 0, 0], name: 'art' }); kit.place(m.geometry, inside); m.geometry.attributes.color && kit.bake(m.geometry, 0xffffff, { floor: false });
    },
  };
  if (small) kit.under(at.x, at.z, kind.size[0] + 0.05, kind.size[1] + 0.05, 0.62, at.turn);
  else if (!wall && kind.on !== 'rug' && kind.on !== 'high') { const [w, d] = kind.size; kit.under(at.x, at.z, w * (p.kind === 'arc' ? 0.36 : 1.0) + 0.34, d + 0.34, p.kind === 'arc' ? 0 : 0.72, at.turn); if (w > 1) kit.under(at.x, at.z, w + 0.9, d + 0.8, 0.34, at.turn); }
  MAKE[p.kind](b, cover, k, o, r);
  const group = kit.done(); group.name = 'piece'; group.getObjectByName('shadow').removeFromParent();
  const things = group.getObjectByName('things'), stuff = new Float32Array(things.geometry.attributes.position.count); let i = 0; for (const [n, code] of codes) { stuff.fill(code, i, i + n); i += n; }
  things.geometry.setAttribute('stuff', new THREE.BufferAttribute(stuff, 1)); things.material.dispose(); things.material = material;
  if (small) group.getObjectByName('under').geometry.translate(0, y, 0); // its shadow lies on the table
  const back = new THREE.Matrix4().compose(new THREE.Vector3(...inside.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...inside.turn)), new THREE.Vector3(1, 1, 1)).invert();
  for (const m of group.children) m.geometry.applyMatrix4(back); group.position.set(...inside.at); group.rotation.y = at.turn;
  return { id: p.id, group, high: at.top, dispose: kit.dispose };
}
