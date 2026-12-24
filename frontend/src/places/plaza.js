// The square of the avatar world (docs/WORLD.md): a garden at dusk with a fountain in the middle, lamps, benches, hedges and trees. People walk about in
// it, so unlike the other places the middle is not free: the fountain stands there (FOUNTAIN is how far one has to stay away).
import * as THREE from 'three';
import { FINISH, createKit, dome, fade, grain, paint, pipe, seeded, soft } from './kit.js';
import { couch } from './things.js';
import { benchAt } from '../world/seats.js';

const COUCHES = [['#d98a7a', '#f2d6a2'], ['#5f8f94', '#f0c48a'], ['#a987c9', '#ffd9e4'], ['#d9b06a', '#7fa7a0']]; // cloth, pillow
export const FOUNTAIN = 1.9, EDGE = 9;
const LAMPS = Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * Math.PI; return [7.4 * Math.sin(a), 7.4 * Math.cos(a)]; });

function sky(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#0d1440'], [0.25, '#2b2f78'], [0.38, '#6d4c9c'], [0.46, '#d9739a'], [0.5, '#ffb58a'], [1, '#54486a']]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) { const y = h * 0.36 * r(); g.fillStyle = `rgba(255,255,255,${(0.2 + 0.7 * r() ** 3) * (1 - y / (h * 0.37))})`; g.beginPath(); g.arc(r() * w, y, 0.5 + 1.1 * r() ** 4, 0, 7); g.fill(); }
  for (let i = 0; i < 16; i++) { const cx = r() * w, cy = h * (0.36 + 0.1 * r()), parts = Array.from({ length: 9 }, () => [r(), r(), r()]); for (const off of [-w, 0, w]) for (const [a, b, c] of parts) { g.save(); g.translate(cx + off + (a - 0.5) * 240, cy + b * 10); g.scale(3.8, 1); soft(g, 0, 0, 9 + 11 * c, '255,170,170', 0.16); g.restore(); } }
  for (const [y, c, n] of [[0.485, '#5b4a80', 60], [0.495, '#3a3560', 90]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; g.lineTo((i / n) * w, h * (y - 0.018 - 0.011 * Math.sin(a * 5 + n) - 0.008 * Math.sin(a * 13))); } g.lineTo(w, h); g.fill(); }
}
/** The floor: rings of stone round the fountain, then grass. 24 metres across. */
function ground(g, w, h, r) {
  const c = w / 2, m = w / 24;
  g.fillStyle = '#4f7a4a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(130,175,95,0.3)' : 'rgba(35,70,45,0.3)'; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * (r() - 0.5), y - 7 * r()); g.stroke(); }
  g.fillStyle = '#7c7184'; g.beginPath(); g.arc(c, c, 9.6 * m, 0, 7); g.fill();
  for (let k = 0; k < 14; k++) { const r0 = 1.7 + k * 0.56, r1 = r0 + 0.52, n = Math.round((2 * Math.PI * r0) / 0.85); for (let i = 0; i < n; i++) { const a0 = ((i + (k % 2) / 2) / n) * 2 * Math.PI, gap = 0.02 / r0, a1 = a0 + (2 * Math.PI) / n; const band = k === 5 || k === 12; g.fillStyle = band ? `hsl(${340 + 8 * r()},24%,${50 + 7 * r()}%)` : `hsl(${28 + 14 * r()},13%,${66 + 9 * r()}%)`; g.beginPath(); g.arc(c, c, r1 * m, a0 + gap, a1 - gap); g.arc(c, c, r0 * m, a1 - gap, a0 + gap, true); g.fill(); } }
  grain(g, w, h, r, 26000, 0.1, 0.08, 2);
}

export function plaza({ calm = () => false } = {}) {
  const lamps = LAMPS.map(([x, z]) => ({ at: [x, 2.7, z], colour: '#ffc27a', power: 1.5, reach: 1.9 })); lamps.push({ at: [0, 0.9, 0], colour: '#8fd8ff', power: 0.9, reach: 1.5 });
  const kit = createKit({ sky: '#a9a6ea', soil: '#8a7090', all: 0.72, sun: { from: [-0.6, 0.35, -0.7], colour: '#ffb08a', power: 0.55 }, lamps, shadow: 0.34, shadowColour: 0x1a1030 }), r = seeded(41), time = { value: 0 };
  dome(kit, paint(2048, 1024, sky, { seed: 5 }));
  const floor = new THREE.RingGeometry(0, 12, 96, 40).rotateX(-Math.PI / 2); for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, 0.5 + a.position.getX(i) / 24, 0.5 - a.position.getZ(i) / 24);
  kit.sheet(floor, paint(2048, 2048, ground, { seed: 9 }), { name: 'floor' }).renderOrder = 5;
  kit.add(new THREE.RingGeometry(12, 47, 48, 6).rotateX(-Math.PI / 2), '#4d7549', { at: [0, -0.01, 0], floor: false });

  // the fountain: two basins, water that falls from one to the other
  kit.under(0, 0, 4.4, 4.4, 0.45).add(kit.turned([[1.25, 0], [1.55, 0], [1.62, 0.1], [1.5, 0.16], [1.5, 0.42], [1.6, 0.48], [1.6, 0.56], [1.36, 0.56], [1.34, 0.2], [0.001, 0.2]], 64), '#d9cfdc')
    .add(kit.turned([[0.001, 0.1], [0.3, 0.1], [0.24, 0.3], [0.13, 0.5], [0.13, 0.9], [0.2, 1.02], [0.62, 1.16], [0.66, 1.24], [0.58, 1.24], [0.2, 1.13], [0.1, 1.15], [0.08, 1.45], [0.13, 1.52], [0.001, 1.62]], 40), '#e6dde8');
  const water = kit.keep(new THREE.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec3 at; void main() { float d = length(at.xz), a = atan(at.z, at.x), w = sin(d * 26.0 - time * 5.0) * 0.5 + 0.5, v = sin(a * 9.0 + sin(d * 11.0 + time) * 2.0) * 0.5 + 0.5; vec3 c = mix(vec3(0.16, 0.42, 0.62), vec3(0.75, 0.93, 1.0), 0.18 + 0.4 * pow(w * v, 2.0)); gl_FragColor = vec4(c, 0.86); ${FINISH} }` }));
  const flat = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(1.36, 48).rotateX(-Math.PI / 2)), water), top = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(0.59, 32).rotateX(-Math.PI / 2)), water); flat.position.y = 0.46; top.position.y = 1.215; flat.name = top.name = 'water'; kit.group.add(flat, top);
  const curtain = new THREE.Mesh(kit.keep(kit.turned([[0.64, 1.23], [0.74, 1.16], [0.83, 0.95], [0.89, 0.7], [0.93, 0.46]], 72)), kit.keep(new THREE.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec3 at; void main() { float a = atan(at.z, at.x) * 11.46, col = floor(a), h = fract(sin(col * 91.7) * 437.5), on = smoothstep(0.5, 0.15, abs(fract(a) - 0.5)); float run = 0.55 + 0.45 * sin(at.y * 17.0 + time * 9.0 + h * 30.0); gl_FragColor = vec4(vec3(0.78, 0.93, 1.0), on * step(0.25, h) * run * 0.55); ${FINISH} }` }))); curtain.name = 'curtain'; curtain.renderOrder = 2; kit.group.add(curtain);
  kit.halo([0, 0.7, 0], 3.4, '#6ec4ff', 0.25);

  for (const [x, z] of LAMPS) { kit.under(x, z, 0.9, 0.9, 0.45).add(kit.turned([[0.13, 0], [0.13, 0.08], [0.07, 0.16], [0.04, 0.3], [0.035, 2.4], [0.06, 2.45], [0.1, 2.52]], 14), '#2f2d44', { at: [x, 0, z] }).add(kit.ball(0.16, 16), '#ffe2ae', { at: [x, 2.68, z], glow: 1.25 }).add(kit.cone(0.13, 0.12, 14), '#2f2d44', { at: [x, 2.88, z] }).halo([x, 2.68, z], 1.7, '#ffb86a', 0.6); }
  for (let i = 0; i < 8; i++) { const b = benchAt(i), inside = { at: [b.x, 0, b.z], turn: [0, b.turn, 0] }; // benches and couches in turn: world/seats.js says where one sits
    if (b.couch) { couch(kit, inside, ...COUCHES[i / 2]); continue; }
    kit.under(inside.at[0], inside.at[2], 1.5, 1.5, 0.35); for (let k = 0; k < 4; k++) kit.add(kit.box(1.5, 0.035, 0.09), '#b98258', { at: [0, 0.45, -0.16 + 0.11 * k], inside }); for (let k = 0; k < 3; k++) kit.add(kit.box(1.5, 0.09, 0.03), '#b98258', { at: [0, 0.6 + 0.13 * k, -0.24 - 0.02 * k], turn: [-0.15, 0, 0], inside }); for (const s of [-0.65, 0.65]) kit.add(kit.box(0.05, 0.45, 0.4), '#2f2d44', { at: [s, 0.22, 0], inside }).add(kit.box(0.05, 0.5, 0.04), '#2f2d44', { at: [s, 0.68, -0.26], turn: [-0.15, 0, 0], inside }); }
  // a low hedge with flowers all round, trees behind it
  for (let i = 0; i < 64; i++) { if (i % 16 === 8) continue; const a = (i / 64) * 2 * Math.PI, x = 10.2 * Math.sin(a), z = 10.2 * Math.cos(a); kit.add(new THREE.IcosahedronGeometry(0.62, 2), '#3f7a4c', { at: [x, 0.32, z], turn: [i, i * 2, 0], size: [1.05, 0.85, 0.8], thin: true, tint: (c, p) => c.offsetHSL(0.03 * Math.sin(p.x * 9 + p.z * 7), 0, 0.05 * Math.sin(p.x * 23 + p.y * 31 + p.z * 17)) });
    for (let k = 0; k < 5; k++) { const b = a + 0.09 * (r() - 0.5), d = 9.78 + 0.2 * r(); kit.add(new THREE.IcosahedronGeometry(0.05, 0), ['#ff9ac4', '#ffe08a', '#ffffff', '#c79bff'][Math.floor(r() * 4)], { at: [d * Math.sin(b), 0.35 + 0.45 * r(), d * Math.cos(b)], thin: true, glow: 0.85 }); } }
  for (let i = 0; i < 22; i++) { const a = (i / 22) * 2 * Math.PI + 0.1 * r(), d = 15 + 6 * r(), x = d * Math.sin(a), z = d * Math.cos(a), t = 1 + 0.5 * r(), pink = i % 3 === 0; kit.add(kit.tube(0.12 * t, 0.2 * t, 2.4 * t, 8), '#5b4038', { at: [x, 1.2 * t, z] });
    for (let k = 0; k < 6; k++) { const b = k * 2.4, e = k ? 0.95 * t : 0; kit.add(new THREE.IcosahedronGeometry((k ? 1.05 : 1.4) * t, 2), pink ? '#e58fb4' : i % 3 === 1 ? '#4b8a5a' : '#5f9a55', { at: [x + e * Math.sin(b), (2.9 + 0.5 * Math.sin(k * 1.7)) * t, z + e * Math.cos(b)], thin: true, floor: false, tint: (c, p) => c.offsetHSL(0, 0, 0.05 * Math.sin(p.x * 11 + p.y * 13 + p.z * 9)) }); } }
  // small lights from lamp to lamp
  LAMPS.forEach(([x, z], i) => { const [x1, z1] = LAMPS[(i + 1) % 8], pts = Array.from({ length: 13 }, (_, k) => { const t = k / 12; return [x + (x1 - x) * t, 2.86 - 0.5 * 4 * t * (1 - t), z + (z1 - z) * t]; }); kit.add(pipe(pts, 0.006, 4, 24), '#2f2d44'); for (const p of pts.slice(1, -1)) kit.add(kit.ball(0.028, 6), '#ffe0a0', { at: [p[0], p[1] - 0.03, p[2]], glow: 1.5 }).halo([p[0], p[1] - 0.03, p[2]], 0.26, '#ffc070', 0.5); });
  kit.done(); let t = 0; const shade = kit.group.children.find((o) => o.name === 'shadow');
  return {
    group: kit.group, background: '#2b2f78', fog: ['#7a6aa0', 24, 62], light: { key: 1, keyTint: 0xffe2c8, rim: 1.8, rimTint: 0xff9ab0, room: 1.05 }, dispose: kit.dispose,
    update(dt) { shade.position.x = -kit.group.position.x; shade.position.z = -kit.group.position.z; if (calm()) return; t += dt; time.value = t; }, // the shadow stays under the one who walks
  };
}
