// The old city under the clouds (docs/STORY.md): a lane nobody has walked for sixty years. Plants on the walls, one car, a bus stop, a wet road. Its street lamps can wake: so their light is not
// worked out while building, as in the other places, but in one shader that all solid things share (MOST lamps, each a place and a strength).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FINISH, createKit, dome, fade, grain, paint, pipe, seeded, smooth, soft, strip } from '../../places/kit.js';
import { air, hills, lights } from './heights.js';
import { meetingPlace } from './meetingPlace.js';

const KERB = 2.15, WALL = 4.3, END = -37, HIGH = 3.62, MOST = 9; // half the road, half the lane; where a house closes it; the lamps' height; how many lights there are
const POSTS = [[-1, -6.4], [1, -9.6], [-1, -13.6], [1, -18], [-1, -22.4], [1, -26.6], [-1, -30.8]]; // side and z; the first four are l1 to l4
const LION = 7, GLOW = 8, ALLEY = [5.4, 1.5, -13.4]; // the two lights that are not lamps: on Noor's place, and where he hides
const BENCH = [-2.5, -2.1, 0.95]; // 1934: where it stands, and how it is turned
const EVER = { eye: [0, 2.05, 5.2], at: [0, 1.62, -2], seats: undefined, beside: undefined, far: undefined };
const DAWN = { eye: [-0.45, 1.85, 5.4], at: [-1.15, 1.2, -2], seats: { me: [-2.27, 0.11, -2.38, 0.8], them: [-2.75, 0.11, -1.72, 0.95] }, beside: [-0.95, -1.7, 0.25], far: [0.3, -33] }; // on the bench, the end of the street in sight
const WARM = '#ffb765', GOLD = '#ffae42', NAMES = ['l1', 'l2', 'l3', 'l4'];
const headOf = ([side, z]) => [side * (KERB - 0.12), HIGH, z];

/** The light of the place, for everything solid. wet: it mirrors the lamps; small: small shapes, whose light is worked out at their corners only, which is much cheaper. */
function stone(own, { map = null, wet = false, see = false, small = false } = {}) {
  const base = `vec3 light = day * (mix(vec3(0.075, 0.088, 0.10), vec3(0.23, 0.28, 0.335), 0.5 + 0.5 * n.y) + vec3(0.30, 0.38, 0.47) * max(0.0, dot(n, normalize(vec3(-0.35, 0.75, -0.55)))));`;
  const near = `if (p < 0.01) continue; vec3 to = lamps[i].xyz - at; float far = length(to); if (far > ${wet ? '26.0' : '13.0'}) continue; p *= ${wet ? '1.0' : 'smoothstep(13.0, 9.0, far)'}; vec3 c = i > 6 ? gold : warm; light += c * p * max(0.0, 0.12 + 0.88 * dot(n, to / far)) * 3.0 / (1.0 + far * far * 0.2);`;
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexColors: true, uniforms: { ...own, map: { value: map }, hills: own.hills }, 
    vertexShader: `varying vec3 at, out_, tone; varying vec2 on; varying float away; ${small ? `varying vec3 shone; uniform vec4 lamps[${MOST}]; uniform vec3 warm, gold, eye; uniform float day;` : ''} void main() { at = position; out_ = normal; tone = color; on = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); away = -v.z; gl_Position = projectionMatrix * v; ${small ? `vec3 n = normalize(normal); if (dot(n, eye - at) < 0.0) n = -n; ${base} for (int i = 0; i < ${MOST}; i++) { float p = lamps[i].w; ${near} } shone = light;` : ''} }`,
    fragmentShader: `${small ? 'varying vec3 shone;' : ''} varying vec3 at, out_, tone; varying vec2 on; varying float away; uniform vec4 lamps[${MOST}]; uniform vec3 warm, gold, mist, eye; uniform float wake, day; ${map ? 'uniform sampler2D map;' : ''} ${wet ? 'uniform sampler2D hills;' : ''}
      void main() {
        vec3 n = normalize(out_), k = tone; float shine_ = 0.0; if (dot(n, eye - at) < 0.0) n = -n;
        ${map ? 'vec4 seen = texture2D(map, on); k *= seen.rgb;' : ''} ${see ? 'if (seen.a < 0.45) discard; k /= max(0.45, seen.a);' : ''}
        ${small ? 'vec3 light = shone;' : base}
        ${wet ? 'float pool = texture2D(hills, at.xz * 0.061).b * 0.7 + texture2D(hills, at.xz * 0.23).b * 0.3; pool = smoothstep(0.5, 0.58, pool); vec3 look = normalize(at - eye); float flat_ = pow(1.0 - min(1.0, -look.y), 3.0); vec3 glint = vec3(0.0); vec2 d = normalize(look.xz + 1e-5); float up = -look.y / length(look.xz);' : ''}
        ${small ? '' : `for (int i = 0; i < ${MOST}; i++) { float p = lamps[i].w; ${near}`}
          ${wet ? 'float along = dot(to.xz, d), side = to.x * d.y - to.z * d.x, high = up * along - to.y; glint += c * p * step(0.0, along) * exp(-side * side * mix(7.0, 34.0, pool) / (1.0 + max(0.0, along) * 0.05) - high * high * mix(0.35, 1.5, pool)) * mix(0.2, 1.15, pool);' : ''} ${small ? '' : '}'}
        k *= light; ${wet ? 'k = mix(k, k * 0.45, pool) + mist * 0.55 * flat_ * mix(0.25, 1.0, pool) + glint * (0.12 + 0.88 * flat_);' : ''}
        float fog = 1.0 - exp(-pow(away / 30.0, 1.6)); fog = min(1.0, fog + 0.16 * exp(-max(0.0, at.y) * 1.4) * smoothstep(4.0, 16.0, away)); k = mix(k, mist * (1.0 + 0.55 * wake * smoothstep(7.0, 0.0, at.y)), fog);
        gl_FragColor = vec4(k, 1.0); ${FINISH}
      }`,
  });
}

/** Eight pieces of a wall, each one window wide and one storey high: above, four of the upper floors; below, four of the ground floor. */
function walls(g, W, H, r, whole = false) { // whole: somebody lives here
  const w = W / 4, h = H / 2; g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) soft(g, r() * W, r() * H, 30 + 90 * r(), i % 2 ? '60,58,50' : '214,206,190', 0.16); grain(g, W, H, r, 16000, 0.16, 0.1, 1.6);
  const glass = (x, y, a, b) => { g.fillStyle = fade(g, x, y, x + a * 0.4, y + b, [[0, '#0d1216'], [0.5, '#1b242a'], [1, '#0b0f12']]); g.fillRect(x, y, a, b); };
  const hole = (x, y, a, b) => { g.fillStyle = '#4c473f'; g.fillRect(x - 9, y - 9, a + 18, b + 18); g.fillStyle = '#d2cabb'; g.fillRect(x - 9, y + b + 4, a + 18, 6); glass(x, y, a, b); g.fillStyle = fade(g, 0, y, 0, y + 34, [[0, 'rgba(0,0,0,0.85)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(x, y, a, 34); };
  const run = (x, y, long) => { const f = g.createLinearGradient(0, y, 0, y + long); f.addColorStop(0, 'rgba(40,36,28,0.5)'); f.addColorStop(1, 'rgba(40,36,28,0)'); g.fillStyle = f; g.fillRect(x, y, 5 + 9 * r(), long); }; // where water ran down
  const crack = (x, y) => { g.strokeStyle = 'rgba(30,26,22,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 9; i++) g.lineTo(x += 22 * (r() - 0.4), y += 20 * r()); g.stroke(); };
  for (let i = 0; i < 4; i++) {
    const x = i * w + w * 0.26, y = h * 0.2, a = w * 0.48, b = h * 0.56; hole(x, y, a, b); g.fillStyle = '#8d8678';
    if (i !== 2 || whole) { g.fillRect(x + a / 2 - 4, y, 8, b); g.fillRect(x, y + b * 0.32, a, 7); g.strokeStyle = '#8d8678'; g.lineWidth = 7; g.strokeRect(x + 3, y + 3, a - 6, b - 6); }
    if (i === 1 && !whole) { g.fillStyle = '#050708'; g.beginPath(); g.moveTo(x + 12, y + b * 0.4); g.lineTo(x + a * 0.4, y + b * 0.5); g.lineTo(x + a * 0.3, y + b * 0.75); g.lineTo(x + 14, y + b * 0.9); g.fill(); } // broken
    if (i === 2 && !whole) for (const [t, q] of [[0.16, 0.05], [0.44, -0.07], [0.74, 0.03]]) { g.save(); g.translate(x + a / 2, y + b * t); g.rotate(q); g.fillStyle = '#6f5a43'; g.fillRect(-a * 0.6, -15, a * 1.2, 30); g.fillStyle = 'rgba(30,20,10,0.35)'; g.fillRect(-a * 0.6, 9, a * 1.2, 5); g.restore(); } // boards
    if (i === 3) { g.fillStyle = 'rgba(150,140,120,0.4)'; g.beginPath(); g.moveTo(x + 8, y + 8); g.quadraticCurveTo(x + a * 0.5, y + b * 0.5, x + 14, y + b - 10); g.lineTo(x + 8, y + b - 8); g.fill(); } // an old curtain
    run(x + 4, y + b + 12, 70 + 40 * r()); run(x + a - 10, y + b + 12, 60 + 60 * r()); crack(i * w + 20 + 60 * r(), h * 0.05);
  }
  for (let i = 0; i < 4; i++) {
    const x = i * w + w * 0.12, y = h + h * 0.2, a = w * 0.76, b = h * 0.8;
    if (i === 0) { g.fillStyle = '#5a564f'; g.fillRect(x - 8, y - 8, a + 16, b + 8); for (let q = 0; q < b; q += 15) { g.fillStyle = q % 30 ? '#5d544a' : '#746859'; g.fillRect(x, y + q, a, 13); } soft(g, x + a * 0.7, y + b * 0.7, 90, '120,62,30', 0.5); } // a shutter
    if (i === 1) { hole(x + a * 0.16, y, a * 0.68, b); g.fillStyle = '#39443f'; g.fillRect(x + a * 0.2, y + b * 0.22, a * 0.6, b * 0.78); g.fillStyle = '#2a332f'; for (const [p, q] of [[0.25, 0.28], [0.53, 0.28], [0.25, 0.62], [0.53, 0.62]]) g.fillRect(x + a * p, y + b * q, a * 0.22, b * 0.28); g.fillStyle = '#9a7d4c'; g.fillRect(x + a * 0.73, y + b * 0.6, 6, 20); } // a door
    if (i === 2) { hole(x, y + 10, a, b * 0.72); g.fillStyle = '#6a6254'; g.fillRect(x + a * 0.48, y + 10, 8, b * 0.72); g.fillStyle = 'rgba(150,146,130,0.22)'; g.fillRect(x, y + b * 0.4, a, b * 0.33); } // a shop window
    if (i === 3) { crack(x + 30, y); crack(x + a * 0.6, y + 60); run(x + a * 0.4, y - 20, 150); }
    g.fillStyle = fade(g, 0, H - 80, 0, H, [[0, 'rgba(34,40,24,0)'], [1, 'rgba(34,40,24,0.75)']]); g.fillRect(i * w, H - 80, w, 80); // moss
  }
}
const ground = (g, w, h, r) => {
  g.fillStyle = '#5b5e60'; g.fillRect(0, 0, w, h); grain(g, w, h, r, 26000, 0.35, 0.22, 1.6); for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, s = 40 + 80 * r(); for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) soft(g, x + a, y + b, s, i % 3 ? '30,32,32' : '110,112,108', 0.2); }
  g.strokeStyle = '#191b1a'; for (let i = 0; i < 12; i++) { let x = r() * w, y = r() * h; g.lineWidth = 1.5 + 2.5 * r(); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) g.lineTo(x += 34 * (r() - 0.5), y += 26 * r()); g.stroke(); }
};

/** year: 1934, a town with people in it; 2049, left tonight; otherwise nobody has been here for sixty years. */
export function oldcity({ calm = () => false, year = null } = {}) {
  const grown = !year, town = year === 1934, homes = []; // homes: windows with somebody behind them
  const kit = createKit({ sky: '#ffffff', soil: '#ffffff', all: 1, shadow: 0.42, shadowColour: 0x020406 }), r = seeded(29), u = air(); u.clear.value = 42;
  const heads = POSTS.map(headOf), lampsAt = [...heads.map((p) => [...p]), [0.2, 1.3, -5.2], ALLEY];
  const own = { lamps: { value: lampsAt.map(([x, y, z]) => new THREE.Vector4(x, y - 0.15, z, 0)) }, warm: { value: new THREE.Color(WARM) }, gold: { value: new THREE.Color(GOLD) }, mist: { value: new THREE.Color('#24333f') }, eye: { value: new THREE.Vector3(0, 2, 6) }, wake: { value: 0 }, day: { value: 1 }, hills: { value: kit.keep(hills(128)) } };
  const sky = dome(kit, paint(512, 256, (g, w, h, q) => { g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#0e151c'], [0.3, '#22303c'], [0.5, '#2c3d4a'], [1, '#10171d']]); g.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = q() * w, y = h * (0.12 + 0.34 * q()); for (const a of [-w, 0, w]) { g.save(); g.translate(x + a, y); g.scale(2.6, 1); soft(g, 0, 0, 14 + 22 * q(), i % 2 ? '8,12,18' : '66,84,102', 0.2); g.restore(); } } soft(g, w * 0.77, h * 0.36, 60, '130,152,176', 0.4); }), 46); sky.renderOrder = 10;

  const plain = [], painted = []; // shapes in one colour; pieces of wall
  function add(g, colour, o = {}) { kit.place(g, o); if (o.inside) kit.place(g, o.inside); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); const n = g.attributes.position.count, p = g.attributes.position, c = new THREE.Color(), t = new Float32Array(3 * n), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { c.set(colour); o.tint?.(c, v.fromBufferAttribute(p, i)); t.set([c.r, c.g, c.b], 3 * i); } g.setAttribute('color', new THREE.BufferAttribute(t, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * n), 2)); plain.push(g); }
  function bay(x, y, z, turn, w, h, kind, tone) {
    const g = new THREE.PlaneGeometry(w, h, 1, 2), uv = g.attributes.uv, c = new THREE.Color(tone), n = uv.count, t = new Float32Array(3 * n), flip = r() < 0.5; for (let i = 0; i < n; i++) { const a = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, ((kind % 4) + 0.004 + 0.992 * a) / 4, (kind < 4 ? 0.5 : 0) + 0.002 + 0.496 * uv.getY(i)); t.set([c.r, c.g, c.b], 3 * i); }
    g.setAttribute('color', new THREE.BufferAttribute(t, 3)); painted.push(kit.place(g, { at: [x, y + h / 2, z], turn: [0, turn, 0] }));
  }
  const TONES = ['#a89a86', '#8f8b80', '#9c8272', '#7f8a86', '#a39a90'], STOREY = 3.15, vines = [];
  /** A house along the lane, from z0 (nearer) to z1. */
  function house(side, z0, z1, floors, k) {
    const n = Math.max(1, Math.round((z0 - z1) / 1.7)), w = (z0 - z1) / n, x = side * WALL, turn = -side * Math.PI / 2, tone = TONES[k % 5], top = floors * STOREY, mid = (z0 + z1) / 2, long = z0 - z1;
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const z = z0 - (i + 0.5) * w, kind = f ? [0, 0, 1, 2, 3, 0][Math.floor(r() * 6)] : 4 + ((i + k) % 4); bay(x, f * STOREY, z, turn, w, STOREY, kind, tone); if (town && f && r() < 0.3) homes.push([x - side * 0.02, f * STOREY + STOREY * 0.52, z, turn, w * 0.44]); if (f) add(kit.block(0.16, 0.07, w * 0.58, 0.02), tone, { at: [x - side * 0.05, f * STOREY + STOREY * 0.2, z] }); }
    add(kit.block(0.34, 0.24, long + 0.1, 0.05), tone, { at: [x - side * 0.08, top + 0.1, mid] }); add(kit.block(0.2, 0.13, long, 0.04), tone, { at: [x - side * 0.05, STOREY - 0.02, mid] }); add(kit.box(3, top, long), '#4a463f', { at: [x + side * 1.52, top / 2, mid] });
    if (r() < 0.6) add(kit.box(0.7, 1.3, 0.6), '#5d4c42', { at: [x + side * 0.9, top + 0.6, mid + long * 0.2] }); if (grown) vines.push([side, z0 - long * (0.25 + 0.5 * r()), top, 1.2 + 1.4 * r()], [side, z0 - 0.3, top * 0.8, 0.8]);
  }
  [[-1, 7.5, 0.2, 3], [-1, 0.2, -7.6, 4], [-1, -7.6, -14.8, 3], [-1, -14.8, -24, 4], [-1, -24, END - 3, 3], [1, 7.5, -1.4, 4], [1, -1.4, -11.9, 3], [1, -14.9, -21.4, 4], [1, -21.4, -29, 3], [1, -29, END - 3, 4]].forEach(([s, a, b, f], k) => house(s, a, b, f, k));
  for (let i = -3; i < 3; i++) for (let f = 0; f < 4; f++) bay((i + 0.5) * 1.75, f * STOREY, END, 0, 1.75, STOREY, f === 2 && i === 0 ? 7 : f ? [0, 3, 1][(i + f + 6) % 3] : 4 + ((i + 4) % 4), '#8f8b80'); // the house at the end; one of its windows is made below
  for (const [z, w] of [[8, 0]]) add(kit.box(2 * WALL + w, 9, 0.3), '#3a3732', { at: [0, 4.5, z] }); // behind the viewer
  add(kit.box(2.6, 7, 0.3), '#3f4038', { at: [WALL + 2.7, 3.5, -13.4], turn: [0, Math.PI / 2, 0] });

  // road, kerbs, pavements
  const map = paint(1024, 1024, ground, { repeat: [1, 1], seed: 3 }), lane = (w, x, y) => { const g = new THREE.PlaneGeometry(w, 46, 6, 40).rotateX(-Math.PI / 2).translate(x, y, -15), p = g.attributes.position, n = p.count; for (let i = 0; i < n; i++) g.attributes.uv.setXY(i, p.getX(i) / 4.1, p.getZ(i) / 4.1); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n).fill(x ? 0.82 : 0.62), 3)); return g; };
  const roadG = mergeGeometries([lane(2 * KERB, 0, 0), lane(WALL - KERB, -(WALL + KERB) / 2, 0.11), lane(WALL - KERB, (WALL + KERB) / 2, 0.11), lane(3.2, WALL + 1.5, 0.1)]); kit.keep(map); kit.mesh(roadG, stone(own, { map, wet: true }), 'road').renderOrder = 5;
  for (const s of [-1, 1]) for (let z = 7; z > END; z -= 1.5) add(kit.block(0.16, 0.16, 1.47, 0.025), '#77736a', { at: [s * (KERB + 0.06), 0.045 + 0.012 * r(), z], turn: [0, 0.012 * (r() - 0.5), 0.03 * (r() - 0.5)] });

  // the lamps: iron, with a lantern of six panes
  const pane = []; for (const [i, [side, z]] of POSTS.entries()) {
    const [x, , ] = heads[i], foot = side * (KERB + 0.3), iron = '#23292a'; add(kit.turned([[0.13, 0], [0.13, 0.12], [0.075, 0.2], [0.06, 0.9], [0.075, 0.95], [0.04, 1.02], [0.034, 3.3]], 10), iron, { at: [foot, 0.1, z] }); add(pipe([[foot, 3.35, z], [foot, 3.85, z], [(foot + x) / 2, 4.05, z], [x, 3.98, z]], 0.022, 6, 14), iron);
    add(kit.cone(0.2, 0.15, 6), iron, { at: [x, HIGH + 0.28, z] }); add(kit.tube(0.075, 0.075, 0.04, 6), iron, { at: [x, HIGH - 0.2, z] }); for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * Math.PI; add(pipe([[x + 0.165 * Math.cos(a), HIGH + 0.2, z + 0.165 * Math.sin(a)], [x + 0.075 * Math.cos(a), HIGH - 0.19, z + 0.075 * Math.sin(a)]], 0.009, 4, 1), iron); }
    const g = new THREE.CylinderGeometry(0.155, 0.07, 0.38, 6, 1, true).translate(x, HIGH, z); g.setAttribute('which', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1)); pane.push(g);
  }
  const panes = kit.mesh(mergeGeometries(pane), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: own, vertexShader: `attribute float which; uniform vec4 lamps[${MOST}]; varying float on, up, away; void main() { on = lamps[int(which + 0.5)].w; up = uv.y; vec4 v = modelViewMatrix * vec4(position, 1.0); away = -v.z; gl_Position = projectionMatrix * v; }`, fragmentShader: `varying float on, up, away; uniform vec3 warm, mist; void main() { vec3 k = mix(vec3(0.05, 0.065, 0.075), warm * 1.3 + 0.06, min(1.0, on) * (0.55 + 0.45 * up)); gl_FragColor = vec4(mix(k, mist, (1.0 - on * 0.8) * (1.0 - exp(-pow(away / 30.0, 1.6)))), 1.0); ${FINISH} }` }), 'lanterns'); void panes;

  // a bus stop on the left, its glass gone; the car, sunk on its tyres and grown over, half on the pavement
  if (!town) { const inside = { at: [-(KERB + 0.95), 0.11, -10.3], turn: [0, Math.PI / 2, 0] }, iron = '#3d4644'; for (const x of [-1.2, 1.2]) for (const z of [-0.45, 0.45]) add(kit.box(0.06, 2.3, 0.06), iron, { at: [x, 1.15, z], inside }); add(kit.block(2.75, 0.09, 1.25, 0.03), '#55605a', { at: [0, 2.34, 0], turn: [0.05, 0, 0.02], inside }); add(kit.block(1.9, 0.06, 0.34, 0.02), '#6d543c', { at: [0, 0.48, -0.22], inside }); for (const x of [-0.8, 0.8]) add(kit.box(0.05, 0.46, 0.28), iron, { at: [x, 0.24, -0.22], inside }); add(kit.box(2.4, 0.05, 0.03), iron, { at: [0, 1.0, -0.45], inside });
    add(kit.tube(0.028, 0.028, 2.7, 8), iron, { at: [-(KERB + 0.35), 1.45, -8.5], turn: [0.03, 0, 0.05] }); add(kit.tube(0.25, 0.25, 0.025, 24), '#a8945e', { at: [-(KERB + 0.42), 2.72, -8.46], turn: [Math.PI / 2, 0, 0.05] }); add(kit.box(0.3, 0.1, 0.035), '#3a3f3c', { at: [-(KERB + 0.42), 2.72, -8.45] }); }
  if (grown) { const inside = { at: [KERB + 0.62, 0.02, -8.0], turn: [0, 0.07, 0.035] }, body = (rows, colour) => { const N = 14, at = [], index = []; rows.forEach(([z, w, y0, y1, b], j) => { for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI, c = Math.cos(a), s = Math.sin(a), q = 0.42; at.push(w * Math.sign(c) * Math.abs(c) ** q, y0 + (y1 - y0) * s ** (b ?? 0.5), z); if (i < N && j < rows.length - 1) { const m = j * (N + 1) + i, n = m + N + 1; index.push(m, n, m + 1, m + 1, n, n + 1); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); add(g, colour, { inside, tint: (c, p) => { if (p.y > 0.75) c.lerp(new THREE.Color('#4c5a36'), 0.45 * smooth(0.72, 1.3, p.y + 0.15 * Math.sin(p.x * 9 + p.z * 7))); c.lerp(new THREE.Color('#5a3a26'), 0.4 * smooth(0.55, 0.2, p.y)); } }); };
    add(kit.box(1.5, 0.42, 3.7), '#0d0f10', { at: [0, 0.42, 0], inside }); body([[-2.05, 0.6, 0.35, 0.62], [-1.98, 0.78, 0.24, 0.84], [-1.5, 0.85, 0.2, 0.9], [0, 0.88, 0.18, 0.92], [1.2, 0.86, 0.2, 0.86], [1.9, 0.79, 0.24, 0.72], [2.05, 0.6, 0.34, 0.55]], '#6f7f7e'); body([[-1.6, 0.6, 0.85, 0.9], [-1.1, 0.7, 0.85, 1.36], [-0.2, 0.71, 0.85, 1.43], [0.45, 0.68, 0.85, 1.33], [1.15, 0.6, 0.85, 0.88]], '#20282b'); add(kit.block(1.2, 0.05, 1.35, 0.02), '#64726f', { at: [0, 1.42, -0.42], inside });
    for (const x of [-0.8, 0.8]) for (const z of [-1.3, 1.25]) { add(kit.tube(0.37, 0.37, 0.02, 18), '#0a0b0c', { at: [x * 1.085, 0.33, z], turn: [0, 0, Math.PI / 2], inside }); add(kit.tube(0.31, 0.31, 0.2, 18), '#1b1d1f', { at: [x * 1.03, 0.24, z], turn: [0, 0, Math.PI / 2], size: [1, 1, 1], inside }); add(kit.tube(0.17, 0.17, 0.21, 12), '#6a5442', { at: [x * 1.04, 0.25, z], turn: [0, 0, Math.PI / 2], inside }); } for (const x of [-0.55, 0.55]) add(kit.ball(0.1, 10), '#8d9490', { at: [x, 0.58, 1.95], size: [1.3, 0.8, 0.5], inside }); }

  if (town) { // a bench, and a handcart with two barrels
    const seat = { at: [BENCH[0], 0.11, BENCH[1]], turn: [0, BENCH[2], 0] }, wood = '#6b4a2e', iron = '#2a2c2c'; for (const z of [-0.13, 0, 0.13]) add(kit.block(1.6, 0.04, 0.115, 0.01), wood, { at: [0, 0.43, z], inside: seat }); for (const y of [0.62, 0.78]) add(kit.block(1.6, 0.1, 0.03, 0.01), wood, { at: [0, y, -0.24], turn: [-0.15, 0, 0], inside: seat });
    for (const x of [-0.65, 0.65]) add(pipe([[x, 0, 0.17], [x, 0.38, 0.15], [x, 0.4, -0.16], [x, 0.86, -0.27]], 0.018, 6, 14), iron, { inside: seat }); for (const x of [-0.65, 0.65]) add(pipe([[x, 0.38, -0.14], [x, 0, -0.24]], 0.018, 6, 4), iron, { inside: seat });
    const cart = { at: [KERB + 0.85, 0.11, -8.2], turn: [0, 0.12, 0] }; add(kit.block(0.95, 0.07, 1.9, 0.01), wood, { at: [0, 0.72, 0], turn: [0.06, 0, 0], inside: cart }); for (const x of [-0.46, 0.46]) add(kit.block(0.04, 0.24, 1.9, 0.01), '#5c3f27', { at: [x, 0.86, 0], turn: [0.06, 0, 0], inside: cart }); for (const x of [-0.36, 0.36]) add(pipe([[x, 0.68, 0.9], [x, 0.6, 1.5], [x, 0.5, 2.0]], 0.028, 6, 8), wood, { inside: cart });
    for (const x of [-0.56, 0.56]) { add(kit.ring(0.46, 0.028, 28), iron, { at: [x, 0.49, -0.1], turn: [0, Math.PI / 2, 0], inside: cart }); add(kit.tube(0.07, 0.07, 0.1, 12), wood, { at: [x, 0.49, -0.1], turn: [0, 0, Math.PI / 2], inside: cart }); for (let i = 0; i < 5; i++) add(kit.box(0.03, 0.9, 0.035), wood, { at: [x, 0.49, -0.1], turn: [(i * Math.PI) / 5, 0, 0], inside: cart }); }
    for (const z of [-0.48, 0.3]) { add(kit.turned([[0.24, 0], [0.31, 0.2], [0.33, 0.38], [0.31, 0.56], [0.24, 0.76], [0.02, 0.74]], 18), '#7a5534', { at: [0, 0.77, z], inside: cart }); for (const [y, w] of [[0.14, 0.3], [0.62, 0.3]]) add(kit.tube(w, w, 0.04, 18), iron, { at: [0, 0.77 + y, z], inside: cart }); }
  }

  // what has grown: climbers down the walls, grass along the kerbs and in the cracks
  const leaf = (x, y, z, s, a, tilt, tone, inside) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s * 0.45, s * 0.5, s * 0.12, -s * 0.45, s * 0.5, s * 0.12, 0, s * 1.15, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.computeVertexNormals(); add(g, tone, { at: [x, y, z], turn: [tilt, a, 0], inside }); };
  const over = [KERB + 0.62, -8.0];
  const GREENS = ['#34492b', '#42572f', '#2b4029', '#4e5a35'];
  const ivy = []; for (const [side, z, top, wide] of vines) for (let i = 0; i < 46; i++) { // tufts of leaves, painted; the higher up, the more
    const v = r() ** 0.6, y = 0.2 + top * v, w = wide * (0.18 + 0.82 * v ** 1.4) * (r() - 0.5) * 2, k = 0.7 + 0.55 * r(), tone = 0.75 + 0.6 * r(), g = new THREE.PlaneGeometry(k, k); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(tone), 3)); ivy.push(kit.place(g, { at: [side * (WALL - 0.07 - 0.13 * r()), y, z + w + 0.2 * Math.sin(y * 1.9)], turn: [0, -side * Math.PI / 2 + 0.5 * (r() - 0.5), 0.9 * (r() - 0.5)] }));
  }
  if (grown) for (let i = 0; i < 190; i++) { const x = (r() - 0.5) * 1.3, z = -1.9 + 3.4 * r() ** 1.6, y = z > -1.0 && z < 0.4 ? 1.48 : z >= 0.4 ? 1.36 - 0.5 * Math.min(1, (z - 0.4) / 0.7) : 0.98 + 0.4 * Math.max(0, 1 + (z + 1.0) / 0.6); leaf(over[0] + x, y, over[1] + z, 0.1 + 0.1 * r(), r() * 6.3, 1.2 + 0.7 * r(), GREENS[i % 4]); } // over the car
  if (grown) for (let i = 0; i < 330; i++) { const s = r() < 0.5 ? -1 : 1, crackIn = i % 5 === 0, x = crackIn ? (r() - 0.5) * 3.2 : s * (KERB + (r() < 0.6 ? -0.05 : 0.2 + 1.9 * r() ** 3)), z = 4 - 40 * r(), a = r() * 6.3, h = (crackIn ? 0.1 : 0.16) + 0.26 * r() ** 2, y = Math.abs(x) > KERB ? 0.1 : 0; if (Math.hypot(x, z) < 2.1 || (Math.abs(x) < 1.2 && Math.abs(z + 5.2) < 1.8)) continue; for (let k = 0; k < 3; k++) { const b = a + k * 2.1; add(strip([[x, y, z], [x + 0.03 * Math.cos(b), y + h * 0.6, z + 0.03 * Math.sin(b)], [x + 0.11 * Math.cos(b), y + h, z + 0.11 * Math.sin(b)]], (t) => 0.022 * (1 - t) + 0.002, [Math.cos(b + 1.5), 0, Math.sin(b + 1.5)]), GREENS[(i + k) % 4]); } }
  // cables from house to house
  if (!town) for (const [z, y, z2] of [[-3.5, 7.6, -5], [-16, 7.2, -14.5], [-24, 8, -26]]) add(pipe([[-WALL, y, z], [0, y - 0.75, (z + z2) / 2], [WALL, y - 0.2, z2]], 0.012, 4, 16), '#14181a');

  if (grown) { const tuft = kit.keep(paint(256, 256, (g, w, h, q) => { for (let i = 0; i < 130; i++) { const a = q() * 6.3, d = w * 0.43 * Math.sqrt(q()), x = w / 2 + d * Math.cos(a), y = h / 2 + d * Math.sin(a), l = 13 + 9 * q(); g.save(); g.translate(x, y); g.rotate((q() - 0.5) * 1.8); g.fillStyle = ['#2c4026', '#3b5230', '#4b6238', '#22331f', '#5a6b3c'][Math.floor(q() * 5)]; g.beginPath(); g.moveTo(0, l); g.quadraticCurveTo(-l * 0.95, l * 0.1, -l * 0.5, -l * 0.6); g.lineTo(0, -l * 0.3); g.lineTo(l * 0.5, -l * 0.6); g.quadraticCurveTo(l * 0.95, l * 0.1, 0, l); g.fill(); g.strokeStyle = 'rgba(150,165,110,0.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, l * 0.8); g.lineTo(0, -l * 0.3); g.stroke(); g.restore(); } }));
  const grown = mergeGeometries(ivy); ivy.forEach((g) => g.dispose()); kit.mesh(grown, stone(own, { map: tuft, see: true, small: true }), 'ivy').renderOrder = 3; }
  const solid = mergeGeometries(plain); plain.forEach((g) => g.dispose()); kit.mesh(solid, stone(own, { small: true }), 'things').renderOrder = 1; const wall = mergeGeometries(painted); painted.forEach((g) => g.dispose()); const wallMap = kit.keep(paint(1024, 1024, (g, w, h, q) => walls(g, w, h, q, !!year), { seed: 41 })); kit.mesh(wall, stone(own, { map: wallMap }), 'walls').renderOrder = 2;

  // the window at the end of the street: two wings, and a room with a light on
  const at = [-0.875, 2 * STOREY + 1.7, END + 0.06], wing = new THREE.BoxGeometry(0.44, 1.5, 0.04), dim = new THREE.MeshBasicMaterial({ color: '#1f2c36', fog: false }), bright = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, map: paint(64, 128, (g, w, h) => { g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#ffe0a8'], [0.6, '#ffc06a'], [1, '#a8602c']]); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,24,12,0.9)'; g.beginPath(); g.ellipse(w * 0.55, h * 0.6, 7, 9, 0, 0, 7); g.fill(); g.fillRect(w * 0.55 - 12, h * 0.67, 24, h * 0.33); }) });
  const room = kit.mesh(new THREE.PlaneGeometry(0.88, 1.5), bright, 'room'), wings = [-1, 1].map((s) => { const o = kit.mesh(wing, dim, 'wing'); const hinge = new THREE.Group(); hinge.position.set(at[0] + s * 0.45, at[1], at[2] + 0.05); o.position.x = -s * 0.22; hinge.add(o); kit.group.add(hinge); return hinge; }); room.position.set(...at);

  if (homes.length) { // lamplight behind curtains
    const g = mergeGeometries(homes.map(([x, y, z, turn, w], i) => { const q = kit.place(new THREE.PlaneGeometry(w, 1.6), { at: [x, y, z], turn: [0, turn, 0] }), k = [0.75, 0.5, 0.62][i % 3]; q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(k), 3)); return q; }));
    kit.mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, map: paint(64, 128, (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, [[0, '#e09a4c'], [0.55, '#c47a34'], [1, '#6a3a18']]); c.fillRect(0, 0, w, h); for (const [x, s] of [[0, 1], [w, -1]]) { c.fillStyle = 'rgba(120,60,26,0.8)'; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + s * w * 0.42, 0); c.quadraticCurveTo(x + s * w * 0.3, h * 0.5, x + s * w * 0.12, h); c.lineTo(x, h); c.fill(); } c.fillStyle = '#2b2018'; c.fillRect(w / 2 - 2, 0, 4, h); c.fillRect(0, h * 0.32, w, 4); }) }), 'homes').renderOrder = 2;
  }

  const EYES = [0.32, 0.66, -25], gold = lights(kit, u, [...heads.map(() => ({ colour: WARM, size: 2.7 })), { colour: GOLD, size: 6 }, { colour: WARM, size: 5 }, { colour: '#dfe8b8', size: 0.36 }, { colour: '#dfe8b8', size: 0.36 }], { loose: true, name: 'glow' });
  const meet = grown ? meetingPlace(kit, { calm }) : null; // Zoya's car has brought us here
  kit.done();

  const have = Array(MOST).fill(0), want = Array(MOST).fill(0), lit = new Set(); const MIST = own.mist.value.clone(); let dusk = 1, weak = 1, scene = 'below', time = 0, open = 0, eyes = 0, gone = -1, day = 1; // gone: seconds since they went; day: how light it gets
  const place = {
    group: kit.group, background: '#24333f', fog: ['#24333f', 14, 60], light: { key: 0.62, keyTint: 0xb4c8dc, front: 3.0, frontTint: 0xd8d4cc, rim: 2.4, rimTint: 0xa8c4dc, room: 1 },
    spots: { eye: [0, 2.05, 5.2], at: [0, 1.62, -2], me: [-0.68, 0.5, 2.75], them: [0.72, 0.35, -2.8], ...Object.fromEntries(NAMES.map((n, i) => [n, heads[i]])), lion: [0.42, 0, -2.7, -0.12], eyes: EYES, ...(meet && { meet: meet.spots }) },
    when(name) {
      scene = name; time = 0; weak = 1; meet?.ready(false); for (const id of ['home', 'free']) meet?.far(id, 0); lit.clear(); open = eyes = 0; gone = -1; if (name !== 'answer') dusk = 1; if (name !== 'dawn') day = 1;
      Object.assign(place.spots, name === 'dawn' ? DAWN : EVER);
    },
    cue(what) { if (scene === 'dawn' && what === 'leaves') gone = 0; },
    /** For the meeting: whether the things can be used now, how far each is, and how strong Noor's light is. */
    meet(ready, far, light = 1) { meet?.ready(ready); for (const id of ['home', 'free']) meet?.far(id, far(id)); weak = light; },
    lit(id) { if (NAMES.includes(id)) lit.add(id); },
    update(dt, camera) {
      time += dt; meet?.update(dt); if (gone >= 0) gone += dt; const t = calm() ? 0 : time; day += ((scene === 'dawn' ? (gone >= 0 ? 6.5 : 1.8) : 1) - day) * (1 - Math.exp(-(gone >= 0 ? 0.22 : 0.12) * dt)); own.day.value = day;
      for (let i = 0; i < 7; i++) want[i] = scene === 'below' ? (lit.has(NAMES[i]) ? 1 : 0) : scene === 'light' ? (i < 4 || time > 1.5 + (i - 3) * 1.1 ? 1.1 : 0) : scene === 'answer' ? (i < 4 ? 0.5 - 0.06 * i : 0) : i < 4 && gone < 4 + 3 * i ? 0.85 : 0; // at dawn they are put out one after the other
      want[LION] = scene === 'noor' ? 0.5 * weak : scene === 'light' ? 0.35 : scene === 'answer' ? 0.35 : scene === 'dawn' && gone < 0 ? 0.4 : 0; want[GLOW] = scene === 'below' ? 0.75 + 0.3 * Math.sin(t * 1.3) * Math.sin(t * 0.47 + 1) : 0;
      let all = 0; for (let i = 0; i < MOST; i++) { have[i] += (want[i] - have[i]) * (1 - Math.exp(-(i < 7 ? 1.7 : 1.2) * dt)); own.lamps.value[i].w = have[i]; if (i < 7) { all += have[i] / 7; gold.set(i, ...heads[i], 0.62 * have[i]); } }
      own.wake.value = all; dusk += ((scene === 'answer' ? 0.5 : 1) - dusk) * (1 - Math.exp(-0.8 * dt)); own.mist.value.copy(MIST).multiplyScalar(dusk * day); sky.material.color.setScalar(dusk * day); gold.set(7, ALLEY[0] - 0.9, ALLEY[1] + 0.6, ALLEY[2], 0.4 * have[GLOW]);
      open += ((scene === 'light' && time > 7 ? 1 : 0) - open) * (1 - Math.exp(-1.4 * dt)); wings[0].rotation.y = -1.9 * open; wings[1].rotation.y = 1.9 * open; room.visible = open > 0.01; bright.color.setScalar(Math.min(1, open * 1.3)); gold.set(8, at[0], at[1], at[2] + 0.6, 0.55 * open);
      eyes += ((scene === 'answer' && time > 4 ? 1 : 0) - eyes) * (1 - Math.exp(-0.9 * dt)); const shut = calm() || t % 6.1 > 0.32 ? 1 : 0.05; for (const s of [0, 1]) gold.set(9 + s, EYES[0] + (s - 0.5) * 0.27, EYES[1], EYES[2], eyes * shut);
      if (camera) { camera.getWorldPosition(own.eye.value); kit.group.worldToLocal(own.eye.value); }
    },
    dispose() { meet?.dispose(); kit.dispose(); },
  };
  place.update(0.001); return place;
}
