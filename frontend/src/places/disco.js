// The disco: a club with a floor of lit squares, a mirror ball that throws its dots over walls and floor, a DJ's desk under neon arches, a bar and a
// corner to sit. The room and the floor are two small shaders; the dots are worked out from the ball's place, so they go round with it.
// `mood(name)`: how it is lit while two dance: 'slow' or 'lively'; null: as always.
import * as THREE from 'three';
import { FINISH, createKit, paint, seeded, soft } from './kit.js';
import { beams } from './things.js';

const X = 5.3, BACK = -4.9, FRONT = 5, H = 3.9, BALL = [-1.05, 2.56, -2.5];
export const STEPS = 0.75, TURN = 0.022; // at pace 1, in a second: how often the squares choose anew, and how far round the ball's dots go
const DOTS = `uniform float time, slow, lively;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
  vec3 dots(vec3 p) { // the mirror ball's light on a point of the room
    vec3 d = p - vec3(${BALL.map((v) => v.toFixed(2)).join(', ')}); float far = length(d); d /= far;
    float row = asin(clamp(d.y, -1.0, 1.0)) * 7.6, r = floor(row), n = max(6.0, floor(48.0 * cos((r + 0.5) / 7.6)));
    float col = (atan(d.z, d.x) / 6.28318 + 0.5 + time * ${TURN.toFixed(3)}) * n; vec2 cell = vec2(mod(floor(col), n), r);
    vec2 q = vec2(fract(col), fract(row)) - 0.5; float on = step(0.52, hash(cell)), k = hash(cell + 7.0);
    vec3 c = k < 0.34 ? vec3(1.0, 0.45, 0.8) : k < 0.62 ? vec3(0.4, 0.8, 1.0) : vec3(1.0, 0.93, 0.8);
    c = mix(c, vec3(1.0, 0.72, 0.44), slow); // candle colours
    return c * on * (1.0 - smoothstep(0.1, 0.24, length(q))) * (0.55 + 0.45 * sin(time * 1.3 + k * 40.0)) * 3.4 / (1.0 + 0.16 * far * far);
  }`;
const HERE = 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/** pace: how fast everything goes, 1 = as always. Nothing on the floor or the walls gets brighter and darker more than three times a second, at any pace here (disco.test.js).
 * things: what desk, bar and sofa are multiplied by; neon: the glow on the wall; light: on the people, as in living/light.js; turning: its colours swing slowly. */
export const MOODS = {
  slow: { pace: 0.4, things: '#a5705e', neon: 0.4, light: { key: 0.9, keyTint: 0xffc48c, front: 1.8, frontTint: 0xffcf9e, rim: 2.5, rimTint: 0xff9a5c, room: 1 } },
  lively: { pace: 1.4, things: '#ffffff', neon: 1, light: { key: 0.9, keyTint: 0xffeaf4, front: 2.4, frontTint: 0xffdcd0, rim: 3.4, rimTint: 0xff3fa8, room: 1, turning: true } },
};
const NEON = [[2.15, '#ff3f9e'], [1.86, '#ffa53d'], [1.57, '#3fd4ff']]; // the arches: radius, colour

export function disco({ calm = () => false } = {}) {
  const lamps = [{ at: [0, 2.4, BACK + 0.9], colour: '#ff5fae', power: 1.5, reach: 1.7 }, { at: [-4.2, 1.9, -0.6], colour: '#ffb060', power: 1, reach: 1.3 }, { at: [4.2, 1.7, -1.2], colour: '#a45bff', power: 1.3, reach: 1.6 }, { at: [0, 0.4, 0], colour: '#d85bff', power: 0.8, reach: 2.4 }, { at: [3.8, 2.4, -3.8], colour: '#4fc3ff', power: 1.1, reach: 1.4 }, { at: [-3.8, 2.4, -3.8], colour: '#ff5fae', power: 1.1, reach: 1.4 }];
  const kit = createKit({ sky: '#6a5bb0', soil: '#7a4a9a', all: 0.34, lamps, shadow: 0.5 }), r = seeded(61), time = { value: 0 }, slow = { value: 0 }, lively = { value: 0 }, mid = (FRONT + BACK) / 2;

  // the room: dark walls with a line of light along the bottom and the top. Seen from inside only.
  kit.mesh(new THREE.BoxGeometry(2 * X, H, FRONT - BACK).translate(0, H / 2, mid), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { time, slow, lively }, vertexShader: HERE,
    fragmentShader: `${DOTS} varying vec3 at; void main() {
      if (at.y < 0.002) discard; // the floor is its own
      float up = at.y / ${H.toFixed(1)}, side = smoothstep(${(X - 0.02).toFixed(2)}, ${X.toFixed(2)}, abs(at.x)), along = side > 0.5 ? at.z : at.x;
      vec3 c = mix(vec3(0.03, 0.009, 0.062), vec3(0.01, 0.008, 0.032), up);
      c *= 0.75 + 0.25 * smoothstep(0.0, 0.03, abs(fract(along / 1.05) - 0.5) - 0.02); // panels
      if (up < 0.995) c += vec3(1.0, 0.13, 0.55) * 0.34 * exp(-at.y * 2.6) + vec3(0.16, 0.3, 1.0) * 0.28 * exp(-(${H.toFixed(1)} - at.y) * 2.2) + vec3(1.0, 0.45, 0.75) * (1.0 - smoothstep(0.015, 0.03, abs(at.y - 0.1))) + vec3(0.45, 0.7, 1.0) * (1.0 - smoothstep(0.015, 0.03, abs(at.y - ${(H - 0.12).toFixed(2)})));
      c *= mix(vec3(1.0), vec3(0.62, 0.4, 0.22), slow);
      gl_FragColor = vec4(c + dots(at) * 0.55, 1.0); ${FINISH} }`,
  }), 'room').renderOrder = 6;

  // the floor: 10 by 10 lit squares in the middle, polished black round them
  const floor = kit.mesh(new THREE.PlaneGeometry(2 * X, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, 0, mid), new THREE.ShaderMaterial({
    uniforms: { time, slow, lively }, vertexShader: HERE,
    fragmentShader: `${DOTS} varying vec3 at;
      vec3 tone(float k) { k = fract(k); return k < 0.25 ? mix(vec3(1.0, 0.07, 0.42), vec3(0.62, 0.08, 1.0), k * 4.0) : k < 0.5 ? mix(vec3(0.62, 0.08, 1.0), vec3(0.06, 0.32, 1.0), k * 4.0 - 1.0) : k < 0.75 ? mix(vec3(0.06, 0.32, 1.0), vec3(0.05, 0.8, 0.85), k * 4.0 - 2.0) : mix(vec3(0.05, 0.8, 0.85), vec3(1.0, 0.07, 0.42), k * 4.0 - 3.0); }
      void main() {
        vec3 c = vec3(0.022, 0.014, 0.04) + vec3(0.32, 0.05, 0.2) * exp(-(at.z - ${BACK.toFixed(1)}) * 0.9);
        vec2 t = at.xz / 0.62, cell = floor(t), q = abs(fract(t) - 0.5); float d = max(abs(at.x), abs(at.z));
        if (d < 3.1) {
          float h = hash(cell), beat = time * ${STEPS.toFixed(2)}, step_ = floor(beat), turn = smoothstep(0.0, 0.3, fract(beat));
          float on = mix(hash(cell + step_), hash(cell + step_ + 1.0), turn), ripple = 0.5 + 0.5 * sin(length(cell + 0.5) * 1.25 - time * 2.3);
          vec3 lit = tone(h * 0.35 + 0.04 * time + 0.07 * length(cell)) * (0.1 + 0.62 * on * on + 0.24 * ripple) * (1.0 + 0.3 * lively);
          lit = mix(lit, mix(vec3(1.0, 0.24, 0.12), vec3(1.0, 0.5, 0.16), h) * (0.03 + 0.13 * on * on + 0.04 * ripple), slow);
          float glass = (1.0 - smoothstep(0.455, 0.485, max(q.x, q.y))); c = mix(vec3(0.012), lit * (0.72 + 0.5 * (1.0 - smoothstep(0.0, 0.62, length(q)))), glass);
        } else c += tone(0.1 + 0.04 * time) * 0.28 * exp(-(d - 3.1) * 2.6) * (1.0 - 0.7 * slow);
        c *= mix(vec3(1.0), vec3(1.0, 0.7, 0.5), slow); c += vec3(1.0, 0.56, 0.27) * 0.42 * slow * exp(-0.95 * dot(at.xz, at.xz)); // the soft spot the two dance in
        gl_FragColor = vec4(c + dots(at) * 0.42, 1.0); ${FINISH}
      }`,
  }), 'floor'); floor.renderOrder = 5;
  for (const s of [-1, 1]) kit.add(kit.box(6.32, 0.03, 0.05), '#8a86a0', { at: [0, 0.012, s * 3.13] }).add(kit.box(0.05, 0.03, 6.32), '#8a86a0', { at: [s * 3.13, 0.012, 0] });

  // the mirror ball: every little mirror has its own brightness; it turns on its cord
  const g = new THREE.SphereGeometry(0.29, 30, 20).toNonIndexed(), n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i += 6) { const k = r(); c.set(k < 0.2 ? '#ff9ad0' : k < 0.4 ? '#9adfff' : '#e9e6ff').multiplyScalar(0.22 + 1.5 * r() ** 2.6); for (let j = i; j < Math.min(n, i + 6); j++) col.set([c.r, c.g, c.b], 3 * j); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
  const ball = kit.mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 'ball'); ball.position.set(...BALL);
  kit.add(kit.tube(0.008, 0.008, H - BALL[1] - 0.28, 6), '#6b6880', { at: [BALL[0], (H + BALL[1] + 0.28) / 2, BALL[2]] }).add(kit.tube(0.05, 0.05, 0.05, 12), '#8a87a0', { at: [BALL[0], BALL[1] + 0.3, BALL[2]] }).halo(BALL, 1.7, '#cfc4ff', 0.28);

  // neon arches on the wall, their glow, and the DJ's desk below
  for (const [rad, colour] of NEON) kit.add(new THREE.TorusGeometry(rad, 0.028, 8, 64, Math.PI), colour, { at: [0, 1.0, BACK + 0.09], glow: 1.7 }).add(new THREE.TorusGeometry(rad, 0.012, 6, 64, Math.PI), '#ffffff', { at: [0, 1.0, BACK + 0.115], glow: 1.5 });
  const glow = kit.mesh(new THREE.PlaneGeometry(6.4, 3.8), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, map: paint(640, 380, (q, w, h) => { q.fillStyle = '#000'; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'lighter'; for (const [rad, colour] of NEON) for (const [wide, a] of [[78, 0.03], [62, 0.035], [48, 0.045], [36, 0.055], [24, 0.07], [14, 0.1]]) { q.globalAlpha = a; q.strokeStyle = colour; q.lineWidth = wide; q.beginPath(); q.arc(w / 2, 292, rad * 100, Math.PI, 2 * Math.PI); q.stroke(); } }) }), 'glow of the neon'); glow.position.set(0, 2.02, BACK + 0.05); glow.renderOrder = 1;
  const z = -3.75; kit.under(0, z, 4, 1.9, 0.7).add(new THREE.BoxGeometry(2.7, 1.02, 0.7, 14, 6, 3), '#2a2338', { at: [0, 0.51, z] }).add(kit.box(2.86, 0.05, 0.84), '#4a4262', { at: [0, 1.04, z] });
  for (let i = 0; i < 9; i++) { const up = 0.18 + 0.62 * Math.abs(Math.sin(i * 1.9 + 0.6)); kit.add(kit.box(0.19, up, 0.02), ['#ff3f9e', '#b45bff', '#3fd4ff'][i % 3], { at: [-1.16 + 0.29 * i, 0.1 + up / 2, z + 0.36], glow: 1.15 }); }
  for (const s of [-1, 1]) kit.add(kit.box(0.52, 0.07, 0.46), '#3a3550', { at: [s * 0.78, 1.1, z] }).add(kit.tube(0.19, 0.19, 0.025, 32), '#16141f', { at: [s * 0.8, 1.15, z] }).add(kit.tube(0.065, 0.065, 0.03, 20), s > 0 ? '#ffa53d' : '#3fd4ff', { at: [s * 0.8, 1.152, z], glow: 1.1 }).add(kit.box(0.02, 0.02, 0.24), '#d9d6e6', { at: [s * 0.8 + 0.2, 1.175, z - 0.02], turn: [0, 0.35, 0] });
  kit.add(kit.box(0.5, 0.09, 0.42), '#3a3550', { at: [0, 1.11, z] }); for (let i = 0; i < 12; i++) kit.add(kit.ball(0.013, 6), ['#ff5fae', '#7dff9a', '#ffe08a'][i % 3], { at: [-0.18 + 0.12 * (i % 4), 1.165, z - 0.12 + 0.12 * Math.floor(i / 4)], glow: 1.5 });
  kit.add(kit.box(0.44, 0.3, 0.02), '#8a87a0', { at: [0.34, 1.33, z - 0.24], turn: [-0.25, 0.1, 0] });
  // loudspeakers in the corners
  for (const s of [-1, 1]) { const inside = { at: [s * 4.3, 0, -3.9], turn: [0, -s * 0.5, 0] }; kit.under(s * 4.3, -3.9, 1.7, 1.6, 0.7); for (const [y, h, w] of [[0, 1.05, 1], [1.07, 0.95, 0.9]]) { kit.add(new THREE.BoxGeometry(w, h, 0.75, 5, 5, 3), '#2b2740', { at: [0, y + h / 2, 0], inside }).add(kit.ring(0.34, 0.02, 30), s > 0 ? '#3fd4ff' : '#ff3f9e', { at: [0, y + h / 2, 0.385], inside, glow: 1.3 }).add(kit.turned([[0.001, 0.03], [0.12, 0.05], [0.33, 0]], 28), '#4a4460', { at: [0, y + h / 2, 0.38], turn: [Math.PI / 2, 0, 0], inside }).add(kit.ball(0.1, 14), '#6b6488', { at: [0, y + h / 2, 0.4], size: [1, 1, 0.45], inside }); } }

  // the bar on the left: a lit counter, bottles before a bright wall, stools
  { const inside = { at: [-X + 0.05, 0, -0.7], turn: [0, Math.PI / 2, 0] }; kit.under(-4.2, -0.7, 1.7, 4.6, 0.6).add(new THREE.BoxGeometry(3.9, 1.05, 0.5, 20, 5, 2), '#3a2440', { at: [0, 0.525, 1.05], inside }).add(kit.box(4.05, 0.06, 0.66), '#5a4468', { at: [0, 1.08, 1.05], inside }).add(kit.box(3.9, 0.03, 0.02), '#ffa53d', { at: [0, 0.99, 1.32], inside, glow: 1.6 }).add(kit.box(3.9, 0.03, 0.02), '#ff3f9e', { at: [0, 0.12, 1.31], inside, glow: 1.5 });
    kit.sheet(new THREE.PlaneGeometry(3.7, 1.5), paint(512, 208, (q, w, h) => { q.fillStyle = '#3a1430'; q.fillRect(0, 0, w, h); for (const y of [h * 0.3, h * 0.78]) for (let x = 0; x <= w; x += 32) soft(q, x, y, 74, '255,150,70', 0.42); }), { at: [0, 1.95, 0.02], glow: 1 }).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-X + 0.05, 0, -0.7));
    for (const y of [1.3, 1.98]) { kit.add(kit.box(3.7, 0.035, 0.24), '#6b4468', { at: [0, y, 0.14], inside }); for (let x = -1.72; x < 1.75; x += 0.115 + 0.05 * r()) { const h = 0.24 + 0.12 * r(), k = Math.floor(r() * 6); kit.add(kit.turned([[0.001, 0], [0.036, 0], [0.036, h * 0.62], [0.013, h * 0.82], [0.013, h * 1.12], [0.001, h * 1.12]], 10), ['#4fbf8a', '#d9465a', '#ffb347', '#5a9ae0', '#f1e6d0', '#a45bd0'][k], { at: [x, y + 0.018, 0.14], inside, glow: 0.6 + 0.3 * r() }); } }
    for (const x of [-1.35, -0.45, 0.45, 1.35]) { kit.under(-X + 1.75, -0.7 - x, 0.6, 0.6, 0.5).add(kit.tube(0.18, 0.17, 0.08, 22), '#d8467f', { at: [x, 0.78, 1.7], inside }).add(kit.tube(0.022, 0.022, 0.72, 10), '#b9b5cc', { at: [x, 0.38, 1.7], inside }).add(kit.turned([[0.001, 0.03], [0.17, 0.012], [0.18, 0], [0.001, 0]], 20), '#b9b5cc', { at: [x, 0, 1.7], inside }).add(kit.ring(0.12, 0.01, 18), '#b9b5cc', { at: [x, 0.3, 1.7], turn: [Math.PI / 2, 0, 0], inside }); }
  }
  // a round sofa on the right with a small table
  { const at = [4.05, 0, -0.6]; kit.under(at[0], at[2], 2.6, 3, 0.65); const N = 9; for (let i = 0; i < N; i++) { const a = -1.15 + (2.3 * i) / (N - 1), x = at[0] - 0.35 + 1.22 * Math.cos(a), zz = at[2] + 1.35 * Math.sin(a), turn = -a - Math.PI / 2, inside = { at: [Math.min(x, X - 0.4), 0, zz], turn: [0, turn, 0] }; kit.add(new THREE.BoxGeometry(0.47, 0.4, 0.62, 3, 3, 3), '#8a2a6a', { at: [0, 0.24, 0], inside }).add(kit.box(0.44, 0.06, 0.6), '#c04a94', { at: [0, 0.46, 0.02], inside }).add(new THREE.BoxGeometry(0.46, 0.55, 0.14, 3, 3, 1), '#a03a7e', { at: [0, 0.68, -0.27], inside }).add(kit.ball(0.018, 6), '#ffd0ea', { at: [0, 0.74, -0.195], inside }); }
    kit.add(kit.tube(0.36, 0.36, 0.03, 30), '#e9e4f5', { at: [3.95, 0.52, at[2]] }).add(kit.tube(0.03, 0.03, 0.5, 10), '#b9b5cc', { at: [3.95, 0.26, at[2]] }).add(kit.tube(0.2, 0.2, 0.02, 22), '#b9b5cc', { at: [3.95, 0.012, at[2]] });
    for (const [dx, dz, colour] of [[-0.12, 0.1, '#ff8a5c'], [0.14, -0.06, '#5fe0d0'], [0.02, -0.2, '#ffd23f']]) kit.add(kit.turned([[0.001, 0], [0.04, 0], [0.005, 0.01], [0.005, 0.09], [0.07, 0.17]], 16), colour, { at: [3.95 + dx, 0.536, at[2] + dz], glow: 0.85 }); }
  // behind the viewer: an exit, and a wall of records
  kit.add(kit.box(1.1, 2.15, 0.06), '#241c38', { at: [1.8, 1.075, FRONT - 0.04] }).add(kit.box(0.62, 0.2, 0.06), '#3dff9a', { at: [1.8, 2.4, FRONT - 0.05], glow: 1.1 });
  for (let i = 0; i < 12; i++) { const x = -3.9 + 0.78 * (i % 6), y = 1.45 + 0.8 * Math.floor(i / 6); kit.add(kit.tube(0.32, 0.32, 0.02, 32), '#2a2540', { at: [x, y, FRONT - 0.05], turn: [Math.PI / 2, 0, 0] }).add(kit.tube(0.12, 0.12, 0.03, 24), ['#ff3f9e', '#3fd4ff', '#ffa53d', '#b45bff'][i % 4], { at: [x, y, FRONT - 0.055], turn: [Math.PI / 2, 0, 0], glow: 1 }); }

  const heads = beams(kit, [['#ff3f9e', -3.1, 3.6, -3.1], ['#3fd4ff', 3.1, 3.6, -3.1], ['#ffa53d', 1.5, 3.6, -3.9], ['#b45bff', -3.4, 3.6, 2.6], ['#3fd4ff', 3.4, 3.6, 2.6]], { long: 4.6, wide: 0.55, strength: 0.42 });
  const spot = heads[0].clone(), cone = spot.children[0]; cone.material = kit.keep(cone.material.clone()); cone.material.uniforms.colour.value.set('#000000'); spot.position.set(0, 4.3, -0.7); spot.rotation.set(-0.16, 0, 0); spot.scale.set(2.3, 1, 2.3); spot.visible = false; kit.group.add(spot); // from above on the two
  kit.done(); let t = 0, want = null;
  const rays = heads.map((o) => o.children[0].material.uniforms.colour.value), own = rays.map((q) => q.clone()), WARM = ['#ff9a54', '#ff6f5a', '#ffb060'].map((q) => new THREE.Color(q)), things = kit.group.getObjectByName('things').material.color, dim = new THREE.Color(MOODS.slow.things), white = new THREE.Color('#ffffff');
  function shine() {
    const s = slow.value, l = lively.value; things.copy(white).lerp(dim, s); ball.material.color.set('#ffffff').lerp(WARM[2], 0.55 * s); glow.material.color.setScalar(1 - s * (1 - MOODS.slow.neon)); if (kit.glow) kit.glow.material.opacity = 1 - 0.45 * s;
    rays.forEach((q, i) => { q.copy(own[i]); if (l) q.offsetHSL(0.16 * l * Math.sin(t * 0.5 + i * 1.9), 0, 0); if (s) q.lerp(WARM[i % 3], s).multiplyScalar(1 - 0.55 * s); });
    spot.visible = s > 0.01; cone.material.uniforms.colour.value.set('#ffb070').multiplyScalar(0.85 * s);
  }
  /** Towards the mood; at once with "reduce motion". */
  function change(dt) {
    let far = 0; for (const [q, name] of [[slow, 'slow'], [lively, 'lively']]) { const to = want === name ? 1 : 0, d = to - q.value; q.value = Math.abs(d) < 0.004 ? to : q.value + d * (1 - Math.exp(-2.2 * dt)); far += Math.abs(d); }
    if (far || lively.value) shine();
  }
  const swing = () => heads.forEach((o, i) => { o.rotation.z = -o.position.x * 0.09 + 0.36 * Math.sin(t * 0.8 + i * 1.7); o.rotation.x = -o.position.z * 0.07 + 0.3 * Math.sin(t * 0.65 + i * 1.1); }); swing();
  const place = {
    group: kit.group, background: '#0b0714', fog: ['#1a0c2a', 14, 40], light: { key: 0.9, keyTint: 0xffeaf4, front: 2.4, frontTint: 0xffdcd0, rim: 3, rimTint: 0xff5fc0, room: 1 }, dispose: kit.dispose,
    update(dt) { if (calm()) return; t += dt * (1 + slow.value * (MOODS.slow.pace - 1) + lively.value * (MOODS.lively.pace - 1)); time.value = t; change(dt); ball.rotation.y = -t * 0.14; swing(); },
    /** 'slow', 'lively' or null: the light of this place is new afterwards; party.js (`mood`) hands it on. */
    mood(name) { want = Object.hasOwn(MOODS, name ?? '') ? name : null; place.light = want ? MOODS[want].light : usual; if (calm()) change(Infinity); },
  };
  const usual = place.light;
  return place;
}
