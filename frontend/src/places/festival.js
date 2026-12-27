// The festival: a courtyard on the evening of Diwali. Oil lamps in rows, a rangoli of coloured powder under the feet, garlands of marigolds on lit
// arches, paper lanterns rising into the sky, and fireworks far away.
import * as THREE from 'three';
import { FINISH, createKit, dome, fade, grain, paint, pipe, seeded, soft } from './kit.js';

const X = 5.6, BACK = -5, FRONT = 5.4, H = 2.12, STONE = '#d79a6a';

function sky(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#070920'], [0.3, '#10113a'], [0.42, '#231a52'], [0.475, '#4a2560'], [0.5, '#8a3d5a'], [1, '#3a1c30']]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { const y = h * 0.42 * r(); g.fillStyle = `rgba(255,240,225,${(0.2 + 0.7 * r() ** 3) * (1 - y / (h * 0.46))})`; g.beginPath(); g.arc(r() * w, y, 0.5 + 1.1 * r() ** 4, 0, 7); g.fill(); }
  for (let i = 0; i < 14; i++) { const cx = r() * w, cy = h * (0.4 + 0.08 * r()), balls = Array.from({ length: 8 }, () => [r(), r(), r()]); for (const off of [-w, 0, w]) for (const [a, b, c] of balls) { g.save(); g.translate(cx + off + (a - 0.5) * 260, cy + b * 8); g.scale(3.6, 1); soft(g, 0, 0, 9 + 9 * c, '210,120,150', 0.07); g.restore(); } }
}
function paving(g, w, h, r) { // flat stones, 4 metres across
  g.fillStyle = '#6d5a56'; g.fillRect(0, 0, w, h); const n = 6, d = w / n;
  for (let j = 0; j < n; j++) for (let i = -1; i <= n; i++) { const x = (i + (j % 2) / 2) * d, l = 47 + 9 * hashOf((i + n) % n, j); g.fillStyle = `hsl(${18 + 8 * hashOf((i + n) % n, j + 9)},17%,${l + 3}%)`; g.fillRect(x + 3, j * d + 3, d - 6, d - 6); g.strokeStyle = 'rgba(255,225,190,0.16)'; g.lineWidth = 2; g.strokeRect(x + 5, j * d + 5, d - 10, d - 10); }
  grain(g, w, h, r, 15000, 0.13, 0.1, 2.5);
}
const hashOf = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };
/** The pattern of coloured powder: rings of petals, the same all the way round. */
function rangoli(g, w) {
  const c = w / 2, ring = (n, at, draw, shift = 0) => { for (let i = 0; i < n; i++) { g.save(); g.translate(c, c); g.rotate(((i + shift) / n) * 2 * Math.PI); g.translate(0, -at * c); draw(); g.restore(); } };
  const petal = (l, b, colour, edge = '#fff6e6') => () => { g.fillStyle = colour; g.strokeStyle = edge; g.lineWidth = c * 0.008; g.beginPath(); g.moveTo(0, l * c * 0.5); g.quadraticCurveTo(b * c, 0, 0, -l * c * 0.5); g.quadraticCurveTo(-b * c, 0, 0, l * c * 0.5); g.fill(); g.stroke(); };
  const disc = (rad, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(c, c, rad * c, 0, 7); g.fill(); }, dot = (rad, colour) => () => { g.fillStyle = colour; g.beginPath(); g.arc(0, 0, rad * c, 0, 7); g.fill(); };
  ring(16, 0.83, petal(0.3, 0.13, '#e8357c')); ring(16, 0.8, petal(0.17, 0.075, '#ffd23f')); ring(16, 0.94, dot(0.02, '#fff6e6'), 0.5); ring(16, 0.86, dot(0.028, '#28b6a8'), 0.5);
  disc(0.7, '#fff6e6'); disc(0.685, '#7a2a9c'); ring(24, 0.6, petal(0.17, 0.09, '#ff8a2b')); ring(24, 0.655, dot(0.014, '#ffe9a8'), 0.5);
  disc(0.51, '#fff6e6'); disc(0.495, '#17917f'); ring(12, 0.39, petal(0.22, 0.13, '#ffd23f')); ring(12, 0.39, petal(0.12, 0.06, '#e8357c')); ring(12, 0.45, dot(0.016, '#fff6e6'), 0.5);
  disc(0.27, '#fff6e6'); disc(0.255, '#e8357c'); ring(8, 0.155, petal(0.2, 0.1, '#ff8a2b')); disc(0.07, '#ffe45c');
  g.globalCompositeOperation = 'destination-out'; const r = seeded(3); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${0.5 * r()})`; g.fillRect(r() * w, r() * w, 1.5 + 2 * r(), 1.5 + 2 * r()); } // powder, not paint
}
/** A wall of the courtyard, 8 arches wide, lit from inside; the light on the stone is painted too. */
function arches(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#8a4f42'], [0.3, '#b9734f'], [0.75, '#c98556'], [1, '#8c5440']]); g.fillRect(0, 0, w, h); grain(g, w, h, r, 14000, 0.12, 0.1, 3);
  const n = 8, d = w / n, foot = h * 0.985;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * d, half = d * 0.335, top = h * 0.31, spring = h * 0.5;
    const arch = (k) => { const a = half * k, t = spring - (spring - top) * k; g.beginPath(); g.moveTo(x - a, foot); g.lineTo(x - a, spring); g.bezierCurveTo(x - a, spring - (spring - t) * 0.62, x - a * 0.42, t + (spring - t) * 0.22, x, t); g.bezierCurveTo(x + a * 0.42, t + (spring - t) * 0.22, x + a, spring - (spring - t) * 0.62, x + a, spring); g.lineTo(x + a, foot); g.closePath(); };
    arch(1.16); g.fillStyle = '#8f5238'; g.fill(); arch(1.09); g.fillStyle = '#eab57c'; g.fill(); arch(1); const f = g.createRadialGradient(x, h * 0.62, 5, x, h * 0.66, h * 0.52); f.addColorStop(0, '#ffe2a0'); f.addColorStop(0.3, '#ffb352'); f.addColorStop(0.7, '#c4582c'); f.addColorStop(1, '#5c2320'); g.fillStyle = f; g.fill();
    g.save(); arch(1); g.clip(); // a hall behind: a smaller arch, a hanging lamp, a lattice below
    g.strokeStyle = 'rgba(110,40,28,0.55)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x - half * 0.5, foot); g.lineTo(x - half * 0.5, h * 0.62); g.quadraticCurveTo(x - half * 0.45, h * 0.5, x, h * 0.46); g.quadraticCurveTo(x + half * 0.45, h * 0.5, x + half * 0.5, h * 0.62); g.lineTo(x + half * 0.5, foot); g.stroke();
    g.fillStyle = '#6e2a20'; g.fillRect(x - 1, top, 2, h * 0.17); soft(g, x, h * 0.53, 34, '255,240,190', 0.95);
    g.fillStyle = 'rgba(120,48,30,0.92)'; g.fillRect(x - half, h * 0.82, 2 * half, h * 0.18); g.fillStyle = '#ffc56e'; for (let a = 0; a < 7; a++) for (let b = 0; b < 2; b++) { g.beginPath(); g.arc(x - half + (a + 0.5) * (half / 3.5), h * (0.862 + 0.07 * b), half * 0.085, 0, 7); g.fill(); } g.restore();
    for (const s of [-1, 1]) { soft(g, x + s * d * 0.5, h * 0.3, d * 0.42, '255,190,110', 0.28); g.fillStyle = '#8f5238'; g.beginPath(); g.arc(x + s * half * 0.95, h * 0.345, d * 0.055, 0, 7); g.fill(); g.fillStyle = '#eab57c'; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + s * half * 0.95 + d * 0.03 * Math.cos(k * 1.047), h * 0.345 + d * 0.03 * Math.sin(k * 1.047), d * 0.013, 0, 7); g.fill(); } }
  }
  for (const [y, b, c] of [[0.2, 0.05, '#e9b47c'], [0.262, 0.012, '#8f5238'], [0.09, 0.03, '#8f5238']]) { g.fillStyle = c; g.fillRect(0, h * y, w, h * b); }
  for (let i = 0; i < 96; i++) { const x = (i + 0.5) * (w / 96); g.fillStyle = i % 2 ? '#a3405a' : '#2f7d78'; g.beginPath(); g.moveTo(x, h * 0.205); g.lineTo(x + w / 230, h * 0.225); g.lineTo(x, h * 0.245); g.lineTo(x - w / 230, h * 0.225); g.fill(); }
}

export function festival({ calm = () => false } = {}) {
  const lamps = [[-4, BACK + 0.8], [-1.4, BACK + 0.8], [1.4, BACK + 0.8], [4, BACK + 0.8], [-X + 0.7, -2], [X - 0.7, -2], [-X + 0.7, 1.8], [X - 0.7, 1.8], [-2.6, FRONT - 0.7], [2.6, FRONT - 0.7]].map(([x, z]) => ({ at: [x, 1.1, z], colour: '#ffa24a', power: 0.85, reach: 1.15 })); lamps.push({ at: [0, 1.6, 0], colour: '#ffb870', power: 0.55, reach: 2.6 });
  const kit = createKit({ sky: '#9a8ae0', soil: '#8a6480', all: 0.5, lamps, shadow: 0.42, shadowColour: 0x1a0a10 }), r = seeded(77), time = { value: 0 }, mid = (FRONT + BACK) / 2;
  dome(kit, paint(2048, 1024, sky, { seed: 12 }));
  const floor = new THREE.PlaneGeometry(2 * X, FRONT - BACK, 60, 56).rotateX(-Math.PI / 2).translate(0, 0, mid); for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getX(i) / 4, a.position.getZ(i) / 4);
  kit.sheet(floor, paint(1024, 1024, paving, { repeat: [1, 1] }), { name: 'floor' }).renderOrder = 5;
  const powder = kit.sheet(new THREE.PlaneGeometry(4.5, 4.5, 16, 16).rotateX(-Math.PI / 2), paint(1024, 1024, rangoli), { at: [0, 0.006, 0], name: 'rangoli' });
  Object.assign(powder.material, { alphaTest: 0.4, alphaToCoverage: true }); powder.renderOrder = 4; // before the floor, which is then not painted under it

  // the four walls with their arches, seen from inside only; before them pillars, on top an edge with small domes
  const wall = paint(2048, 512, arches), sides = [[2 * X, 0, BACK, 0], [FRONT - BACK, -X, mid, Math.PI / 2], [FRONT - BACK, X, mid, -Math.PI / 2], [2 * X, 0, FRONT, Math.PI]];
  for (const [w, x, z, turn] of sides) {
    kit.sheet(new THREE.PlaneGeometry(w, H).translate(0, H / 2, 0), wall, { at: [x, 0, z], turn: [0, turn, 0], glow: 0.92, name: 'wall' });
    const inside = { at: [x, 0, z], turn: [0, turn, 0] }, n = 8, d = w / n;
    kit.add(new THREE.BoxGeometry(w, 0.1, 0.34, 50, 1, 2), '#e8b083', { at: [0, H + 0.03, 0.12], inside, floor: false }).add(new THREE.BoxGeometry(w, 0.05, 0.2, 50, 1, 1), '#b9734f', { at: [0, H - 0.06, 0.08], inside, floor: false }).add(new THREE.BoxGeometry(w, 0.16, 0.3, 50, 2, 2), '#c98a62', { at: [0, 0.08, 0.13], inside });
    for (let i = 0; i <= n; i++) { const px = -w / 2 + i * d; if (i % 2 === 0) kit.add(kit.turned([[0.12, 0], [0.12, 0.12], [0.075, 0.2], [0.07, 1.35], [0.1, 1.46], [0.075, 1.52], [0.13, 1.68], [0.001, 1.68]], 14), STONE, { at: [px, 0.14, 0.2], inside, size: [0.85, 0.83, 0.85] }); 
      kit.add(kit.turned([[0.001, 0.36], [0.02, 0.3], [0.014, 0.25], [0.09, 0.17], [0.14, 0.08], [0.12, 0], [0.001, 0]], 12), '#f0c096', { at: [px, H + 0.08, 0.1], inside, size: i % 4 === 0 ? 1.7 : 0.8, floor: false }); }
    // marigolds from pillar to pillar, with a tassel at each
    for (let i = 0; i < n; i++) { const a = -w / 2 + i * d; for (let k = 0; k <= 15; k++) { const t = k / 15; kit.add(new THREE.IcosahedronGeometry(0.05, 0), k % 3 ? '#ff9a1f' : '#ffc928', { at: [a + d * t, 1.63 - 0.24 * 4 * t * (1 - t), 0.16], inside, turn: [t * 9, k, 0], thin: true }); } for (let k = 0; k < 6; k++) kit.add(new THREE.IcosahedronGeometry(0.048, 0), k === 5 ? '#e8357c' : k % 2 ? '#ff9a1f' : '#ffd64a', { at: [a, 1.58 - 0.085 * k, 0.17], inside, turn: [k, k, 0], thin: true }); }
  }
  // two towers with domes behind the back wall
  for (const x of [-3.9, 3.9]) { const inside = { at: [x * 1.45, 0.9, BACK - 6], size: 0.85 }; kit.add(kit.tube(0.85, 0.85, 1.3, 8), '#b9734f', { at: [0, H + 0.3, 0], inside, floor: false }).add(kit.tube(1.02, 1.02, 0.09, 8), '#e8b083', { at: [0, H + 0.98, 0], inside, floor: false }).add(kit.turned([[0.001, 1.25], [0.03, 1.1], [0.05, 0.98], [0.3, 0.86], [0.68, 0.55], [0.8, 0.26], [0.74, 0], [0.001, 0]], 28), '#e39a68', { at: [0, H + 1.02, 0], inside, floor: false }); for (let k = 0; k < 8; k++) kit.add(kit.box(0.3, 0.62, 0.05), '#ffbe62', { at: [0.79 * Math.sin((k + 0.5) * Math.PI / 4), H + 0.42, 0.79 * Math.cos((k + 0.5) * Math.PI / 4)], turn: [0, (k + 0.5) * Math.PI / 4, 0], inside, glow: 0.95 }); }

  // the oil lamps: round the rangoli, along the walls, and on small steps left and right
  const diya = (x, y, z, size = 1) => { kit.add(kit.turned([[0.001, 0], [0.035, 0], [0.07, 0.035], [0.062, 0.038], [0.03, 0.02], [0.001, 0.02]], 12), '#c9623a', { at: [x, y, z], size }).add(kit.ball(0.013, 7), '#ffe29a', { at: [x, y + 0.062 * size, z], size: [size, 2.2 * size, size], glow: 2 }).halo([x, y + 0.07 * size, z], 0.27 * size, '#ff9a3c', 0.8); };
  for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * 2 * Math.PI; diya(2.5 * Math.sin(a), 0.004, 2.5 * Math.cos(a)); }
  for (let i = 0; i < 11; i++) { diya(-4.6 + 0.92 * i, 0.16, BACK + 0.22, 0.95); if (i % 2) diya(-4.6 + 0.92 * i, 0.16, FRONT - 0.22, 0.95); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) diya(s * (X - 0.22), 0.16, -3.4 + 1.35 * i, 0.95);
  for (const s of [-1, 1]) { const x = s * 3.55, z = -2.75; kit.under(x, z, 1.8, 1.6, 0.55); for (const [k, h] of [[0, 0.2], [1, 0.4], [2, 0.6]]) kit.add(new THREE.CylinderGeometry(0.62 - 0.2 * k, 0.64 - 0.2 * k, 0.2, 32, 2), k % 2 ? '#e8b083' : '#c98a62', { at: [x, h - 0.1, z] }); for (let k = 0; k < 8; k++) diya(x + 0.52 * Math.cos(k * 0.785), 0.2, z + 0.52 * Math.sin(k * 0.785), 0.8); 
    // a brass pot with flowers on top
    kit.add(kit.turned([[0.001, 0], [0.09, 0], [0.075, 0.03], [0.16, 0.13], [0.15, 0.22], [0.075, 0.29], [0.1, 0.33], [0.001, 0.33]], 26), '#e0a63e', { at: [x, 0.6, z] }); for (let k = 0; k < 16; k++) { const a = k * 2.4, d = 0.03 + 0.011 * k; kit.add(new THREE.IcosahedronGeometry(0.055, 1), ['#ff9a1f', '#ffd64a', '#e8357c', '#fff1e0'][k % 4], { at: [x + d * Math.cos(a), 1.0 - 0.006 * k, z + d * Math.sin(a)], thin: true }); } }
  // strings of small coloured lamps overhead, on poles in the corners
  for (const a of [-1, 1]) for (const z of [BACK + 0.35, FRONT - 0.35]) { kit.under(a * (X - 0.3), z, 0.5, 0.5, 0.4); for (let k = 0; k < 11; k++) kit.add(kit.tube(0.035, 0.035, 0.3, 10), k % 2 ? '#e8357c' : '#ffd64a', { at: [a * (X - 0.3), 0.15 + 0.3 * k, z] }); }
  for (const [a, b] of [[[-X + 0.3, BACK + 0.35], [X - 0.3, FRONT - 0.35]], [[X - 0.3, BACK + 0.35], [-X + 0.3, FRONT - 0.35]], [[-X + 0.3, BACK + 0.35], [X - 0.3, BACK + 0.35]]]) { const n = 26, pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, 3.28 - 0.5 * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t]; }); kit.add(pipe(pts, 0.005, 4, 50), '#2a1420'); pts.slice(1, -1).forEach(([x, y, z], i) => { const c = ['#ffd27a', '#ff6a8c', '#6ad8ff', '#ffb03a', '#a8ff8a'][i % 5]; kit.add(kit.ball(0.026, 6), c, { at: [x, y - 0.03, z], glow: 1.6 }).halo([x, y - 0.03, z], 0.2, c, 0.55); }); }

  // paper lanterns going up, slowly, over and over
  const N = 64, rise = Array.from({ length: N }, () => { const a = Math.PI + 2 * Math.PI * (r() - 0.5) * (0.35 + 0.65 * r()), far = 10 + 20 * r() ** 0.8; return { up: 2.2 + far * 0.36, x: far * Math.sin(a), z: far * Math.cos(a), from: r(), speed: 0.018 + 0.016 * r(), sway: r() * 7, size: 0.8 + 0.5 * r() }; });
  const lantern = kit.turned([[0.13, 0], [0.19, 0.14], [0.2, 0.32], [0.13, 0.42], [0.001, 0.46]], 10); { const at = lantern.attributes.position, col = new Float32Array(at.count * 3), c = new THREE.Color(); for (let i = 0; i < at.count; i++) { c.set('#fff0b0').lerp(new THREE.Color('#ff7a2a'), Math.min(1, at.getY(i) / 0.42)).multiplyScalar(1.15); col.set([c.r, c.g, c.b], 3 * i); } lantern.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const lanterns = new THREE.InstancedMesh(kit.keep(lantern), kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })), N); lanterns.name = 'lanterns'; lanterns.frustumCulled = false; kit.keep(lanterns); kit.group.add(lanterns);
  const halos = new THREE.BufferGeometry(), spots = new Float32Array(N * 3); halos.setAttribute('position', new THREE.BufferAttribute(spots, 3)); const shine = new THREE.Points(kit.keep(halos), kit.keep(new THREE.PointsMaterial({ map: kit.keep(paint(64, 64, (g, w) => soft(g, w / 2, w / 2, w / 2, '255,160,70', 0.8))), size: 1.25, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); shine.name = 'shine'; shine.frustumCulled = false; kit.group.add(shine);
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  const float = (t) => { rise.forEach((l, i) => { const k = (l.from + t * l.speed) % 1, size = l.size * Math.min(1, k * 12, (1 - k) * 8); P.set(l.x + 0.7 * Math.sin(t * 0.13 + l.sway), 1.7 + l.up * k, l.z + 0.7 * Math.cos(t * 0.11 + l.sway)); lanterns.setMatrixAt(i, M.compose(P, Q, S.setScalar(size * 1.55))); spots.set([P.x, P.y + 0.25 * size, P.z], 3 * i); }); lanterns.instanceMatrix.needsUpdate = true; halos.attributes.position.needsUpdate = true; };

  // fireworks: every few seconds a burst far off, drawn as one cloud of points
  const BURSTS = 4, EACH = 90, way = [], id = []; for (let b = 0; b < BURSTS; b++) for (let i = 0; i < EACH; i++) { const u = 2 * r() - 1, a = 2 * Math.PI * r(), f = Math.sqrt(1 - u * u), l = 0.86 + 0.14 * r(); way.push(f * Math.cos(a) * l, u * l, f * Math.sin(a) * l); id.push(b, r()); }
  const fire = new THREE.BufferGeometry(); fire.setAttribute('position', new THREE.Float32BufferAttribute(way, 3)); fire.setAttribute('burst', new THREE.Float32BufferAttribute(id, 2));
  const sparks = new THREE.Points(kit.keep(fire), kit.keep(new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float time; attribute vec2 burst; varying vec3 tone; varying float left;
      float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }
      void main() {
        float span = 5.2, own = time / span + burst.x * 0.27 + 0.13, turn = floor(own), t = fract(own) * span, k = turn * 7.0 + burst.x * 31.0;
        float a = (hash(k) - 0.5) * 1.5 + 3.14159 * step(0.8, hash(k + 1.0)); vec3 from = vec3(30.0 * sin(a), 6.6 + 2.6 * hash(k + 2.0), -30.0 * cos(a));
        float open = 1.0 - exp(-t * 1.9); vec3 p = from + position * (2.9 + 1.5 * hash(k + 3.0)) * open - vec3(0.0, 0.42 * t * t, 0.0);
        left = clamp(1.0 - t / 3.0, 0.0, 1.0) * smoothstep(0.0, 0.08, t); left *= left * (0.7 + 0.3 * sin(t * 28.0 + burst.y * 40.0));
        float c = hash(k + 4.0); tone = c < 0.25 ? vec3(1.0, 0.3, 0.45) : c < 0.5 ? vec3(1.0, 0.72, 0.25) : c < 0.75 ? vec3(0.35, 0.8, 1.0) : vec3(0.55, 1.0, 0.5); tone = mix(vec3(1.0, 0.95, 0.8), tone, smoothstep(0.0, 0.7, t));
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = left > 0.0 ? 0.34 * projectionMatrix[1][1] * 420.0 / -v.z + 1.0 : 0.0;
      }`,
    fragmentShader: `varying vec3 tone; varying float left; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(tone * left * 2.6 * (1.0 - smoothstep(0.05, 0.5, d)), 1.0); ${FINISH} }`,
  }))); sparks.name = 'fireworks'; sparks.frustumCulled = false; kit.group.add(sparks);

  kit.done(); let t = 0; float(0);
  return {
    group: kit.group, background: '#10113a', fog: ['#3a2050', 22, 60], light: { key: 0.9, keyTint: 0xffdcae, front: 2.6, frontTint: 0xffd2a6, rim: 2.2, rimTint: 0xff9a4c, room: 1 }, dispose: kit.dispose,
    update(dt) { if (calm()) return; t += dt; time.value = t; float(t); kit.glow.material.opacity = 0.93 + 0.05 * Math.sin(t * 8.3) * Math.sin(t * 5.1) + 0.03 * Math.sin(t * 15); }, // the flames flicker
  };
}
