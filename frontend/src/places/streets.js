// The streets for a ride (docs/PLACES.md): a small town in the evening, about 120 metres across. A loop with round corners, two roads that cross in the
// middle, houses with flat roofs, a park, trees and lamps. world/roads.js says where the roads are; everything here stands beside them. Traffic keeps left.
import * as THREE from 'three';
import { createKit, dome, fade, grain, paint, seeded, shine, soft } from './kit.js';
import { whole } from './ahead.js';
import { farAway, goalsInSteps, hillsAt } from './townGoals.js';
import { MEETS, ROAD, START, leftOf } from '../world/roads.js';

const { half: H, loop: L, bend: B, kerb: K } = ROAD, WALK = 2.5, HIGH = 0.12, WHITE = '#cfc7ba', POST = '#2a2830'; // WALK: how wide the pavement is, HIGH: its kerb
const WALLS = ['#d8c3a6', '#c7a189', '#dccfb2', '#aeb3a2', '#b0a8ae', '#c2a097', '#a3a9ac', '#e2dacb'], DOORS = ['#5a3a2a', '#2f3e54', '#642a38', '#3a4a40'];

function sky(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#070b1a'], [0.24, '#121f3e'], [0.34, '#2a3a5c'], [0.41, '#565a7a'], [0.45, '#95707e'], [0.48, '#d08f70'], [0.505, '#ecb888'], [1, '#47455c']]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 300; i++) { const y = h * 0.34 * r(); g.fillStyle = `rgba(255,255,255,${(0.2 + 0.7 * r() ** 3) * (1 - y / (h * 0.36))})`; g.beginPath(); g.arc(r() * w, y, 0.5 + 1.1 * r() ** 4, 0, 7); g.fill(); }
  for (let i = 0; i < 16; i++) { const cx = r() * w, cy = h * (0.36 + 0.09 * r()), parts = Array.from({ length: 9 }, () => [r(), r(), r()]); for (const off of [-w, 0, w]) for (const [a, b, c] of parts) { g.save(); g.translate(cx + off + (a - 0.5) * 240, cy + b * 10); g.scale(3.8, 1); soft(g, 0, 0, 9 + 11 * c, '255,164,140', 0.14); g.restore(); } }
  // two rows of hills, the farther one paler; each edge in three thin steps, so that it is soft
  for (const [colour, tall, by] of [['#8a7488', 1.35, 1.9], ['#5a5670', 0.85, 0]]) for (const [off, much] of [[-1.6, 0.35], [0, 0.6], [1.6, 1]]) { g.globalAlpha = much; g.fillStyle = colour; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 180; i++) { const a = (i / 180) * 2 * Math.PI; g.lineTo((i / 180) * w, off + h * (0.5 - tall * (0.013 + 0.01 * Math.sin(a * 5 + by) + 0.006 * Math.sin(a * 13 + by)) * hillsAt(i / 180))); } g.lineTo(w, h); g.fill(); } g.globalAlpha = 1;
  farAway(g, w, h, 0.5);
}
const asphalt = (g, w, h, r) => { g.fillStyle = '#4b484e'; g.fillRect(0, 0, w, h); grain(g, w, h, r, 9000, 0.12, 0.1, 1.3); };

/** A flat shape on the ground with round corners; radius: of the corners (x1,z1), (x0,z1), (x0,z0), (x1,z0). in_: how much smaller all round. */
function outline(x0, z0, x1, z1, radius, in_ = 0, path = new THREE.Shape()) {
  x0 += in_; z0 += in_; x1 -= in_; z1 -= in_;
  [[x1, z1, 0], [x0, z1, 1], [x0, z0, 2], [x1, z0, 3]].forEach(([x, z, k]) => {
    const q = Math.max(0.05, radius[k] - in_), cx = x - Math.sign(x - (x0 + x1) / 2) * q, cz = z - Math.sign(z - (z0 + z1) / 2) * q;
    for (let i = 0; i <= 10; i++) { const a = ((k + i / 10) * Math.PI) / 2, X = cx + q * Math.cos(a), Z = cz + q * Math.sin(a); if (!k && !i) path.moveTo(X, Z); else path.lineTo(X, Z); }
  });
  path.closePath(); return path;
}
const slab = (shape, high) => new THREE.ExtrudeGeometry(shape, { depth: high, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, high, 0); // a shape's (x, y) is the ground's (x, z)

/** In small pieces, for places/ahead.js. */
export function* streetsInSteps() {
  const kit = createKit({ sky: '#a3aece', soil: '#7c6a68', all: 0.6, sun: { from: [-0.6, 0.42, -0.62], colour: '#ffb27c', power: 0.62 }, shadow: 0.38, shadowColour: 0x0a1424 }), r = seeded(23), pools = [], heads = [];
  const heaven = dome(kit, paint(2048, 1024, sky, { seed: 5 }), 56); yield;
  const flat = new THREE.PlaneGeometry(2 * (L + H + 1), 2 * (L + H + 1)).rotateX(-Math.PI / 2), road = kit.sheet(flat, paint(512, 512, asphalt, { repeat: [16, 16], seed: 3 }), { name: 'road' });
  Object.assign(road.material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }); shine(road.material, { low: '#c08c70', high: '#27304a', power: 0.55 }); road.renderOrder = 5; // the lines on it lie 3 mm higher
  kit.add(new THREE.RingGeometry(L + 5, 110, 48, 1).rotateX(-Math.PI / 2), '#4a6048', { at: [0, -0.3, 0], floor: false });

  yield;
  // ---- pavements and lawns ----
  const edge = L - H, blocks = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => ({ a, b, box: [Math.min(a * H, a * edge), Math.min(b * H, b * edge), Math.max(a * H, a * edge), Math.max(b * H, b * edge)] }));
  for (const { a, b, box } of blocks) {
    const far = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([c, d]) => (c === a && d === b ? B - H : K)); // the corner at the bend is rounder
    kit.add(slab(outline(...box, far), HIGH), '#c4b9ac', { floor: false }).add(slab(outline(...box, far, 0.22), HIGH + 0.015), '#9d9490', { floor: false }).add(slab(outline(...box, far, WALK), HIGH + 0.03), '#4d6a4c', { floor: false });
  }
  const O = L + H, ring = (from, to) => { const s = outline(-to, -to, to, to, Array(4).fill(B + H + (to - O))), hole = outline(-from, -from, from, from, Array(4).fill(B + H + (from - O)), 0, new THREE.Path()); s.holes.push(hole); return s; };
  kit.add(slab(ring(O, O + WALK), HIGH), '#c4b9ac', { floor: false }).add(slab(ring(O + 0.22, O + WALK), HIGH + 0.015), '#9d9490', { floor: false }).add(slab(ring(O + WALK, O + 22), HIGH + 0.03), '#4d6a4c', { floor: false });

  yield;
  // ---- lines on the road ----
  const paintOn = (x, z, w, d, yaw = 0) => kit.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), WHITE, { at: [x, 0.003, z], turn: [0, yaw, 0], floor: false });
  const free = H + K + 0.4; // from where roads meet to where their lines begin
  const dashes = (x, z, dx, dz, from, to) => { const n = Math.floor((to - from + 2) / 4); for (let i = 0; i < n; i++) { const s = from + ((to - from) - (4 * n - 2)) / 2 + 4 * i + 1; paintOn(x + dx * s, z + dz * s, 0.13, 2, Math.atan2(dx, dz)); } };
  const sides = (x, z, dx, dz, from, to, which = [1, -1]) => { for (const s of which) paintOn(x + dx * (from + to) / 2 + s * dz * (H - 0.22), z + dz * (from + to) / 2 - s * dx * (H - 0.22), 0.1, to - from, Math.atan2(dx, dz)); };
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    dashes(0, 0, a, b, free + 6, L - free - 6); sides(0, 0, a, b, free, L - free); // the two that cross
    sides(a * L, b * L, b, a, -(L - B), L - B, [a ? 1 : -1]); // the outer edge of the loop goes on where a road comes in
    for (const s of [1, -1]) { dashes(a * L, b * L, s * b, s * a, free + 3.6, L - B); sides(a * L, b * L, s * b, s * a, free, L - B, [a ? -s : s]); }
  }
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 24; i++) { const t = ((i + 0.5) / 24) * (Math.PI / 2), c = Math.cos(t), s = Math.sin(t), S = L - B, yaw = Math.atan2(-a * s, b * c), step = (Math.PI / 48) ; if (i % 4 < 2) paintOn(a * (S + B * c), b * (S + B * s), 0.13, 2 * B * step, yaw); for (const e of [H - 0.22, 0.22 - H]) paintOn(a * (S + (B + e) * c), b * (S + (B + e) * s), 0.1, 2 * (B + e) * step * 1.02, yaw); }

  /** An arrow on the road, pointing along yaw. */
  function arrow(x, z, yaw, way = 0) {
    const inside = { at: [x, 0.003, z], turn: [0, yaw, 0] }, put = (g, at = [0, 0, 0], turn = [0, 0, 0]) => kit.add(g, WHITE, { at, turn, inside, floor: false }), head = () => { const s = new THREE.Shape(); s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0, 0.75); s.closePath(); const g = new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
    put(new THREE.PlaneGeometry(0.16, 2).rotateX(-Math.PI / 2), [0, 0, -0.6]);
    if (!way) put(head(), [0, 0, 0.4]); else { put(new THREE.PlaneGeometry(0.5, 0.16).rotateX(-Math.PI / 2), [way * 0.2, 0, 0.36]); put(head(), [way * 0.42, 0, 0.36], [0, (way * Math.PI) / 2, 0]); }
  }
  /** A sign beside the road; its face looks at those who come along yaw. */
  function sign(x, z, yaw, colour, sides_, face) {
    const inside = { at: [x, HIGH, z], turn: [0, yaw + Math.PI, 0] }, disc = (q, c, at) => kit.add(new THREE.CylinderGeometry(q, q, 0.025, sides_).rotateY(sides_ === 8 ? Math.PI / 8 : 0).rotateX(Math.PI / 2), c, { at: [0, 2.35, at], inside, glow: 0.95 });
    kit.add(kit.tube(0.035, 0.035, 2.4, 8), '#8d8c9c', { at: [0, 1.2, 0], inside }); disc(0.4, '#ffffff', 0.05); disc(0.355, colour, 0.065); face((g, at, turn = [0, 0, 0]) => kit.add(g, '#ffffff', { at: [at[0], 2.35 + at[1], 0.085], turn, inside, glow: 1 }));
  }
  const bar = (w, h) => new THREE.PlaneGeometry(w, h);
  for (const m of MEETS) for (const [dx, dz] of m.arms) {
    const yaw = Math.atan2(-dx, -dz), [lx, lz] = leftOf(yaw), at = (far, side) => [m.x + dx * far + lx * side, m.z + dz * far + lz * side]; // yaw: of those who drive up to it
    const side = m.x || m.z ? dx * m.x + dz * m.z < 0 : true; // the loop has the right of way where a road comes in
    for (let k = -4; k <= 4; k++) paintOn(...at(free + 1.4, k * 0.82), 0.42, 2.6, yaw); // a zebra crossing
    if (!side) continue;
    paintOn(...at(free + 3.6, H / 2), H - 0.5, 0.35, yaw); // the stop line, on the left half only
    if (!m.x && !m.z) arrow(...at(free + 7.4, H / 2), yaw); else { arrow(...at(free + 7.4, H / 2 + 0.45), yaw, 1); arrow(...at(free + 7.4, H / 2 - 0.45), yaw, -1); }
    sign(...at(free + 4.2, H + 0.7), yaw, '#c8263a', 8, (put) => { put(bar(0.42, 0.09), [0, 0]); });
  }
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const s of [1, -1]) { // on the loop: which side is one's own
    const yaw = Math.atan2(s * b, s * a), [lx, lz] = leftOf(yaw), x = a * L + s * b * 24, z = b * L + s * a * 24; arrow(x + lx * (H / 2), z + lz * (H / 2), yaw);
    if (s > 0) sign(x + lx * (H + 0.7), z + lz * (H + 0.7), yaw, '#2a62b8', 28, (put) => { const inward = Math.PI / 4; put(bar(0.09, 0.4), [0.03, 0.03], [0, 0, -inward]); put(bar(0.09, 0.26), [-0.12, -0.02]); put(bar(0.26, 0.09), [-0.04, -0.12]); }); // keep left
  }

  // ---- lamps: over the pavement's edge, their light on the road ----
  function lamp(x, z, yaw) { // yaw: toward the road
    const s = Math.sin(yaw), c = Math.cos(yaw), inside = { at: [x, HIGH, z], turn: [0, yaw, 0] }, lx = x + 1.5 * s, lz = z + 1.5 * c;
    kit.add(kit.turned([[0.13, 0], [0.12, 0.3], [0.06, 0.4], [0.045, 4.9]], 8), POST, { inside }).add(kit.box(0.05, 0.05, 1.6), POST, { at: [0, 4.9, 0.75], turn: [-0.07, 0, 0], inside }).add(kit.box(0.2, 0.07, 0.5), '#ffe6b4', { at: [0, 4.92, 1.5], inside, glow: 1.4 });
    kit.halo([lx, 4.95, lz], 2.2, '#ffb060', 0.8); pools.push([lx, lz, 11]); heads.push([lx, 4.92, lz]);
  }
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (const [s, side] of [[14.5, 1], [25, -1]]) lamp(a * s + side * b * (H + 0.45), b * s + side * a * (H + 0.45), Math.atan2(-side * b, -side * a));
    for (const s of [-27, -11, 11, 27]) lamp(a * (O + 0.45) + b * s, b * (O + 0.45) + a * s, Math.atan2(-a, -b));
  }
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const S = L - B, q = (B + H + 0.45) * Math.SQRT1_2; lamp(a * (S + q), b * (S + q), Math.atan2(-a, -b)); }

  // ---- houses: flat roofs with a parapet, some with a balcony or a water tank ----
  function house(x, z, yaw, w, d, floors, there = true) { // there: false leaves its place free for something else, and all the others as they are
    const inside = { at: [x, HIGH, z], turn: [0, yaw, 0] }, wall = WALLS[Math.floor(r() * WALLS.length)], trim = '#eee4d3', high = floors * 2.9 + 0.35, deep = '#' + new THREE.Color(wall).multiplyScalar(0.55).getHexString(), put = (g, c, at, o = {}) => (there ? kit.add(g, c, { at, inside, ...o }) : g.dispose());
    put(kit.box(w, high, d), wall, [0, high / 2, 0], { tint: (c, p) => c.multiplyScalar(p.y < 1 ? 0.78 : 1.04) }); put(kit.box(w + 0.1, 0.55, d + 0.1), deep, [0, 0.27, 0]); if (floors > 1) put(kit.box(w + 0.12, 0.09, d + 0.12), trim, [0, 3.02, 0]); // darker toward the ground, on a plinth
    put(kit.box(w + 0.24, 0.16, d + 0.24), trim, [0, high, 0]);
    for (const [bw, bd, bx, bz] of [[w, 0.14, 0, d / 2 - 0.07], [w, 0.14, 0, 0.07 - d / 2], [0.14, d, w / 2 - 0.07, 0], [0.14, d, 0.07 - w / 2, 0]]) put(kit.box(bw, 0.7, bd), wall, [bx, high + 0.4, bz]);
    const door = (r() < 0.5 ? -1 : 1) * w * 0.27; put(kit.box(1.05, 2.15, 0.08), DOORS[Math.floor(r() * 4)], [door, 1.08, d / 2 + 0.02]); put(kit.box(1.7, 0.1, 0.9), trim, [door, 2.42, d / 2 + 0.4]); put(kit.box(1.5, 0.14, 0.8), '#b9adb6', [door, 0.07, d / 2 + 0.4]);
    const pane = (px, py, pz, turn, wide = 1.15) => { const on = r() < 0.55, s = Math.sin(turn), c = Math.cos(turn); put(kit.box(wide + 0.2, 1.4, 0.06), trim, [px, py, pz], { turn: [0, turn, 0] }); put(new THREE.PlaneGeometry(wide, 1.2), on ? ['#ffcf8e', '#f4b56c', '#ffe2b8'][Math.floor(r() * 3)] : '#2c3348', [px + 0.035 * s, py, pz + 0.035 * c], { turn: [0, turn, 0], glow: on ? 1.25 : 0.8 }); for (const [bw, bh, up] of [[0.05, 1.2, 0], [wide, 0.05, 0.22]]) put(new THREE.PlaneGeometry(bw, bh), trim, [px + 0.042 * s, py + up, pz + 0.042 * c], { turn: [0, turn, 0] }); };
    for (let f = 0; f < floors; f++) {
      const y = f * 2.9 + 1.65; for (const s of [-0.27, 0.27]) if (f || Math.sign(s) !== Math.sign(door)) pane(s * w, y, d / 2 + 0.03, 0);
      for (const s of [-1, 1]) for (const k of [-0.22, 0.24]) if (r() < 0.8) pane(s * (w / 2 + 0.03), y, k * d, (s * Math.PI) / 2, 0.9);
    }
    if (floors > 1 && r() < 0.6) { put(kit.box(w * 0.86, 0.12, 1.1), trim, [0, 2.98, d / 2 + 0.55]); put(kit.box(w * 0.86, 0.07, 0.06), POST, [0, 3.95, d / 2 + 1.05]); for (let i = 0; i <= 10; i++) put(kit.box(0.035, 0.9, 0.035), POST, [(i / 10 - 0.5) * w * 0.85, 3.48, d / 2 + 1.05]); }
    if (r() < 0.55) { put(kit.tube(0.6, 0.6, 1.1, 14), '#3b3a4c', [w * 0.24, high + 1.05, -d * 0.2]); put(kit.box(1.1, 0.4, 1.1), trim, [w * 0.24, high + 0.28, -d * 0.2]); }
    for (const s of [-1, 1]) if (r() < 0.7 && there) bush(x + Math.cos(yaw) * s * w * 0.42 + Math.sin(yaw) * (d / 2 + 0.55), z - Math.sin(yaw) * s * w * 0.42 + Math.cos(yaw) * (d / 2 + 0.55), 0.5);
  }
  const leaf = (c, p) => c.offsetHSL(0, 0, 0.05 * Math.sin(p.x * 11 + p.y * 13 + p.z * 9));
  /** A crown of leaves: a ball that is not quite round. */
  const crown = (q, k) => { const g = new THREE.IcosahedronGeometry(q, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / q, b = p.getY(i) / q, e = p.getZ(i) / q, n = 1 + 0.13 * Math.sin(a * 5 + k) * Math.sin(b * 4.3 + 2 * k) + 0.09 * Math.sin(e * 7 + b * 5 + k); p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.92, p.getZ(i) * n); } return g; };
  function bush(x, z, s) { kit.add(crown(s, x + z), '#4f6846', { at: [x, HIGH + 0.6 * s, z], size: [1.1, 0.85, 1], thin: true, tint: leaf }); }
  function tree(x, z, t = 0.9 + 0.4 * r(), there = true, balls = 4) {
    const pink = r() < 0.1, c = pink ? '#b98a86' : ['#456449', '#57704a', '#3d5a48'][Math.floor(r() * 3)], turn = 6 * r(); if (!there) return; kit.add(kit.tube(0.1 * t, 0.17 * t, 2.5 * t, 6), '#4c3a32', { at: [x, 1.25 * t, z] });
    for (let k = 0; k < balls; k++) { const b = k * 2.1 + turn, e = k ? 0.75 * t : 0; kit.add(crown((k ? 0.95 : 1.25) * t, b), c, { at: [x + e * Math.sin(b), (k ? 2.75 + 0.25 * k : 3.5) * t, z + e * Math.cos(b)], turn: [b, k, 0], thin: true, floor: false, tint: leaf }); }
  }
  for (const { a, b } of blocks) {
    if (a > 0 && b > 0) { // the park: a pond, trees, benches
      kit.add(new THREE.CircleGeometry(6.4, 40).rotateX(-Math.PI / 2), '#d8c9b4', { at: [22, HIGH + 0.04, 22], floor: false }).add(new THREE.CircleGeometry(5.2, 40).rotateX(-Math.PI / 2), '#a9b4e0', { at: [22, HIGH + 0.05, 22], floor: false }).add(kit.ring(5.25, 0.16, 40).rotateX(Math.PI / 2), '#e6dccf', { at: [22, HIGH + 0.08, 22] });
      for (let i = 0; i < 26; i++) { const t = 2.4 * i, d = 8.4 + 5 * ((i * 0.618) % 1); tree(22 + d * Math.sin(t), 22 + d * Math.cos(t)); yield; }
      for (let i = 0; i < 4; i++) { const t = (i / 4) * 2 * Math.PI + 0.785, inside = { at: [22 + 7.2 * Math.sin(t), HIGH, 22 + 7.2 * Math.cos(t)], turn: [0, t + Math.PI, 0] }; kit.add(kit.box(1.5, 0.06, 0.44), '#b98258', { at: [0, 0.45, 0], inside }).add(kit.box(1.5, 0.35, 0.05), '#b98258', { at: [0, 0.8, -0.22], inside }); for (const s of [-0.6, 0.6]) kit.add(kit.box(0.06, 0.45, 0.4), POST, { at: [s, 0.22, 0], inside }); }
      continue;
    }
    for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]) { // eight round a garden, each with its front to a street
      const x = a * (12 + 10 * i), z = b * (12 + 10 * j), yaw = j === 0 ? (b > 0 ? Math.PI : 0) : j === 2 ? (b > 0 ? 0 : Math.PI) : (a > 0) === (i === 0) ? -Math.PI / 2 : Math.PI / 2;
      if (i === 2 && j === 2) { for (const [p, q] of [[0, 0], [3, -3], [-3, 3], [-1, -3.4]]) tree(x + a * (p - 1), z + b * (q - 1)); continue; } // the round corner: trees
      if (a < 0 && b > 0 && !i && !j) continue; // the café (townGoals.js)
      house(x, z, yaw, 6.4 + 1.2 * r(), 5.6 + r(), r() < 0.55 ? 2 : r() < 0.6 ? 1 : 3, !(a > 0 && i === 1 && !j)); yield; // where the flats are (townGoals.js) no house
    }
    for (const [p, q] of [[20, 22], [24, 21], [22, 25], [17, 17], [27, 17], [17, 27]]) { tree(a * p, b * q); yield; }
  }
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = -3; i <= 3; i++) { const s = i * 11.2 + 0.8 * (r() - 0.5), far = O + WALK + 5 + r(); if (i) house(a * far + b * s, b * far + a * s, Math.atan2(-a, -b), 7 + 1.6 * r(), 6, r() < 0.5 ? 2 : r() < 0.5 ? 1 : 3); if (i < 3 && i && i !== -1) tree(a * (far - 1) + b * (s + 5.6), b * (far - 1) + a * (s + 5.6)); yield; }
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 9; i++) { const t = ((i + 0.5) / 9) * (Math.PI / 2), d = B + H + WALK + 1.6 + 5 * (i % 3) * 0.7; tree(a * (L - B + d * Math.cos(t)), b * (L - B + d * Math.sin(t)), undefined, true, 3); yield; }
  // trees along the pavements of the roads that cross
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const s of [19.5, 31]) for (const side of [1, -1]) { if (a < 0 && s < 20 && side * a > 0) continue; /* not before the café */ tree(a * s + side * b * (H + 1.9), b * s + side * a * (H + 1.9), 0.85, !(a > 0 && s < 20 && side < 0)); /* nor before the flats */ yield; }

  yield* goalsInSteps(kit);

  // the light of the lamps on the ground, all in one
  const spot = new THREE.BufferGeometry(), at = [], uv = [], index = []; pools.forEach(([x, z, w], i) => { for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x + (p * w) / 2, 0.16, z + (q * w) / 2); uv.push((p + 1) / 2, (q + 1) / 2); } index.push(4 * i, 4 * i + 2, 4 * i + 1, 4 * i, 4 * i + 3, 4 * i + 2); });
  spot.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); spot.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); spot.setIndex(index);
  const light = kit.mesh(spot, new THREE.MeshBasicMaterial({ map: paint(64, 64, (g, w) => soft(g, w / 2, w / 2, w / 2, '255,255,255', 1)), color: '#b87a46', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 'pools'); light.renderOrder = -2;

  yield; kit.done(); kit.group.userData.lamps = heads; // for the years in the World (world/yearsLook.js)
  const shade = kit.group.children.find((o) => o.name === 'shadow'), eye = new THREE.Vector3();
  return {
    group: kit.group, background: '#5a5670', fog: ['#86737f', 26, 70], light: { key: 0.94, keyTint: 0xffe0c0, front: 4.5, frontTint: 0xffd8b4, rim: 2.1, rimTint: 0xffa878, room: 0.92 }, start: START, dispose: kit.dispose,
    /** The sky goes with whoever looks; the shadow stays under the one in the middle. */
    update(dt, camera) {
      const p = kit.group.position, c = Math.cos(kit.group.rotation.y), s = Math.sin(kit.group.rotation.y), local = (x, z) => [x * c - z * s, x * s + z * c]; [shade.position.x, shade.position.z] = local(-p.x, -p.z);
      if (camera) { camera.getWorldPosition(eye); const [x, z] = local(eye.x - p.x, eye.z - p.z); heaven.position.set(x, 0, z); }
    },
  };
}
export const streets = () => whole(streetsInSteps());
