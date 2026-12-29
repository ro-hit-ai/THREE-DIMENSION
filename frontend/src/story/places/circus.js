// The Circus of Light (docs/STORY.md): a ring with a floor of dark glass, high over the clouds, under a tent whose seams are lines of light. One beam falls on the empty place in the middle.
// The floor really mirrors the tent, and one looks down through it: both are worked out in its shader, nothing is drawn twice.
import * as THREE from 'three';
import { FINISH, createKit, fade, grain, paint, pipe, seeded, smooth, soft } from '../../places/kit.js';
import { air, hills, lights } from './heights.js';

const MID = -5, RING = 7.4, WALL = 14.5, EAVE = 5.4, TOP = 11.6, SLOPE = (TOP - EAVE) / WALL; // the middle of the ring on the z axis; radii and heights in metres
const WINE = '#4a1424', BRASS = '#b98d4e', GOLD = '#ffbe5c';
const PAW = [-0.16, 0.02, -4.3], TICKET = [0.5, 0.05, -3.5], RADIO = [-0.6, 0.86, -7.0];

/** The colour of the tent at a point p, seen from the ring's middle; `far`: how far away one looks from, for even lines. */
const tentOf = (canvas) => `
  uniform float tent, time; uniform vec3 seam;
  vec3 tentAt(vec3 p, float far) {
    float a = atan(p.x, p.z), r = max(0.4, length(p.xz)), part = a * ${(28 / (2 * Math.PI)).toFixed(5)}, w = 0.008 + far * 0.00095, up = smoothstep(0.0, ${EAVE.toFixed(1)}, p.y);
    float d = abs(fract(part) - 0.5) * r * ${((2 * Math.PI) / 28).toFixed(5)}; d = r * ${(Math.PI / 28).toFixed(5)} - d; // to the next seam, in metres
    vec3 cloth = mix(vec3(0.030, 0.006, 0.014), vec3(0.010, 0.010, 0.026), step(0.5, fract(part * 0.5 + 0.25))) * (0.35 + 0.9 * up) * (0.75 + 0.25 * cos(part * 6.2832));
    ${canvas ? 'cloth = mix(vec3(0.34, 0.27, 0.17), vec3(0.20, 0.035, 0.04), step(0.5, fract(part * 0.5 + 0.25))) * (0.42 + 0.5 * up) * (0.8 + 0.2 * cos(part * 6.2832)) * (1.0 - 0.55 * smoothstep(w * 2.2, w * 0.5, d)) * exp(-0.035 * max(0.0, p.y - 4.0)); return cloth * (0.14 + 0.86 * tent);' : ''}
    cloth += seam * 0.018 * exp(-d * 1.9) * (0.4 + up);
    float run = 0.72 + 0.28 * sin(p.y * 1.1 - time * 0.7 + floor(part + 0.5) * 2.4), line = smoothstep(w * 1.9, w * 0.5, d) * run * smoothstep(0.6, 2.4, p.y);
    float hem = smoothstep(w * 1.8, w * 0.5, abs(p.y - ${EAVE.toFixed(1)} - 0.22 * abs(cos(part * 3.14159)) + 0.22)) + 0.55 * smoothstep(w * 1.6, w * 0.4, abs(r - 6.0)) * step(${(EAVE + 0.5).toFixed(1)}, p.y);
    return cloth * (0.25 + 0.75 * tent) + seam * (line * 0.42 + hem * 0.5) * tent;
  }`;
const TENT = tentOf(false);

function floorOf(kit, u, own) {
  const map = kit.keep(hills(128)), g = new THREE.CircleGeometry(WALL, 72).rotateX(-Math.PI / 2).translate(0, 0, MID), o = kit.mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...own, map: { value: map }, time: u.time },
    vertexShader: 'varying vec3 on, eye; void main() { on = position; eye = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 on, eye; uniform sampler2D map; uniform float beam, below; uniform vec3 gold, warm; ${TENT}
      void main() {
        vec3 look = normalize(on - eye), from = on - vec3(0.0, 0.0, ${MID.toFixed(1)}); float far = length(on - eye), r = length(from.xz), flat_ = 1.0 - min(1.0, -look.y), mirror = 0.05 + 0.6 * pow(flat_, 3.4);
        // far below: clouds in the moonlight
        vec2 deep = on.xz + look.xz * (70.0 / max(0.12, -look.y)); vec3 h = texture2D(map, deep * 0.0022 + time * 0.0007).rgb, k = texture2D(map, deep * 0.0061 - time * 0.0009).rgb;
        float lit = clamp(0.5 + dot((h.rg - 0.5) * 1.6 + (k.rg - 0.5) * 0.4, vec2(0.8, 1.2)), 0.0, 1.2) * smoothstep(0.34, 0.66, h.b * 0.8 + k.b * 0.2);
        vec3 c = mix(vec3(0.004, 0.006, 0.014), vec3(0.10, 0.12, 0.21), lit) * below * (1.0 - 0.55 * smoothstep(0.7, 0.97, flat_));
        vec2 to = deep - gold.xy; float near_ = dot(to, to); c += vec3(1.0, 0.62, 0.22) * gold.z * (1.8 * exp(-near_ * 0.013) + 0.34 * exp(-near_ * 0.0004) * (0.35 + lit)); // the small golden light
        // the tent, seen in the glass
        vec3 way = reflect(look, normalize(vec3(0.004 * sin(on.x * 5.0 + on.z * 2.0), 1.0, 0.004 * sin(on.z * 6.0)))); float s = ${SLOPE.toFixed(4)}, H = ${TOP.toFixed(1)};
        float A = way.y * way.y - s * s * dot(way.xz, way.xz), B = -H * way.y - s * s * dot(from.xz, way.xz), C = H * H - s * s * dot(from.xz, from.xz), D = max(0.0, B * B - A * C), t = (-B - sqrt(D)) / A; if (t < 0.0) t = (-B + sqrt(D)) / A;
        vec3 hit = from + way * t; if (hit.y < ${EAVE.toFixed(1)} || t < 0.0) { float a = dot(way.xz, way.xz), b = dot(from.xz, way.xz), e = dot(from.xz, from.xz) - ${(WALL * WALL).toFixed(1)}; t = (-b + sqrt(max(0.0, b * b - a * e))) / a; hit = from + way * t; }
        c += tentAt(hit, (far + t) * 2.4) * mirror * 1.1; vec3 down = from + way * ((${(TOP - 2).toFixed(1)}) / max(way.y, 0.05)); c += warm * beam * 0.5 * exp(-dot(down.xz, down.xz) * 0.5) * mirror;
        // the beam on the glass, and thin lines of brass laid into it
        c += warm * beam * (0.085 * smoothstep(1.55, 0.5, r) + 0.03 * exp(-r * 0.55)); float w = 0.011 + far * 0.0007;
        float inlay = smoothstep(w * 1.7, w * 0.6, min(abs(r - 1.55), min(abs(r - 1.66), abs(r - 4.6)))); c += vec3(0.62, 0.42, 0.2) * inlay * step(r, ${RING.toFixed(1)}) * (0.10 + 0.9 * beam * exp(-r * 0.32) + 0.16 * tent);
        gl_FragColor = vec4(c, 1.0); ${FINISH}
      }`,
  }), 'glass floor'); return o;
}

/** A print of a big cat's paw, burnt in: white where it glows. */
const print = (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.filter = `blur(${w / 90}px)`; g.beginPath(); g.moveTo(w * 0.5, w * 0.47); g.bezierCurveTo(w * 0.68, w * 0.46, w * 0.78, w * 0.66, w * 0.72, w * 0.77); g.bezierCurveTo(w * 0.66, w * 0.86, w * 0.58, w * 0.78, w * 0.5, w * 0.78); g.bezierCurveTo(w * 0.42, w * 0.78, w * 0.34, w * 0.86, w * 0.28, w * 0.77); g.bezierCurveTo(w * 0.22, w * 0.66, w * 0.32, w * 0.46, w * 0.5, w * 0.47); g.fill(); for (const [x, y, a] of [[0.2, 0.42, -0.45], [0.38, 0.24, -0.12], [0.62, 0.24, 0.12], [0.8, 0.42, 0.45]]) { g.beginPath(); g.ellipse(w * x, w * y, w * 0.078, w * 0.115, a, 0, 7); g.fill(); } };

/** year: 1934, a travelling circus under canvas, with sawdust in the ring; otherwise the Circus of Light. */
export function circus({ calm = () => false, year = null } = {}) {
  const canvas = year === 1934;
  const kit = createKit({ sky: '#565a86', soil: '#2a1826', all: 0.3, sun: null, lamps: [{ at: [0, 4.6, MID], colour: '#ffd9a4', power: 2.3, reach: 3.2 }, { at: [0, 2.2, MID - 12.4], colour: '#ffb066', power: 1.5, reach: 1.6 }], shadow: 0.5, shadowColour: 0x02030a }), r = seeded(12), u = air(); u.clear.value = 900;
  const own = { tent: { value: 1 }, seam: { value: new THREE.Color('#ffd9a6') }, beam: { value: 1 }, below: { value: 0.35 }, gold: { value: new THREE.Vector3() }, warm: { value: new THREE.Color('#ffd7a0') } };
  // the tent: a wall and a roof that rises to a point
  const cover = new THREE.LatheGeometry([[WALL, 0], [WALL, 1.4], [WALL, 2.8], [WALL, 4.2], [WALL, EAVE], ...Array.from({ length: 7 }, (_, i) => [WALL * (1 - (i + 1) / 7) + 0.02, EAVE + ((TOP - EAVE) * (i + 1)) / 7])].map(([x, y]) => new THREE.Vector2(x, y)), 84).translate(0, 0, MID);
  kit.mesh(cover, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...own, time: u.time },
    vertexShader: `varying vec3 on; varying float away; void main() { on = position - vec3(0.0, 0.0, ${MID.toFixed(1)}); vec4 v = modelViewMatrix * vec4(position, 1.0); away = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec3 on; varying float away; ${tentOf(canvas)} void main() { gl_FragColor = vec4(tentAt(on, away), 1.0); ${FINISH} }`,
  }), 'tent').renderOrder = 6;
  let dust_ = null; if (!canvas) floorOf(kit, u, own).renderOrder = 5; else { // sawdust, trodden down
    const g = new THREE.RingGeometry(0.01, WALL, 72, 26).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 3.2, p.getZ(i) / 3.2);
    dust_ = kit.sheet(g, paint(512, 512, (c, w, h, q) => { c.fillStyle = '#a07a4c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = q() * w, y = q() * h, s = 24 + 60 * q(); for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) soft(c, x + a, y + b, s, i % 2 ? '70,48,26' : '196,160,110', 0.2); } grain(c, w, h, q, 30000, 0.4, 0.3, 2.2); }, { repeat: [1, 1], seed: 9 }), { at: [0, 0, MID], name: 'sawdust' }); dust_.renderOrder = 5;
  }

  // round the ring: a low padded wall with an opening at the curtain, then rows of empty seats
  const O = { floor: false }, gate = 0.3, arc = (radius, y, from = Math.PI + gate, to = 3 * Math.PI - gate, n = 72) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [radius * Math.sin(a), y, MID + radius * Math.cos(a)]; });
  kit.add(pipe(arc(RING + 0.18, 0.2), 0.2, 8, 90), WINE, { ...O, size: [1, 1, 1] }).add(pipe(arc(RING + 0.02, 0.05), 0.022, 5, 90), BRASS, O).add(pipe(arc(RING + 0.18, 0.415), 0.012, 5, 90), BRASS, O);
  const step = (r0, r1, y) => { const g = new THREE.LatheGeometry([[r0, y - 0.42], [r0, y - 0.02], [r0 + 0.02, y], [r1, y]].map(([x, h]) => new THREE.Vector2(x, h)), 60, Math.PI + 0.36, 2 * Math.PI - 0.72); return g.translate(0, 0, MID); };
  for (let row = 0; row < 4; row++) {
    const r0 = 9 + row * 1.15, y = 0.32 + row * 0.42, n = Math.round(((r0 + 0.62) * (2 * Math.PI - 0.88)) / 0.7); kit.add(step(r0, r0 + 1.17, y), '#1c1420', O).add(pipe(arc(r0 + 0.005, y - 0.03, Math.PI + 0.37, 3 * Math.PI - 0.37, 60), 0.011, 4, 72), BRASS, O);
    for (let i = 0; i < n; i++) { const a = Math.PI + 0.44 + ((2 * Math.PI - 0.88) * i) / (n - 1), inside = { at: [(r0 + 0.62) * Math.sin(a), y, MID + (r0 + 0.62) * Math.cos(a)], turn: [0, a + Math.PI, 0] }; kit.add(kit.box(0.6, 0.12, 0.5), WINE, { at: [0, 0.4, 0], inside, ...O }).add(kit.box(0.6, 0.62, 0.1), WINE, { at: [0, 0.72, -0.27], turn: [-0.12, 0, 0], inside, ...O }).add(kit.box(0.5, 0.34, 0.06), '#120d16', { at: [0, 0.18, 0], inside, ...O }); }
  }
  // the gate behind: heavy curtains, a little open, and warm light between them
  const fold = (s) => { const g = new THREE.PlaneGeometry(1.9, 4.1, 46, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.95, v = (p.getY(i) + 2.05) / 4.1, open = 0.42 * smooth(0.75, 0.1, v), w = x / 1.9; p.setXYZ(i, s * (0.12 + open + x * (1 - open / 2.1)), p.getY(i) + 2.05, 0.1 * Math.sin(w * 34) * (0.5 + 0.5 * (1 - v)) + 0.03 * Math.sin(w * 77)); } if (s < 0) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]]; } g.computeVertexNormals(); return g; };
  const back = MID - WALL + 0.9; for (const s of [-1, 1]) kit.add(fold(s), '#5a1a2a', { at: [0, 0, back], ...O, tint: (c, p, n) => c.multiplyScalar(0.55 + 0.9 * Math.abs(n.z) ** 3) }).add(pipe([[s * 2.12, 0, back + 0.2], [s * 2.12, 3.4, back + 0.2], [s * 1.5, 4.3, back + 0.2], [0, 4.75, back + 0.2]], 0.07, 8, 26), BRASS, O);
  kit.sheet(new THREE.PlaneGeometry(1.5, 4), paint(64, 256, (g, w, h) => { g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#2a1108'], [0.5, '#8a4c20'], [1, '#ffcf8a']]); g.fillRect(0, 0, w, h); }), { at: [0, 2, back - 0.25], glow: 0.9, name: 'behind the curtain' }); const door = kit.group.children.at(-1);
  kit.sheet(new THREE.PlaneGeometry(2.3, WALL - 1 - RING - 0.1, 6, 10).rotateX(-Math.PI / 2), paint(128, 256, (g, w, h, q) => { g.fillStyle = '#4a1424'; g.fillRect(0, 0, w, h); grain(g, w, h, q, 2600, 0.25, 0.07, 1.4); g.fillStyle = '#a57d45'; for (const x of [7, w - 10]) g.fillRect(x, 0, 3, h); }), { at: [0, 0.012, MID - (WALL - 1 + RING) / 2], name: 'carpet' });
  // four masts, and the ring of lamps the beam comes from
  for (const a of [0.62, 2.52, 3.76, 5.66]) { const x = 8.35 * Math.sin(a), z = MID + 8.35 * Math.cos(a); kit.add(kit.tube(0.055, 0.085, 7.9, 12), '#3a2c26', { at: [x, 3.95, z], ...O }); for (const y of [0.5, 2.6, 4.8]) kit.add(kit.tube(0.1, 0.1, 0.05, 14), BRASS, { at: [x, y, z], ...O }); }
  kit.add(kit.ring(1.1, 0.05, 40), BRASS, { at: [0, TOP - 2, MID], turn: [Math.PI / 2, 0, 0], ...O }).add(kit.tube(0.95, 1.05, 0.05, 32), '#ffe9c6', { at: [0, TOP - 1.98, MID], glow: 1.2 });
  // the radio on a small painted drum
  { const [x, , z] = RADIO, inside = { at: [x, 0, z], turn: [0, 0.42, 0] }, top = 0.74, at = { at: [x, top, z], turn: [0, 0.42, 0] };
    kit.under(x, z, 1.3, 1.3, 0.5).add(kit.tube(0.36, 0.42, 0.68, 28), '#5a1a2a', { at: [0, 0.36, 0], inside, ...O, tint: (c, p) => { if (Math.sin(Math.atan2(p.x - x, p.z - z) * 7) > 0) c.set('#cdbfa6').multiplyScalar(0.75); } }); for (const y of [0.03, 0.71]) kit.add(kit.tube(0.43 - 0.06 * (y > 0.5), 0.43 - 0.06 * (y > 0.5), 0.055, 28), BRASS, { at: [0, y, 0], inside, ...O });
    if (canvas) { // a gramophone: a box, a record, a horn of brass
      kit.add(kit.block(0.4, 0.17, 0.4, 0.015), '#5d381f', { at: [0, 0.095, 0], inside: at, ...O }).add(kit.tube(0.16, 0.16, 0.012, 28), '#141112', { at: [0, 0.19, 0], inside: at, ...O }).add(kit.tube(0.045, 0.045, 0.014, 16), '#a8433a', { at: [0, 0.192, 0], inside: at, ...O }).add(pipe([[0.15, 0.17, -0.17], [0.16, 0.4, -0.2], [0.1, 0.5, -0.14], [0.02, 0.5, -0.02]], 0.018, 8, 16), BRASS, { inside: at, ...O }).add(pipe([[0.2, 0.09, 0.05], [0.27, 0.09, 0.05], [0.27, 0.02, 0.05]], 0.008, 6, 8), '#c9c4bc', { inside: at, ...O });
      kit.add(kit.turned([[0.02, 0], [0.035, 0.08], [0.06, 0.17], [0.11, 0.26], [0.2, 0.33], [0.215, 0.335]], 26), BRASS, { at: [0.04, 0.49, -0.04], turn: [1.2, 0, 0], inside: at, ...O });
    } else kit.add(kit.block(0.44, 0.27, 0.17, 0.05), '#6d4226', { at: [0, 0.145, 0], inside: at, ...O }).add(kit.block(0.24, 0.19, 0.01, 0.01), '#b49a6c', { at: [-0.075, 0.15, 0.087], inside: at, ...O }); for (let i = 0; i < 6; i++) kit.add(kit.box(0.22, 0.007, 0.012), '#5a3a22', { at: [-0.075, 0.08 + 0.028 * i, 0.091], inside: at, ...O });
    if (!canvas) kit.add(kit.tube(0.03, 0.03, 0.03, 16), BRASS, { at: [0.135, 0.085, 0.09], turn: [Math.PI / 2, 0, 0], inside: at, ...O }).add(pipe([[0.18, 0.27, -0.04], [0.33, 0.72, -0.08]], 0.005, 5, 2), '#c9c4bc', { inside: at, ...O }); }
  const dial = kit.sheet(new THREE.CircleGeometry(0.047, 20), paint(64, 64, (g, w) => { g.fillStyle = '#ffe2ae'; g.fillRect(0, 0, w, w); g.strokeStyle = '#6a3a16'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w * 0.75, w * 0.25); g.stroke(); }), { glow: 1, at: [RADIO[0] + 0.135 * Math.cos(0.42) + 0.092 * Math.sin(0.42), 0.74 + 0.195, RADIO[2] - 0.135 * Math.sin(0.42) + 0.092 * Math.cos(0.42)], turn: [0, 0.42, 0], name: 'dial' }); dial.visible = !canvas;
  const ticket = kit.sheet(new THREE.PlaneGeometry(0.4, 0.2, 6, 1), paint(256, 128, (g, w, h, q) => { g.fillStyle = '#e6d6b0'; g.fillRect(0, 0, w, h); grain(g, w, h, q, 900, 0.1, 0.1, 2); soft(g, w * 0.8, h * 0.3, 60, '120,80,40', 0.3); g.strokeStyle = '#7a2434'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#7a2434'; g.textAlign = 'center'; g.font = 'bold 30px serif'; g.fillText(canvas ? 'NOOR' : 'CITY ZOO', w / 2, 52); g.font = '20px serif'; g.fillText(canvas ? 'One night only' : '2031 · One child', w / 2, 86); }), { turn: [-1.25, 0, 0.35], at: [TICKET[0], 0.055, TICKET[2]], glow: 0.62, both: true, name: 'ticket' });
  const paw = kit.sheet(new THREE.PlaneGeometry(0.62, 0.62), paint(128, 128, print), { turn: [-Math.PI / 2, 0, 0.12], at: PAW, glow: 1, name: 'paw' }); Object.assign(paw.material, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }); paw.material.color.set('#ff9a3c'); paw.renderOrder = 7;

  // the beam: a cone of dusty light
  const cone = kit.mesh(new THREE.CylinderGeometry(0.9, 1.45, TOP - 2, 36, 1, true).translate(0, (TOP - 2) / 2, MID), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { beam: own.beam, warm: own.warm },
    vertexShader: 'varying float edge, up; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); edge = abs(dot(n, normalize(v.xyz))); up = uv.y; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying float edge, up; uniform float beam; uniform vec3 warm; void main() { gl_FragColor = vec4(warm * beam * 0.042 * pow(edge, 2.2) * (0.35 + 0.65 * up * up + 0.25 * (1.0 - up)), 1.0); ${FINISH} }` }), 'beam'); cone.renderOrder = 13;
  const DUST = 22, dust = Array.from({ length: DUST }, () => [1.2 * Math.sqrt(r()), 6.3 * r(), 0.3 + 6 * r(), 0.4 + 0.6 * r()]), spots = [PAW, TICKET, [RADIO[0] + 0.1, RADIO[1] + 0.05, RADIO[2] + 0.1]], glints = lights(kit, u, [...spots.map((_, i) => ({ colour: GOLD, size: [1.5, 1.1, 1.1][i] })), ...dust.map(() => ({ colour: '#ffe2b4', size: 0.035 }))], { loose: true, name: 'glints' });
  kit.done(); const things = kit.group.getObjectByName('things');

  const IDS = ['paw', 'ticket', 'radio'], found = new Set(), want = { tent: 1, beam: 1, below: 0.35, gold: 0 }, now = { ...want }, shown = [0, 0, 0]; let scene = 'ring', time = 0;
  /** The light of each scene. home: at first all goes out, then one comes on again in the middle. */
  function aim() {
    if (scene === 'news') Object.assign(want, { tent: 0.28, beam: 0.22, below: 1.5, gold: 1 }); else if (scene === 'home') { const back_ = time > 2.6; Object.assign(want, { tent: time > 6 ? 0.42 : 0, beam: back_ ? 1.9 : 0, below: 0.15, gold: 0 }); } else Object.assign(want, { tent: 1, beam: 1, below: 0.35, gold: 0 });
  }
  const place = {
    group: kit.group, background: '#07060d', fog: ['#07060d', 40, 90], light: { key: 0.92, keyTint: 0xffdcb0, front: 4.6, frontTint: 0xffd8b0, rim: 3.0, rimTint: 0xa9b4f0, room: 1 },
    spots: { eye: [0, 2.35, 5.2], at: [0, 1.5, -2.2], me: [-0.68, 0.5, 2.6], them: [0.72, 0.35, -2.65], paw: PAW, ticket: TICKET, radio: RADIO, lion: [0, 0, MID, 0], whale: [0, 5.1, -13.4, 1.25], elephants: [[-2.9, 0, -9, 0.6], [0, 0, -10.6, 0], [2.9, 0, -9, -0.6]] },
    when(name) { scene = name; time = 0; found.clear(); aim(); if (name === 'home') Object.assign(now, { tent: 0.9, beam: 0.9 }); own.warm.value.set(name === 'home' ? '#ffb75a' : '#ffd7a0'); },
    lit(id) { if (IDS.includes(id)) found.add(id); },
    update(dt) {
      time += dt; if (!calm()) u.time.value += dt; aim(); const k = 1 - Math.exp(-(scene === 'home' ? 1.6 : 1.1) * dt); for (const n of Object.keys(want)) now[n] += (want[n] - now[n]) * k;
      own.tent.value = now.tent; own.beam.value = now.beam; own.below.value = now.below; const t = calm() ? 0 : time; own.gold.value.set(2 + 17 * Math.sin(t * 0.16 + 0.4), -345 + 34 * Math.sin(t * 0.21), now.gold); // it moves far below, where one sees it between the two
      things.material.color.setScalar(0.12 + 0.88 * Math.min(1, Math.max(now.tent * 1.8, now.beam))); if (dust_) dust_.material.color.setScalar(0.1 + 0.9 * Math.min(1, Math.max(now.tent, now.beam * 0.6))); door.material.color.setScalar(0.1 + 0.9 * Math.min(1, now.tent * 1.8)); // when all goes out, all goes out
      const seeks = scene === 'ring' ? 1 : 0;
      IDS.forEach((id, i) => { const on = found.has(id), to = on ? 1 : seeks * (0.3 + (calm() ? 0 : 0.1 * Math.sin(time * 1.6 + i * 2))); shown[i] += (to - shown[i]) * (1 - Math.exp(-4 * dt)); glints.set(i, ...spots[i], [0.26, 0.4, 0.5][i] * shown[i]); });
      paw.material.color.set('#ff9a3c').multiplyScalar(0.1 + 0.95 * shown[0]); ticket.material.color.setScalar((0.75 + 0.6 * shown[1]) * (0.35 + 0.65 * Math.min(1, now.beam + now.tent))); dial.material.color.setScalar(0.22 + 1.1 * shown[2]);
      dust.forEach(([d, y, a, s], i) => { const v = a + t * 0.05 * s; glints.set(3 + i, d * Math.cos(v), 0.3 + ((y + t * 0.05 * s) % 6.3), MID + d * Math.sin(v), 0.5 * s * Math.min(1, now.beam)); });
    },
    dispose() { kit.dispose(); },
  };
  place.update(0.001); return place;
}
