// What stands at the places a car ride can go to (world/goals.js) in the streets (streets.js, docs/PLACES.md): the hotel, the café, the dance club and the
// gates to the beach and the mountains, so that one sees from the car where one is going. In each one's own frame its front looks to +z and y = 0 is the
// pavement. All of it goes into the kit's few meshes; the signs and the names on the road are one more, with one picture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, pipe, seeded, smooth, strip } from './kit.js';
import { GOALS } from '../world/goals.js';
import { ROAD, leftOf } from '../world/roads.js';

const OUT = ROAD.loop + ROAD.half, HIGH = 0.12, WHITE = '#fff4dc', DARK = '#34324a', WARM = '#ffd58c';
/** The words, and their colours: letters, board, edge. */
const SIGNS = { beach: ['BEACH', '#ffffff', '#1f7f9c', '#ffd98a'], mountains: ['MOUNTAINS', '#ffffff', '#2f6a4c', '#d9efd6'], hotel: ['HOTEL', '#ffe9b0', '#7a2140', '#ffc36b'], cafe: ['CAFÉ', '#5a2f1c', '#ffe7bd', '#c8743c'], club: ['CLUB', '#ff7fe0', '#1a1233', '#5fe6ff'] };
const NAMES = Object.keys(SIGNS), W = 512, ROW = 128;

/** Left the boards, right the same words as they are painted on the road; only the letters of those are kept (alphaTest). */
function letters(g) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  NAMES.forEach((id, i) => {
    const [word, ink, board, edge] = SIGNS[id], y = i * ROW; g.fillStyle = edge; g.fillRect(0, y, W, ROW); g.fillStyle = board; g.fillRect(8, y + 8, W - 16, ROW - 16);
    for (const [x, colour] of [[W / 2, ink], [W * 1.5, '#f4efe4']]) { g.font = `800 ${x < W ? 96 : 112}px system-ui, "Noto Sans", sans-serif`; g.fillStyle = colour; g.fillText(word, x, y + ROW / 2 + 6, W - 44); }
  });
}
/** Where the car drives over a goal's name: [x, z, yaw], in the lane that leads there, some way before the stop. */
export function namesOnRoad() {
  const out = [];
  for (const [id, g] of Object.entries(GOALS)) {
    const main = Math.hypot(g.x, g.z), before = 21.5; // from the middle of where roads meet: behind the arrows of the lane
    const ways = id === 'cafe' ? [[-1, 0], [1, 0]] : [[g.x / main, g.z / main, main - before]]; // the café lies beside a road, just past the crossing or just before it; the others at the end of one
    for (const [dx, dz, far] of ways) { const yaw = Math.atan2(dx, dz), [lx, lz] = leftOf(yaw), along = id === 'cafe' ? -before : far; out.push({ id, x: dx * along + lx * (ROAD.half / 2), z: dz * along + lz * (ROAD.half / 2), yaw }); }
  }
  return out;
}

/** In small pieces, as streetsInSteps. */
export function* goalsInSteps(kit) {
  const r = seeded(41), boards = [];
  const cell = (g, id, road) => { const uv = g.attributes.uv, row = NAMES.indexOf(id), n = NAMES.length; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (road ? 1 : 0)) / 2, 1 - (row + 1 - uv.getY(i)) / n); return g; };
  const at = (id, y = HIGH) => { const g = GOALS[id]; return { at: [g.at[0], y, g.at[1]], turn: [0, g.yaw, 0] }; };
  /** A board with a goal's name; both: readable from behind too. */
  function board(id, w, spot, { turn = 0, both = false, inside = at(id) } = {}) {
    const h = w / 4; for (const s of both ? [1, -1] : [1]) { const yaw = turn + (s < 0 ? Math.PI : 0), g = cell(new THREE.PlaneGeometry(w, h), id, false); kit.place(g, { at: [spot[0] + 0.07 * Math.sin(yaw), spot[1], spot[2] + 0.07 * Math.cos(yaw)], turn: [0, yaw, 0] }); boards.push(kit.place(g, inside)); }
    kit.add(kit.box(w + 0.1, h + 0.1, 0.1), DARK, { at: spot, turn: [0, turn, 0], inside });
  }
  /** Bulbs along a wire that hangs a little between two points. */
  function bulbs(inside, a, b, n, colour = '#ffd9a0', halo = 0) {
    const dip = 0.05 * Math.hypot(...a.map((v, i) => v - b[i])), spot = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * dip * t * (1 - t), a[2] + (b[2] - a[2]) * t]; kit.add(strip(Array.from({ length: 7 }, (_, i) => spot(i / 6)), () => 0.03, [0, 1, 0]), DARK, { inside });
    for (let i = 0; i < n; i++) { const p = spot((i + 0.5) / n); kit.add(new THREE.OctahedronGeometry(0.075), colour, { at: p, inside, glow: 1.5 }); if (halo && i % halo === 0) glowAt(inside, p, 0.9, colour, 0.5); }
  }
  const glowAt = (inside, [x, y, z], size, colour, strength) => { const c = Math.cos(inside.turn[1]), s = Math.sin(inside.turn[1]); kit.halo([inside.at[0] + x * c + z * s, inside.at[1] + y, inside.at[2] - x * s + z * c], size, colour, strength); };

  // ---- the hotel: the tallest house ----
  {
    const inside = at('hotel'), put = (g, c, p, o = {}) => kit.add(g, c, { at: p, inside, ...o }), w = 10.4, d = 7.6, floors = 6, high = floors * 2.9 + 1, wall = '#efd3b0', trim = '#fff6e6', F = d / 2;
    put(kit.box(w, high, d), wall, [0, high / 2, 0]); for (const y of [3.75, high]) put(kit.box(w + 0.36, 0.24, d + 0.36), trim, [0, y, 0]); for (const s of [-1, 1]) put(kit.box(0.5, high, 0.2), trim, [s * (w / 2 - 0.25), high / 2, F + 0.06]);
    const pane = (x, y, z, turn, wide) => { const on = r() < 0.7, s = Math.sin(turn), c = Math.cos(turn); put(kit.box(wide + 0.18, 1.75, 0.06), trim, [x, y, z], { turn: [0, turn, 0] }); put(new THREE.PlaneGeometry(wide, 1.55), on ? ['#ffd890', '#ffc878', '#ffe9c0'][Math.floor(r() * 3)] : '#56608a', [x + 0.04 * s, y, z + 0.04 * c], { turn: [0, turn, 0], glow: on ? 1.1 : 0.9 }); };
    for (let f = 1; f < floors; f++) { const y = 1 + f * 2.9 + 1.5; for (const x of [-3.6, -1.2, 1.2, 3.6]) pane(x, y, F + 0.03, 0, 1.25); for (const s of [-1, 1]) for (const z of [-2, 0.4, 2.6]) pane(s * (w / 2 + 0.03), y, z, (s * Math.PI) / 2, 1.05); put(kit.box(w * 0.86, 0.08, 0.5), trim, [0, y - 1.02, F + 0.25]); }
    yield;
    // the lit entrance: glass doors, a canopy on two posts with bulbs under its edge, a red carpet, a small tree on each side
    put(new THREE.PlaneGeometry(5.4, 2.7), '#ffdf9e', [0, 1.35, F + 0.03], { glow: 1.25 }); for (const x of [-2.7, -1.35, 0, 1.35, 2.7]) put(kit.box(0.1, 2.75, 0.1), '#7a4a2e', [x, 1.38, F + 0.06]); put(kit.box(5.5, 0.12, 0.12), '#7a4a2e', [0, 2.2, F + 0.06]);
    put(kit.box(6.4, 0.22, 3), '#7a2140', [0, 2.95, F + 1.5]); put(kit.box(6.5, 0.1, 3.1), '#ffc36b', [0, 2.82, F + 1.5]); put(kit.box(6, 0.03, 2.8), '#ffe2ac', [0, 2.75, F + 1.5], { glow: 1.2 }); for (const s of [-3, 3]) put(kit.tube(0.07, 0.07, 2.8, 8), '#ffc36b', [s, 1.4, F + 2.8]);
    put(kit.box(2.2, 0.04, 3.1), '#a32a45', [0, 0.05, F + 1.55]); for (const s of [-1, 1]) { put(kit.tube(0.34, 0.26, 0.6, 10), DARK, [s * 3.75, 0.3, F + 0.9]); put(kit.cone(0.42, 1.5, 9), '#4d8a50', [s * 3.75, 1.3, F + 0.9], { thin: true }); }
    for (let i = 0; i < 11; i++) put(new THREE.OctahedronGeometry(0.07), WARM, [(i / 5 - 1) * 3.1, 2.8, F + 3.08], { glow: 1.6 }); glowAt(inside, [0, 1.8, F + 1.2], 6, '#ffb45e', 0.55);
    board('hotel', 4.6, [0, 3.72, F + 2.9]); board('hotel', 3.2, [4.6, 5.3, F + 1.75], { turn: Math.PI / 2, both: true }); put(kit.box(0.08, 0.08, 1.9), DARK, [4.6, 6.05, F + 0.9]);
    // the roof terrace: strings of light between posts, umbrellas
    const T = high + 0.12; for (const [x, z, bw, bd] of [[0, F, w, 0.1], [0, -F, w, 0.1], [w / 2, 0, 0.1, d], [-w / 2, 0, 0.1, d]]) put(kit.box(bw, 0.9, bd), trim, [x, T + 0.45, z]);
    const posts = [[-w / 2, F], [w / 2, F], [w / 2, -F], [-w / 2, -F]].map(([x, z]) => [x * 0.96, T + 2.9, z * 0.96]); for (const [x, , z] of posts) put(kit.box(0.09, 2.9, 0.09), DARK, [x, T + 1.45, z]);
    posts.forEach((p, i) => bulbs(inside, p, posts[(i + 1) % 4], 9, WARM, 3)); bulbs(inside, posts[0], posts[2], 9, WARM, 3); bulbs(inside, posts[1], posts[3], 9, WARM, 3);
    for (const [x, c] of [[-2.6, '#e8907c'], [2.4, '#6fb3b8']]) { put(kit.tube(0.04, 0.04, 2.1, 6), trim, [x, T + 1.05, 0.6]); put(kit.cone(1.2, 0.55, 10), c, [x, T + 2.2, 0.6], { thin: true }); }
    yield;
  }

  // ---- the café: small, an awning, two tables outside, and its name on a wire over the road ----
  {
    const inside = at('cafe'), put = (g, c, p, o = {}) => kit.add(g, c, { at: p, inside, ...o }), w = 7.4, d = 5.6, F = d / 2, high = 3.5, wood = '#7a4a2e';
    put(kit.box(w, high, d), '#f0b98c', [0, high / 2, 0]); put(kit.box(w + 0.3, 0.22, d + 0.3), '#fff6e6', [0, high, 0]); put(kit.box(w + 0.04, 0.7, d + 0.04), '#8a4b3a', [0, 0.35, 0]);
    for (const x of [-2.2, 0.55]) { put(kit.box(2.3, 1.75, 0.08), wood, [x, 1.6, F + 0.03]); put(new THREE.PlaneGeometry(2.1, 1.55), '#ffd080', [x, 1.6, F + 0.08], { glow: 1.3 }); for (const k of [-0.35, 0.35]) put(kit.box(0.06, 1.6, 0.05), wood, [x + k, 1.6, F + 0.1]); } // warm windows
    for (const s of [-1, 1]) { put(kit.box(0.08, 1.6, 2.4), wood, [s * (w / 2 + 0.02), 1.7, 0.4]); put(new THREE.PlaneGeometry(2.2, 1.4), '#ffd080', [s * (w / 2 + 0.07), 1.7, 0.4], { turn: [0, (s * Math.PI) / 2, 0], glow: 1.25 }); }
    put(kit.box(1.15, 2.3, 0.1), '#3f6b58', [2.75, 1.15, F + 0.03]); put(new THREE.PlaneGeometry(0.8, 1.2), '#ffd890', [2.75, 1.5, F + 0.09], { glow: 1.2 });
    const S = 10; for (let i = 0; i < S; i++) { const x = (i + 0.5 - S / 2) * (w / S), c = i % 2 ? '#fff3df' : '#d9603f'; put(kit.box(w / S, 0.05, 1.5), c, [x, 2.78, F + 0.7], { turn: [0.3, 0, 0], thin: true }); put(kit.box(w / S, 0.24, 0.04), c, [x, 2.45, F + 1.42], { thin: true }); }
    put(kit.box(w, 0.06, 2.7), '#d9c3ac', [0, 0.05, F + 1.35]);
    for (const x of [-2, 1.1]) { // a round table, two chairs, a candle
      put(kit.tube(0.42, 0.42, 0.05, 16), '#fff6e6', [x, 0.8, F + 1.9]); put(kit.tube(0.04, 0.04, 0.72, 6), DARK, [x, 0.42, F + 1.9]); put(kit.tube(0.24, 0.26, 0.04, 12), DARK, [x, 0.1, F + 1.9]); put(kit.tube(0.05, 0.05, 0.12, 8), WARM, [x, 0.88, F + 1.9], { glow: 1.6 }); glowAt(inside, [x, 1, F + 1.9], 0.9, '#ffb45e', 0.6);
      for (const s of [-1, 1]) { const X = x + s * 0.75; put(kit.box(0.42, 0.05, 0.42), wood, [X, 0.5, F + 1.9]); put(kit.box(0.05, 0.5, 0.42), wood, [X + s * 0.2, 0.78, F + 1.9]); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(kit.box(0.04, 0.42, 0.04), wood, [X + p * 0.17, 0.28, F + 1.9 + q * 0.17]); }
    }
    board('cafe', 2.8, [0, 3.35, F + 0.55]); glowAt(inside, [0, 1.6, F + 0.6], 5, '#ffb45e', 0.4);
    // over the road, readable for those who come from either side: the café itself is beside them
    const far = GOALS.cafe.at[1], near = far - ROAD.half - 0.7, away = far + ROAD.half + 0.7, over = 4.4; for (const z of [near, away]) put(kit.tube(0.06, 0.08, over + 0.3, 8), DARK, [-4.4, (over + 0.3) / 2, z]);
    bulbs(inside, [-4.4, over + 0.2, near], [-4.4, over + 0.2, away], 12, WARM, 4); board('cafe', 3.2, [-4.4, over - 0.85, far], { turn: Math.PI / 2, both: true }); for (const s of [-1.3, 1.3]) put(kit.box(0.03, 0.5, 0.03), DARK, [-4.4, over - 0.25, far + s]);
    yield;
  }

  // ---- the club: a dark front with an outline of neon ----
  {
    const inside = at('club'), put = (g, c, p, o = {}) => kit.add(g, c, { at: p, inside, ...o }), w = 10.6, d = 7.4, F = d / 2, high = 6.4, PINK = '#ff58d0', BLUE = '#58e2ff';
    put(kit.box(w, high, d), '#2a2148', [0, high / 2, 0]); put(kit.box(w + 0.2, 0.3, d + 0.2), '#1a1433', [0, high, 0]); for (let i = 0; i < 9; i++) put(kit.box(0.5, high - 0.5, 0.12), '#352a5c', [(i - 4) * 1.18, high / 2, F + 0.04]);
    const neon = (a, b, c, z = F + 0.24) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.09; put(kit.box(long, 0.09, 0.09), c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], { turn: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], glow: 1.7 }); };
    for (const [q, c] of [[0.1, PINK], [0.5, BLUE]]) { const x = w / 2 - q, y = high - q; neon([-x, 0.1], [-x, y], c); neon([-x, y], [x, y], c); neon([x, y], [x, 0.1], c); }
    for (const s of [-1, 1]) for (const [k, c] of [[0, PINK], [1, BLUE]]) neon([s * (2.4 + 0.5 * k), 0.3], [s * (3.7 + 0.5 * k), 4.6], c); // rays beside the door
    put(kit.box(2.6, 2.7, 0.2), '#120d26', [0, 1.35, F + 0.08]); put(new THREE.PlaneGeometry(2.1, 2.4), '#ff9ae6', [0, 1.25, F + 0.2], { glow: 1.25 }); put(kit.box(0.08, 2.4, 0.06), '#120d26', [0, 1.25, F + 0.22]); neon([-1.35, 0.1], [-1.35, 2.75], BLUE); neon([1.35, 0.1], [1.35, 2.75], BLUE); neon([-1.35, 2.75], [1.35, 2.75], BLUE);
    put(kit.box(2.4, 0.04, 3), '#4a2a78', [0, 0.05, F + 1.6]); for (const s of [-1, 1]) { for (const z of [0.7, 2.7]) { put(kit.tube(0.04, 0.05, 0.95, 8), '#d9b46a', [s * 1.5, 0.5, F + z]); put(kit.ball(0.07, 8), '#d9b46a', [s * 1.5, 1, F + z]); } put(strip([[s * 1.5, 0.92, F + 0.7], [s * 1.5, 0.7, F + 1.7], [s * 1.5, 0.92, F + 2.7]], () => 0.06, [0, 1, 0]), '#c2305e', [0, 0, 0]); }
    glowAt(inside, [0, 1.5, F + 0.8], 6, PINK, 0.5); for (const s of [-1, 1]) glowAt(inside, [s * (w / 2 - 0.3), high - 0.3, F + 0.3], 3, s > 0 ? BLUE : PINK, 0.4);
    board('club', 4.4, [0, 3.65, F + 0.5]); board('club', 3, [-4.5, 5.1, F + 1.75], { turn: Math.PI / 2, both: true }); put(kit.box(0.08, 0.08, 1.9), DARK, [-4.5, 5.85, F + 0.9]);
    yield;
  }

  // ---- the gates: a road over the pavement, two posts and a board ----
  function gate(id, wood, ground, track) {
    const inside = at(id, 0), put = (g, c, p, o = {}) => kit.add(g, c, { at: p, inside, ...o }), edge = Math.abs(GOALS[id].at[0]) - OUT, flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    put(flat(46, 21), ground, [0, 0.165, -13.2], { floor: false }); // the country behind the houses
    put(flat(6.6, edge - 0.4 + 23), '#7a7889', [0, 0.18, (edge - 0.4 - 23) / 2], { floor: false, tint: (c, p) => c.lerp(new THREE.Color(track), smooth(OUT + 9, OUT + 13, Math.abs(p.x))) });
    const ramp = flat(6.6, 0.44); put(ramp, '#7a7889', [0, 0.09, edge - 0.2], { turn: [0.4, 0, 0], floor: false });
    for (const s of [-1, 1]) { put(kit.box(0.42, 4.5, 0.42), wood, [s * 3.8, 2.25, 0]); put(kit.box(0.8, 0.7, 0.8), '#b9adb6', [s * 3.8, 0.4, 0]); put(kit.box(0.14, 1.5, 0.14), wood, [s * 3.2, 3.95, 0], { turn: [0, 0, s * -0.8] }); glowAt(inside, [s * 3.8, 2.6, 0.4], 1.8, '#ffb45e', 0.6); put(kit.box(0.2, 0.34, 0.2), WARM, [s * 3.8, 2.6, 0.32], { glow: 1.5 }); }
    put(kit.box(9.2, 0.34, 0.5), wood, [0, 4.55, 0]); for (const s of [-1.8, 1.8]) put(kit.box(0.05, 0.4, 0.05), DARK, [s, 4.25, 0]); board(id, 5.6, [0, 3.4, 0], { inside });
    return { inside, put };
  }
  {
    const { put } = gate('beach', '#c08a54', '#ecd2a0', '#ecd2a0');
    const sea = new THREE.PlaneGeometry(110, 34, 1, 8).rotateX(-Math.PI / 2); put(sea, '#4a6fae', [0, 0.1, -40.5], { floor: false, glow: 1, tint: (c, p) => c.lerp(new THREE.Color('#ffb48c'), 0.7 * smooth(78, 105, p.x)) });
    for (const [z, t, c] of [[-23.4, 0.5, '#fff6ea'], [-25.4, 0.28, '#dfe6f6'], [-28.6, 0.2, '#c9d3ee']]) put(strip(Array.from({ length: 23 }, (_, i) => [(i - 11) * 3, 0.19, z + 0.5 * Math.sin(i * 1.3 + z)]), () => t, [0, 0, 1]), c, [0, 0, 0], { glow: 1, floor: false });
    yield;
    const palm = (x, z, tall, lean, turn) => {
      const top = [x + lean, 0.16 + tall, z]; put(pipe([[x, 0.1, z], [x + 0.15 * lean, tall * 0.4, z], [x + 0.55 * lean, tall * 0.75, z], top], 0.13, 6, 9), '#a07a52', [0, 0, 0]);
      for (let k = 0; k < 9; k++) { const a = turn + (k / 9) * 2 * Math.PI, dir = [Math.cos(a), Math.sin(a)], long = 2 + 0.4 * r(), lift = 0.5 * r(), at_ = (t) => [top[0] + dir[0] * long * t, top[1] + (0.6 + lift) * t - (1.7 + lift) * t * t, top[2] + dir[1] * long * t], leaf = Array.from({ length: 6 }, (_, i) => at_(i / 5)); for (const s of [-1, 1]) put(strip(leaf.map((p, i) => { const q = 0.2 * Math.sin(Math.PI * (0.1 + 0.85 * (i / 5))); return [p[0] - dir[1] * s * q, p[1] - 0.12 * q * 5, p[2] + dir[0] * s * q]; }), (t) => 0.44 * Math.sin(Math.PI * (0.1 + 0.85 * t)), [-dir[1] * s, -0.45, dir[0] * s]), k % 2 ? '#4f9a48' : '#3d8447', [0, 0, 0], { thin: true, floor: false }); }
    };
    for (const p of [[-5.2, -6, 4.6, 0.8, 0.3], [5.4, -7.5, 5.2, -0.9, 1.1], [-7.4, -12.5, 5.6, 1, 2.2], [8, -14, 4.8, -0.7, 0.8], [-14, -9, 5.4, 0.6, 1.7], [15, -8.5, 5.8, -0.5, 0.2], [-4.9, 3.4, 4.4, -0.7, 0.9], [4.9, 3.2, 4.8, 0.6, 2.8]]) { palm(...p); yield; }
    for (const [x, z, c] of [[-5.4, -16.5, '#e8604c'], [5.6, -18.5, '#f2b03d'], [11.5, -17, '#5fb0c4']]) { put(kit.tube(0.05, 0.05, 2.3, 6), '#fff6e6', [x, 1.3, z]); put(kit.cone(1.5, 0.6, 10), c, [x, 2.45, z], { thin: true }); for (const s of [-1, 1]) put(kit.box(0.65, 0.3, 1.8), '#fff3df', [x + s * 1.1, 0.4, z]); }
    yield;
  }
  {
    const { put } = gate('mountains', '#7a5238', '#6f9a5e', '#a8957e');
    const fir = (x, z, s) => { put(kit.tube(0.12 * s, 0.18 * s, 0.9 * s, 6), '#5b4038', [x, 0.5 * s, z]); for (let k = 0; k < 4; k++) put(kit.cone((1.45 - 0.3 * k) * s, 1.75 * s, 8), k % 2 ? '#3a7352' : '#2f6549', [x, (1.45 + 1.02 * k) * s, z], { turn: [0, k + x, 0], thin: true, floor: false, tint: (c, p) => c.offsetHSL(0, 0, 0.04 * Math.sin(p.x * 9 + p.z * 7)) }); };
    for (const p of [[-5.4, -5.5, 1.05], [5.6, -6.5, 1.15], [-7.6, -9.5, 1.3], [7.6, -11, 1.2], [-5.6, -13.5, 1.1], [5.8, -16, 1.25], [-11, -14, 1.4], [11.5, -15.5, 1.35], [-16, -10, 1.2], [16.5, -10.5, 1.3], [-20, -15, 1.3], [21, -15, 1.2], [-5.1, 3.4, 0.85], [5.1, 3.3, 0.95]]) { fir(...p); yield; }
    const rock = (x, z, s, c = '#9a93a8') => { const g = new THREE.IcosahedronGeometry(s, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const [a, b, e] = [q.getX(i), q.getY(i), q.getZ(i)], k = 1 + 0.16 * Math.sin((a * 5) / s + x) * Math.cos((e * 4) / s) + 0.1 * Math.sin((b * 7) / s); q.setXYZ(i, a * k * 1.2, b * k * 0.8, e * k); } g.computeVertexNormals(); put(g, c, [x, 0.3 * s, z]); };
    for (const p of [[-4.6, -3, 0.7], [4.7, -4, 0.9], [-4.8, -9.2, 1.1], [4.9, -12.5, 0.8], [-9.5, -6, 1], [9.6, -7.2, 1.2]]) rock(...p);
    yield;
    // three near peaks; the high ones behind them are in the sky (peaks below), so they are seen from the whole town
    for (const [x, z, w, tall, n] of [[-17, -31, 13, 12, 9], [15, -33, 14, 14.5, 10], [-1, -40, 15, 17, 11]]) {
      const g = new THREE.ConeGeometry(w, tall, n * 2, 7), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const [a, b, c] = [q.getX(i), q.getY(i), q.getZ(i)], turn = Math.atan2(a, c), k = 1 + 0.2 * Math.sin(turn * 4 + b) + 0.12 * Math.sin(turn * 7 - b * 0.8); q.setXYZ(i, a * k, b + (b < tall * 0.45 ? 0.35 * Math.sin(turn * 5 + b * 2) : 0), c * k); } g.computeVertexNormals();
      put(g, '#7f7a9c', [x, tall / 2 - 0.6, z], { floor: false, tint: (c, p) => { const a = p.z * 0.9 + p.x * 0.4, line = tall * (0.62 + 0.07 * Math.sin(a * 1.7)); c.lerp(new THREE.Color('#4f7a5e'), 0.7 * (1 - smooth(1, tall * 0.32, p.y))).lerp(new THREE.Color('#ffffff'), smooth(line, line + 0.9, p.y)); } });
    }
    yield;
  }

  // ---- the names on the road and the boards: one mesh ----
  for (const { id, x, z, yaw } of namesOnRoad()) boards.push(kit.place(cell(new THREE.PlaneGeometry(3, 2.6).rotateX(-Math.PI / 2), id, true), { at: [x, 0.004, z], turn: [0, yaw + Math.PI, 0] }));
  const all = mergeGeometries(boards); boards.forEach((g) => g.dispose());
  const signs = kit.sheet(all, paint(2 * W, NAMES.length * ROW, letters), { name: 'signs', glow: 0.94, fog: false }); signs.material.alphaTest = 0.5; signs.material.map.anisotropy = 8; // no fog: they are lit
}

/** How much of the hills round the town is left, u across the picture of the sky: none in the east (the middle), where the open sea is. */
export const hillsAt = (u) => smooth(0.07, 0.15, Math.abs(u - 0.5));
/** Painted into the sky: high mountains far away in the west (the left and right edge of the picture) and the sea in the east. y0: where the ground meets it. */
export function farAway(g, w, h, y0) {
  const fold = (v) => Math.abs((((v % 1) + 1) % 1) * 2 - 1), ridge = (u, seed) => 0.5 * fold(u * 13 + seed) + 0.28 * fold(u * 31 + 2.3 * seed) + 0.14 * fold(u * 67 + seed) + 0.08 * fold(u * 149);
  for (const [tall, wide, colour, snow, seed] of [[0.085, 0.17, '#9c86b8', '#f6e3ea', 0.31], [0.05, 0.2, '#7a679f', '#d9c6e0', 0.77]]) for (const off of [0, w]) {
    const top = (u) => y0 - tall * Math.max(0, 1 - (u / wide) ** 2) * (0.3 + 0.7 * ridge(u, seed)), N = 240, across = (each) => { for (let i = 0; i <= N; i++) { const u = (2 * i / N - 1) * wide; g.lineTo(off + u * w, each(u) * h); } };
    g.fillStyle = colour; g.beginPath(); across(top); g.fill();
    g.fillStyle = snow; g.beginPath(); across(top); for (let i = N; i >= 0; i--) { const u = (2 * i / N - 1) * wide, line = y0 - tall * (0.5 + 0.1 * fold(u * 90) + 0.05 * fold(u * 210)); g.lineTo(off + u * w, Math.max(top(u), line) * h); } g.fill(); // only what is above a ragged line
  }
  const sea = g.createLinearGradient(0, y0 * h, 0, (y0 + 0.05) * h); sea.addColorStop(0, '#f0a893'); sea.addColorStop(0.25, '#a884ac'); sea.addColorStop(1, '#5a6aa8'); g.fillStyle = sea; g.fillRect(0.36 * w, y0 * h, 0.28 * w, h);
}
