// A terrace of the floating city at night (docs/STORY.md): here the phone rings, and here one sees Noor run over the roofs. `call`: after a while Zoya's car comes down behind the railing and waits.
import * as THREE from 'three';
import { createKit, grain, paint, pipe, seeded, shine, smooth, soft, strip } from '../../places/kit.js';
import { createFlyer } from './flyer.js';
import { AIR, CLOUDS, air, breathe, cloudSea, lights, nightSky, townKit } from './heights.js';

const SIDE = 5.6, EDGE = -3.1, BACK = 7, BRASS = '#b98d4e', WALLS = ['#2b3049', '#3a2f45', '#26304a', '#3f3648'];
const ROOFS = [[-2.7, -2.6, -15.5, 2.2], [1.9, -1.5, -22.5, 2.5], [-2.2, -0.1, -30, 2.7], [3.4, 1.7, -38, 2.9]]; // x, height, z, half the width: near enough to run over
const WAITS = [0.5, 0.15, -8.6], COMES = [14, 19, -30], AFTER = 13, TAKES = 6; // the car: where it waits, where it comes from, when, how long

export function terrace({ calm = () => false } = {}) {
  const lampsAt = [[-4.3, 2.05, -1.6], [4.4, 2.05, 1.4]], kit = createKit({ sky: '#5b66a0', soil: '#2a2238', all: 0.46, sun: { from: [-0.5, 0.45, -0.74], colour: '#aab8ec', power: 0.5 }, lamps: [...lampsAt.map((at) => ({ at, colour: '#ffc27c', power: 1.35, reach: 1.5 })), { at: [0, 2.6, 6.4], colour: '#ffb870', power: 1.1, reach: 2.2 }], shadow: 0.42, shadowColour: 0x04050c }), u = air(), r = seeded(77), sky = nightSky(kit, { moon: [0.13, 0.2] });
  const drift = { value: 40 }; cloudSea(kit, { ...u, gone: drift }); breathe(u, sky, AIR.clear); // the clouds move, the city stands

  // the city: towers all round, and four flat roofs close by
  const town = townKit(), beacons = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283 + 0.14 * r(), far = 62 + 120 * r() ** 1.2, x = far * Math.sin(a), z = far * Math.cos(a), w = 6 + 6 * r(), front = Math.abs(((a + 6.283) % 6.283) - Math.PI) < 0.3, top = front ? -3 + 9 * r() : -2 + 32 * r(), y0 = CLOUDS - 16, tall = top - y0, turn = 6.283 * r(), row = (t, k) => [y0 + tall * t, w * k, w * 0.62 * k, turn + (i % 3 === 1 ? 0.7 * t : 0)];
    if (z > 36) continue; // behind the house
    town.leaf(x, z, i % 3 ? [0, 0.3, 0.55, 0.8, 1].map((t) => row(t, 1.05 - 0.36 * t)) : [row(0, 1.15), row(0.4, 1.08), row(0.66, 0.92), row(0.85, 0.66), row(0.95, 0.38), row(1, 0.05)], WALLS[i % 4], Math.floor(r() * 9) / 9);
    if (i % 3) { const g = new THREE.CylinderGeometry(w * 0.7, w * 0.7, 0.5, 20); g.scale(1, 1, 0.66).rotateY(-turn - (i % 3 === 1 ? 0.7 : 0)).translate(x, top, 0); town.add(g, WALLS[i % 4], z); } if (i % 4 === 0) beacons.push({ at: [x, top + 1.5, z], colour: '#ff5a48', size: 1.8 });
  }
  [[-24, -118, 15, 5], [-12, -150, 26, 6], [9, -132, 12, 5.5], [22, -165, 30, 7], [31, -125, 19, 5]].forEach(([x, z, top, w], i) => { const row = (t, k) => [-31 + (top + 31) * t, w * k, w * 0.6 * k, 0.8 * i]; town.leaf(x, z, [row(0, 1.1), row(0.5, 1), row(0.78, 0.76), row(0.93, 0.42), row(1, 0.05)], WALLS[i % 4], i / 5); }); // the middle of the view
  ROOFS.forEach(([x, y, z, w], i) => {
    const y0 = CLOUDS - 12, row = (t) => [y0 + (y - y0) * t, w * (1.12 - 0.12 * t), w * 0.86 * (1.12 - 0.12 * t), 0.35 * i]; town.leaf(x, z, [0, 0.4, 0.75, 1].map(row), WALLS[(i + 1) % 4], i / 4, 2.3);
    const flat = (k, h, up, c, glow = 0) => { const g = new THREE.CylinderGeometry(w * k, w * k, h, 28); g.scale(1, 1, 0.78).rotateY(-0.35 * i).translate(x, y + up, 0); town.add(g, c, z, { glow }); }; flat(0.99, 0.3, -0.14, '#4c4c68'); flat(1.0, 0.035, 0.012, '#ffc684', 0.85); flat(0.985, 0.03, 0.03, '#565674');
    const box = new THREE.BoxGeometry(0.9, 0.8, 0.7); box.translate(x + w * 0.45 * (i % 2 ? 1 : -1), y + 0.4, -w * 0.3); town.add(box, '#3c3a52', z);
  });
  town.mesh(kit, u, 'towers');
  const far = []; for (const [x, y, z, speed, colour] of [[-70, 3, -120, 7, '#ffd9a8'], [80, 11, -150, -8, '#ff6a58']]) for (let i = 0; i < 7; i++) far.push({ x: x + i * 26 + 9 * r(), y: y + r(), z, speed, colour, size: 1.7 }); // cars far off, across the view
  const cars = lights(kit, u, [...far, ...beacons], { loose: true, name: 'cars' });

  // the terrace: dark stone, still wet
  const O = { floor: false }, floor = new THREE.PlaneGeometry(2 * SIDE, BACK - EDGE, 40, 36).rotateX(-Math.PI / 2).translate(0, 0, (BACK + EDGE) / 2); for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getX(i) / 3.6, a.position.getZ(i) / 3.6);
  const deck = kit.sheet(floor, paint(512, 512, (g, w, h, q) => { g.fillStyle = '#6d6a78'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.fillStyle = `rgba(${20 + 40 * q()},${20 + 30 * q()},${40 + 30 * q()},0.22)`; g.fillRect((i * w) / 3, (j * h) / 3, w / 3, h / 3); } for (let i = 0; i < 26; i++) soft(g, q() * w, q() * h, 30 + 70 * q(), i % 2 ? '20,18,30' : '150,146,166', 0.13); grain(g, w, h, q, 9000, 0.2, 0.14, 1.4); g.strokeStyle = '#22202c'; g.lineWidth = 3; for (let i = 0; i <= 3; i++) { g.strokeRect((i * w) / 3, -5, 0, h + 10); g.strokeRect(-5, (i * h) / 3, w + 10, 0); } }, { repeat: [1, 1] }), { name: 'floor' });
  shine(deck.material, { low: '#4a4058', high: '#10142a', lamps: lampsAt, glow: '#ffae62', power: 0.6, wide: 34 }); deck.renderOrder = 5;
  kit.add(kit.box(2 * SIDE + 0.3, 1.2, 0.3), '#4a4860', { at: [0, -0.62, EDGE - 0.1], ...O }).add(kit.box(2 * SIDE, 0.03, 0.03), '#ffc684', { at: [0, -0.12, EDGE - 0.27], glow: 1 });
  // the railing: glass between thin posts, brass on top
  const rail = (x0, z0, x1, z1) => { const long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 1.4); kit.add(pipe([[x0, 1.06, z0], [x1, 1.06, z1]], 0.026, 8, 24), BRASS, O).add(pipe([[x0, 0.09, z0], [x1, 0.09, z1]], 0.018, 6, 24), '#4e4a5c', O); for (let i = 0; i <= n; i++) kit.add(kit.tube(0.013, 0.013, 1.04, 6), '#6b6678', { at: [x0 + ((x1 - x0) * i) / n, 0.53, z0 + ((z1 - z0) * i) / n], ...O }); };
  rail(-SIDE, EDGE, SIDE, EDGE); rail(-SIDE, EDGE, -SIDE, BACK); rail(SIDE, EDGE, SIDE, BACK);
  const glass = [[2 * SIDE, 0, EDGE, 0], [BACK - EDGE, -SIDE, (BACK + EDGE) / 2, Math.PI / 2], [BACK - EDGE, SIDE, (BACK + EDGE) / 2, Math.PI / 2]].map(([w, x, z, turn]) => new THREE.PlaneGeometry(w, 0.94).rotateY(turn).translate(x, 0.57, z)); { const at = [], index = []; glass.forEach((g) => { const o = at.length / 3; at.push(...g.attributes.position.array); index.push(...[...g.index.array].map((i) => i + o)); g.dispose(); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); kit.mesh(g, new THREE.MeshBasicMaterial({ color: '#8fa0d8', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, fog: false }), 'glass').renderOrder = 12; }
  // two globes of milk glass on slim posts, long boxes with grasses, a bench
  for (const [x, y, z] of lampsAt) kit.under(x, z, 0.9, 0.9, 0.45).add(kit.tube(0.02, 0.026, y - 0.14, 10), BRASS, { at: [x, (y - 0.14) / 2, z] }).add(kit.tube(0.12, 0.14, 0.03, 20), '#2c2834', { at: [x, 0.015, z] }).add(kit.ball(0.15, 20), '#ffe6bd', { at: [x, y, z], glow: 1.15 }).halo([x, y, z], 1.7, '#ffae5c', 0.5);
  for (const [x, z, turn, w] of [[-3.1, EDGE + 0.4, 0, 2.3], [3.3, EDGE + 0.4, 0, 2.3], [-SIDE + 0.4, 2.6, Math.PI / 2, 2.6]]) {
    const inside = { at: [x, 0, z], turn: [0, turn, 0] }; kit.under(x, z, w + 0.5, 1, 0.5, turn).add(kit.block(w, 0.42, 0.4, 0.04), '#4c4656', { at: [0, 0.21, 0], inside }).add(kit.box(w - 0.08, 0.02, 0.32), '#1c1716', { at: [0, 0.42, 0], inside });
    for (let i = 0; i < 70 * w; i++) { const gx = (r() - 0.5) * (w - 0.14), gz = (r() - 0.5) * 0.26, a = r() * 6.3, h = 0.25 + 0.5 * r() ** 1.5, d = 0.08 + 0.24 * r(); kit.add(strip([[gx, 0.42, gz], [gx + 0.3 * d * Math.cos(a), 0.42 + 0.62 * h, gz + 0.3 * d * Math.sin(a)], [gx + d * Math.cos(a), 0.42 + h, gz + d * Math.sin(a)]], (t) => 0.02 * (1 - t) + 0.002, [Math.cos(a + 1.5), 0, Math.sin(a + 1.5)]), ['#5d7a4c', '#74905a', '#4a6844', '#8c8f62'][i % 4], { inside, thin: true, ...O }); }
  }
  { const inside = { at: [3.9, 0, -0.9], turn: [0, -0.9, 0] }; kit.under(3.9, -0.9, 2, 1, 0.5, -0.9).add(kit.block(1.6, 0.09, 0.46, 0.03), '#7a5236', { at: [0, 0.45, 0], inside }); for (const x of [-0.62, 0.62]) kit.add(kit.block(0.09, 0.42, 0.4, 0.02), '#3a3644', { at: [x, 0.21, 0], inside }); }
  // behind the viewer the house: a dark wall with a wide warm door
  kit.add(kit.box(2 * SIDE + 0.4, 4.2, 0.3), '#3a3448', { at: [0, 2.1, BACK + 0.15], ...O }).add(kit.box(2.6, 2.6, 0.06), '#ffcf92', { at: [0, 1.3, BACK - 0.02], glow: 0.7 }); for (const x of [-1.32, 0, 1.32]) kit.add(kit.box(0.07, 2.7, 0.1), '#2a2632', { at: [x, 1.35, BACK - 0.04], ...O });
  beacons.forEach((b, i) => cars.set(far.length + i, ...b.at, 1)); kit.done();

  const flyer = createFlyer(), car = new THREE.Group(); car.name = 'car'; car.add(flyer.group); kit.group.add(car); let time = 0, scene = 'call', bright = 1;
  function drive() { // it comes down from the right in a bend and settles
    const k = scene !== 'call' ? -1 : calm() ? (time > AFTER ? 1 : -1) : (time - AFTER) / TAKES; car.visible = k > 0; if (k <= 0) return;
    const e = 1 - (1 - Math.min(1, k)) ** 3, hover = calm() ? 0 : 0.05 * Math.sin(time * 1.1) * smooth(0.8, 1.2, k); car.position.set(COMES[0] + (WAITS[0] - COMES[0]) * e, COMES[1] + (WAITS[1] - COMES[1]) * smooth(0, 1, e) + hover, COMES[2] + (WAITS[2] - COMES[2]) * e ** 1.6); car.rotation.set(0.10 * (1 - e), -0.75 - 0.35 * (1 - e), 0.22 * (1 - e) * e * 3);
  }
  const place = {
    group: kit.group, background: '#10142a', fog: ['#42385c', 60, 200], light: { key: 0.84, keyTint: 0xffd8ac, front: 4.8, frontTint: 0xffd6ac, rim: 3.0, rimTint: 0xb0bcf4, room: 1 },
    spots: { eye: [0, 1.95, 5.2], at: [0, 1.5, -2], me: [-0.55, 0.5, 0.5], them: [0.66, 0.35, -0.5], lion: [0.05, 0, -1.7, 0], run: [[0.05, 0, -1.7], [0.1, 1.1, EDGE], ...ROOFS.map(([x, y, z]) => [x, y + 0.05, z]), [-3, 8, -45], [3, 14, -50]],
      round: [[0.05, 0, -1.7], [1.7, 0, -1.6], [2.9, 0, 0.3], [2.1, 0, 2.1], [0, 0, 2.7], [-2.2, 0, 2.2], [-3.1, 0, 0.4], [-1.8, 0, -1.5], [0.05, 0, -1.7]], // on the ground, round the two
      close: [[0.05, 0, -1.7], [0.85, 0, -2.2], [1.35, 0, -1.5], [0.85, 0, -0.75], [0, 0, -0.7], [-0.85, 0, -0.75], [-1.35, 0, -1.5], [-0.8, 0, -2.2], [0.05, 0, -1.7]] }, // in front of them
    when(name) { scene = name; time = 0; const away = name === 'free'; place.spots.me = away ? [-0.72, 0.5, 2.7] : [-0.55, 0.5, 0.5]; place.spots.them = away ? [0.76, 0.35, -2.75] : [0.66, 0.35, -0.5]; drive(); }, // with the call one sees their faces, at the end what they see
    lit() {},
    update(dt) {
      time += dt; if (!calm()) { u.time.value += dt; drift.value += dt * 0.35; } const t = calm() ? 0 : u.time.value; bright += ((scene === 'free' ? 1.9 : 1) - bright) * (1 - Math.exp(-0.5 * dt)); u.awake.value = bright; // half the city comes to its windows
      far.forEach((c, i) => cars.set(i, ((c.x + c.speed * t + 1100) % 200) - 100, c.y, c.z, 0.9)); drive();
    },
    dispose() { flyer.dispose(); kit.dispose(); },
  };
  place.update(0.001); return place;
}
