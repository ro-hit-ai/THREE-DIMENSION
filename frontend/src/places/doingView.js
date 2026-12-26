// What one sees of something done for two (docs/WORLD.md, world/doing.js): at the café a small table with two chairs, a cup for each and its steam. At the beach the
// two loungers are there already (sits.js), and the sun goes down in beach.js. The people are not from here: this only says where they sit and where a cup stands.
import * as THREE from 'three';
import { FINISH, createKit, pipe } from './kit.js';
import { SITS } from './sits.js';
import { chair } from './things.js';

const DAY = { sky: '#fff6ea', soil: '#d9b48c', all: 0.7, lamps: [{ at: [2.2, 2.1, 1.6], colour: '#fff3dc', power: 0.75, reach: 2.2 }] }; // as in cafe.js by day
const MIDDLE = [0, -1.2]; // what the picture turns to: so far into the room that on a narrow phone the camera, further back, is not in the door
const TOP = 0.7, TABLE = [MIDDLE[0], MIDDLE[1] + 0.24], RADIUS = 0.34, HOLD = 0.05; // the table's height, where it stands and how wide; a cup is held this high over it
const FAR = 0.62, TURN = 1.1, AHEAD = 0.41, ASIDE = 0.1, HANDLE = -0.4; // as avatar/hold.js needs it: from the seat to the table's middle; how far each turns to the other; the cup before one and to one's right; its handle a little toward one
const SEATS = [-1, 1].map((s) => ({ x: TABLE[0] + s * FAR * Math.sin(TURN), z: TABLE[1] - FAR * Math.cos(TURN), yaw: -s * TURN, high: 0.46 }));
const WIDE = 24, BASE = 0.006; // corners round a cup; how thick its bottom is

/** By choice (THINGS.cafe.choices). low, top: the drink's radius at the bottom and at the rim; tall; grip: from the cup's middle to where a hand holds it; float: what swims in it. */
export const CUPS = {
  espresso: { low: 0.02, top: 0.034, tall: 0.052, grip: 0.055, cup: '#fffaf2', drink: '#4a2612', face: '#b67a3a', saucer: 0.062, hot: 0.8 },
  cappuccino: { low: 0.028, top: 0.05, tall: 0.064, grip: 0.074, cup: '#fffaf2', drink: '#a9713f', face: '#f1dcb9', ring: '#a8652f', saucer: 0.084, hot: 1 },
  chai: { low: 0.026, top: 0.035, tall: 0.088, grip: 0.037, glass: true, drink: '#c07a40', face: '#dba468', hot: 1 },
  iced: { low: 0.03, top: 0.038, tall: 0.15, grip: 0.037, glass: true, drink: '#7b4a2a', milk: '#d9b48c', face: '#c49a6c', float: 'ice', hot: 0 },
  chocolate: { low: 0.036, top: 0.043, tall: 0.094, grip: 0.068, cup: '#d4583f', drink: '#5a2f1b', face: '#7a452a', float: 'sweets', hot: 1.1 },
};
const STRAW = [0.034, 0.205 - HOLD, -0.01]; // its tip, from the glass's middle
const colourOf = (hex) => new THREE.Color(hex);

/** All of a kit's shapes as one mesh; what else it makes for a whole place is not needed here. */
function solid(kit) {
  for (const o of [...kit.done().children]) if (o.name === 'shadow') { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
  return kit.group;
}

/** One cup, its origin where a hand holds it: the cup is on the +x side of that, as for a right hand. */
function createCup(key) {
  const d = CUPS[key], kit = createKit(DAY), own = [], group = new THREE.Group(), base = BASE, x = d.grip, y = -HOLD, wall = 0.0035, at = [x, y, 0];
  group.name = key;
  const radius = (h) => d.low + (d.top - d.low) * (d.glass ? h : Math.sqrt(h)); // a cup is round below, a glass is straight
  const hold = (g, m, name) => { own.push(g, m); const o = new THREE.Mesh(g, m); o.name = name; group.add(o); return o; };
  const steps = [0, 0.15, 0.4, 0.7, 1], outer = steps.map((h) => [radius(h) + wall, base * (h > 0) + h * d.tall]);
  if (d.glass) {
    kit.add(kit.turned([[0.001, 0], [d.low + wall, 0], [d.low + wall, base], [0.001, base]], WIDE), '#dfeae8', { at, floor: false }).add(kit.ring(d.top + wall / 2, 0.0016, WIDE), '#ffffff', { at: [x, y + base + d.tall, 0], turn: [Math.PI / 2, 0, 0], floor: false });
    if (d.float === 'ice') kit.add(pipe([[x - 0.012, y + 0.02, 0.006], [x + 0.016, y + 0.13, -0.004], [x + STRAW[0], STRAW[1], STRAW[2]]], 0.0034, 8, 6), '#e2574a', { floor: false });
  } else {
    kit.add(kit.turned([[0.001, 0], ...outer, ...steps.map((h) => [radius(h), base + h * d.tall]).reverse(), [0.001, base]], WIDE), d.cup, { at, floor: false });
    const h = d.tall, out = d.grip - d.top; kit.add(pipe([[x - radius(0.8), y + h * 0.86, 0], [x - d.top - out * 0.75, y + h * 0.88, 0], [0, y + h * 0.58, 0], [x - d.top - out * 0.5, y + h * 0.3, 0], [x - radius(0.25), y + h * 0.27, 0]], 0.0052, 8, 16), d.cup, { floor: false });
  }
  group.add(solid(kit));
  // the drink: a body with a flat face, as high as the cup is full
  const g = new THREE.CylinderGeometry(1, 1, 1, WIDE, 4), p = g.attributes.position, colours = new Float32Array(p.count * 3), c = new THREE.Color(), faceOf = colourOf(d.face), deep = colourOf(d.drink), light = colourOf(d.milk ?? d.drink);
  const unit = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i) + 0.5, p.getZ(i), g.attributes.normal.getY(i)]);
  unit.forEach(([a, h, b, up], i) => { if (up > 0.5) c.copy(d.ring && Math.hypot(a, b) > 0.5 ? c.set(d.ring) : faceOf); else c.copy(light).lerp(deep, Math.min(1, h * 1.5)).multiplyScalar(0.82 + 0.22 * b + 0.1 * a); colours.set([c.r, c.g, c.b], 3 * i); });
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3)); g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const drink = hold(g, new THREE.MeshBasicMaterial({ vertexColors: true }), 'drink'); drink.position.set(x, y + base, 0);
  let swims = null;
  if (d.float) {
    const f = createKit(DAY), ice = d.float === 'ice', spots = ice ? [[0.012, 0.004, 0.008], [-0.013, -0.006, -0.006], [0.004, -0.024, -0.012], [-0.008, -0.03, 0.011]] : [[0.014, 0.003, 0.01], [-0.015, 0.004, 0.006], [0.002, 0.005, -0.016], [0.001, 0.012, 0.004]];
    spots.forEach(([a, h, b], i) => f.add(ice ? f.box(0.021, 0.021, 0.021) : f.tube(0.0095, 0.0095, 0.013, 10), ice ? '#eef8fb' : i % 2 ? '#ffd9de' : '#fffdf6', { at: [a, h, b], turn: [0.5 * i, i * 1.3, 0.3], floor: false }));
    swims = solid(f); group.add(swims);
  }
  if (d.glass) { // drawn last and see-through: a little brighter at its sides, as glass is
    const q = new THREE.CylinderGeometry(d.top + wall, d.low + wall, d.tall, WIDE, 1, true), m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: 'varying float side; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); side = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying float side; void main() { gl_FragColor = vec4(vec3(0.95, 0.99, 1.0), 0.14 + 0.5 * side * side); ${FINISH} }`,
    });
    const o = hold(q, m, 'glass'); o.position.set(x, y + base + d.tall / 2, 0); o.renderOrder = 4;
  }
  let steam = null;
  if (d.hot) { // always upright and turned to the viewer, also from a cup that is tilted
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, much: { value: 0 }, wide: { value: 1.7 * d.top } },
      vertexShader: 'uniform float wide; varying vec2 at; void main() { at = uv; vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); o.y += position.y; vec4 p = viewMatrix * o; p.x += position.x * wide * (0.8 + 0.7 * uv.y); gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float time, much; varying vec2 at;
        float wisp(float x, float y, float n) { float bend = 0.2 * sin(y * 5.0 - time * 1.1 + n * 2.1) * (0.25 + y) + 0.09 * sin(y * 11.0 - time * 1.7 + n); return smoothstep(0.24, 0.0, abs(x - bend)) * (0.55 + 0.45 * sin(y * 7.0 - time * 1.5 + n * 3.0)); }
        void main() {
          float x = at.x * 2.0 - 1.0, y = at.y, a = wisp(x + 0.32, y, 0.0) + wisp(x - 0.3, y, 2.0) + 0.7 * wisp(x, y, 4.0);
          gl_FragColor = vec4(vec3(1.0, 0.985, 0.96), clamp(a, 0.0, 1.0) * much * smoothstep(0.0, 0.14, y) * pow(1.0 - y, 1.3) * smoothstep(1.0, 0.7, abs(x))); ${FINISH}
        }`,
    });
    steam = hold(new THREE.PlaneGeometry(2, 0.2, 1, 6).translate(0, 0.1, 0), m, 'steam'); steam.position.set(x, y + base + d.tall * 0.9, 0); steam.renderOrder = 5; steam.frustumCulled = false; steam.visible = false;
  }
  let level = -1;
  /** full: 1 to 0, how much is in it. */
  function fill(full) {
    if (full === level) return; level = full; const h = d.tall * 0.9 * full;
    unit.forEach(([a, k, b], i) => { const r = radius((h * k) / d.tall) * 0.995; p.setXYZ(i, a * r, h * k, b * r); }); p.needsUpdate = true; g.computeBoundingSphere(); drink.visible = full > 0.01;
    if (swims) { const ice = d.float === 'ice', low = 0.044; swims.position.set(x, y + base + (ice ? Math.max(low, h) : h), 0); swims.visible = ice || full > 0.01; }
  }
  fill(1);
  return {
    group, hot: d.hot, fill, get level() { return level; },
    puff(time, much) { if (!steam) return; steam.visible = much > 0.01; steam.material.uniforms.time.value = time; steam.material.uniforms.much.value = much; },
    dispose() { group.traverse((o) => { if (o.name === 'things') { o.geometry.dispose(); o.material.dispose(); } }); own.forEach((o) => o.dispose()); group.removeFromParent(); },
  };
}

/** The table with its two chairs and a plate of biscuits. */
function table() {
  const kit = createKit(DAY), [x, z] = TABLE;
  kit.under(x, z, 1.15, 1.15, 0.5).add(kit.tube(RADIUS, RADIUS, 0.03, 40), '#9a6539', { at: [x, TOP - 0.015, z] }).add(kit.tube(RADIUS - 0.015, RADIUS - 0.04, 0.018, 40), '#6d4425', { at: [x, TOP - 0.039, z] })
    .add(kit.tube(0.024, 0.03, TOP - 0.06, 12), '#23211f', { at: [x, TOP / 2, z] }).add(kit.turned([[0.001, 0.05], [0.04, 0.045], [0.135, 0.015], [0.145, 0], [0.001, 0]], 28), '#23211f', { at: [x, 0, z] });
  for (const s of SEATS) chair(kit, s.x - 0.04 * Math.sin(s.yaw), s.z - 0.04 * Math.cos(s.yaw), s.yaw + Math.PI);
  const px = x, pz = z + 0.15; kit.add(kit.turned([[0.001, 0], [0.046, 0], [0.077, 0.011], [0.075, 0.013], [0.045, 0.004], [0.001, 0.004]], 28), '#f4f7f5', { at: [px, TOP, pz] });
  for (const [a, b, h, turn] of [[-0.024, 0.008, 0.012, 0], [0.024, 0.012, 0.012, 1], [0.002, -0.022, 0.012, 2], [0.004, 0.004, 0.022, 0.5]]) kit.add(kit.tube(0.025, 0.026, 0.009, 16), '#d59a55', { at: [px + a, TOP + h, pz + b], turn: [0.08 * turn, turn, 0.05], tint: (c, p, n) => { if (n.y > 0.8) c.set('#e3b273'); } }).add(kit.ball(0.006, 6), '#5a2f1b', { at: [px + a + 0.006, TOP + h + 0.005, pz + b - 0.004] }).add(kit.ball(0.005, 6), '#5a2f1b', { at: [px + a - 0.01, TOP + h + 0.005, pz + b + 0.006] });
  return solid(kit);
}
function saucer(r) {
  const kit = createKit(DAY); kit.add(kit.turned([[0.001, 0], [r * 0.56, 0], [r + 0.002, 0.009], [r, 0.011], [r * 0.55, 0.003], [0.001, 0.003]], 28), '#fffaf2', { floor: false }); return solid(kit);
}
const drop = (o) => { o?.traverse((m) => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); }); o?.removeFromParent(); };

/**
 * @param scene the place, as in THINGS: 'cafe' or 'beach'; calm () -> boolean: nothing moves by itself, so no steam
 * Everything is in the place's own metres. cups[i], rest[i], rims[i] and seats[i] belong together: a cup's origin is at its handle, which points to the right hand of
 * whoever sits there, rims[i] is what avatar.setHold wants to know of it, meet is where two cups touch. After `set` has brought the cups they are moved by the hand
 * alone; only a new coffee puts them back. Where there is nothing to drink, cups, rest and rims are empty and meet is null.
 */
export function createDoingView({ scene, calm = () => false }) {
  const group = new THREE.Group(); group.name = 'doing';
  if (scene !== 'cafe') return { group, seats: SITS[scene]?.seats.slice(0, 2) ?? [], middle: SITS[scene]?.middle ?? [0, 0], cups: [], rest: [], rims: [], meet: null, set() {}, tick() {}, dispose() { group.removeFromParent(); } };
  const desk = table(); desk.visible = false; group.add(desk);
  const rest = SEATS.map(({ x, z, yaw }) => new THREE.Vector3(x + AHEAD * Math.sin(yaw) - ASIDE * Math.cos(yaw), TOP + HOLD, z + AHEAD * Math.cos(yaw) + ASIDE * Math.sin(yaw))), turns = SEATS.map((s) => s.yaw + HANDLE), rims = [null, null];
  const cups = rest.map((at, i) => { const o = new THREE.Group(); o.name = `cup ${i}`; o.position.copy(at); o.rotation.y = turns[i]; o.visible = false; group.add(o); return o; });
  const now = [null, null], dishes = [null, null], wanted = [1, 1]; let time = 0, warm = 0, on = false;
  function serve(i, key) {
    if (now[i]?.group.name === (key ?? undefined)) return;
    now[i]?.dispose(); now[i] = null; drop(dishes[i]); dishes[i] = null; rims[i] = null; if (!key) return;
    now[i] = createCup(key); cups[i].add(now[i].group); const d = CUPS[key]; rims[i] = { x: d.grip, z: 0, y: d.tall + BASE - HOLD, r: d.top };
    cups[i].userData.shape = { rim: { ...rims[i], r: d.top + 0.0035 }, straw: d.float === 'ice' ? new THREE.Vector3(d.grip + STRAW[0], STRAW[1], STRAW[2]) : null }; // for the hand that holds it
    if (d.saucer) { const s = dishes[i] = saucer(d.saucer), a = turns[i]; s.position.set(rest[i].x + d.grip * Math.cos(a), TOP, rest[i].z - d.grip * Math.sin(a)); s.visible = false; group.add(s); }
  }
  return {
    group, seats: SEATS, middle: MIDDLE, cups, rest, rims, meet: new THREE.Vector3(TABLE[0], TOP + 0.34, TABLE[1]),
    /** state: of createDoing; first: whether 'me' sits on seats[0]. */
    set(state, first = true) {
      const begins = state.phase === 'on' && !on; on = state.phase === 'on'; desk.visible = on || state.phase === 'choose';
      for (const i of [0, 1]) {
        const me = (i === 0) === !!first; serve(i, on ? (me ? state.mine : state.theirs) : null); wanted[i] = me ? state.full.me : state.full.them;
        cups[i].visible = !!now[i]; if (dishes[i]) dishes[i].visible = true;
        if (begins) { cups[i].position.copy(rest[i]); cups[i].rotation.set(0, turns[i], 0); now[i]?.fill(wanted[i]); }
      }
      if (begins) warm = 0;
    },
    tick(dt) {
      if (!on) return;
      const still = calm(); time += dt; warm = Math.min(1, warm + dt / 1.5);
      now.forEach((c, i) => { if (!c) return; const far = wanted[i] - c.level; if (far) c.fill(still || Math.abs(far) < 0.004 ? wanted[i] : c.level + far * (1 - Math.exp(-3 * dt))); c.puff(time, still ? 0 : 0.9 * c.hot * warm * Math.min(1, 2.5 * c.level)); });
    },
    dispose() { on = false; for (const i of [0, 1]) serve(i, null); drop(desk); group.removeFromParent(); },
  };
}
