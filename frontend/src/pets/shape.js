// The body of an animal, made in code: round pieces (ellipsoids and tapered limbs) that melt into each other, and one closed skin drawn round them.
// Each piece hangs on a bone, and a point of the skin follows the bones whose pieces are near it, so the joints bend softly. docs/PETS.md.
import * as THREE from 'three';

const CELL = 0.0115; // metres between the points of the skin
const V = (x, y, z) => [x, y, z];

/** Limb from a to b, ra thick at a and rb at b. */
const limb = (bone, a, b, ra, rb, more = {}) => ({ bone, a, b, ra, rb, k: 0.03, ...more });
/** Ellipsoid at c with half sizes r; turn: about x, then z. */
const ball = (bone, c, r, more = {}) => ({ bone, c, r, k: 0.03, ...more });
const both = (fn) => [...fn('l', 1), ...fn('r', -1)];

/** joints: where each bone turns, in the animal standing at rest (it looks along +z); parents; legs: hip, knee, paw. */
const ANIMAL = {
  dog: {
    joints: { hips: V(0, 0.36, -0.15), chest: V(0, 0.37, 0.06), neck: V(0, 0.42, 0.17), head: V(0, 0.545, 0.245), tail1: V(0, 0.42, -0.25), tail2: V(0, 0.51, -0.31), tail3: V(0, 0.60, -0.325), ear: V(0.082, 0.685, 0.24) },
    front: { x: 0.068, z: 0.145, hip: 0.31, knee: 0.17, kz: 0.13, size: 0.038 }, back: { x: 0.072, z: -0.165, hip: 0.31, knee: 0.185, kz: -0.115, size: 0.037 },
    pieces: (j) => [
      ball('chest', V(0, 0.36, 0.105), V(0.104, 0.124, 0.125)), ball('hips', V(0, 0.365, -0.15), V(0.092, 0.1, 0.115)), limb('hips', V(0, 0.36, -0.1), V(0, 0.355, 0.05), 0.088, 0.098, { k: 0.05 }),
      limb('neck', V(0, 0.41, 0.155), V(0, 0.54, 0.225), 0.078, 0.07, { k: 0.05 }),
      ball('head', V(0, 0.61, 0.255), V(0.112, 0.1, 0.104)), limb('head', V(0, 0.575, 0.33), V(0, 0.565, 0.4), 0.062, 0.047, { k: 0.035 }), ball('head', V(0, 0.545, 0.345), V(0.046, 0.03, 0.055)),
      ...both((s, x) => [ball('head', V(0.05 * x, 0.572, 0.33), V(0.04, 0.038, 0.045)), // cheeks
        limb(`ear_${s}`, V(0.072 * x, 0.692, 0.236), V(0.118 * x, 0.685, 0.243), 0.021, 0.021, { k: 0.016 }), ball(`ear_${s}`, V(0.142 * x, 0.622, 0.25), V(0.0185, 0.083, 0.047), { tilt: 0.2 * x, k: 0.013 })]),
      limb('tail1', V(0, 0.4, -0.23), j.tail2, 0.04, 0.032), limb('tail2', j.tail2, j.tail3, 0.034, 0.032), limb('tail3', j.tail3, V(0, 0.665, -0.29), 0.032, 0.018),
    ],
    face: { eye: V(0.047, 0.628, 0.345), size: 0.0215, iris: '#6b3f1d', nose: V(0, 0.594, 0.45), noseSize: V(0.021, 0.015, 0.013), mouth: V(0, 0.552, 0.43), collar: 0.45, tongue: V(0, 0.536, 0.425) },
  },
  cat: {
    joints: { hips: V(0, 0.25, -0.125), chest: V(0, 0.255, 0.05), neck: V(0, 0.29, 0.13), head: V(0, 0.36, 0.175), tail1: V(0, 0.28, -0.205), tail2: V(0, 0.36, -0.27), tail3: V(0, 0.455, -0.275), ear: V(0.055, 0.488, 0.18) },
    front: { x: 0.042, z: 0.115, hip: 0.215, knee: 0.115, kz: 0.1, size: 0.025 }, back: { x: 0.047, z: -0.135, hip: 0.215, knee: 0.125, kz: -0.095, size: 0.026 },
    pieces: (j) => [
      ball('chest', V(0, 0.25, 0.085), V(0.066, 0.078, 0.09)), ball('hips', V(0, 0.255, -0.125), V(0.065, 0.074, 0.09)), limb('hips', V(0, 0.25, -0.09), V(0, 0.245, 0.04), 0.063, 0.063, { k: 0.05 }),
      limb('neck', V(0, 0.285, 0.115), V(0, 0.36, 0.165), 0.05, 0.05, { k: 0.04 }),
      ball('head', V(0, 0.42, 0.185), V(0.09, 0.078, 0.078)), ball('head', V(0, 0.393, 0.245), V(0.036, 0.027, 0.03), { k: 0.025 }),
      ...both((s, x) => [ball('head', V(0.019 * x, 0.391, 0.262), V(0.021, 0.018, 0.018), { k: 0.012 }), ball('head', V(0.048 * x, 0.398, 0.215), V(0.034, 0.034, 0.036), { k: 0.025 }), // cheeks
        limb(`ear_${s}`, V(0.05 * x, 0.472, 0.178), V(0.07 * x, 0.548, 0.172), 0.041, 0.008, { flat: 0.4, k: 0.014 })]),
      limb('tail1', V(0, 0.27, -0.19), j.tail2, 0.024, 0.021, { k: 0.025 }), limb('tail2', j.tail2, j.tail3, 0.021, 0.02), limb('tail3', j.tail3, V(0, 0.53, -0.235), 0.02, 0.016),
    ],
    face: { eye: V(0.038, 0.428, 0.252), size: 0.0205, iris: '#7d9440', slit: true, nose: V(0, 0.409, 0.279), noseSize: V(0.0085, 0.0062, 0.006), noseColour: '#c4757a', mouth: V(0, 0.388, 0.276), collar: 0.45, whiskers: V(0.03, 0.392, 0.268), tongue: V(0, 0.378, 0.266) },
  },
  rabbit: {
    joints: { hips: V(0, 0.17, -0.09), chest: V(0, 0.17, 0.045), neck: V(0, 0.205, 0.095), head: V(0, 0.245, 0.125), tail1: V(0, 0.18, -0.185), tail2: V(0, 0.19, -0.2), tail3: V(0, 0.2, -0.21), ear: V(0.027, 0.355, 0.115) },
    front: { x: 0.036, z: 0.09, hip: 0.13, knee: 0.07, kz: 0.075, size: 0.021 }, back: { x: 0.062, z: -0.075, hip: 0.135, knee: 0.08, kz: -0.025, size: 0.026, long: 1.9 },
    pieces: () => [
      ball('hips', V(0, 0.165, -0.085), V(0.09, 0.098, 0.108)), ball('chest', V(0, 0.16, 0.05), V(0.068, 0.076, 0.08), { k: 0.05 }), ball('neck', V(0, 0.2, 0.095), V(0.05, 0.055, 0.045), { k: 0.04 }),
      ball('head', V(0, 0.29, 0.135), V(0.074, 0.07, 0.076)), ball('head', V(0, 0.268, 0.195), V(0.036, 0.03, 0.03), { k: 0.03 }),
      ...both((s, x) => [ball('head', V(0.036 * x, 0.268, 0.168), V(0.032, 0.032, 0.036)), ball('hips', V(0.064 * x, 0.12, -0.07), V(0.036, 0.062, 0.068)),
        ball(`ear_${s}`, V(0.043 * x, 0.435, 0.095), V(0.026, 0.092, 0.013), { tilt: -0.13 * x, k: 0.014 }), limb(`ear_${s}`, V(0.025 * x, 0.34, 0.122), V(0.033 * x, 0.38, 0.108), 0.019, 0.015, { k: 0.015 })]),
      ball('tail1', V(0, 0.185, -0.196), V(0.036, 0.036, 0.034), { k: 0.012 }),
    ],
    face: { eye: V(0.052, 0.303, 0.184), size: 0.0175, iris: '#4a2a1a', nose: V(0, 0.283, 0.228), noseSize: V(0.0085, 0.006, 0.006), noseColour: '#d98b90', mouth: V(0, 0.267, 0.225), collar: 0.3, whiskers: V(0.024, 0.268, 0.215), tongue: V(0, 0.256, 0.215) },
  },
};
export const PARENTS = { hips: null, chest: 'hips', neck: 'chest', head: 'neck', ear_l: 'head', ear_r: 'head', tail1: 'hips', tail2: 'tail1', tail3: 'tail2' };
for (const [leg, on] of [['fl', 'chest'], ['fr', 'chest'], ['bl', 'hips'], ['br', 'hips']]) Object.assign(PARENTS, { [`${leg}_up`]: on, [`${leg}_low`]: `${leg}_up`, [`${leg}_paw`]: `${leg}_low` });
export const BONES = Object.keys(PARENTS);
export const LEGS = ['fl', 'fr', 'bl', 'br'];

/** Where the bones of an animal turn, and its round pieces, the legs included. */
export function plan(animal) {
  const A = ANIMAL[animal], { ear, ...one } = A.joints, joints = { ...one, ear_l: ear, ear_r: V(-ear[0], ear[1], ear[2]) }, pieces = A.pieces(A.joints).map((p) => p);
  for (const leg of LEGS) {
    const front = leg[0] === 'f', L = front ? A.front : A.back, x = L.x * (leg[1] === 'l' ? 1 : -1), s = L.size, long = L.long ?? 1.35;
    const hip = V(x * 0.94, L.hip, L.z), knee = V(x, L.knee, L.kz), paw = V(x, s * 0.75, L.z);
    Object.assign(joints, { [`${leg}_up`]: hip, [`${leg}_low`]: knee, [`${leg}_paw`]: paw });
    pieces.push(limb(`${leg}_up`, hip, knee, s * (front ? 1.3 : 1.75), s * 0.98, { k: 0.035 }));
    if (!front && animal !== 'rabbit') { const hock = V(x, L.knee * 0.56, L.z - s * 0.9); pieces.push(limb(`${leg}_low`, knee, hock, s * 0.95, s * 0.72, { k: 0.02 }), limb(`${leg}_low`, hock, paw, s * 0.72, s * 0.8, { k: 0.02 })); } else pieces.push(limb(`${leg}_low`, knee, paw, s * 0.95, s * 0.84, { k: 0.02 }));
    pieces.push(ball(`${leg}_paw`, V(x, s * 0.72, L.z + s * (0.42 * long)), V(s * 1.1, s * 0.74, s * long), { k: 0.014 }));
  }
  return { joints, pieces, face: A.face };
}

/** Distance from a point to one piece: below 0 inside. */
function far(p, x, y, z) {
  if (p.c) {
    let dx = x - p.c[0], dy = y - p.c[1]; const dz = z - p.c[2];
    if (p.tilt) { const c = Math.cos(p.tilt), s = Math.sin(p.tilt), t = dx * c - dy * s; dy = dx * s + dy * c; dx = t; }
    const [rx, ry, rz] = p.r, k0 = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2), k1 = Math.sqrt((dx / rx ** 2) ** 2 + (dy / ry ** 2) ** 2 + (dz / rz ** 2) ** 2);
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
  }
  const { a, b } = p, ax = x - a[0], ay = y - a[1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]; let az = z - a[2];
  const h = Math.max(0, Math.min(1, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)));
  let ez = az - bz * h; if (p.flat) ez /= p.flat; // an ear: thin from front to back
  const d = Math.sqrt((ax - bx * h) ** 2 + (ay - by * h) ** 2 + ez * ez) - (p.ra + (p.rb - p.ra) * h);
  return p.flat && d > 0 ? d * p.flat : d;
}
/** Distance to the whole animal; the pieces melt together over their k. */
export function distance(pieces, x, y, z) {
  let d = 1e9;
  for (const p of pieces) { const e = far(p, x, y, z), h = Math.max(0, p.k - Math.abs(d - e)) / p.k; d = Math.min(d, e) - h * h * p.k * 0.25; }
  return d;
}
/** Which way is out at a point, into n. */
function outward(pieces, x, y, z, n, e = 0.002) {
  n[0] = distance(pieces, x + e, y, z) - distance(pieces, x - e, y, z); n[1] = distance(pieces, x, y + e, z) - distance(pieces, x, y - e, z); n[2] = distance(pieces, x, y, z + e) - distance(pieces, x, y, z - e);
  const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
}
/** The nearest point of the skin, and which way is out there. */
export function onSkin(pieces, at, steps = 12) {
  const p = [...at], n = [0, 0, 0], e = 0.0015;
  const slope = () => outward(pieces, p[0], p[1], p[2], n, e);
  for (let s = 0; s < steps; s++) { slope(); const d = distance(pieces, ...p); if (Math.abs(d) < 1e-5) break; for (let i = 0; i < 3; i++) p[i] -= n[i] * d * 0.9; }
  slope(); return { point: p, normal: n };
}

/** One skin round the pieces ("surface nets": a point in every cell the skin goes through, joined to its neighbours). */
export function skin(pieces, cell = CELL) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of pieces) for (let i = 0; i < 3; i++) {
    const r = p.c ? Math.max(...p.r) : Math.max(p.ra, p.rb), ends = p.c ? [p.c] : [p.a, p.b];
    for (const q of ends) { lo[i] = Math.min(lo[i], q[i] - r); hi[i] = Math.max(hi[i], q[i] + r); }
  }
  for (let i = 0; i < 3; i++) { lo[i] -= 2.5 * cell; hi[i] += 2.5 * cell; }
  const B = 4, n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell / B) * B + 1), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k), d = new Float32Array(nx * ny * nz).fill(1);
  // whole blocks far from the skin are left out
  const wide = B * cell, reach = wide * 1.75, blocks = new Map(), bx = (nx - 1) / B, by = (ny - 1) / B; // block -> the pieces near it: only these are asked there
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const cx = lo[0] + i * cell + wide / 2, cy = lo[1] + j * cell + wide / 2, cz = lo[2] + k * cell + wide / 2, some = pieces.filter((p) => far(p, cx, cy, cz) < reach + 0.05);
    if (!some.length || distance(some, cx, cy, cz) > reach) continue;
    blocks.set((i / B) + bx * ((j / B) + by * (k / B)), some);
    for (let kk = k; kk <= k + B; kk++) for (let jj = j; jj <= j + B; jj++) for (let ii = i; ii <= i + B; ii++) { const a = at(ii, jj, kk); if (d[a] === 1) d[a] = distance(some, lo[0] + ii * cell, lo[1] + jj * cell, lo[2] + kk * cell); }
  }
  const index = new Int32Array(nx * ny * nz).fill(-1), points = [], faces = [], near = [], step = [1, nx, nx * ny];
  const corners = []; for (let c = 0; c < 8; c++) corners.push([c & 1, (c >> 1) & 1, c >> 2]);
  const edges = []; for (let a = 0; a < 8; a++) for (let bit = 1; bit < 8; bit <<= 1) if (!(a & bit)) edges.push([a, a | bit]);
  const v = new Float32Array(8), off = corners.map(([x, y, z]) => x + nx * (y + ny * z));
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j, k); let inside = 0; for (let c = 0; c < 8; c++) { v[c] = d[a + off[c]]; if (v[c] < 0) inside++; }
    if (!inside || inside === 8) continue;
    const s = [0, 0, 0]; let m = 0;
    for (const [p, q] of edges) if ((v[p] < 0) !== (v[q] < 0)) { const t = v[p] / (v[p] - v[q]); for (let x = 0; x < 3; x++) s[x] += corners[p][x] + (corners[q][x] - corners[p][x]) * t; m++; }
    index[a] = points.length / 3; near.push(blocks.get(((i / B) | 0) + bx * (((j / B) | 0) + by * ((k / B) | 0))) ?? pieces); points.push(lo[0] + (i + s[0] / m) * cell, lo[1] + (j + s[1] / m) * cell, lo[2] + (k + s[2] / m) * cell);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let x = 0; x < 3; x++) {
    const a = at(i, j, k), b = a + step[x]; if ((d[a] < 0) === (d[b] < 0)) continue;
    const u = step[(x + 1) % 3], w = step[(x + 2) % 3], q = [index[a], index[a - u], index[a - u - w], index[a - w]]; if (q.includes(-1)) continue;
    if (d[a] < 0) faces.push(q[0], q[1], q[2], q[0], q[2], q[3]); else faces.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  return { points: new Float32Array(points), faces, near };
}

const clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Four numbers for every point, for the pattern of the coat (coat.js): how much of a white sock, bib or muzzle; of a dark mask; inside of an ear (below 0: how much of a leg or tail); underside. */
function zones(animal, piece, [x, y, z], n, j) {
  const paw = clamp(1 - y / (j.chest[1] * 0.42)), leg = /_(up|low|paw)$/.test(piece.bone), head = piece.bone === 'head', ear = piece.bone.startsWith('ear'), tail = piece.bone.startsWith('tail');
  const hy = j.head[1], hs = j.ear_l[0] * 1.3;
  const muzzle = head ? smooth(0.55, 1.05, (z - j.head[2]) / (hs * 1.05) - (y - hy) / (hs * 2.4)) : 0, blaze = head ? smooth(0.32, 0.12, Math.abs(x) / hs) * smooth(0.2, 0.7, n[2] + 0.35 * n[1]) : 0;
  const bib = !leg && !head && !ear && !tail ? smooth(0.1, 0.75, n[2] * 0.75 - n[1] * 0.65) * smooth(j.hips[2] * 0.2, j.chest[2] + 0.04, z) : 0;
  const tip = piece.bone === 'tail3' ? smooth(0.25, 0.75, (y - j.tail3[1]) / 0.06 + 0.2) : animal === 'rabbit' && tail ? 1 : 0;
  const sock = Math.max(leg ? smooth(0.15, 0.6, paw) : 0, muzzle, blaze, bib, tip);
  const dark = Math.max(leg ? smooth(0.0, 0.75, paw) : 0, ear ? 1 : 0, tail && animal !== 'rabbit' ? (piece.bone === 'tail1' ? 0.5 : 1) : 0, head ? smooth(0.35, 0.95, (z - j.head[2]) / hs - Math.max(0, (y - hy) / (hs * 1.6) - 0.55)) : 0);
  const pink = ear && animal !== 'dog' ? smooth(0.55, 0.9, n[2]) : 0;
  const limb = leg ? smooth(-0.1, 0.35, paw) : tail && animal !== 'rabbit' ? 1 : 0;
  return [sock, dark, limb ? -limb : pink, leg || head || ear || tail ? 0 : smooth(0.35, 0.9, -n[1])];
}

const ready = new Map();
/** The skin of an animal as a geometry with bones, and what the rig needs. Made once for each animal and shared by all of them. */
export function animalShape(animal) {
  if (ready.has(animal)) return ready.get(animal);
  const { joints, pieces, face } = plan(animal), { points, faces, near: about } = skin(pieces, animal === 'dog' ? 0.0135 : CELL), count = points.length / 3;
  const normal = new Float32Array(3 * count), skinIndex = new Uint16Array(4 * count), skinWeight = new Float32Array(4 * count), zone = new Float32Array(4 * count);
  for (let i = 0; i < count; i++) {
    const p = [points[3 * i], points[3 * i + 1], points[3 * i + 2]], n = [0, 0, 0];
    outward(about[i], p[0], p[1], p[2], n); normal.set(n, 3 * i);
    const near = {}; let first = null;
    for (const q of about[i]) { const d = far(q, p[0], p[1], p[2]); if (!first || d < first.d) first = { d, q }; near[q.bone] = Math.min(near[q.bone] ?? 1e9, d); }
    const best = Object.entries(near).map(([b, d]) => [b, Math.exp(-(d - first.d) / 0.011)]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((s, b) => s + b[1], 0);
    best.forEach(([b, w], k) => { skinIndex[4 * i + k] = BONES.indexOf(b); skinWeight[4 * i + k] = w / sum; });
    zone.set(zones(animal, first.q, p, n, joints), 4 * i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(points, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4)); g.setAttribute('zone', new THREE.BufferAttribute(zone, 4));
  g.setIndex(faces);
  const made = { geometry: g, joints, pieces, face }; ready.set(animal, made); return made;
}
