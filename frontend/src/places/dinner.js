// Dinner for two (docs/PLACES.md; doingView.js puts it on the table): five dishes, each a plate with something on it that is eaten bit by bit.
import * as THREE from 'three';
import { createKit, pipe, seeded, smooth, strip } from './kit.js';

/** By choice (world/doing.js). drink: what stands beside it (GLASSES); plate, rim: its colours; steam: how much. */
export const DISHES = {
  biryani: { drink: 'juice', plate: '#f3efe6', rim: '#2f6f73', steam: 1, make: biryani },
  pasta: { drink: 'water', plate: '#f6f4ee', rim: '#5a7fb0', steam: 0.9, make: pasta },
  sushi: { drink: 'water', plate: '#39414a', rim: '#59636e', steam: 0, make: sushi },
  dosa: { drink: 'juice', plate: '#c4ccce', rim: '#e8eeef', steam: 0.6, make: dosa },
  salad: { drink: 'water', plate: '#f1f1e6', rim: '#7da05a', steam: 0, make: salad },
};
export const PLATE = 0.104; // its radius
const FOOT = 0.007; // food lies this high over the table

const bit = (n = 6) => new THREE.SphereGeometry(1, n, Math.max(4, n - 2)), leaf = (l, w) => strip([[-l / 2, 0, 0], [-l / 6, 0.004, 0], [l / 6, 0.005, 0], [l / 2, 0, 0]], (t) => w * Math.sin(Math.PI * (0.08 + 0.86 * t)), [0, 0, 1]);
/** How high a heap of radius w is at (x, z). */
const heap = (x, z, w, h) => h * smooth(w, 0, Math.hypot(x, z));

// Each gets put(shape, colour, options, order): whoever eats sits at -z, so what is nearest to them goes first; `order` says otherwise (more = goes later).
function biryani(put, r) {
  for (let i = 0; i < 34; i++) { const a = i * 2.4, d = 0.076 * Math.sqrt(i / 34), x = d * Math.cos(a), z = d * Math.sin(a), h = heap(x, z, 0.1, 0.034); put(bit(7), ['#f0c765', '#f6e3b4', '#eeb14c'][i % 3], { at: [x, FOOT + h * 0.55, z], size: [0.0165, 0.004 + h * 0.48, 0.0165] }); }
  for (let i = 0; i < 620; i++) { const a = r() * 7, d = 0.088 * Math.sqrt(r()), x = d * Math.cos(a), z = d * Math.sin(a); put(new THREE.OctahedronGeometry(1), ['#fff6dc', '#ffe9b0', '#f7c34c', '#f29a35'][Math.floor(r() * 4)], { at: [x, FOOT + 0.005 + heap(x, z, 0.1, 0.036) * 1.06 + 0.005 * r(), z], turn: [0.7 * (r() - 0.5), r() * 7, 0.9 * (r() - 0.5)], size: [0.0082, 0.0023, 0.0023] }, z - 0.004); }
  for (const [x, z, s] of [[0.03, 0.02, 1], [-0.034, 0.03, 0.9], [-0.012, -0.034, 0.85], [0.045, -0.026, 0.75]]) put(bit(9), '#a4592a', { at: [x, FOOT + 0.004 + heap(x, z, 0.1, 0.038), z], turn: [0.3, x * 40, 0.2], size: [0.018 * s, 0.01 * s, 0.013 * s], tint: (c, p) => c.multiplyScalar(0.8 + 0.4 * Math.abs(Math.sin(p.x * 310 + p.z * 190))) }, z);
  for (let i = 0; i < 9; i++) { const a = i * 2.1, d = 0.02 + 0.05 * r(), x = d * Math.cos(a), z = d * Math.sin(a); put(leaf(0.022, 0.011), i % 3 ? '#5f9a3c' : '#7a3f1e', { at: [x, FOOT + 0.012 + heap(x, z, 0.1, 0.038), z], turn: [0, a, 0.2] }, z - 0.004); }
}
function pasta(put, r) {
  put(bit(14), '#e5b760', { at: [0, FOOT + 0.004, 0], size: [0.036, 0.022, 0.036] }, 0.09);
  for (let i = 0; i < 34; i++) { // each a long noodle, wound round the middle
    const w = 0.026 + 0.05 * ((i * 0.618) % 1), up = 0.02 * (1 - w / 0.085) + 0.012 * r(), a = r() * 7, turns = 2.6 + 2.6 * r(), off = [0.012 * (r() - 0.5), 0.012 * (r() - 0.5)], n = 11;
    put(pipe(Array.from({ length: n }, (_, k) => { const t = a + (turns * k) / (n - 1) * (i % 2 ? 1 : -1), d = w * (1 + 0.13 * Math.sin(3 * t + i)); return [off[0] + d * Math.cos(t), FOOT + 0.006 + up + 0.006 * Math.sin(2.3 * t + i), off[1] + d * Math.sin(t)]; }), 0.0026, 4, 20), ['#f1cb78', '#f6d88f', '#e8bb62'][i % 3], {}, 0.055 - w); // from the outside inward
  }
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.036 * Math.sqrt(i / 16); put(bit(7), i % 3 ? '#c23a22' : '#d9502e', { at: [d * Math.cos(a), FOOT + 0.034 - d * 0.22, d * Math.sin(a)], size: [0.014, 0.0065, 0.014] }, 0.02 * Math.sin(a)); }
  for (const [x, z] of [[0.017, 0.012], [-0.02, 0.006], [0.002, -0.02]]) put(bit(10), '#7d4426', { at: [x, FOOT + 0.044, z], size: 0.0125, tint: (c, p) => c.multiplyScalar(0.85 + 0.3 * Math.abs(Math.sin(p.x * 420 + p.y * 500))) }, z);
  for (let i = 0; i < 3; i++) put(leaf(0.028, 0.017), '#3f8a3a', { at: [0.012 * Math.cos(i * 2.1), FOOT + 0.056, 0.012 * Math.sin(i * 2.1)], turn: [0.1, i * 2.1, 0.15] }, 0.012);
  for (let i = 0; i < 16; i++) { const a = r() * 7, d = 0.045 * Math.sqrt(r()); put(new THREE.OctahedronGeometry(0.0016), '#fff3cf', { at: [d * Math.cos(a), FOOT + 0.043 - d * 0.25, d * Math.sin(a)] }, 0.02 * Math.sin(a) - 0.004); }
}
function sushi(put) {
  const roll = (x, z, heart, order) => { const y = FOOT + 0.0115; put(new THREE.CylinderGeometry(0.0165, 0.0165, 0.023, 18), '#1d2b24', { at: [x, y, z] }, order); put(new THREE.CylinderGeometry(0.0148, 0.0148, 0.0236, 18), '#fbf8ef', { at: [x, y, z] }, order); put(new THREE.CylinderGeometry(0.0062, 0.0062, 0.0244, 10), heart, { at: [x, y, z] }, order); };
  [['#f0764a', -0.055], ['#6aa84a', -0.0185], ['#f0764a', 0.018], ['#f2c84a', 0.0545]].forEach(([c, x], i) => roll(x, -0.042, c, -0.08 + i * 0.002));
  for (let i = 0; i < 4; i++) { // rice with a slice of fish on it
    const x = -0.054 + i * 0.036, z = 0.018, fish = i % 2 ? '#e2574a' : '#f58a55';
    put(bit(12), '#fbf8ef', { at: [x, FOOT + 0.009, z], size: [0.0135, 0.01, 0.029] }, 0.01 + i * 0.002); put(new THREE.SphereGeometry(1, 12, 12), fish, { at: [x, FOOT + 0.0185, z], size: [0.0155, 0.006, 0.034], tint: (c, p) => { if (Math.sin((p.z + p.x * 0.6) * 620) > 0.72) c.lerp(new THREE.Color('#ffe2cf'), 0.75); } }, 0.01 + i * 0.002);
  }
  put(bit(8), '#8fb24a', { at: [0.034, FOOT + 0.007, 0.071], size: [0.011, 0.009, 0.01] }, 0.2); for (let i = 0; i < 5; i++) put(leaf(0.026, 0.016), '#f4b3ae', { at: [-0.028 + 0.006 * i, FOOT + 0.004 + 0.003 * i, 0.07 + 0.004 * (i % 2)], turn: [0.3, i * 1.1, 0.25] }, 0.21);
}
function dosa(put) {
  const n = 12, long = 0.196, z = -0.03; // the roll, in slices: it gets shorter from one end
  for (let i = 0; i < n; i++) { const x = -long / 2 + (i + 0.5) * (long / n), wide = 0.0215 - 0.0035 * (i / n); for (const [q, c] of [[1, '#d99a45'], [0.72, '#f0cd85']]) put(new THREE.CylinderGeometry(wide * q, wide * q, long / n + (q < 1 ? 0.004 : 0), 20, 2, q === 1), c, { at: [x, FOOT + wide * 0.86, z], turn: [0, 0, Math.PI / 2], size: [0.86, 1, 1], tint: (k, p) => { if (q === 1) k.lerp(new THREE.Color('#9c5a20'), 0.55 * smooth(0.25, 0.95, Math.sin(p.x * 150 + 1) * Math.sin(Math.atan2(p.y - 0.026, p.z - z) * 4 + p.x * 60))); } }, -i); }
  put(bit(9), '#e9c04f', { at: [-long / 2 + 0.012, FOOT + 0.018, z], size: [0.014, 0.012, 0.012] }, 0.5);
  [['#c8622a', -0.052], ['#f7f3ea', 0], ['#7fae52', 0.052]].forEach(([c, x], i) => { put(new THREE.CylinderGeometry(0.0195, 0.0195, 0.002, 18), c, { at: [x, FOOT + 0.0155, 0.042] }, -1.5 - 3 * i); for (let k = 0; k < 4; k++) put(bit(5), ['#8f3d18', '#5b8f3e', '#4e7f34'][i], { at: [x + 0.009 * Math.cos(k * 1.7), FOOT + 0.0168, 0.042 + 0.009 * Math.sin(k * 1.7)], size: [0.003, 0.0012, 0.002] }, -1.6 - 3 * i); });
}
const BOWLS = [-0.052, 0, 0.052]; // the small steel bowls beside the dosa; they stay
function salad(put, r) {
  put(bit(12), '#5d8f3a', { at: [0, FOOT + 0.002, 0], size: [0.045, 0.012, 0.045] }, 0.09);
  for (let i = 0; i < 46; i++) { const a = i * 2.4, d = 0.078 * Math.sqrt(i / 46), x = d * Math.cos(a), z = d * Math.sin(a), l = 0.045 + 0.02 * r(); put(strip([[-l / 2, 0.001, 0], [-l / 5, 0.009, 0.002], [l / 6, 0.004, -0.002], [l / 2, 0.012, 0]], (t) => 0.034 * Math.sin(Math.PI * (0.12 + 0.8 * t)) * (0.85 + 0.2 * Math.sin(t * 19)), [0, 0.15, 1]), ['#7fb84a', '#5a9a3a', '#a4cf68', '#4b8a38', '#7a3f5a'][i % 5], { at: [x, FOOT + 0.007 + heap(x, z, 0.1, 0.028), z], turn: [0.4 * (r() - 0.5), a, 0.25], thin: true }); }
  for (const [x, z] of [[0.034, 0.03], [-0.04, 0.012], [0.008, -0.044], [0.048, -0.018], [-0.02, 0.05]]) put(bit(10), '#d8362a', { at: [x, FOOT + 0.02 + heap(x, z, 0.1, 0.03), z], size: [0.0125, 0.011, 0.0125] }, z);
  for (const [x, z, t] of [[-0.012, 0.018, 0.5], [0.028, -0.004, -0.4], [-0.044, -0.026, 0.4], [0.012, 0.056, 0.3]]) { const y = FOOT + 0.023 + heap(x, z, 0.1, 0.03); put(new THREE.CylinderGeometry(0.0145, 0.0145, 0.0035, 16), '#3f7d35', { at: [x, y, z], turn: [t, 0, t * 0.6] }, z); put(new THREE.CylinderGeometry(0.0128, 0.0128, 0.0041, 16), '#d5ecae', { at: [x, y, z], turn: [t, 0, t * 0.6] }, z); }
  for (let i = 0; i < 9; i++) { const a = i * 2.2 + 0.6, d = 0.014 + 0.05 * r(), x = d * Math.cos(a), z = d * Math.sin(a), y = FOOT + 0.026 + heap(x, z, 0.1, 0.03); if (i % 3) put(new THREE.BoxGeometry(0.011, 0.009, 0.011), '#fffdf4', { at: [x, y, z], turn: [r(), r() * 3, r()] }, z); else put(bit(8), '#2e2634', { at: [x, y, z], size: 0.0075 }, z); }
}

/** By choice: what one eats with ('hand': with the fingers of the right hand, as one does), and what is on it on the way to the mouth: [colour, size, place from the tip]. */
const TOOLS = {
  biryani: ['hand', ['#f7c34c', [0.012, 0.007, 0.012], [0, 0, 0]], ['#fff6dc', [0.008, 0.007, 0.008], [0.005, 0.004, 0.002]]], dosa: ['hand', ['#d99a45', [0.014, 0.005, 0.012], [0, 0, 0]], ['#e9c04f', [0.008, 0.006, 0.008], [0, 0.004, 0]]],
  pasta: ['fork', ['#f1cb78', [0.0125, 0.0115, 0.014], [0, 0.001, -0.008]], ['#c23a22', [0.007, 0.006, 0.007], [0.002, 0.009, -0.006]]], salad: ['fork', ['#7fb84a', [0.016, 0.004, 0.016], [0, 0.003, -0.008]], ['#d8362a', [0.008, 0.007, 0.008], [0, 0.009, -0.008]]],
  sushi: ['sticks', ['#1d2b24', [0.014, 0.012, 0.012], [0, 0, 0]], ['#fbf8ef', [0.0145, 0.0095, 0.0095], [0, 0, 0]], ['#f0764a', [0.015, 0.0045, 0.0045], [0, 0, 0]]],
};
const REACH = 0.095; // from the fingers to the tip
const SHINE = { floor: false, glow: 0.55 }; // it is seen in front of the night, so it is a little brighter than its light

/** What one eats this dish with. Its origin is between the fingers, +z points at the food. tip: where the bite is; the part 'morsel' is that bite. */
export function createTool(key, light) {
  const [kind, ...bites] = TOOLS[key], group = new THREE.Group(), made = [], add = (name, fill) => { const kit = createKit(light); fill(kit); const o = kit.done(); o.getObjectByName('shadow').visible = false; o.name = name; group.add(o); made.push(kit); return o; };
  const tip = kind === 'hand' ? new THREE.Vector3(0, 0, 0.012) : new THREE.Vector3(0, 0, REACH); group.name = kind;
  if (kind === 'fork') add('fork', (kit) => {
    const steel = '#dfe3e6'; kit.add(strip([[0, 0.002, -0.06], [0, 0.004, -0.02], [0, 0.002, 0.03], [0, -0.003, 0.055]], (t) => 0.0095 - 0.0045 * smooth(0.1, 0.75, t), [1, 0, 0]), steel, SHINE).add(strip([[0, -0.003, 0.053], [0, -0.004, 0.062], [0, -0.003, 0.074]], (t) => 0.006 + 0.0115 * smooth(0, 0.7, t), [1, 0, 0]), steel, SHINE);
    for (const x of [-0.0072, -0.0024, 0.0024, 0.0072]) kit.add(pipe([[x, -0.003, 0.072], [x, -0.001, 0.084], [x * 0.95, 0.003, REACH]], 0.0011, 4, 5), steel, SHINE);
  });
  if (kind === 'sticks') add('sticks', (kit) => { for (const s of [-1, 1]) kit.add(pipe([[s * 0.006, 0.002, -0.07], [s * 0.0075, 0, REACH * 0.5], [s * 0.0125, 0, REACH + 0.004]], 0.0024, 6, 6), '#d9a066', SHINE); });
  add('morsel', (kit) => { for (const [colour, size, [x, y, z]] of bites) kit.add(bit(9), colour, { at: [tip.x + x, tip.y + y, tip.z + z], size, ...SHINE }); }).visible = false;
  return { group, kind, tip, dispose() { made.forEach((k) => k.dispose()); group.removeFromParent(); } };
}

/** One plate on the table, its middle at the origin; whoever eats sits at -z. */
export function createDish(key, light) {
  const d = DISHES[key], kit = createKit(light), food = createKit(light), bits = [], P = PLATE;
  d.make((g, colour, o = {}, order = null) => bits.push([order ?? o.at[2], g, colour, o]), seeded(29));
  kit.add(kit.turned([[0.00005, 0], [P * 0.6, 0], [P, 0.012], [P - 0.002, 0.014], [P * 0.9, 0.0115], [P * 0.88, 0.011], [P * 0.66, 0.0055], [0.00005, 0.0055]], 36), d.plate, { floor: false, tint: (c, p) => { if (Math.hypot(p.x, p.z) > P * 0.89) c.set(d.rim); } });
  if (key === 'dosa') for (const x of BOWLS) kit.add(kit.turned([[0.001, 0], [0.017, 0], [0.0225, 0.019], [0.0205, 0.019], [0.0155, 0.002], [0.001, 0.002]], 20), '#c3c9cc', { at: [x, 0.006, 0.042], floor: false });
  bits.sort((a, b) => b[0] - a[0]); const ends = [0]; // what is eaten last is drawn first, so eating is drawing less
  for (const [, g, colour, o] of bits) { const n = g.index?.count ?? g.attributes.position.count; ends.push(ends.at(-1) + n); food.add(g, colour, { ...o, floor: false }); }
  const group = new THREE.Group(), all = [kit, food].map((k) => k.done()); group.name = key; group.add(...all);
  const eaten = all[1].getObjectByName('things'); eaten.name = 'food'; for (const g of all) g.getObjectByName('shadow').visible = false;
  let left = -1;
  return {
    group, steam: d.steam,
    /** full: 1 to 0, how much is still on it. */
    fill(full) { if (full === left) return; left = full; eaten.geometry.setDrawRange(0, ends[Math.round(full * bits.length)]); eaten.visible = full > 0.004; },
    get level() { return left; },
    dispose() { kit.dispose(); food.dispose(); group.removeFromParent(); },
  };
}
