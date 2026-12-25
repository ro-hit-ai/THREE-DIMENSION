// The square of the avatar world (docs/WORLD.md): a city square in the evening, stone underfoot, a fountain in the middle, lamps, benches, trees and lit
// windows all round. People walk about in it, so unlike the other places the middle is not free: the fountain stands there (FOUNTAIN is how far one has to stay away).
import * as THREE from 'three';
import { FINISH, createKit, dome, fade, grain, paint, pipe, seeded, smooth, soft } from './kit.js';
import { couch } from './things.js';
import { benchAt } from '../world/seats.js';

const COUCHES = [['#34483f', '#b79a6c'], ['#5a5048', '#8f4a35'], ['#2f3c4c', '#b9ab94'], ['#6e5a48', '#33493f']]; // cloth, pillow
const STONE = '#b3aa9c', METAL = '#1f2223', TEAK = '#8a6544';
export const FOUNTAIN = 1.9, EDGE = 9;
const LAMPS = Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * Math.PI; return [7.4 * Math.sin(a), 7.4 * Math.cos(a)]; });

/** A lamp between the camera and the one who walks (who is always at the world's middle) is not drawn: it would stand large before everything. It fades within a step. */
function stepAside(material) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r);
    s.vertexShader = s.vertexShader.replace('void main() {', `varying float vAside; void main() {
      float lampAt = (floor(atan(position.x, position.z) / 0.7853982) + 0.5) * 0.7853982; vec2 lamp = 7.4 * vec2(sin(lampAt), cos(lampAt)), eye = cameraPosition.xz, way = -normalize(eye + 1e-5);
      vAside = distance(position.xz, lamp) < 0.3 ? smoothstep(-0.45, -0.35, dot((modelMatrix * vec4(lamp.x, 0.0, lamp.y, 1.0)).xz, way)) : 1.0;`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vAside; void main() { if (vAside < 0.99 && vAside <= fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453)) discard;');
  };
}

function sky(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#070d16'], [0.22, '#0f1d2c'], [0.36, '#24384a'], [0.44, '#5d6468'], [0.485, '#a58462'], [0.51, '#c39a68'], [1, '#1d2529']]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) { const y = h * 0.3 * r(); g.fillStyle = `rgba(235,240,255,${(0.12 + 0.5 * r() ** 3) * (1 - y / (h * 0.31))})`; g.beginPath(); g.arc(r() * w, y, 0.4 + 0.7 * r() ** 4, 0, 7); g.fill(); }
  for (let i = 0; i < 26; i++) { const cx = r() * w, cy = h * (0.33 + 0.13 * r()), low = cy > h * 0.41, parts = Array.from({ length: 10 }, () => [r(), r(), r()]); for (const off of [-w, 0, w]) for (const [a, b, c] of parts) { g.save(); g.translate(cx + off + (a - 0.5) * 330, cy + b * 7); g.scale(7, 1); soft(g, 0, 0, 5 + 8 * c, low ? '214,164,116' : '92,108,122', 0.11); g.restore(); } }
}
/** The floor: rings of cut stone round the fountain with two dark bands. 24 metres across. */
function ground(g, w, h, r) {
  const c = w / 2, m = w / 24;
  g.fillStyle = '#23302a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(92,116,82,0.28)' : 'rgba(10,20,16,0.35)'; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * (r() - 0.5), y - 7 * r()); g.stroke(); }
  g.fillStyle = '#4c4a47'; g.beginPath(); g.arc(c, c, 9.6 * m, 0, 7); g.fill();
  for (let k = 0; k < 14; k++) {
    const r0 = 1.7 + k * 0.56, band = k === 5 || k === 13, r1 = r0 + 0.548, n = Math.round((2 * Math.PI * r0) / (band ? 0.4 : 0.92));
    for (let i = 0; i < n; i++) {
      const a0 = ((i + (k % 2) / 2) / n) * 2 * Math.PI, gap = 0.006 / r0, a1 = a0 + (2 * Math.PI) / n, stain = r();
      g.fillStyle = band ? `hsl(${200 + 20 * r()},5%,${27 + 6 * r()}%)` : `hsl(${30 + 10 * r()},${7 + 4 * r()}%,${54 + 9 * r() - (stain > 0.9 ? 7 : 0)}%)`;
      g.beginPath(); g.arc(c, c, r1 * m, a0 + gap, a1 - gap); g.arc(c, c, r0 * m, a1 - gap, a0 + gap, true); g.fill();
    }
  }
  for (let i = 0; i < 130; i++) { const a = r() * 6.3, d = 9.4 * m * Math.sqrt(r()); soft(g, c + d * Math.sin(a), c + d * Math.cos(a), 30 + 90 * r(), i % 3 ? '30,28,26' : '240,228,205', 0.1); } // years of weather
  grain(g, w, h, r, 60000, 0.12, 0.09, 1.4);
}
/** Four floors of windows, eight side by side, over a row of lit shop fronts (the lowest fifth). Painted as it looks at night. */
function front(g, w, h, r) {
  const bay = w / 8, floor = h / 5; g.fillStyle = '#6d675e'; g.fillRect(0, 0, w, h); grain(g, w, h, r, 30000, 0.12, 0.06, 2);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 8; x++) {
      const x0 = x * bay + bay * 0.27, y0 = y * floor + floor * 0.2, ww = bay * 0.46, hh = floor * 0.62, on = r() < 0.42;
      g.fillStyle = '#8a8377'; g.fillRect(x0 - 7, y0 - 9, ww + 14, hh + 18); g.fillStyle = '#4c4842'; g.fillRect(x0 - 10, y0 + hh + 7, ww + 20, 5);
      g.fillStyle = on ? fade(g, 0, y0, 0, y0 + hh, [[0, ['#f0c98a', '#e2b06c', '#f3d9ac'][Math.floor(r() * 3)]], [1, '#a86f3c']]) : fade(g, 0, y0, 0, y0 + hh, [[0, '#2f3c47'], [1, '#12181e']]); g.fillRect(x0, y0, ww, hh);
      if (on) { g.fillStyle = 'rgba(70,40,20,0.45)'; const cut = ww * (0.1 + 0.18 * r()); g.fillRect(x0, y0, cut, hh); g.fillRect(x0 + ww - cut, y0, cut, hh); if (r() < 0.4) soft(g, x0 + ww * 0.5, y0 + hh * 0.35, 13, '255,240,205', 0.9); }
      g.fillStyle = '#25282a'; g.fillRect(x0 + ww / 2 - 1.5, y0, 3, hh); g.fillRect(x0, y0 + hh * 0.32, ww, 3);
    }
    g.fillStyle = 'rgba(30,28,25,0.5)'; g.fillRect(0, (y + 1) * floor - 4, w, 4); g.fillStyle = 'rgba(190,180,160,0.25)'; g.fillRect(0, (y + 1) * floor - 8, w, 4);
  }
  const y0 = 4 * floor; g.fillStyle = '#26282a'; g.fillRect(0, y0, w, floor);
  for (let x = 0; x < 4; x++) { // a shop or a café over two windows: awning, glass, someone's lamps inside
    const x0 = x * 2 * bay + 10, ww = 2 * bay - 20, cloth = ['#2f4a40', '#5b2f2a', '#2c3a4a', '#4a4036'][x];
    g.fillStyle = fade(g, 0, y0 + 44, 0, h, [[0, '#f2cc90'], [0.55, '#d79a58'], [1, '#6e452a']]); g.fillRect(x0, y0 + 44, ww, floor - 56);
    g.fillStyle = 'rgba(74,46,26,0.5)'; for (let i = 0; i < 3; i++) g.fillRect(x0, y0 + 96 + 20 * i, ww * 0.34, 3); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${70 + 90 * r()},${44 + 50 * r()},${26 + 30 * r()},0.6)`; const s = 5 + 7 * r(); g.fillRect(x0 + (ww * 0.34 - s) * r(), y0 + 96 + 20 * (i % 3) - s, s * 0.8, s); }
    for (let i = 0; i < 4; i++) { const px = x0 + ww * (0.44 + 0.5 * ((i + 0.5 * r()) / 4)), s = 15 + 3 * r(); g.fillStyle = 'rgba(48,30,20,0.62)'; g.beginPath(); g.ellipse(px, h - 60 - 8 * (i % 3), s * 0.4, s * 0.52, 0, 0, 7); g.fill(); g.beginPath(); g.roundRect(px - s * 0.95, h - 47 - 8 * (i % 3), s * 1.9, 60, [s * 0.7, s * 0.7, 0, 0]); g.fill(); if (i % 2) { g.fillRect(px + s, h - 40, s * 1.7, 3); g.fillRect(px + s * 1.8, h - 40, 3, 26); } } for (let i = 0; i < 5; i++) soft(g, x0 + ww * ((i + 0.5) / 5), y0 + 84, 18, '255,244,214', 0.95);
    g.fillStyle = '#1b1d1e'; for (const p of [0, 0.32, 0.66, 1]) g.fillRect(x0 + (ww - 5) * p, y0 + 44, 5, floor - 44);
    g.fillStyle = cloth; g.beginPath(); g.moveTo(x0 + 6, y0 + 16); g.lineTo(x0 + ww - 6, y0 + 16); g.lineTo(x0 + ww + 4, y0 + 58); g.lineTo(x0 - 4, y0 + 58); g.fill(); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x0 - 4, y0 + 52, ww + 8, 6);
  }
}
/** A spray of leaves on nothing: trees and hedges are made of many. */
function leaves(g, w, h, r) {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.3, d = w * 0.41 * Math.sqrt(r()), l = w * (0.045 + 0.04 * r()), v = 120 + 110 * (i / 150) + 25 * r(); g.save(); g.translate(w / 2 + d * Math.sin(a), h / 2 + d * Math.cos(a)); g.rotate(r() * 6.3);
    g.fillStyle = `rgb(${v * 0.95},${v},${v * 0.86})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.75, l, 0); g.quadraticCurveTo(0, l * 0.75, -l, 0); g.fill(); g.strokeStyle = 'rgba(40,55,35,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
  }
}

/** Shapes with a picture, in one mesh: four corners at a time, each { at, uv, normal, colour }. */
function quads() {
  const at = [], uv = [], normal = [], colour = [], index = [];
  return {
    add(corners, uvs, n, c) { const k = at.length / 3; corners.forEach((p, i) => { at.push(...p); uv.push(...uvs[i]); normal.push(...(Array.isArray(n[0]) ? n[i] : n)); const v = Array.isArray(c) ? c[i] : c; colour.push(v.r, v.g, v.b); }); index.push(k, k + 1, k + 2, k, k + 2, k + 3); },
    build() { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', at, 3], ['uv', uv, 2], ['normal', normal, 3], ['color', colour, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(index); return g; },
  };
}
/** The houses round the square: a near row with shops, taller ones behind it. */
function houses(kit, r) {
  const q = quads(), WALL = ['#ffffff', '#e2d6c6', '#c9cfd2', '#d9b9a2', '#b9b4ab'], one = new THREE.Color(1, 1, 1);
  const house = (a, d, w, floors, deep, near) => {
    const s = Math.sin(a), c = Math.cos(a), put = (x, y, z) => [s * (d + z) + c * x, y, c * (d + z) - s * x], F = 3.3, base = near ? 3.9 : 0, H = base + floors * F, u0 = Math.floor(r() * 8) / 8, tint = new THREE.Color(WALL[Math.floor(r() * WALL.length)]).multiplyScalar(near ? 0.86 : 0.5);
    const wall = (x0, z0, x1, z1, n, k) => {
      const len = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.95)) / 8, up = tint.clone().multiplyScalar(k), lit = one.clone().multiplyScalar(near ? 1.05 * k : 0.5);
      if (near) q.add([put(x0, 0, z0), put(x1, 0, z1), put(x1, base, z1), put(x0, base, z0)], [[u0, 0.002], [u0 + len, 0.002], [u0 + len, 0.198], [u0, 0.198]], n, lit);
      for (let f = 0; f < floors; f += 4) { const m = Math.min(4, floors - f), y0 = base + f * F, y1 = y0 + m * F, shift = u0 + (f / 4) * 0.375, dim = up.clone().multiplyScalar(0.82); q.add([put(x0, y0, z0), put(x1, y0, z1), put(x1, y1, z1), put(x0, y1, z0)], [[shift, 0.2], [shift + len, 0.2], [shift + len, 0.2 + 0.2 * m], [shift, 0.2 + 0.2 * m]], n, [up, up, dim, dim]); }
    };
    wall(w / 2, 0, -w / 2, 0, [-s, 0, -c], 1); wall(-w / 2, 0, -w / 2, deep, [-c, 0, s], 0.6); wall(w / 2, deep, w / 2, 0, [c, 0, -s], 0.6);
    const inside = { at: [s * d, 0, c * d], turn: [0, a, 0] }, edge = near ? '#8d8578' : '#4b4e50';
    kit.add(kit.box(w + 0.5, 0.35, deep + 0.5), edge, { at: [0, H + 0.15, deep / 2], inside, floor: false }); if (!near) return;
    kit.add(kit.box(w + 0.24, 0.22, 0.3), edge, { at: [0, base, 0], inside, floor: false }).add(kit.box(w - 0.7, 1.9, deep - 0.7), '#2b3036', { at: [0, H + 1.2, deep / 2], inside, floor: false });
    for (let k = 0; k < 2; k++) kit.add(kit.box(0.7, 1.5, 0.5), '#5a4a40', { at: [(k - 0.5) * w * 0.6, H + 2.5, deep * 0.6], inside, floor: false });
  };
  const N = 17; for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * 2 * Math.PI; if (i % 5 === 3) continue; house(a, 23.5 + 0.8 * r(), 8.1 + 0.7 * r(), 1 + Math.floor(r() * 3), 5, true); } // left out: the streets
  for (let i = 0; i < 24; i++) house(((i + 0.3 + 0.4 * r()) / 24) * 2 * Math.PI, 34 + 5 * r(), 9 + 3 * r(), 3 + Math.floor(r() * 7), 5, false);
  const map = paint(1024, 1024, front, { seed: 23, repeat: [1, 1] }); map.anisotropy = 8;
  kit.mesh(q.build(), new THREE.MeshBasicMaterial({ map, vertexColors: true }), 'houses');
}
/** Trees and hedges: leaves on cards, lit as if they were one round crown. */
function green(kit, r, lamps) {
  const q = quads(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color(), p = new THREE.Vector3(), warm = new THREE.Color('#ffc98a');
  const card = (x, y, z, size, out, colour, deep) => {
    n.set(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(out, 0.7).normalize(); a.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); b.crossVectors(n, a);
    p.set(x, y, z); c.set(colour).multiplyScalar(deep * (0.42 + 0.3 * Math.max(0, out.y) + 0.12 * r())); let near = 0; for (const [lx, lz] of lamps) near += 1 / (1 + ((x - lx) ** 2 + (y - 2.7) ** 2 + (z - lz) ** 2) / 3.2); const base = new THREE.Color(colour); c.r += base.r * warm.r * near * 1.25; c.g += base.g * warm.g * near * 1.25; c.b += base.b * warm.b * near * 1.25;
    const h = size / 2; q.add([[-h, -h], [h, -h], [h, h], [-h, h]].map(([u, v]) => [x + a.x * u + b.x * v, y + a.y * u + b.y * v, z + a.z * u + b.z * v]), [[0, 0], [1, 0], [1, 1], [0, 1]], [out.x, out.y, out.z], c.clone());
  };
  const out = new THREE.Vector3();
  for (let i = 0; i < 18; i++) { // the trees, between the square and the houses
    const at = ((i + 0.5) / 18) * 2 * Math.PI + 0.08 * (r() - 0.5), d = 13.2 + 3.4 * r(), x = d * Math.sin(at), z = d * Math.cos(at), t = 0.95 + 0.4 * r(), tall = 3.9 * t, colour = ['#66745a', '#5b6b55', '#747a58'][i % 3], lean = 0.25 * (r() - 0.5);
    kit.add(pipe([[x, 0, z], [x + lean * 0.4, tall * 0.4, z], [x + lean, tall * 0.8, z + lean * 0.5]], 0.12 * t, 7, 6), '#4a3d33').under(x, z, 2.4, 2.4, 0.5);
    for (let k = 0; k < 5; k++) { const e = k * 1.26 + r(), l = (0.8 + 0.5 * r()) * t; kit.add(pipe([[x + lean * 0.7, tall * 0.56, z], [x + lean + 0.55 * l * Math.sin(e), tall * 0.76, z + 0.55 * l * Math.cos(e)], [x + lean + l * Math.sin(e), tall * (0.92 + 0.12 * r()), z + l * Math.cos(e)]], 0.045 * t, 5, 5), '#43372e', { floor: false }); }
    const lumps = Array.from({ length: 7 }, (_, k) => { const e = k * 2.4, w = k ? 0.95 * t : 0; return [x + lean + w * Math.sin(e), tall + (k ? 0.45 * Math.sin(k * 1.9) : 0.55) * t, z + lean * 0.5 + w * Math.cos(e), (k ? 0.92 : 1.2) * t]; });
    for (const [lx, ly, lz, s] of lumps) for (let k = 0; k < 24; k++) { out.set(r() - 0.5, r() - 0.42, r() - 0.5).normalize(); const f = 0.55 + 0.45 * r(); card(lx + out.x * s * f, ly + out.y * s * f * 0.85, lz + out.z * s * f, (0.75 + 0.35 * r()) * t, out, colour, 0.55 + 0.45 * f); }
  }
  // a clipped hedge in a stone trough all round, four gaps to walk out by
  for (let i = 0; i < 48; i++) {
    if (i % 12 === 6) continue; const at = (i / 48) * 2 * Math.PI, inside = { at: [10.15 * Math.sin(at), 0, 10.15 * Math.cos(at)], turn: [0, at, 0] }, s = Math.sin(at), co = Math.cos(at);
    kit.add(kit.box(1.36, 0.42, 0.7), STONE, { at: [0, 0.21, 0], inside }).add(kit.box(1.36, 0.06, 0.8), '#c4bbab', { at: [0, 0.45, 0], inside }).add(kit.box(1.36, 0.5, 0.42), '#26362a', { at: [0, 0.7, 0], inside });
    for (let k = 0; k < 34; k++) { const u = 1.4 * (r() - 0.5), top = r() < 0.42, v = top ? 0.5 * (r() - 0.5) : -0.26 - 0.03 * r(), y = top ? 1.0 : 0.5 + 0.5 * r(), dd = 10.15 + v; out.set(top ? 0 : -s, top ? 1 : 0.2, top ? 0 : -co).normalize(); card(dd * s + co * u, y, dd * co - s * u, 0.3 + 0.12 * r(), out, i % 2 ? '#566650' : '#5e6d55', 0.9); }
    if (i % 4 === 1) for (let k = 0; k < 9; k++) { const u = 1.1 * (r() - 0.5), dd = 10.15 + 0.4 * (r() - 0.5); kit.add(new THREE.IcosahedronGeometry(0.035 + 0.02 * r(), 1), '#efe9dc', { at: [dd * s + co * u, 1.08 + 0.08 * r(), dd * co - s * u], thin: true }); } // white flowers
  }
  const map = paint(256, 256, leaves, { seed: 31 });
  kit.mesh(q.build(), new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), 'leaves');
}

export function plaza({ calm = () => false } = {}) {
  const lamps = LAMPS.map(([x, z]) => ({ at: [x, 2.7, z], colour: '#ffbf7a', power: 1.55, reach: 2.1 })); lamps.push({ at: [0, 0.75, 0], colour: '#ffd6a0', power: 0.8, reach: 1.3 });
  const kit = createKit({ sky: '#8295a8', soil: '#6b5f52', all: 0.6, sun: { from: [-0.6, 0.45, -0.7], colour: '#ffc48c', power: 0.28 }, lamps, shadow: 0.42, shadowColour: 0x0a0c0e }), r = seeded(41), time = { value: 0 };
  dome(kit, paint(2048, 1024, sky, { seed: 5 }));
  const floor = new THREE.RingGeometry(0, 12, 96, 40).rotateX(-Math.PI / 2); for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, 0.5 + a.position.getX(i) / 24, 0.5 - a.position.getZ(i) / 24);
  kit.sheet(floor, paint(2048, 2048, ground, { seed: 9 }), { name: 'floor' }).renderOrder = 5;
  kit.add(new THREE.RingGeometry(12, 47, 48, 10).rotateX(-Math.PI / 2), '#ffffff', { at: [0, -0.01, 0], floor: false, tint: (c, p) => { const d = Math.hypot(p.x, p.z), k = smooth(17.5, 20.5, d); c.setRGB(0.028 + 0.075 * k, 0.045 + 0.055 * k, 0.034 + 0.05 * k).multiplyScalar(1 + 1.6 * k * smooth(20, 23, d) * (1 - smooth(24, 28, d))); } });

  // the fountain: two basins of stone, water that falls from one to the other
  kit.under(0, 0, 4.4, 4.4, 0.5).add(kit.turned([[1.66, 0], [1.66, 0.09], [1.52, 0.1], [1.48, 0.16], [1.48, 0.4], [1.52, 0.44], [1.62, 0.46], [1.62, 0.55], [1.38, 0.56], [1.34, 0.5], [1.34, 0.2], [0.001, 0.2]], 72), STONE)
    .add(kit.turned([[0.001, 0.1], [0.3, 0.1], [0.3, 0.5], [0.2, 0.56], [0.13, 0.7], [0.12, 0.94], [0.2, 1.04], [0.62, 1.16], [0.66, 1.2], [0.66, 1.24], [0.58, 1.24], [0.2, 1.13], [0.1, 1.15], [0.07, 1.36], [0.11, 1.42], [0.05, 1.5], [0.001, 1.52]], 48), '#c1b8a9');
  const water = kit.keep(new THREE.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec3 at; void main() { float d = length(at.xz), a = atan(at.z, at.x), w = sin(d * 26.0 - time * 5.0) * 0.5 + 0.5, v = sin(a * 9.0 + sin(d * 11.0 + time) * 2.0) * 0.5 + 0.5; vec3 c = mix(vec3(0.035, 0.10, 0.11), vec3(0.95, 0.80, 0.58), 0.10 + 0.42 * pow(w * v, 2.0) + 0.16 * smoothstep(1.1, 0.2, d)); gl_FragColor = vec4(c, 0.88); ${FINISH} }` }));
  const flat = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(1.36, 48).rotateX(-Math.PI / 2)), water), top = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(0.59, 32).rotateX(-Math.PI / 2)), water); flat.position.y = 0.46; top.position.y = 1.215; flat.name = top.name = 'water'; kit.group.add(flat, top);
  const curtain = new THREE.Mesh(kit.keep(kit.turned([[0.64, 1.23], [0.72, 1.16], [0.78, 0.95], [0.82, 0.7], [0.85, 0.46]], 72)), kit.keep(new THREE.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec3 at; void main() { float a = atan(at.z, at.x) * 19.1, col = floor(a), h = fract(sin(col * 91.7) * 437.5), on = smoothstep(0.5, 0.1, abs(fract(a) - 0.5)); float run = 0.5 + 0.5 * sin(at.y * 15.0 + time * 9.0 + h * 30.0); gl_FragColor = vec4(mix(vec3(0.80, 0.84, 0.84), vec3(1.0, 0.86, 0.66), smoothstep(1.0, 0.45, at.y)), on * step(0.2, h) * (0.35 + 0.65 * run) * 0.34); ${FINISH} }` }))); curtain.name = 'curtain'; curtain.renderOrder = 2; kit.group.add(curtain);
  kit.halo([0, 0.6, 0], 2.6, '#ffc98c', 0.16);

  for (const [x, z] of LAMPS) { // a lantern of four panes on a slim post
    const inside = { at: [x, 0, z], turn: [0, Math.atan2(x, z), 0] };
    kit.under(x, z, 0.8, 0.8, 0.45).add(kit.turned([[0.14, 0], [0.14, 0.05], [0.1, 0.08], [0.1, 0.3], [0.055, 0.38], [0.04, 0.5], [0.032, 2.36], [0.06, 2.38], [0.06, 2.42], [0.03, 2.46]], 16), METAL, { inside }).add(kit.tube(0.115, 0.075, 0.34, 4), '#ffdca6', { at: [0, 2.66, 0], turn: [0, Math.PI / 4, 0], inside, glow: 1.2 })
      .add(kit.tube(0.02, 0.17, 0.13, 4), METAL, { at: [0, 2.9, 0], turn: [0, Math.PI / 4, 0], inside }).add(kit.box(0.2, 0.025, 0.2), METAL, { at: [0, 2.48, 0], inside }).halo([x, 2.66, z], 1.5, '#ffb468', 0.42);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.add(pipe([[u * 0.058, 2.48, v * 0.058], [u * 0.07, 2.66, v * 0.07], [u * 0.085, 2.84, v * 0.085]], 0.009, 4, 2), METAL, { inside });
  }
  for (let i = 0; i < 8; i++) { const b = benchAt(i), inside = { at: [b.x, 0, b.z], turn: [0, b.turn, 0] }; // benches and couches in turn: world/seats.js says where one sits
    if (b.couch) { couch(kit, inside, ...COUCHES[i / 2]); continue; }
    kit.under(inside.at[0], inside.at[2], 1.5, 1.5, 0.4); for (let k = 0; k < 6; k++) kit.add(kit.box(1.5, 0.03, 0.058), TEAK, { at: [0, 0.45, -0.18 + 0.072 * k], inside }); for (let k = 0; k < 5; k++) kit.add(kit.box(1.5, 0.055, 0.025), TEAK, { at: [0, 0.56 + 0.075 * k, -0.235 - 0.012 * k], turn: [-0.15, 0, 0], inside });
    for (const s of [-0.65, 0.65]) kit.add(kit.box(0.045, 0.43, 0.045), METAL, { at: [s, 0.215, 0.17], inside }).add(kit.box(0.045, 0.94, 0.045), METAL, { at: [s, 0.46, -0.28], turn: [-0.1, 0, 0], inside }).add(kit.box(0.045, 0.035, 0.46), METAL, { at: [s, 0.42, -0.05], inside }).add(kit.box(0.055, 0.03, 0.44), TEAK, { at: [s, 0.66, -0.06], inside }).add(kit.box(0.04, 0.22, 0.04), METAL, { at: [s, 0.55, 0.14], inside }); }
  green(kit, r, LAMPS); houses(kit, r);
  // small lights from lamp to lamp
  LAMPS.forEach(([x, z], i) => { const [x1, z1] = LAMPS[(i + 1) % 8], pts = Array.from({ length: 15 }, (_, k) => { const t = k / 14; return [x + (x1 - x) * t, 2.9 - 0.36 * 4 * t * (1 - t), z + (z1 - z) * t]; }); kit.add(pipe(pts, 0.004, 4, 24), METAL); for (const p of pts.slice(1, -1)) kit.add(kit.ball(0.018, 6), '#ffdca0', { at: [p[0], p[1] - 0.03, p[2]], glow: 1.5 }).halo([p[0], p[1] - 0.03, p[2]], 0.17, '#ffbe74', 0.42); });
  kit.done(); for (const o of kit.group.children) if (o.name === 'things' || o.name === 'glow') stepAside(o.material);
  let t = 0; const shade = kit.group.children.find((o) => o.name === 'shadow');
  return {
    group: kit.group, background: '#24384a', fog: ['#3a4146', 22, 70], light: { key: 0.9, keyTint: 0xffe6c8, rim: 1.5, rimTint: 0xffc48a, room: 0.8 }, dispose: kit.dispose,
    update(dt) { shade.position.x = -kit.group.position.x; shade.position.z = -kit.group.position.z; if (calm()) return; t += dt; time.value = t; }, // the shadow stays under the one who walks
  };
}
