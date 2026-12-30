// The gate one comes and goes through (docs/FUTURE_GATE.md), and what hangs in it while it is being mended: mirrors and a beam, jellyfish of light, or plants in glass. Everything is a child of `group`, whose middle is the middle of the ring.
import * as THREE from 'three';
import { FINISH, createKit, paint, soft as spotted } from '../../places/kit.js';
import { COLS, PLANTS, ROWS, SINGERS } from './missions.js';

export const RING = 1.55, LOW = 1.66, HIGH = 3.72, STEP = 0.62; // its radius; how high its middle is when one can walk through, and while it is dark; between two places for a mirror
export const JELLY = ['#ff9ecb', '#8fe0ff', '#ffd98a', '#b9a4ff', '#8ff0c4'];
const spot = (c, y) => [(c - (COLS - 1) / 2) * STEP, (y - (ROWS - 1) / 2) * STEP, 0.06], round = (i, n, r, from = Math.PI / 2) => [r * Math.cos(from - (i / n) * 2 * Math.PI), r * Math.sin(from - (i / n) * 2 * Math.PI), 0.06];

/** The light in the ring: 0 dark, 1 open. */
function portal(kit, tint) {
  const u = { much: { value: 1 }, time: { value: 0 }, tint: { value: new THREE.Color(tint) } };
  const o = kit.mesh(new THREE.CircleGeometry(RING * 0.97, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying vec2 on; void main() { on = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float much, time; uniform vec3 tint; varying vec2 on;
      void main() { float r = length(on), a = atan(on.y, on.x), turn = a + 3.2 * r - time * 0.7, arms = 0.5 + 0.5 * sin(turn * 3.0 + 1.3 * sin(turn * 2.0 + time * 0.4)), fine = 0.5 + 0.5 * sin(a * 11.0 - 9.0 * r + time * 1.9);
        float reach = smoothstep(0.99 - much * 1.2, 1.0 - much, r) * min(1.0, much * 4.0) * smoothstep(1.02, 0.96, r); vec3 k = tint * (0.24 + 0.62 * arms * r + 0.2 * fine * r * r) + vec3(1.0, 0.96, 0.88) * (0.75 * exp(-r * r * 7.0) + 0.5 * smoothstep(0.86, 1.0, r));
        gl_FragColor = vec4(k, reach * 0.94); ${FINISH} }` }), 'portal'); o.renderOrder = 15; return u;
}
const additive = (colour, opacity = 1) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

/** A soft round light that always faces us. */
function halo(kit, colour, size, opacity = 0) { const m = kit.keep(new THREE.SpriteMaterial({ map: kit.keep(paint(64, 64, (g, w) => spotted(g, w / 2, w / 2, w / 2, '255,255,255', 1))), color: colour, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), s = new THREE.Sprite(m); s.scale.setScalar(size); return s; }

function lightPiece(kit, group) {
  const glass = kit.keep(new THREE.BoxGeometry(0.5, 0.045, 0.1)), rim = kit.keep(new THREE.TorusGeometry(0.27, 0.012, 6, 30)), face = kit.keep(new THREE.MeshBasicMaterial({ color: '#dff0ff' })), held = kit.keep(new THREE.MeshBasicMaterial({ color: '#7d86b4' }));
  const mirrors = Array.from({ length: 6 }, () => { const g = new THREE.Group(), m = new THREE.Mesh(glass, face); g.add(m, new THREE.Mesh(rim, held)); g.userData.bar = m; g.visible = false; group.add(g); return g; });
  const bit = kit.keep(new THREE.BoxGeometry(1, 0.03, 0.03)), haze = kit.keep(new THREE.BoxGeometry(1, 0.12, 0.02)), core = kit.keep(additive('#fff2c4')), soft = kit.keep(additive('#ffb648', 0.34)), rays = Array.from({ length: 26 }, () => { const g = new THREE.Group(); g.add(new THREE.Mesh(bit, core), new THREE.Mesh(haze, soft)); g.visible = false; g.renderOrder = 16; group.add(g); return g; });
  const gem = kit.keep(new THREE.MeshBasicMaterial({ color: '#5a6a9a' })), crystal = new THREE.Mesh(kit.keep(new THREE.OctahedronGeometry(0.17)), gem), glow = halo(kit, '#ffcf7a', 1.2), lamp = new THREE.Mesh(kit.keep(new THREE.SphereGeometry(0.09, 14, 10)), core); crystal.scale.y = 1.4; group.add(crystal, glow, lamp);
  let lit = 0;
  return {
    spots: (m) => m.puzzle.mirrors.map((x) => spot(x.c, x.y)),
    update(dt, m, time) {
      const { puzzle, beam } = m, ease = 1 - Math.exp(-14 * dt); mirrors.forEach((g, i) => { const x = puzzle.mirrors[i]; g.visible = !!x; if (!x) return; g.position.set(...spot(x.c, x.y)); const bar = g.userData.bar; bar.rotation.z += ((x.way * Math.PI) / 4 - bar.rotation.z) * ease; });
      rays.forEach((g, i) => { const a = beam.cells[i], b = beam.cells[i + 1]; g.visible = !!b; if (!b) return; const p = spot(...a), q = spot(...b), flat = p[1] === q[1]; g.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.06); g.rotation.z = flat ? 0 : Math.PI / 2; g.scale.set(STEP, 1, 1); });
      lit += ((m.solved ? 1 : 0) - lit) * (1 - Math.exp(-6 * dt)); const at = spot(...puzzle.goal); crystal.position.set(...at); glow.position.set(...at); crystal.rotation.y = time * 0.8; gem.color.set('#7f92cf').lerp(new THREE.Color('#fff0bd'), lit); glow.material.opacity = 0.35 + 0.65 * lit; glow.scale.setScalar(0.9 + 1.2 * lit); lamp.position.set(...spot(-1, puzzle.from));
    },
  };
}

function songPiece(kit, group) {
  const bell = kit.keep(new THREE.LatheGeometry([[0, 0.2], [0.09, 0.185], [0.16, 0.14], [0.2, 0.06], [0.205, -0.01], [0.18, -0.03], [0.12, 0.0]].map(([x, y]) => new THREE.Vector2(x, y)), 22)), thread = kit.keep(new THREE.CylinderGeometry(0.009, 0.002, 0.42, 5, 6).translate(0, -0.21, 0));
  const own = JELLY.map((c, i) => { const g = new THREE.Group(), skin = kit.keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })), shine = halo(kit, c, 1.1), light = shine.material, legs = Array.from({ length: 6 }, (_, k) => { const t = new THREE.Mesh(thread, skin); t.position.set(0.11 * Math.cos(k * 1.05), 0, 0.11 * Math.sin(k * 1.05)); return t; }); g.add(new THREE.Mesh(bell, skin), shine, ...legs); g.position.set(...round(i, SINGERS, 0.86)); group.add(g); return { g, skin, light, legs, k: 0 }; });
  return {
    spots: () => own.map((_, i) => round(i, SINGERS, 0.86)), /** one of them sings */ ring(i) { if (own[i]) own[i].k = 1; },
    update(dt, m, time, calm) { own.forEach((o, i) => { o.k = Math.max(0, o.k - dt * 1.9); const b = calm ? 0 : Math.sin(time * 1.6 + i * 1.7), s = 1 + 0.05 * b + 0.28 * o.k, all = m.solved ? 1 : 0; o.g.scale.set(s, s * (1 - 0.07 * b), s); o.g.position.y = round(i, SINGERS, 0.86)[1] + 0.035 * b; o.skin.opacity = 0.42 + 0.55 * Math.max(o.k, all); o.light.opacity = 0.3 + 0.7 * Math.max(o.k, 0.5 * all); o.legs.forEach((t, k) => { t.rotation.set(0.16 * Math.sin(time * 1.4 + k + i) * (calm ? 0 : 1), 0, 0.16 * Math.cos(time * 1.2 + k * 1.3 + i) * (calm ? 0 : 1)); }); }); },
  };
}

function gardenPiece(kit, group) {
  const leafy = new THREE.BufferGeometry(), at = [], idx = []; for (let k = 0; k < 9; k++) { const a = k * 2.4, h = 0.06 + k * 0.025, l = 0.17 - k * 0.008, c = Math.cos(a), s = Math.sin(a), n = at.length / 3; at.push(0, h, 0, l * 0.5 * c - 0.045 * s, h + 0.06, l * 0.5 * s + 0.045 * c, l * 0.5 * c + 0.045 * s, h + 0.06, l * 0.5 * s - 0.045 * c, l * c, h + 0.03, l * s); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  leafy.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); leafy.setIndex(idx); kit.keep(leafy); const stem = kit.keep(new THREE.CylinderGeometry(0.01, 0.014, 0.27, 6).translate(0, 0.135, 0)), bud = kit.keep(new THREE.SphereGeometry(0.05, 12, 9)), glass = kit.keep(new THREE.SphereGeometry(0.27, 20, 14)), dish = kit.keep(new THREE.CylinderGeometry(0.17, 0.11, 0.09, 18)), pane = kit.keep(additive('#bfe9ff', 0.09)), clay = kit.keep(new THREE.MeshBasicMaterial({ color: '#8a5a48' })), rim = kit.keep(new THREE.TorusGeometry(0.27, 0.012, 6, 34));
  const well = new THREE.Color('#5fc26b'), dry = new THREE.Color('#ff9a3c'), gone = new THREE.Color('#8a6a4a'), own = Array.from({ length: PLANTS }, (_, i) => { const g = new THREE.Group(), plant = new THREE.Group(), green = kit.keep(new THREE.MeshBasicMaterial({ color: well, side: THREE.DoubleSide })), flower = kit.keep(new THREE.MeshBasicMaterial({ color: '#ffe2f0' })), edge = kit.keep(new THREE.MeshBasicMaterial({ color: '#9fb6c8' })), b = new THREE.Mesh(bud, flower), pot = new THREE.Mesh(dish, clay); b.position.y = 0.29; plant.add(new THREE.Mesh(stem, green), new THREE.Mesh(leafy, green), b); plant.position.y = pot.position.y = -0.17; pot.position.y -= 0.03; g.add(pot, plant, new THREE.Mesh(glass, pane), new THREE.Mesh(rim, edge)); g.position.set(...round(i, PLANTS, 0.98)); group.add(g); return { g, plant, green, flower, edge, bud: b, k: 0, lost: 0 }; });
  return {
    spots: () => own.map((_, i) => round(i, PLANTS, 0.98)), ring(i) { if (own[i]) own[i].k = 1; }, lost(i) { if (own[i]) own[i].lost = 1; },
    update(dt, m, time, calm) { own.forEach((o, i) => { o.k = Math.max(0, o.k - dt * 1.2); o.lost = Math.max(0, o.lost - dt * 0.5); const t = m.thirst(i), is = m.dry(i), ease = 1 - Math.exp(-5 * dt), hang = is ? 0.35 + 0.75 * t : o.lost * 1.3; o.plant.rotation.z += ((i % 2 ? 1 : -1) * hang + (calm ? 0 : 0.04 * Math.sin(time * 1.2 + i)) - o.plant.rotation.z) * ease; o.green.color.lerp(o.lost > 0.05 ? gone : is ? dry : well, ease); o.edge.color.set(is ? '#ffb347' : '#8fb0c4').lerp(new THREE.Color('#bff3ff'), o.k); o.edge.color.multiplyScalar(is && !calm ? 0.8 + 0.5 * Math.abs(Math.sin(time * (3 + 5 * t))) : 1); o.bud.scale.setScalar(m.solved ? 1.7 : 0.8 + o.k); o.g.scale.setScalar(1 + 0.1 * o.k); }); },
  };
}
const PIECES = { light: lightPiece, song: songPiece, garden: gardenPiece };

/** light: createKit's; tint: of the portal; metal: of the ring; calm () */
export function createGate({ light, tint, metal, calm = () => false }) {
  const kit = createKit({ ...light, lamps: [] }), group = kit.group; group.name = 'gate'; kit.add(new THREE.TorusGeometry(RING + 0.07, 0.1, 14, 80), metal, { floor: false }).add(new THREE.TorusGeometry(RING - 0.04, 0.016, 8, 80), '#ffffff', { at: [0, 0, 0.075], glow: 0.9 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI; kit.add(kit.block(0.2, 0.3, 0.27, 0.04), i % 3 ? metal : '#f0d9a8', { at: [(RING + 0.09) * Math.cos(a), (RING + 0.09) * Math.sin(a), 0], turn: [0, 0, a + Math.PI / 2], floor: false }); }
  const u = portal(kit, tint); kit.done(); const flat = group.getObjectByName('shadow'); if (flat) flat.visible = false;
  const work = new THREE.Group(); work.visible = false; group.add(work); let piece = null, mission = null, want = 1, high = LOW, time = 0; const v = new THREE.Vector3(); group.position.set(0, LOW, 0);
  return {
    group, get open() { return u.much.value; }, get settled() { return Math.abs(high - group.position.y) < 0.02; },
    /** 1: light in it, 0: dark. up: hangs overhead. */ to(k, up) { want = k; high = up ? HIGH : LOW; }, /** at once */ set(k, up) { this.to(k, up); u.much.value = k; group.position.y = high; },
    /** What is to be done in it, or null. */ hang(m) { mission = m; if (m && !piece) piece = PIECES[m.kind](kit, work); work.visible = !!m; if (m) piece.update(9, m, 0, true); },
    spots() { return mission && piece ? piece.spots(mission) : []; }, ring(i) { piece?.ring?.(i); }, lost(i) { piece?.lost?.(i); }, /** a spot in the world */ at(p, out = v) { return group.localToWorld(out.set(...p)); },
    update(dt) { time += dt; if (!calm()) u.time.value = time; const k = u.much.value; u.much.value = k + Math.sign(want - k) * Math.min(Math.abs(want - k), dt / 1.4); const y = group.position.y; group.position.y = y + (high - y) * (1 - Math.exp(-(calm() ? 6 : 1.9) * dt)); if (mission) piece.update(dt, mission, time, calm()); },
    dispose() { kit.dispose(); },
  };
}
