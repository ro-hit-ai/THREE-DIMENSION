// The rooftop: a terrace high over the town at night. Strings of lamps overhead, a sofa and a small table with candles, and all round the town with its
// lit windows under the moon, which stands behind the avatar and gives its hair and shoulders a cool edge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createKit, dome, fade, paint, pipe, seeded, shine, soft, strip } from './kit.js';
import { whole } from './ahead.js';
import { boards, candle, chair, plant, wineGlass, cushion } from './things.js';

const X = 5.2, BACK = -4.4, FRONT = 5, DOWN = -26; // the terrace, and how far below it the streets are
const HAZE = '#5a3a78';
const MOON = 0.703, TO_MOON = 2 * Math.PI * MOON - Math.PI / 2; // where the moon is across the sky's picture, and that direction for a house: in front view on the right

function sky(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#050818'], [0.24, '#101a4a'], [0.38, '#3a2c78'], [0.45, '#8a4a8a'], [0.492, '#e07a78'], [0.52, '#ffa868'], [1, '#2c1c34']]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { const y = h * 0.46 * r() ** 0.8; g.fillStyle = `rgba(${225 + 30 * r()},${228 + 20 * r()},255,${(0.25 + 0.7 * r() ** 3) * (1 - y / (h * 0.5))})`; g.beginPath(); g.arc(r() * w, y, 0.5 + 1.1 * r() ** 4, 0, 7); g.fill(); }
  const x = w * MOON, y = h * 0.437, s = h * 0.0165; // the moon: in front view behind the avatar, on the right
  soft(g, x, y, s * 11, '170,185,255', 0.32); soft(g, x, y, s * 3.4, '255,244,220', 0.5); g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
  g.save(); g.clip(); for (const [a, b, c] of [[-0.3, -0.25, 0.42], [0.25, 0.1, 0.33], [-0.1, 0.45, 0.28], [0.45, -0.4, 0.2]]) soft(g, x + a * s, y + b * s, c * s * 1.5, '176,170,178', 0.55); g.restore();
  for (let i = 0; i < 16; i++) { const cx = r() * w, cy = h * (0.37 + 0.1 * r()), l = 90 + 160 * r(), balls = Array.from({ length: 9 }, () => [r(), r(), r()]); for (const off of [-w, 0, w]) for (const [a, b, c] of balls) { g.save(); g.translate(cx + off + (a - 0.5) * l, cy + b * 7); g.scale(3.4, 1); soft(g, 0, 0, 9 + 9 * c, '196,130,150', 0.1); g.restore(); } }
}
/** Windows of 8 by 16 rooms; one house takes a part of it. */
function windows(g, w, h, r) {
  g.fillStyle = '#191a30'; g.fillRect(0, 0, w, h);
  const a = w / 16, b = h / 32;
  for (let j = 0; j < 32; j++) { const floor = r(); for (let i = 0; i < 16; i++) {
    const lit = r() < (floor > 0.86 ? 0.8 : 0.34); g.fillStyle = lit ? ['#ffd48a', '#ffbe6a', '#ffe7bd', '#cfe0ff', '#ffae5c'][Math.floor(r() * 5)] : ['#22243f', '#1d1f38', '#282a48'][Math.floor(r() * 3)];
    g.globalAlpha = lit ? 0.5 + 0.5 * r() : 1; g.fillRect((i + 0.2) * a, (j + 0.22) * b, a * 0.6, b * 0.56); g.globalAlpha = 1;
    if (lit && r() < 0.4) { g.fillStyle = 'rgba(40,20,20,0.35)'; g.fillRect((i + 0.2) * a, (j + 0.22) * b, a * (0.15 + 0.3 * r()), b * 0.56); } // a curtain
  } }
}

/** The houses round the terrace: near ones lower than the view, far ones tall and pale with haze. */
function* town(kit, r) {
  const walls = [], roofs = [], haze = new THREE.Color(HAZE), c = new THREE.Color(), towers = [];
  for (const [from, to, count, low, high, pale] of [[12.5, 17, 24, -9, -1.2, 0], [20, 27, 34, -5, 4.2, 0.3], [31, 42, 46, 0, 10.5, 0.62]]) for (let i = 0; i < count; i++) {
    const a = ((i + 0.8 * r()) / count) * 2 * Math.PI, far = from + (to - from) * r(), w = 2.6 + 3.4 * r() + far * 0.05, d = 2.6 + 3 * r(), away = Math.abs(((a - TO_MOON + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), top = Math.min(low + (high - low) * r() ** 1.6, away < 0.17 + 3 / far ? 1.3 + 0.04 * far : 99), // none before the moon
      x = far * Math.sin(a), z = far * Math.cos(a), turn = a + 0.5 * (r() - 0.5), tall = top - DOWN;
    const g = new THREE.BoxGeometry(w, tall, d), uv = g.attributes.uv, n = g.attributes.normal, u0 = Math.floor(r() * 16) / 16, v0 = Math.floor(r() * 32) / 32, light = 0.75 + 0.5 * r();
    for (let k = 0; k < uv.count; k++) { const across = Math.abs(n.getX(k)) > 0.5 ? d : w; uv.setXY(k, u0 + (uv.getX(k) * Math.max(3, Math.round(across / 0.62))) / 16, v0 + (uv.getY(k) * Math.round(tall / 0.8)) / 32); if (n.getY(k) > 0.5) uv.setXY(k, 0.004, 0.004); }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: uv.count }, () => { c.setScalar(light).lerp(haze, pale * 0.55); return [c.r, c.g, c.b]; }).flat()), 3));
    walls.push(kit.place(g, { at: [x, (top + DOWN) / 2, z], turn: [0, turn, 0] }));
    const o = { at: [x, top, z], turn: [0, turn, 0] }, shade = `#${new THREE.Color('#23223a').lerp(haze, pale * 0.6).getHexString()}`; roofs.push([kit.box(w + 0.15, 0.3, d + 0.15), shade, { inside: o, glow: 1 }]);
    if (r() < 0.4) roofs.push([kit.box(0.9, 0.8, 0.8), shade, { at: [w * 0.2, 0.4, 0], inside: o, glow: 1 }]);
    if (!pale && r() < 0.35) roofs.push([kit.tube(0.55, 0.55, 1, 12), '#3a2c30', { at: [-w * 0.2, 1.1, 0], inside: o, glow: 1 }], [kit.cone(0.62, 0.45, 12), '#2c2428', { at: [-w * 0.2, 1.82, 0], inside: o, glow: 1 }], ...[-1, 1].map((s) => [kit.box(0.06, 0.7, 0.8), '#241c22', { at: [-w * 0.2 + 0.35 * s, 0.3, 0], inside: o, glow: 1 }])); // a water tank
    if (pale > 0.5 && top > 6.5) { roofs.push([kit.tube(0.03, 0.06, 2.4, 5), shade, { at: [0, 1.2, 0], inside: o, glow: 1 }]); towers.push([x, top + 2.45, z]); }
  }
  yield; const map = paint(512, 1024, windows, { repeat: [1, 1], seed: 17 }), g = mergeGeometries(walls); walls.forEach((x) => x.dispose());
  kit.mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, fog: false }), 'town').renderOrder = 8;
  yield; for (const [i, q] of roofs.entries()) { kit.add(...q); if (i % 12 === 11) yield; } towers.forEach((at) => kit.halo(at, 1.3, '#ff4a3c', 0.9));
  yield; // the streets below: warm light between the houses
  const street = kit.mesh(new THREE.PlaneGeometry(96, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false, map: paint(512, 512, (q, w, h, rand) => { q.fillStyle = '#3a2536'; q.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) soft(q, rand() * w, rand() * h, 8 + 22 * rand(), i % 4 ? '255,176,90' : '255,120,90', 0.4); }) }), 'streets'); street.position.y = DOWN; street.renderOrder = 9;
}

/** One unit across: a ball pressed towards a box, so it has soft corners. */

/** In small pieces, for places/ahead.js. */
export function* rooftopInSteps({ calm = () => false } = {}) {
  // the strings of lamps: from post to post, hanging a little; each a list of points
  const posts = [[-X + 0.15, BACK + 0.15], [-1.35, BACK + 0.15], [X - 0.15, BACK + 0.15], [-X + 0.15, 0.6], [X - 0.15, 0.6], [-X + 0.15, FRONT - 0.15], [X - 0.15, FRONT - 0.15]], tall = 3.0;
  const string = (a, b, sag, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, tall - 0.04 - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t]; });
  const strings = [[0, 1, 0.42, 9], [1, 2, 0.42, 9], [0, 4, 0.36, 18], [2, 3, 0.36, 18], [3, 5, 0.35, 8], [4, 6, 0.35, 8], [3, 6, 0.35, 18], [4, 5, 0.35, 18]].map(([a, b, sag, n]) => string(posts[a], posts[b], sag, n));
  const lamps = [[-3.6, -3.4], [-1.2, -3.6], [1.2, -3.6], [3.6, -3.4], [-3, -0.4], [3, -0.4], [0, -1.2], [-3, 2.8], [3, 2.8], [0, 2.6]].map(([x, z]) => ({ at: [x, 2.5, z], colour: '#ffb25e', power: 0.72, reach: 1.35 }));
  lamps.push({ at: [-3.05, 1.05, -1.9], colour: '#ff9440', power: 0.7, reach: 0.55 }, { at: [2.75, 0.8, -2.05], colour: '#ff9440', power: 0.85, reach: 0.6 });
  const kit = createKit({ sky: '#8f86e0', soil: '#7a4a6c', all: 0.36, sun: { from: [2.8, 2.6, -3.6], colour: '#9fb4ff', power: 0.22 }, lamps, shadow: 0.42, shadowColour: 0x0a0716 }), r = seeded(43);
  dome(kit, paint(2048, 1024, sky, { seed: 9 }));
  yield; yield* town(kit, r); yield;

  // the deck and the low wall round it with a rail
  const floor = new THREE.PlaneGeometry(2 * X, FRONT - BACK, 64, 58).rotateX(-Math.PI / 2).translate(0, 0, (FRONT + BACK) / 2);
  for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getZ(i) / 3.6, a.position.getX(i) / 3.6);
  const deck = kit.sheet(floor, paint(1024, 1024, boards(280, 6, 31), { repeat: [1, 1] }), { name: 'floor' }); deck.renderOrder = 5; // rain has just gone: it mirrors the sky and the lamps
  shine(deck.material, { low: '#c97a78', high: '#2c2f6a', lamps: lamps.slice(0, 10).map((l) => l.at), glow: '#ffa050', power: 0.72, wide: 40 });
  yield; for (const [w, x, z, turn] of [[2 * X + 0.3, 0, BACK - 0.05, 0], [2 * X + 0.3, 0, FRONT + 0.05, 0], [FRONT - BACK, -X - 0.05, (FRONT + BACK) / 2, Math.PI / 2], [FRONT - BACK, X + 0.05, (FRONT + BACK) / 2, Math.PI / 2]]) {
    yield; const inside = { at: [x, 0, z], turn: [0, turn, 0] }, fine = (h, d) => new THREE.BoxGeometry(w, h, d, 40, 2, 1);
    kit.add(fine(0.5, 0.2), '#8c6f68', { at: [0, 0.25, 0], inside }).add(fine(0.06, 0.28), '#b7a49a', { at: [0, 0.53, 0], inside }).add(fine(1.6, 0.18), '#3a3040', { at: [0, -0.8, 0], inside, floor: false }).add(fine(0.045, 0.06), '#5a4a48', { at: [0, 1.06, 0], inside });
    kit.add(fine(0.022, 0.02), '#b98aff', { at: [0, 0.47, turn ? (x < 0 ? 0.12 : -0.12) : z < 0 ? 0.12 : -0.12], inside, glow: 1.4 }); // a line of violet light under the edge
    for (const y of [0.7, 0.83, 0.95]) kit.add(fine(0.012, 0.012), '#8d8796', { at: [0, y, 0], inside }); for (let i = 0, n = Math.round(w / 1.3); i <= n; i++) kit.add(kit.box(0.035, 0.52, 0.035), '#4a3f44', { at: [-w / 2 + 0.05 + (i * (w - 0.1)) / n, 0.8, 0], inside });
  }
  for (const [x, z] of posts) kit.under(x, z, 0.5, 0.5, 0.4).add(kit.tube(0.028, 0.034, tall, 8), '#3b3034', { at: [x, tall / 2, z] }).add(kit.ball(0.045, 8), '#6b5a52', { at: [x, tall, z] });
  for (const s of strings) { yield; kit.add(pipe(s, 0.006, 4, s.length * 2), '#17131c'); s.slice(1, -1).forEach(([x, y, z]) => { kit.add(kit.tube(0.013, 0.016, 0.045, 6), '#17131c', { at: [x, y - 0.025, z] }).add(kit.ball(0.03, 8), '#ffe3ae', { at: [x, y - 0.075, z], size: [1, 1.25, 1], glow: 1.55 }).halo([x, y - 0.075, z], 0.5, '#ffa245', 0.6); }); }

  // the sofa corner on the right: two seats, cushions, a rug, a low table with candles
  yield; const wood = '#8a5a3a', cloth = '#d9cfc4';
  kit.sheet(new THREE.PlaneGeometry(2.7, 1.9, 14, 10).rotateX(-Math.PI / 2), paint(512, 360, (g, w, h) => { g.fillStyle = '#7c2f3c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e9c98d'; g.lineWidth = 7; g.strokeRect(16, 16, w - 32, h - 32); g.lineWidth = 2.5; g.strokeRect(32, 32, w - 64, h - 64); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const x = 72 + i * 46, y = 68 + j * 56; g.fillStyle = (i + j) % 2 ? '#e9c98d' : '#2f5a63'; g.beginPath(); g.moveTo(x, y - 17); g.lineTo(x + 13, y); g.lineTo(x, y + 17); g.lineTo(x - 13, y); g.fill(); } }), { at: [3.1, 0.012, -2.25], turn: [0, -0.12, 0], name: 'rug' }).renderOrder = 6;
  const sofa = (x, z, w, turn, pillows) => {
    const inside = { at: [x, 0, z], turn: [0, turn, 0] }; kit.under(x, z, w + 0.7, 1.5, 0.6, turn).add(kit.box(w, 0.16, 0.8), wood, { at: [0, 0.2, 0], inside }).add(kit.box(w, 0.42, 0.07), wood, { at: [0, 0.5, -0.38], inside });
    for (const s of [-1, 1]) kit.add(kit.box(0.08, 0.5, 0.8), wood, { at: [s * (w / 2 - 0.02), 0.32, 0], inside }).add(kit.box(0.06, 0.14, 0.06), wood, { at: [s * (w / 2 - 0.1), 0.07, 0.32], inside });
    const n = Math.round(w / 0.75); for (let i = 0; i < n; i++) { const wide = (w - 0.12) / n, cx = -w / 2 + 0.06 + (i + 0.5) * wide; kit.add(cushion(), cloth, { at: [cx, 0.37, 0.03], size: [wide - 0.01, 0.2, 0.74], inside }).add(cushion(), '#cfc4b8', { at: [cx, 0.6, -0.27], turn: [-0.14, 0, 0], size: [wide - 0.02, 0.44, 0.19], inside }); }
    pillows.forEach(([px, c, a]) => kit.add(cushion(), c, { at: [px, 0.63, -0.1], turn: [-0.3, 0, a], size: [0.4, 0.4, 0.17], inside }));
  };
  yield; sofa(3.05, -3.45, 1.7, 0, [[-0.55, '#c2553f', 0.2], [0.52, '#2f6f73', -0.25], [0.28, '#e3b04f', 0.3]]); yield; sofa(4.45, -1.95, 0.95, -Math.PI / 2, [[0.1, '#e3b04f', 0.15]]);
  kit.under(2.75, -2.05, 1.1, 0.9, 0.5).add(kit.tube(0.36, 0.36, 0.04, 28), wood, { at: [2.75, 0.36, -2.05] }).add(kit.tube(0.05, 0.05, 0.32, 10), '#2b2326', { at: [2.75, 0.18, -2.05] }).add(kit.tube(0.22, 0.24, 0.02, 20), '#2b2326', { at: [2.75, 0.012, -2.05] });
  candle(kit, 2.68, 0.38, -2.12); candle(kit, 2.86, 0.38, -1.95); wineGlass(kit, 2.55, 0.38, -1.92); wineGlass(kit, 2.95, 0.38, -2.2);
  // a table for two on the left, plants, grasses in boxes along the wall, and a telescope at the moon
  yield; kit.under(-3.05, -1.9, 1.5, 1.5, 0.55).add(kit.tube(0.38, 0.38, 0.03, 30), '#e8e0d6', { at: [-3.05, 0.745, -1.9] }).add(kit.tube(0.024, 0.03, 0.72, 10), '#2b2326', { at: [-3.05, 0.37, -1.9] }).add(kit.turned([[0.001, 0.04], [0.2, 0.015], [0.21, 0], [0.001, 0]], 20), '#2b2326', { at: [-3.05, 0, -1.9] });
  for (const a of [0.75, 0.75 + Math.PI]) chair(kit, -3.05 + 0.68 * Math.sin(a), -1.9 + 0.68 * Math.cos(a), a);
  candle(kit, -3.05, 0.76, -1.9); wineGlass(kit, -3.2, 0.76, -1.78); wineGlass(kit, -2.88, 0.76, -2.0);
  for (const [x, z, turn, w] of [[-3.6, BACK + 0.42, 0, 1.7], [0.2, BACK + 0.42, 0, 1.5], [-X + 0.4, 2.9, Math.PI / 2, 1.8], [X - 0.4, 2.6, Math.PI / 2, 1.8]]) {
    const inside = { at: [x, 0, z], turn: [0, turn, 0] }; kit.under(x, z, w + 0.4, 0.9, 0.5, turn).add(new THREE.BoxGeometry(w, 0.4, 0.36, 8, 2, 2), '#4b4048', { at: [0, 0.2, 0], inside }).add(kit.box(w - 0.06, 0.02, 0.3), '#2a1f1c', { at: [0, 0.395, 0], inside });
    yield; for (let i = 0; i < 62 * w; i++) { if (i % 20 === 19) yield; const gx = (r() - 0.5) * (w - 0.1), gz = (r() - 0.5) * 0.24, a = r() * 7, h = 0.35 + 0.42 * r(), d = 0.1 + 0.22 * r(), flower = i % 9 === 0, tip = [gx + d * Math.cos(a), 0.4 + h, gz + d * 0.7 * Math.sin(a)]; kit.add(strip([[gx, 0.4, gz], [gx + 0.3 * d * Math.cos(a), 0.4 + 0.6 * h, gz + 0.2 * d * Math.sin(a)], tip], (t) => 0.018 * (1 - t) + 0.002, [Math.cos(a + 1.5), 0, Math.sin(a + 1.5)]), ['#6f9a58', '#88ab63', '#557f4c'][i % 3], { inside, thin: true }); if (flower) kit.add(kit.ball(0.028, 6), ['#f3a6b8', '#fff1e0', '#c79af0'][i % 3], { at: tip, inside, thin: true }); }
  }
  yield; plant(kit, r, -4.6, 0, -0.5, 1.1, 14); yield; plant(kit, r, 4.6, 0, -0.55, 0.95, 13); yield; plant(kit, r, 1.55, 0, -3.95, 0.75, 12);
  yield; { const at = [-1.75, 0, -3.35], inside = { at, turn: [0, 0, 0] }; kit.under(at[0], at[2], 1, 1, 0.45); for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4; kit.add(pipe([[0.03 * Math.cos(a), 1.12, 0.03 * Math.sin(a)], [0.34 * Math.cos(a), 0, 0.34 * Math.sin(a)]], 0.016, 6, 2), '#7a5234', { inside }); }
    const tube = { at: [at[0], 1.2, at[2]], turn: [-0.95, -0.6, 0] }; kit.add(kit.tube(0.055, 0.045, 0.85, 16), '#d9d4cc', { inside: tube }).add(kit.tube(0.062, 0.062, 0.09, 16), '#b98a45', { at: [0, 0.42, 0], inside: tube }).add(kit.tube(0.026, 0.03, 0.16, 12), '#b98a45', { at: [0, -0.48, 0], inside: tube }).add(kit.ball(0.06, 12), '#b98a45', { at: [0, 1.14, 0], inside }); }
  // the way up: a small house with a lit door, behind the viewer
  yield; { const inside = { at: [-2.6, 0, FRONT - 0.55], turn: [0, Math.PI, 0] }; kit.under(-2.6, FRONT - 0.55, 3, 1.9, 0.5).add(new THREE.BoxGeometry(2.2, 2.35, 1.1, 10, 10, 4), '#8c6f68', { at: [0, 1.175, 0], inside }).add(kit.box(2.4, 0.1, 1.3), '#4a3f44', { at: [0, 2.4, 0], inside }).add(kit.box(0.95, 2, 0.05), '#33444a', { at: [0.3, 1, 0.55], inside }).add(kit.box(0.6, 1.1, 0.06), '#ffcf86', { at: [0.3, 1.25, 0.555], inside, glow: 0.95 }).add(kit.box(0.03, 1.1, 0.07), '#33444a', { at: [0.3, 1.25, 0.56], inside }).add(kit.ball(0.07, 10), '#ffe2b0', { at: [-0.5, 1.9, 0.62], inside, glow: 1.5 }); kit.halo([-2.1, 1.9, FRONT - 1.2], 0.9, '#ffa245', 0.6); }

  yield; kit.done(); let t = 0;
  return {
    group: kit.group, background: '#0d1538', fog: [HAZE, 30, 60], dispose: kit.dispose, light: { key: 0.88, keyTint: 0xffd0a0, front: 5.5, frontTint: 0xffd2a6, rim: 2.6, rimTint: 0xd2c6f2, room: 1 },
    update(dt) { if (calm() || !kit.glow) return; t += dt; kit.glow.material.opacity = 0.95 + 0.03 * Math.sin(t * 2.1) + 0.02 * Math.sin(t * 7.3); },
  };
}
export const rooftop = (o) => whole(rooftopInSteps(o));
