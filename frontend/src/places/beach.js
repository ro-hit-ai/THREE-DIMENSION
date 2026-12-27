// The beach: sand, a sea that moves and rolls up the shore, palms in the wind, an umbrella with two loungers. It is late in the day: the light is golden, the sky coral over the sea;
// `sunset(k)` lets the sun go down into the sea from there (dusk.js).
import * as THREE from 'three';
import { GLOW_GLSL, eveningAt, eveningSky, glowUniforms } from './dusk.js';
import { FINISH, createKit, fade, grain, paint, pipe, seeded, smooth, soft, strip } from './kit.js';

const SHORE = -5.4; // where the water ends, on the z axis
const HORIZON = '#bfe6f2', SOFT = 0xffd8b0, LATE = 0.5; // LATE: how far the evening is already when one comes (dusk.js)
/** How high the sand is. Flat where avatars stand. */
export const sandAt = (x, z) => {
  const out = smooth(3, 9, Math.hypot(x, z)), hill = 0.5 * Math.sin(x * 0.42 + 1.3) * Math.sin(z * 0.37 + 0.4) + 0.24 * Math.sin(x * 0.9 + z * 0.7);
  return out * Math.max(-0.05, hill * smooth(-3, 6, z) + 0.9 * smooth(6, 20, z)) - 1.6 * smooth(SHORE + 1.6, SHORE - 8, z);
};

function clouds(g, w, h, r, alone = false) { // alone: white on black, for the evening sky
  if (alone) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); } else {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#1f7fd0'], [0.3, '#4fa8e6'], [0.45, '#93cff0'], [0.503, HORIZON], [1, HORIZON]]); g.fillRect(0, 0, w, h);
  soft(g, w * 0.16, h * 0.24, h * 0.3, '255,246,214', 0.75); g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(w * 0.16, h * 0.24, h * 0.016, 0, 7); g.fill(); }
  for (let i = 0; i < 24; i++) { // each cloud: many soft balls on a flat base, their undersides a little blue
    const x = r() * w, y = h * (0.27 + 0.19 * r()), s = (0.5 + r()) * (0.35 + 2.2 * (0.5 - y / h)) * 1.5, n = 14;
    for (const [dy, rgb, a] of [[5, alone ? '255,255,255' : '150,188,216', alone ? 0 : 0.2], [0, '255,255,255', 0.5]]) for (let k = 0; k < n; k++) {
      const t = k / (n - 1) - 0.5, up = (1 - 4 * t * t) * 34 * s * r() * 0.9, wide = (14 + 24 * r()) * s;
      for (const off of [-w, 0, w]) soft(g, x + off + t * 190 * s, y + dy * s - up, wide, rgb, a);
    }
  }
}
function sand(g, w, h, r) {
  g.fillStyle = '#eedbbb'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, s = 30 + 90 * r(); for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) soft(g, x + a, y + b, s, i % 2 ? '196,150,92' : '255,240,206', 0.13); }
  for (let y = 0; y < h; y += 32) { const a = 0.035 + 0.05 * r(), p = 6 * r(); for (const [d, c, wide] of [[0, '120,82,48', 9], [7, '255,238,206', 6]]) { g.lineWidth = wide; g.strokeStyle = `rgba(${c},${a})`; g.beginPath(); for (let x = -8; x <= w + 8; x += 8) g.lineTo(x, y + d + 9 * Math.sin((x / w) * 2 * Math.PI * 2 + y * 0.05) + 4 * Math.sin((x / w) * 2 * Math.PI * 5 + p)); g.stroke(); } } // low ripples: a dark side and a light one
  grain(g, w, h, r, 26000, 0.12, 0.16, 1.2);
}

function sea(kit) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, haze: { value: new THREE.Color(HORIZON) }, near: { value: new THREE.Color('#74e0d8') }, mid: { value: new THREE.Color('#1fa3bd') }, deep: { value: new THREE.Color('#0f6f9f') }, shine: { value: new THREE.Color('#ffffff') }, path: { value: new THREE.Color(0) }, clear: { value: 0 }, ...glowUniforms() },
    vertexShader: 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 at; uniform float time; uniform vec3 haze, near, mid, deep, shine, path; uniform float clear; ${GLOW_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float edge = ${SHORE.toFixed(1)} + 0.55 * sin(time * 0.55) + 0.35 * sin(at.x * 0.45 + 0.8) + 0.2 * sin(at.x * 1.3 + time * 0.35);
        float out_ = edge - at.z; // metres from the water's edge
        if (out_ < 0.0) discard;
        float far = length(at - cameraPosition), calm = exp(-far * 0.045), beside = aside(at - cameraPosition); vec3 edge_ = haze + glowing(beside, 0.0); // the sky where the sea ends
        float a = noise(at.xz * vec2(0.9, 2.6) + vec2(time * 0.22, time * 0.5)), b = noise(at.xz * vec2(2.1, 5.2) - vec2(time * 0.3, -time * 0.34));
        float wave = a * 0.6 + b * 0.4;
        vec3 c = mix(near, mid, smoothstep(0.5, 6.0, out_)); c = mix(c, deep, smoothstep(6.0, 22.0, out_));
        c *= 0.86 + 0.3 * wave;
        c = mix(c, haze, 0.16 + 0.34 * smoothstep(0.45, 0.8, wave) * calm);
        c += shine * vec3(1.0, 0.97, 0.86) * smoothstep(0.76, 0.86, a * 0.5 + b * 0.5 + 0.12 * noise(at.xz * 9.0 + time)) * 0.7;
        float wide = beside / (0.035 + 0.35 / (1.0 + far * 0.35)); c += path * exp(-wide * wide) * (0.12 + smoothstep(0.42, 0.72, wave)) * smoothstep(0.0, 5.0, out_); // the low sun on the waves
        float lace = noise(at.xz * vec2(5.0, 7.0) + time * 0.25), foam = (1.0 - smoothstep(0.0, 0.34, out_ - 0.16 * lace)) + 0.75 * smoothstep(0.55, 0.75, lace) * (1.0 - smoothstep(0.2, 1.5, out_));
        float roll = fract(time * 0.075 + 0.04 * sin(at.x * 0.5)), line = 1.2 + (1.0 - roll) * 5.0; // a low wave coming in
        foam += (1.0 - smoothstep(0.0, 0.5, abs(out_ - line))) * smoothstep(0.35, 0.7, lace) * smoothstep(0.0, 0.25, roll) * (1.0 - smoothstep(0.8, 1.0, roll));
        c = mix(c, vec3(0.98) * shine, clamp(foam, 0.0, 0.95));
        c = mix(c, edge_, smoothstep(12.0, 46.0, far) * (1.0 - clear)); // in the evening the sea stays darker than the sky, so one sees where the sun goes down
        gl_FragColor = vec4(c, mix(0.55, 1.0, smoothstep(0.0, 1.6, out_ + foam)));
        ${FINISH}
      }`,
  });
  const o = kit.mesh(new THREE.PlaneGeometry(92, 44).rotateX(-Math.PI / 2), m, 'sea'); o.position.set(0, -0.03, SHORE + 1.4 - 22); o.renderOrder = -4;
  return m;
}

const GREENS = ['#4a6a3c', '#5d7a44', '#3b5836'];
/** One palm crown round the origin: bent leaves, each with a row of leaflets on both sides. */
function crown(kit, r) {
  const leaves = [];
  for (let k = 0; k < 13; k++) {
    const a = (k / 13) * 2 * Math.PI + 0.3 * r(), lift = 0.75 * r(), long = 1.9 + 0.5 * r(), dir = [Math.cos(a), Math.sin(a)], across = [-dir[1], dir[0]], spine = (t) => { const d = long * t * (1 - 0.13 * t * t); return [dir[0] * d, (0.35 + lift) * t - (1.15 + lift) * t ** 2.1, dir[1] * d]; };
    leaves.push([strip(Array.from({ length: 9 }, (_, i) => spine(i / 8)), (t) => 0.05 * (1 - t) + 0.01, [across[0], 0, across[1]]), '#7d8a4c']);
    for (let i = 1; i < 24; i++) for (const s of [-1, 1]) {
      const t = i / 24, from = spine(t), l = 0.74 * Math.sin(Math.PI * (0.12 + 0.86 * t)) * (0.85 + 0.3 * r()), out = [across[0] * s * 0.82 + dir[0] * 0.55, -0.8 - 0.45 * r(), across[1] * s * 0.82 + dir[1] * 0.55], tip = from.map((v, j) => v + out[j] * l), mid = from.map((v, j) => v + out[j] * l * 0.45 + (j === 1 ? 0.05 : 0));
      leaves.push([strip([from, mid, tip], (u) => (u === 0.5 ? 0.046 : u ? 0.003 : 0.022), [dir[0], 0.1, dir[1]]), GREENS[(k + i) % 3]]);
    }
  }
  return leaves;
}

function lounger(kit, x, z, turn) {
  const inside = { at: [x, sandAt(x, z), z], turn: [0, turn, 0] }, wood = '#8a5e3e', cloth = '#e9dfce', wine = '#6b2434';
  kit.under(x, z, 1.1, 2.3, 0.55, turn).under(x + 0.15, z + 1.2, 1, 2.6, 0.32, turn);
  for (const s of [-0.31, 0.31]) kit.add(kit.block(0.055, 0.075, 1.3, 0.015), wood, { at: [s, 0.29, 0.3], inside }).add(kit.block(0.05, 0.06, 0.9, 0.015), wood, { at: [s, 0.53, -0.62], turn: [0.62, 0, 0], inside });
  for (const s of [-0.31, 0.31]) for (const l of [0.85, -0.25]) kit.add(kit.block(0.055, 0.3, 0.055, 0.012), wood, { at: [s, 0.14, l], inside });
  for (let i = 0; i < 5; i++) kit.add(kit.box(0.6, 0.02, 0.07), wood, { at: [0, 0.31, -0.2 + 0.26 * i], inside });
  kit.add(kit.block(0.6, 0.085, 1.27, 0.035), cloth, { at: [0, 0.365, 0.3], inside }).add(kit.block(0.6, 0.085, 0.86, 0.035), cloth, { at: [0, 0.605, -0.6], turn: [0.62, 0, 0], inside }).add(kit.block(0.44, 0.11, 0.2, 0.05), wine, { at: [0, 0.835, -0.83], turn: [0.62, 0, 0], inside }).add(kit.block(0.61, 0.012, 0.3, 0.005), wine, { at: [0, 0.414, 0.72], inside });
}

export function beach({ calm = () => false } = {}) {
  const kit = createKit({ sky: '#d3d8ee', soil: '#c9a88c', all: 0.6, sun: { from: [-0.5, 1.5, -3], colour: '#ffe2b8', power: 0.95 }, shadow: 0.34, shadowColour: 0x5a3a1c }), r = seeded(11);
  const ground = new THREE.PlaneGeometry(90, 60, 120, 90).rotateX(-Math.PI / 2).translate(0, 0, 14), at = ground.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, sandAt(at.getX(i), at.getZ(i)));
  for (let i = 0; i < at.count; i++) ground.attributes.uv.setXY(i, at.getX(i) / 4.2, at.getZ(i) / 4.2);
  ground.computeVertexNormals();
  const wet = new THREE.Color('#7f6f6c');
  kit.sheet(ground, paint(1024, 1024, sand, { repeat: [1, 1] }), { name: 'sand', tint: (c, p) => { c.lerp(wet, 0.8 * smooth(SHORE + 2.3, SHORE + 0.5, p.z + 0.25 * Math.sin(p.x * 0.6))); } }).renderOrder = 5;
  const water = sea(kit);

  // far hills across the bay and rocks at the water
  for (const [far, base, tone, bend] of [[-35, 2.5, '#8c86a8', 0.7], [-33, 1.4, '#6c6888', 2.9]]) { // two rows of hills in the haze, open where the sun goes down
    const n = 90, at_ = [], index = []; for (let i = 0; i <= n; i++) { const x = -30 + (60 * i) / n, open = smooth(2.5, 13, Math.abs(x + 1)) * smooth(30, 23, Math.abs(x)), h = open * base * (0.62 + 0.3 * Math.sin(x * 0.16 + bend) + 0.13 * Math.sin(x * 0.43 + 2 * bend) + 0.05 * Math.sin(x * 1.3)); at_.push(x, -0.7, far, x, Math.max(-0.4, h), far); if (i < n) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at_, 3)); g.setIndex(index); g.computeVertexNormals(); kit.add(g, tone, { glow: 1, tint: (k, p) => { if (p.y < 0) k.lerp(new THREE.Color('#d8b4a4'), 0.75); } });
  }
  for (const [x, z, s] of [[6.6, -6.2, 0.8], [7.7, -5.7, 0.55], [5.8, -6.9, 0.4], [-9.5, -7, 0.9], [-10.8, -6.4, 0.6]]) { const g = new THREE.IcosahedronGeometry(s, 2), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const [a, b, c] = [q.getX(i), q.getY(i), q.getZ(i)], k = 1 + 0.16 * Math.sin(a * 7 + x) * Math.cos(c * 6) + 0.1 * Math.sin(b * 11); q.setXYZ(i, a * k * 1.2, b * k * 0.75, c * k); } g.computeVertexNormals(); kit.add(g, '#6e6668', { at: [x, -0.05, z], turn: [0, r() * 3, 0], floor: false }); }

  // palms: the trunk is part of the place, the crown its own mesh, so that it can sway
  const crownShape = crown(kit, r), crowns = [];
  for (const [x, z, tall, lean, turn] of [[-4.9, -4.5, 2.75, 1.15, 0.2], [-6.4, -4.2, 3.7, -0.5, 1.4], [8.6, 1.5, 5.4, -0.9, 0.7], [-8, 3, 4.9, 0.8, 2], [3.6, 9.5, 5, 0.9, 4]]) {
    const y = sandAt(x, z), top = [x + lean, y + tall, z + 0.25 * lean], g = pipe([[x, y - 0.3, z], [x + 0.12 * lean, y + tall * 0.35, z], [x + 0.5 * lean, y + tall * 0.72, z + 0.1 * lean], top], 0.1, 8, 44), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const ringAt = Math.floor(i / 9), c = ringAt / 44, k = (1.5 - 0.65 * c + (ringAt % 2 ? 0.1 : 0)) - 1, mid = [x + lean * c ** 1.7, z]; q.setX(i, q.getX(i) + (q.getX(i) - mid[0]) * k * 0.6); q.setZ(i, q.getZ(i) + (q.getZ(i) - mid[1]) * k * 0.6); }
    g.computeVertexNormals(); kit.add(g, '#7d6552', { tint: (c, p) => c.multiplyScalar(0.8 + 0.25 * (Math.sin(p.y * 34) > 0 ? 1 : 0)) }); kit.under(x, z, 1.3, 1.3, 0.45);
    for (let k = 0; k < 4; k++) kit.add(kit.ball(0.1, 8), '#4e3a28', { at: [top[0] + 0.13 * Math.cos(k * 1.7), top[1] - 0.08, top[2] + 0.13 * Math.sin(k * 1.7)] });
    crowns.push({ top, turn, tall });
  }
  const part = createKit({ sky: '#d6e0ee', soil: '#8c8a5c', all: 0.52, sun: { from: [-0.5, 1.5, -3], colour: '#ffe6bc', power: 0.7 } });
  for (const [g, c] of crownShape) part.add(g, c, { thin: true, floor: false });
  const leaf = part.done().getObjectByName('things'); kit.keep(leaf.geometry, leaf.material); part.group.getObjectByName('shadow').geometry.dispose(); part.group.getObjectByName('shadow').material.dispose();
  const palms = new THREE.InstancedMesh(leaf.geometry, leaf.material, crowns.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  palms.name = 'palms'; kit.keep(palms); kit.group.add(palms);
  const sway = (t) => { crowns.forEach((c, i) => { palms.setMatrixAt(i, M.compose(P.set(...c.top), Q.setFromEuler(E.set(0.05 * Math.sin(t * 0.9 + i), c.turn + 0.05 * Math.sin(t * 0.6 + 2 * i), 0.06 * Math.sin(t * 0.75 + 1.3 * i))), S)); }); palms.instanceMatrix.needsUpdate = true; };

  // the umbrella with two loungers, on the right
  const ux = 3.35, uz = -2.3, uy = sandAt(ux, uz), canopy = { at: [ux - 0.183, uy + 2.28, uz + 0.09], turn: [0.08, 0, 0.16] };
  kit.add(kit.tube(0.024, 0.03, 2.5, 10), '#8a5e3e', { at: [ux, uy + 1.15, uz], turn: [0.08, 0, 0.16] });
  { const back = new THREE.Matrix4().compose(new THREE.Vector3(...canopy.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...canopy.turn)), new THREE.Vector3(1, 1, 1)).invert(), g = new THREE.SphereGeometry(1.5, 40, 10, 0, 2 * Math.PI, 0, 0.98), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), out = Math.hypot(p.getX(i), p.getZ(i)) / 1.25, k = 1 - 0.05 * out * (1 - Math.abs(Math.cos(a * 4))); p.setXYZ(i, p.getX(i) * k, p.getY(i) + 0.05 * out * out * (1 - Math.abs(Math.cos(a * 4))), p.getZ(i) * k); } g.computeVertexNormals();
    kit.add(g, '#e6dac6', { at: [0, -1.36, 0], size: [1, 0.9, 1], inside: canopy, thin: true, tint: (c, q) => { const l = q.clone().applyMatrix4(back); if (Math.hypot(l.x, l.z) > 1.12) c.set('#6b2434'); } }).add(kit.ball(0.035, 10), '#b98d4e', { at: [0, 0.1, 0], inside: canopy }); }
  kit.under(ux - 0.7, uz - 0.6, 3.4, 2.7, 0.5); kit.under(ux + 0.2, uz + 2.2, 2.6, 3.6, 0.3); lounger(kit, 2.75, -2.55, -0.25); lounger(kit, 4.15, -2.55, -0.42);
  for (const [x, z, s] of [[2.05, -3.2, 1], [5.0, -1.7, 1.15], [-3.35, -2.35, 1.1], [4.4, 1.9, 1]]) { const y = sandAt(x, z), inside = { at: [x, y, z], size: s }; kit.under(x, z, 0.6, 0.6, 0.4); for (const a of [-1, 1]) for (const b of [-1, 1]) kit.add(kit.box(0.012, 0.32, 0.012), '#3a2c24', { at: [a * 0.085, 0.18, b * 0.085], inside }); kit.add(kit.block(0.2, 0.025, 0.2, 0.008), '#3a2c24', { at: [0, 0.02, 0], inside }).add(kit.block(0.2, 0.025, 0.2, 0.008), '#3a2c24', { at: [0, 0.34, 0], inside }).add(kit.ring(0.06, 0.006, 14), '#b98d4e', { at: [0, 0.4, 0], inside }).add(kit.box(0.13, 0.28, 0.13), '#ffc070', { at: [0, 0.18, 0], inside, glow: 1.4 }).halo([x, y + 0.2 * s, z], 1.7, '#ff9a50', 0.55); } // lanterns in the sand
  // one board standing in the sand, a blanket with a basket, shells
  for (const [x, z, c, d, lean] of [[-4.0, -2.7, '#e4d8c2', '#6b2434', -0.08]]) {
    const y = sandAt(x, z); kit.under(x, z, 0.8, 0.5, 0.5);
    const g = kit.ball(1, 72); kit.add(g, c, { at: [x, y + 0.98, z], size: [0.27, 1.14, 0.035], turn: [-0.12, 0.25, lean], tint: (k, p, n) => { const u = p.y - y; if (u > 1.42 && u < 1.62) k.set(d); } }).add(kit.ball(1, 30), '#8a5e3e', { at: [x, y + 0.98, z], size: [0.022, 1.143, 0.039], turn: [-0.12, 0.25, lean] });
  }
  { const x = -3.2, z = -1.15, turn = 0.35, rug = new THREE.PlaneGeometry(1.75, 1.2, 14, 10).rotateX(-Math.PI / 2).rotateY(turn), p = rug.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, sandAt(x + p.getX(i), z + p.getZ(i)) + 0.022 + 0.012 * Math.sin(p.getX(i) * 6 + p.getZ(i) * 4)); rug.computeVertexNormals(); kit.under(x, z, 2.2, 1.6, 0.45, turn);
    kit.sheet(rug, paint(256, 176, (g, w, h, q) => { g.fillStyle = '#6b2434'; g.fillRect(0, 0, w, h); for (const [d, c, l] of [[10, '#d9c7a4', 3], [18, '#d9c7a4', 1.5]]) { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(d, d, w - 2 * d, h - 2 * d); } g.fillStyle = 'rgba(217,199,164,0.75)'; for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { g.save(); g.translate(44 + i * 28, 44 + j * 29); g.rotate(Math.PI / 4); g.fillRect(-3, -3, 6, 6); g.restore(); } grain(g, w, h, q, 5000, 0.2, 0.08, 1.2); }), { at: [x, 0, z], name: 'blanket' });
    const at_ = [x - 0.45, sandAt(x, z), z - 0.25]; kit.add(kit.tube(0.2, 0.16, 0.2, 20), '#9a7448', { at: [at_[0], at_[1] + 0.12, at_[2]], tint: (c, q) => c.multiplyScalar(0.82 + 0.2 * (Math.sin(q.y * 190) > 0 ? 1 : 0)) }).add(kit.ring(0.17, 0.012, 24), '#7d5a36', { at: [at_[0], at_[1] + 0.24, at_[2]] }).add(kit.block(0.36, 0.13, 0.3, 0.06), '#d9cdb8', { at: [x + 0.4, sandAt(x, z) + 0.09, z - 0.3], turn: [0.1, 0.7, 0] }); }
  for (let i = 0; i < 26; i++) { const a = r() * 7, d = 2.6 + 5 * r(), x = d * Math.cos(a), z = Math.max(SHORE + 0.8, d * Math.sin(a)); kit.add(kit.ball(0.02 + 0.03 * r(), 6), ['#fff4e2', '#f0b9a0', '#d8a77c'][i % 3], { at: [x, sandAt(x, z) + 0.005, z], size: [1, 0.5, 1.3], floor: false }); }
  // a sailing boat far out, going slowly
  const boat = new THREE.Group(), b = createKit({ sky: '#ffffff', soil: '#9fd4de', all: 0.75, sun: { from: [3.4, 4.6, 2.4], colour: '#fff3d8', power: 0.4 } });
  b.add(b.ball(1, 14), '#5a4a48', { size: [1.5, 0.3, 0.42], floor: false }).add(b.tube(0.03, 0.04, 3.4, 6), '#c9a36e', { at: [0, 1.8, 0] }).add(strip([[0.08, 0.5, 0], [0.08, 2, 0], [0.08, 3.4, 0]], (t) => 1.5 * (1 - t) ** 0.8 + 0.02, [1, 0, 0]), '#ffffff', { at: [0.05, 0, 0], thin: true }).add(strip([[-0.55, 0.5, 0], [-0.3, 1.6, 0], [-0.1, 2.9, 0]], (t) => 1 * (1 - t) + 0.02, [1, 0, 0]), '#efe2cc', { thin: true });
  const shape = b.done().getObjectByName('things'); kit.keep(shape.geometry, shape.material); boat.add(shape); boat.position.set(-7, -0.1, -29); kit.group.add(boat);

  kit.done(); sway(0); palms.computeBoundingSphere(); palms.boundingSphere.radius += 0.3;
  const tinted = [], shadow = kit.group.getObjectByName('shadow').material, U = water.uniforms, dark = shadow.opacity; let t = 0, evening = null;
  kit.group.traverse((o) => { if (o.material?.isMeshBasicMaterial && !['sky', 'under'].includes(o.name)) tinted.push(o.material); });
  const place = {
    group: kit.group, background: HORIZON, fog: [HORIZON, 16, 60], light: { key: 1.22, keyTint: 0xfff0d4, front: 2.4, frontTint: SOFT, rim: 1.35, rimTint: 0xfff2d8, room: 1 }, dispose: kit.dispose,
    update(dt) { if (calm()) return; t += dt; water.uniforms.time.value = t; evening?.tick(t); sway(t); boat.position.x = -9 + 7 * Math.sin(t * 0.012 + 0.3); boat.rotation.z = 0.03 * Math.sin(t * 0.8); },
    /** How far the sun is down: 0 = as one finds it, 1 = it is gone and the stars are out. background, fog and light of this place are new afterwards; party.js (`sunset`) hands them on. */
    sunset(k) {
      const from = Math.min(1, Math.max(0, Number.isFinite(k) ? k : 0)), e = eveningAt(LATE + (1 - LATE) * from);
      evening ??= eveningSky(kit, paint(1024, 512, (g, w, h, r2) => { g.scale(0.5, 0.5); clouds(g, 2 * w, 2 * h, r2, true); }), 47.5); evening.show(e);
      U.haze.value.copy(e.low); U.near.value.copy(e.near); U.mid.value.copy(e.sea); U.deep.value.copy(e.deep); U.shine.value.copy(e.shine); U.glow.value.copy(e.glow); U.high.value = e.high; U.clear.value = 0.5 * smooth(0.05, 0.4, e.k);
      U.path.value.copy(e.sun).multiplyScalar(1.3 * smooth(0.02, 0.3, e.k) * smooth(-0.035, 0.05, e.high)); for (const m of tinted) m.color.copy(e.all); shadow.opacity = dark * (1 - 0.6 * e.k);
      const low = `#${e.low.getHexString()}`; place.background = low; place.fog = [low, 16, 60]; place.light = { key: e.key, keyTint: e.keyTint.getHex(), front: 2.4 + 2.4 * e.k, frontTint: SOFT, rim: e.rim, rimTint: e.rimTint.getHex(), room: 1 };
    },
  };
  place.sunset(0);
  return place;
}
