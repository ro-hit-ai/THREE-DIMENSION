// An open car for two (the ride in the avatar world). In metres: the wheels stand on y = 0, the front is +z, the middle is x = z = 0. It is made in
// code like the places (kit.js): the light on it is worked out once, and the shine of the paint is a few lines in its own material, so it needs no lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createKit, pipe, smooth } from './kit.js';
import { whole as finish } from './ahead.js';
import { SHAPES } from './carModels.js';

/** Of the first one, the classic; the others are a little larger (carModels.js). size: for keeping it off things; floor: where the feet are, so put the avatar into a group at y = car.floor and let it sit CAR.sit high. */
export const CAR = { width: 1.86, length: 3.82, height: 1.27, floor: 0.16, sit: 0.34, wheel: 0.31, front: 1.18, rear: -1.14, track: 0.71, most: 0.55 };
const { floor: FLOOR, most: MOST } = CAR;
const IN = -0.72, OUT = 0.64; // the cockpit is from IN to OUT
const SEAT = { x: 0.36, y: 0.5, z: -0.28 };
/** The big screen on the dashboard: its middle, size (metres, 16 by 9) and how far it leans back. */
export const SCREEN = Object.freeze({ y: 1.0, z: 0.5, w: 0.4, h: 0.225, lean: 0.22 });

// ---- the body: its outline at every z
function bodyOf(m) {
  const axles = [m.front, m.rear], WY = m.r - m.lift, end = (z) => (z > 0 ? m.nose : -m.tail);
  const ends = (z) => { const e = Math.min(1, Math.max(0, (Math.abs(z) - end(z) + m.round) / m.round)); return Math.sqrt(1 - (0.93 * e) ** 2); };
  const wide = (z) => m.half * (1 - m.taper * Math.max(0, (Math.abs(z) - 0.9) / (end(z) - 0.9)) ** 2.4) * (1 - 0.28 * m.soft * (1 - ends(z)));
  const low = (z) => 1 - 0.65 * m.soft * (1 - ends(z)), belt = (z) => 0.5 + (m.belt(z) - 0.5) * low(z), ridge = (z) => 0.5 + (m.ridge(z) - 0.5) * low(z);
  function sill(z) { let y = m.sill + 0.1 * smooth(end(z) - 0.36, end(z), Math.abs(z)); for (const a of axles) { const d = Math.abs(z - a); if (d < m.arch) y = Math.max(y, WY + Math.sqrt(m.arch ** 2 - d ** 2)); } return y; }
  const bulge = (y) => 0.035 * Math.min(1.6, Math.abs((y - 0.56) / 0.2) ** 2);
  /** Right half of the outline, from the sill up over the shoulder; `closed`: on to the middle of the bonnet. */
  function outline(z, closed) {
    const w = wide(z), from = sill(z), top = belt(z), out = [], corner = 0.07, x1 = w - 0.035 - corner;
    const over = Math.max(from, Math.min(0.7, top - corner - 0.012)); // above the arches the rows run straight on
    for (let i = 0; i <= 7; i++) { const y = i < 7 ? from + (over - from) * (i / 6) : top - corner; out.push([w - bulge(y), y]); }
    const x0 = out.at(-1)[0]; for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); out.push([x1 + (x0 - x1) * Math.cos(a), top - corner + corner * Math.sin(a)]); }
    if (closed) for (let i = 1; i <= 8; i++) { const t = i / 8; out.push([x1 * (1 - t), top + (ridge(z) - top) * smooth(0, 1, t * 0.5 + 0.5 * t * t)]); }
    return out;
  }
  /** The z of all outlines from a to b: closer together round a wheel and at the ends. */
  function stations(a, b) {
    const all = new Set([a, b]); for (let i = 1; i < 14; i++) all.add(a + (b - a) * (i / 14));
    for (const w of axles) { for (let i = 0; i <= 18; i++) all.add(w + m.arch * Math.cos((i / 18) * Math.PI)); all.add(w + m.arch + 0.004); all.add(w - m.arch - 0.004); }
    for (let i = 0; i < 9; i++) { const k = m.round * (1 - Math.sin((i / 8) * (Math.PI / 2))); all.add(m.nose - k); all.add(m.tail + k); }
    const zs = [...all].filter((z) => z >= a && z <= b).sort((x, y) => x - y); return zs.filter((z, i) => !i || z - zs[i - 1] > 0.002);
  }
  const whole = (z) => { const h = outline(z, true); return [...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; };
  return { wide, belt, ridge, outline, stations, whole, at: (z, y) => wide(z) - bulge(y) };
}
/** A skin over outlines, one at each z; `caps`: also flat ends. */
function skin(zs, at, caps = false) {
  const rows = zs.map(at), n = rows[0].length, pos = [], index = [];
  rows.forEach((row, i) => row.forEach(([x, y]) => pos.push(x, y, zs[i])));
  for (let i = 0; i < zs.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + n; index.push(a, a + 1, b, a + 1, b + 1, b); }
  if (caps) for (const [i, turn] of [[0, 1], [zs.length - 1, 0]]) { const at0 = pos.length / 3, mid = (rows[i][0][1] + rows[i][n >> 1][1]) / 2; pos.push(0, mid, zs[i]); rows[i].forEach(([x, y]) => pos.push(x, y, zs[i])); for (let k = 1; k <= n; k++) { const a = at0 + k, b = at0 + (k % n) + 1; index.push(at0, ...(turn ? [b, a] : [a, b])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** The sky and the evening light on paint, chrome and glass. The corner's `gloss`: 0 dull, up to 0.5 paint, 1 a mirror. */
function shiny(options) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...options });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float gloss; varying float vGloss; varying vec3 vAt, vOut;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vGloss = gloss; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGloss; varying vec3 vAt, vOut;\nvoid main() {').replace('#include <opaque_fragment>', `
      vec3 look = normalize(vAt - cameraPosition), n = faceforward(normalize(vOut), look, normalize(vOut)), r = reflect(look, n);
      float f = mix(0.04 + 0.96 * pow(1.0 - abs(dot(look, n)), 5.0), 1.0, smoothstep(0.5, 1.0, vGloss) * 0.85) * smoothstep(0.0, 0.3, vGloss);
      vec3 seen = mix(vec3(0.16, 0.13, 0.17), mix(vec3(1.0, 0.80, 0.70), vec3(0.42, 0.50, 0.85), smoothstep(0.05, 0.7, r.y)), smoothstep(-0.06, 0.06, r.y));
      float spot = pow(max(dot(r, normalize(vec3(-0.45, 0.8, 0.4))), 0.0), 70.0) * smoothstep(0.0, 0.3, vGloss);
      outgoingLight = mix(outgoingLight, seen, f) + vec3(1.0, 0.92, 0.82) * spot * 0.7; diffuseColor.a = min(1.0, diffuseColor.a + (f + spot) * 0.6);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'car shine';
  return m;
}

/**
 * colour: of the paint; model: a name in SHAPES (carModels.js). Returns { group, model, floor, seats, steer, roll, paint, windscreen, screen, dispose, wheelAt }.
 * seats: [driver, passenger], where they sit: x, z, and y = the top of the cushion. The driver sits on the right, for streets where one keeps left.
 * paint(colour): in another colour, at once.
 * steer(angle): of the front wheels in radians, more than 0 = to the left (+x); roll(metres): how far it has gone since the last call, back is less than 0.
 * wheelAt: the steering wheel { x, y, z, radius, tilt }, for the driver's hands.
 * screen: the big screen on the dashboard, between the two: set(texture) shows a picture or a video on it (world/carScreen.js), set(null) turns it off.
 */
/** In small pieces, for places/ahead.js. */
export function* carInSteps({ colour = '#d6463c', model = 'classic' } = {}) {
  const m = SHAPES[model] ?? SHAPES.classic, body = bodyOf(m), { outline, stations, whole } = body, { nose: NOSE, tail: TAIL, front: FRONT, rear: REAR, track: TRACK, r: R, lift } = m, more = m.half - SHAPES.classic.half;
  const kit = createKit({ sky: '#eee9f6', soil: '#75656f', all: 0.82, sun: { from: [0, 1, 0.12], colour: '#ffe9d2', power: 0.26 } }), group = kit.group, shine = []; group.name = 'car';
  const cream = m.walls, tan = m.seats, dark = '#23222b', steel = m.metal, WOOD = '#7a4a2c', DEEP = '#643a22', cushion = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, r < 0.025 ? 1 : 3, r);
  /** Into a geometry list of its own, with its gloss. */
  function polish(list, g, c, gloss, o = {}) {
    kit.place(g, o); if (o.inside) kit.place(g, o.inside); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    kit.bake(g, c, o); g.deleteAttribute('uv'); g.setAttribute('gloss', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(gloss), 1)); list.push(g);
  }
  const join = (list) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); return g; };
  const paint = (g, o) => polish(shine, g, colour, 0.4, o), chrome = (g, o) => polish(shine, g, steel, 0.95, o);

  // paint
  paint(skin(stations(OUT, NOSE), whole, true)); paint(skin(stations(TAIL, IN), whole, true));
  yield; const side = stations(IN, OUT); paint(skin(side, (z) => outline(z, false))); paint(skin(side, (z) => outline(z, false).reverse().map(([x, y]) => [-x, y])));
  yield;
  // inside: floor, walls, seats
  const tub = [[0.74, 0.785], [0.735, 0.74], [0.725, 0.5], [0.71, 0.24], [0.66, FLOOR], [0, FLOOR]], room = [...tub.map(([x, y]) => [x && x + more, y]), ...tub.map(([x, y]) => [x && x + more, y]).slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  kit.add(skin([IN, -0.3, 0.2, OUT], () => room), cream, { floor: false, tint: (c, p) => { if (p.y < 0.25) c.set('#4a3a3a'); } });
  kit.add(kit.box(1.44 + 2 * more, 0.58, 0.02), cream, { at: [0, 0.47, OUT - 0.02], floor: false, tint: (c) => c.multiplyScalar(0.45) }).add(kit.box(1.48 + 2 * more, 0.66, 0.02), tan, { at: [0, 0.49, IN + 0.02], floor: false });
  const under = Math.min(0.68, body.ridge(FRONT + 0.52) - 0.08); kit.add(kit.box(0.9, under - 0.24, 1.0), '#121217', { at: [0, (under + 0.24) / 2, FRONT + 0.02], floor: false }).add(kit.box(0.9, 0.44, 0.95), '#121217', { at: [0, 0.46, REAR - 0.11], floor: false }).add(kit.box(1.4 + 2 * more, 0.04, 1.3), dark, { at: [0, FLOOR - 0.03, -0.04] });
  for (const z of [0.7, -0.745]) kit.add(kit.box(1.46 + 2 * more, 0.46, 0.03), '#121217', { at: [0, 0.42, z], floor: false }); // behind the wheels one sees no daylight
  for (const s of [-1, 1]) {
    const x = s * SEAT.x; kit.add(cushion(0.54, 0.2, 0.52, 0.06), tan, { at: [x, SEAT.y - 0.1, SEAT.z + 0.03], floor: false }).add(kit.box(0.46, 0.16, 0.42), dark, { at: [x, 0.24, SEAT.z + 0.02] });
    kit.add(cushion(0.54, 0.6, 0.13, 0.06), tan, { at: [x, 0.76, -0.51], turn: [-0.14, 0, 0], floor: false });
    for (const k of [-0.135, 0, 0.135]) kit.add(cushion(0.128, 0.4, 0.05, 0.024), tan, { at: [x + k, 0.74, -0.452], turn: [-0.14, 0, 0], floor: false });
    { const w = 0.225, back = { at: [x, 0.76, -0.51], turn: [-0.14, 0, 0] }, edge = [[-w, -0.2], [-w, 0.18], [-w + 0.055, 0.24], [w - 0.055, 0.24], [w, 0.18], [w, -0.2]]; kit.add(pipe(edge.map(([a, b]) => [a, b, -0.066]), 0.006, 4, 14), m.seam, { inside: back, floor: false }); } // piping, seen from behind
    yield;
    // along each side: the door and its handle, and the step
    chrome(cushion(0.02, 0.022, 0.13, 0.009), { at: [s * (0.848 + more), 0.7, -0.36] });
    for (const z of [-0.47, 0.5]) kit.add(pipe([[0.812, 0.255], [0.842, 0.5], [0.838, 0.68], [0.8, 0.782]].map(([x, y]) => [s * (x + more), y, z]), 0.0045, 5, 12), dark, { floor: false });
    kit.add(cushion(0.05, 0.05, 1.42, 0.02), dark, { at: [s * (0.795 + more), 0.2, 0.02], floor: false });
  }
  yield; m.trim({ kit, paint, chrome, cushion, body, m, dark });
  yield;
  // the dashboard with two dials, gear stick
  kit.add(cushion(1.4 + 2 * more, 0.17, 0.2, 0.06), dark, { at: [0, 0.79, 0.54], floor: false }).add(kit.box(1.3 + 2 * more, 0.105, 0.02), WOOD, { at: [0, 0.79, 0.441], floor: false }); // padded above, wood toward the two
  kit.add(kit.box(0.44, 0.078, 0.012), DEEP, { at: [SEAT.x, 0.788, 0.431], floor: false }); chrome(kit.ball(0.011, 8), { at: [SEAT.x, 0.808, 0.422] }); // the glove box
  kit.add(kit.box(0.17, 0.05, 0.012), dark, { at: [0, 0.8, 0.431], floor: false }).add(kit.box(0.1, 0.016, 0.004), '#ffc684', { at: [0, 0.805, 0.4235], floor: false, glow: 1.05 }); for (const k of [-0.068, 0.068]) chrome(kit.tube(0.012, 0.012, 0.018, 10), { at: [k, 0.803, 0.42], turn: [Math.PI / 2, 0, 0] }); // the radio
  // between the seats, and along the doors
  kit.add(cushion(0.15, 0.15, 1.02, 0.024), tan, { at: [0, 0.23, 0.06], floor: false }).add(cushion(0.13, 0.06, 0.36, 0.024), tan, { at: [0, 0.4, -0.3], floor: false }).add(kit.box(0.11, 0.12, 0.32), dark, { at: [0, 0.34, -0.3], floor: false });
  for (const s of [-1, 1]) { const x = s * (0.7 + more); kit.add(cushion(0.05, 0.055, 0.62, 0.022), tan, { at: [x, 0.6, 0.0], floor: false }).add(kit.box(0.016, 0.2, 0.86), tan, { at: [s * (0.714 + more), 0.44, 0.02], floor: false }).add(kit.box(0.012, 0.022, 0.98), WOOD, { at: [s * (0.728 + more), 0.715, 0.02], floor: false }); chrome(kit.box(0.014, 0.016, 0.1), { at: [s * (0.716 + more), 0.67, 0.24] }); }
  for (const k of [-0.07, 0.07]) { kit.add(kit.tube(0.05, 0.05, 0.02, 20), '#1d1a1e', { at: [k - SEAT.x, 0.8, 0.434], turn: [Math.PI / 2, 0, 0], floor: false }).add(kit.box(0.005, 0.04, 0.004), '#ffd9a0', { at: [k - SEAT.x + 0.008, 0.813, 0.422], turn: [0, 0, -0.5], floor: false, glow: 1.1 }); chrome(kit.ring(0.051, 0.006, 20), { at: [k - SEAT.x, 0.8, 0.424] }); }
  chrome(pipe([[0, 0.16, 0.2], [0, 0.35, 0.19], [0, 0.47, 0.15]], 0.009, 6, 8)); kit.add(kit.ball(0.026, 10), WOOD, { at: [0, 0.485, 0.145], floor: false }).add(kit.cone(0.05, 0.09, 12), dark, { at: [0, 0.34, 0.19], floor: false });
  yield;
  // windscreen
  const pane = (s, v) => [s * (0.69 - 0.09 * v), 0.885 - 0.085 * s * s * (1 - v) + (CAR.height + m.glass - 0.015 - 0.885 - 0.03 * s * s) * v, 0.735 - 0.12 * s * s - 0.24 * v], glass = [], N = 12, at = [], index = [];
  for (let j = 0; j <= 3; j++) for (let i = 0; i <= N; i++) { at.push(...pane((2 * i) / N - 1, j / 3)); if (i < N && j < 3) { const a = j * (N + 1) + i, b = a + N + 1; index.push(a, a + 1, b, a + 1, b + 1, b); } }
  const front = new THREE.BufferGeometry(); front.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); front.setIndex(index); front.computeVertexNormals(); polish(glass, front, '#cfe2ee', 0.3);
  const row = (v) => Array.from({ length: 9 }, (_, i) => pane(i / 4 - 1, v)); const frame = [], rod = (g) => polish(frame, g, steel, 0.95); for (const v of [0, 1]) rod(pipe(row(v), 0.012, 6, 24)); for (const s of [-1, 1]) rod(pipe([pane(s, 0), pane(s, 0.5), pane(s, 1)], 0.014, 6, 8));

  yield;
  // the wheels: they turn, so their light is the same from all sides
  const even = createKit({ sky: '#ffffff', soil: '#ffffff', all: 0.9 }), hubs = [], O = { floor: false }, side1 = { floor: false, turn: [0, 0, -Math.PI / 2] };
  const rim0 = m.rim, W = [0.05, 0.03, 0.016][m.spokes < 7 ? 0 : m.spokes < 10 ? 1 : 2];
  polish(hubs, even.turned([[rim0, -0.085], [R - 0.04, -0.1], [R - 0.01, -0.082], [R, -0.045], [R, 0.045], [R - 0.01, 0.082], [R - 0.04, 0.1], [rim0, 0.085]], 36), '#25242c', 0, side1);
  if (m.band) for (const d of [1, -1]) polish(hubs, even.turned([[R - 0.048, d * 0.1], [R - 0.034, d * 0.1005], [R - 0.034, d * 0.097]], 36), '#e8e2d6', 0, side1);
  if (m.knobs) for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI; for (const s of [-1, 1]) polish(hubs, even.box(0.07, 0.03, 0.05), '#1c1b22', 0, { ...O, at: [s * 0.05, (R - 0.011) * Math.cos(a + s * 0.065), (R - 0.011) * Math.sin(a + s * 0.065)], turn: [a + s * 0.065, 0, 0] }); }
  polish(hubs, even.tube(rim0 + 0.006, rim0 + 0.006, 0.13, 28), '#2c2c35', 0, side1);
  for (const s of [-1, 1]) {
    polish(hubs, even.ring(rim0, 0.012, 32), steel, 0.95, { ...O, at: [s * 0.075, 0, 0], turn: [0, Math.PI / 2, 0] }); polish(hubs, even.ball(0.055, 14), steel, 0.95, { ...O, at: [s * 0.07, 0, 0], size: [0.5, 1, 1] });
    for (let i = 0; i < m.spokes; i++) { const a = (i / m.spokes) * 2 * Math.PI, far = (rim0 + 0.04) / 2; polish(hubs, even.box(0.018, rim0 - 0.04, W), steel, 0.95, { ...O, at: [s * 0.072, far * Math.cos(a), far * Math.sin(a)], turn: [a, 0, 0] }); }
  }
  yield; const gloss = shiny(), one = join(hubs), two = mergeGeometries([one.clone().translate(-TRACK, 0, 0), one.clone().translate(TRACK, 0, 0)]);
  const painted = kit.mesh(join(shine), gloss, 'paint').geometry, lightOn = Float32Array.from(painted.attributes.color.array), was = new THREE.Color(colour); const rim_ = kit.mesh(join(frame), gloss, 'windscreen');
  const back = kit.mesh(two, gloss, 'rear wheels'); back.position.set(0, R - lift, REAR);
  const fronts = [-1, 1].map((s) => { const o = kit.mesh(one, gloss, 'front wheel'); o.position.set(s * TRACK, R - lift, FRONT); o.rotation.order = 'YXZ'; return o; });

  yield;
  // the steering wheel, in a holder that is tilted to the driver
  const wheelAt = { x: -SEAT.x, y: 0.9, z: 0.21, radius: 0.165, tilt: 0.42 }, holder = new THREE.Group(), rim = [];
  polish(rim, kit.ring(wheelAt.radius, 0.013, 36), WOOD, 0.25, O); polish(rim, kit.ball(0.034, 14), steel, 0.95, { ...O, size: [1, 1, 0.5] }); for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) polish(rim, kit.box(0.016, 0.15, 0.007), steel, 0.95, { ...O, at: [-0.082 * Math.sin(a), 0.082 * Math.cos(a), 0], turn: [0, 0, a] });
  holder.position.set(wheelAt.x, wheelAt.y, wheelAt.z); holder.rotation.x = wheelAt.tilt; const hand = kit.mesh(join(rim), gloss, 'steering wheel'); group.add(holder); holder.add(hand);
  kit.add(pipe([[wheelAt.x, wheelAt.y, wheelAt.z], [wheelAt.x, wheelAt.y - 0.3 * Math.sin(wheelAt.tilt), wheelAt.z + 0.3 * Math.cos(wheelAt.tilt)]], 0.02, 8, 2), dark, { floor: false });

  // the big screen on the dashboard, between the two, leaning back a little: 16 by 9, its picture lit by itself (it is a screen)
  const screen = new THREE.Group(); screen.name = 'screen'; screen.position.set(0, SCREEN.y, SCREEN.z); screen.rotation.set(-SCREEN.lean, Math.PI, 0, 'YXZ'); // facing the two (-z)
  const glassOff = new THREE.MeshBasicMaterial({ color: '#0b0d12' }), shown = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), glassOff); face.name = 'screen picture'; face.position.z = 0.0095;
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(SCREEN.w + 0.024, SCREEN.h + 0.024, 0.018, 2, 0.008), new THREE.MeshBasicMaterial({ color: '#141519' }));
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: '#1c1d22' })); foot.position.set(0, -SCREEN.h / 2 - 0.02, -0.012);
  screen.add(bezel, face, foot); group.add(screen);

  yield; const long = NOSE - TAIL, mid = (NOSE + TAIL) / 2; kit.under(0, mid, 2.5 + 2 * more, long + 1.18, 0.85).under(0, mid, 1.9 + 2 * more, long + 0.18, 0.6); kit.done();
  const shade = group.children.find((o) => o.name === 'shadow'); group.remove(shade); // the ground it drives on has its own
  const sheet = kit.mesh(join(glass), shiny({ transparent: true, opacity: 0.1, depthWrite: false }), 'glass'); sheet.renderOrder = 2;

  // a car that stands higher is lifted as a whole; its dark spot stays on the ground
  const all = new THREE.Group(); all.name = 'car'; all.add(group); group.position.y = lift; group.children.find((o) => o.name === 'under').position.y = -lift;
  let far = 0;
  return {
    group: all, model, floor: FLOOR + lift, wheelAt: { ...wheelAt, y: wheelAt.y + lift }, seats: [-1, 1].map((s) => ({ x: s * SEAT.x, y: SEAT.y + lift, z: SEAT.z })),
    steer(angle) { const a = Math.min(MOST, Math.max(-MOST, angle || 0)); for (const o of fronts) o.rotation.y = a; hand.rotation.z = -2.6 * a; },
    roll(metres) { if (!Number.isFinite(metres)) return; far = (far + metres / R) % (2 * Math.PI); back.rotation.x = far; for (const o of fronts) o.rotation.x = far; },
    /** Another paint: the light worked out on it stays, only its colour changes. Chrome is left alone. */
    paint(c) {
      const to = new THREE.Color(c), { color, gloss: g } = painted.attributes, by = [to.r / was.r, to.g / was.g, to.b / was.b];
      for (let i = 0; i < g.count; i++) if (g.getX(i) < 0.5) for (let k = 0; k < 3; k++) color.array[3 * i + k] = lightOn[3 * i + k] * by[k];
      color.needsUpdate = true;
    },
    /** For a photo from the front: with or without the windscreen, whose frame would run across the two. */
    windscreen(on) { sheet.visible = rim_.visible = on; },
    screen: { group: screen, picture: face, set(texture) { if (texture) { shown.map = texture; shown.needsUpdate = true; face.material = shown; } else face.material = glassOff; } },
    dispose() { even.dispose(); kit.dispose(); screen.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); glassOff.dispose(); shown.dispose(); all.removeFromParent(); },
  };
}
export const createCar = (o) => finish(carInSteps(o));
