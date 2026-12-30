// Zoya's flying car (docs/STORY.md): a slim hull like a boat's, carried by two long runners, open inside under a drop of glass. Made in code, in metres; its front is +z, the floor inside
// lies at y = 0.16. Two sit side by side as in the car of the avatar world (places/car.js): the same heights, so the same way of sitting fits.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createKit, pipe, smooth } from '../../places/kit.js';

export const FLYER = { width: 2.5, length: 5.2, height: 1.6, floor: 0.16, sit: 0.34 };
const NOSE = 2.55, TAIL = -2.35, MID = -0.12, LONG = 1.34, SEAT = { x: 0.36, y: 0.5, z: -0.28 };
const PAINT = '#5a1626', IVORY = '#cdbfa6', BRASS = '#c79a58', DARK = '#17151d', GOLD = '#ffc46a';

const part = (z) => (z > 0 ? z / NOSE : z / TAIL); // 0 in the middle, 1 at the ends
const wide = (z) => { const t = part(z); return z > 0 ? 1.0 * Math.sqrt(Math.max(0, 1 - t ** 2.3)) : 1.0 * (1 - 0.42 * t ** 2.2) * (t > 0.94 ? Math.sqrt(1 - ((t - 0.94) / 0.062) ** 2 * 0.5) : 1); };
const belt = (z) => 0.8 + (z > 0 ? -0.24 * part(z) ** 2 : 0.1 * part(z) ** 1.6), keel = (z) => -0.05 + (z > 0 ? 0.42 * part(z) ** 2.6 : 0.36 * part(z) ** 2);
const open_ = (z) => { const u = Math.abs((z - MID) / LONG); return u < 1 ? 0.78 * (1 - u ** 2.6) ** 0.5 : 0; }; // half the opening's width
const ridge = (z) => belt(z) + 0.1 * (1 - part(z) ** 2);
/** Heights over the opening, 0 at its ends. */
const glassAt = (z) => { const u = (z - MID) / LONG; return u > -1 && u < 1 ? 0.68 * (1 - Math.abs(u) ** (u > 0 ? 1.9 : 2.5)) ** 0.62 : 0; };

/** A skin over rows of points, one row at each z. */
function skin(zs, row) {
  const rows = zs.map(row), n = rows[0].length, at = [], index = [];
  rows.forEach((r, i) => r.forEach(([x, y]) => at.push(x, y, zs[i]))); for (let i = 0; i < zs.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + n; index.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const both = (half) => [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];

/** The night on paint, metal and glass. The corner's `gloss`: 0 dull, 0.4 paint, 0.95 metal, 2: it glows by itself, as strongly as `warm` says. */
function shiny(u, options) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, ...options });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float gloss; varying float vGloss; varying vec3 vAt, vOut;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vGloss = gloss; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float warm, night; varying float vGloss; varying vec3 vAt, vOut;\nvoid main() {').replace('#include <opaque_fragment>', `
      vec3 look = normalize(vAt - cameraPosition), n = faceforward(normalize(vOut), look, normalize(vOut)), r = reflect(look, n); float own = step(1.5, vGloss), g = vGloss * (1.0 - own);
      float f = mix(0.05 + 0.95 * pow(1.0 - abs(dot(look, n)), 4.0), 1.0, smoothstep(0.5, 1.0, g) * 0.8) * smoothstep(0.0, 0.3, g);
      vec3 seen = mix(mix(vec3(0.05, 0.06, 0.12), vec3(0.17, 0.19, 0.33), smoothstep(-0.7, -0.02, r.y)), mix(vec3(0.30, 0.30, 0.47), vec3(0.03, 0.05, 0.13), smoothstep(0.0, 0.55, r.y)), smoothstep(-0.04, 0.05, r.y));
      seen += vec3(1.0, 0.72, 0.45) * 0.35 * smoothstep(0.985, 1.0, sin(r.x * 23.0) * sin(r.y * 31.0 + 1.0)) * step(abs(r.y), 0.35); // the lights of the towers
      float moon = pow(max(dot(r, normalize(vec3(-0.5, 0.45, -0.74))), 0.0), 60.0) * smoothstep(0.0, 0.3, g);
      outgoingLight = mix(outgoingLight * mix(1.0, warm, own), seen * night, f) + vec3(0.86, 0.9, 1.0) * moon * night * 0.9; diffuseColor.a = min(1.0, diffuseColor.a + (f * 0.75 + moon) * 0.55);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'flyer shine'; return m;
}

/** Returns { group, floor, sit, seats: [driver, passenger] { x, y, z }, wheelAt, steer(angle: more than 0 = left), warm(0 … 1: how much its line of light glows), night(0 … 1), glass(on), dispose }. */
export function createFlyer() {
  const kit = createKit({ sky: '#8c98cc', soil: '#2c2a44', all: 0.62, sun: { from: [0.5, 0.45, 0.74], colour: '#b9c8f4', power: 0.7 }, lamps: [{ at: [0, 1.0, 0.4], colour: '#ffc890', power: 1.5, reach: 0.7 }, { at: [0, 1.25, -1.5], colour: '#ffd2a4', power: 1.1, reach: 0.9 }] }), u = { warm: { value: 0.75 }, night: { value: 1 } }, shine = [], group = kit.group; group.name = 'flyer';
  function polish(list, g, c, gloss, o = {}) {
    kit.place(g, o); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); kit.bake(g, c, { floor: false, glow: gloss === 2 ? 1 : 0, ...o }); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    g.setAttribute('gloss', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(gloss), 1)); list.push(g);
  }
  const join = (list) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); return g; }, paint = (g, o) => polish(shine, g, PAINT, 0.42, o), brass = (g, o) => polish(shine, g, BRASS, 0.9, o), light = (g, c, o) => polish(shine, g, c, 2, o), O = { floor: false };

  const dull = { add(g, c, o) { polish(shine, g, c, 0, o); return dull; } }; // one mesh for all but the glass and the wheel
  const zs = new Set([TAIL, NOSE]); for (let i = 1; i < 22; i++) zs.add(TAIL + (NOSE - TAIL) * (i / 22)); for (let i = 0; i <= 12; i++) { const c = Math.cos((i / 12) * Math.PI) * LONG; zs.add(MID + c * 0.9995); } for (const c of [0.992, 0.98]) for (const s of [-1, 1]) zs.add(MID + s * c * LONG); for (const k of [0.02, 0.06, 0.14, 0.28]) { zs.add(NOSE - k); zs.add(TAIL + k * 0.5); }
  const all = [...zs].sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 0.004);
  const outline = (z) => { // the right half, from the keel round the side and over the shoulder to the opening's edge
    const w = Math.max(0.01, wide(z)), b = keel(z), t = belt(z), c = Math.min(open_(z), w - 0.08), out = [];
    for (let i = 0; i <= 11; i++) { const a = (i / 11) * (Math.PI / 2); out.push([w * Math.sin(a) ** 0.8, b + (t - 0.07 - b) * (1 - Math.cos(a) ** 0.72)]); }
    const x1 = Math.max(0, w - 0.09); for (let i = 1; i <= 3; i++) { const a = (i / 3) * (Math.PI / 2); out.push([x1 + (w - x1) * Math.cos(a), t - 0.07 + 0.07 * Math.sin(a)]); }
    const to = Math.max(0, c); for (let i = 1; i <= 5; i++) { const k = i / 5, x = x1 + (to - x1) * k; out.push([x, t + (ridge(z) - t) * smooth(0, 1, w > 0.02 ? 1 - x / w : 1)]); } return out;
  };
  paint(skin(all, outline)); paint(skin(all, (z) => outline(z).map(([x, y]) => [-x, y]).reverse()));
  { const flat = both(outline(TAIL)), s = new THREE.Shape(flat.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(s); g.translate(0, 0, TAIL); polish(shine, g, '#2a1119', 0.42); }

  // inside: walls and floor, two seats, a shelf before them
  const inside = all.filter((z) => z >= MID - LONG && z <= MID + LONG), rim = (z) => { const o = outline(z).at(-1); return [o[0], o[1]]; };
  dull.add(skin(inside, (z) => { const [c, y] = rim(z), f = Math.min(FLYER.floor + 0.35 * Math.max(0, Math.abs((z - MID) / LONG) - 0.62), y); return both([[0, f], [c * 0.8, f], [c * 0.93, f + 0.08], [c * 0.98, (f + y) / 2], [c, y]].reverse()); }), '#3a2028', { ...O, tint: (c, p) => { if (p.y < 0.2) c.set('#1d161c'); } });
  for (const s of [-1, 1]) {
    const x = s * SEAT.x; dull.add(kit.block(0.55, 0.19, 0.56, 0.07), IVORY, { at: [x, SEAT.y - 0.1, SEAT.z + 0.05], ...O }).add(kit.block(0.46, 0.2, 0.44, 0.04), DARK, { at: [x, 0.27, SEAT.z + 0.02], ...O });
    dull.add(kit.block(0.55, 0.5, 0.12, 0.055), IVORY, { at: [x, 0.74, -0.53], turn: [-0.15, 0, 0], ...O }); for (const k of [-0.1, 0.1]) dull.add(kit.box(0.006, 0.42, 0.01), '#8d7c66', { at: [x + k, 0.74, -0.466], turn: [-0.15, 0, 0], ...O });
    brass(pipe([[x - 0.25, 0.985, -0.6], [x, 1.0, -0.605], [x + 0.25, 0.985, -0.6]], 0.011, 6, 8), O);
  }
  dull.add(kit.block(0.13, 0.12, 0.62, 0.04), '#3a2028', { at: [0, 0.46, -0.2], ...O }).add(kit.block(1.3, 0.12, 0.24, 0.05), DARK, { at: [0, 0.8, 0.6], turn: [0.12, 0, 0], ...O }); // the arm rest and the shelf
  light(kit.box(1.02, 0.007, 0.01), '#ffd9a0', { at: [0, 0.832, 0.485] }); for (const x of [-0.42, -0.3, 0.36]) dull.add(kit.tube(0.043, 0.043, 0.012, 18), '#ffdfae', { at: [x, 0.845, 0.52], turn: [1.1, 0, 0], ...O, glow: 0.75 }); // a line of light and three round dials

  // edges of brass: round the opening and along the shoulder; under it the line that tells how near the lion is
  const edge = inside.map((z) => { const [x, y] = rim(z); return [x, y + 0.012, z]; }), loop = [...edge, ...edge.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z])];
  brass(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop.map((p) => new THREE.Vector3(...p)), true, 'centripetal'), 72, 0.015, 6, true), O);
  const side = (s, up, out) => all.filter((z) => z > -1.85 && z < NOSE - 0.12).map((z) => [s * (wide(z) + out), belt(z) - up, z]);
  for (const s of [-1, 1]) { brass(pipe(side(s, 0.085, 0.002), 0.012, 5, 40), O); light(pipe(side(s, 0.15, -0.004), 0.0095, 5, 40), GOLD, O); }
  // behind: one line of light, round the corners
  const tail = Array.from({ length: 15 }, (_, i) => { const x = (i / 7 - 1) * 0.5; return [x, 0.66 - 0.05 * (x / 0.5) ** 2, TAIL - 0.012]; }); light(pipe(tail, 0.0095, 6, 24), '#ff5a48', O); light(pipe(tail.map(([x, y, z]) => [x * 0.55, y - 0.085, z]), 0.007, 5, 16), GOLD, O);

  // the two runners that carry it, each on two bent arms; warm light lies along their undersides
  for (const s of [-1, 1]) {
    const x = s * 1.12, run = (z) => 0.105 * Math.max(0.02, 1 - Math.abs((z + 0.1) / 2.32) ** 3.2) ** 0.5, up = (z) => -0.06 + 0.16 * smooth(0.9, 2.3, z), rz = Array.from({ length: 25 }, (_, i) => -2.42 + 4.64 * (0.5 - 0.5 * Math.cos((i / 24) * Math.PI)));
    polish(shine, skin(rz, (z) => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * Math.PI; return [x + run(z) * Math.cos(a), up(z) + run(z) * 0.85 * Math.sin(a)]; })), '#2b2733', 0.5);
    brass(pipe(rz.slice(2, -2).map((z) => [x + s * run(z) * 0.98, up(z) + 0.015, z]), 0.008, 5, 30), O);
    light(pipe(rz.slice(4, -5).map((z) => [x, up(z) - run(z) * 0.86, z]), 0.024, 6, 24), '#ffd7a2', O); light(kit.ball(0.036, 12), '#ff8468', { at: [x, -0.06, -2.435], size: [1, 1, 0.35], ...O });
    for (const z of [-1.35, 1.1]) polish(shine, pipe([[s * (wide(z) - 0.1), 0.34, z], [s * (wide(z) + 0.05), 0.24, z], [x - s * 0.01, -0.02 + (z > 1 ? 0.03 : 0), z + 0.05]], 0.038, 8, 10), '#2b2733', 0.6);
  }
  kit.halo([0, 0.62, TAIL - 0.12], 1.1, '#ff4a38', 0.13); for (const s of [-1, 1]) { kit.halo([s * 1.12, -0.06, -2.44], 0.4, '#ff5a40', 0.4); }

  const gloss = shiny(u);
  // the wheel: two handles on a bow, in a holder tilted to whoever drives
  const wheelAt = { x: -SEAT.x, y: 0.9, z: 0.21, radius: 0.165, tilt: 0.42 }, holder = new THREE.Group(), bow = []; for (const s of [-1, 1]) { const arc = Array.from({ length: 7 }, (_, i) => { const a = s * (0.95 + 0.22 * i); return [0.165 * Math.sin(a), 0.165 * Math.cos(a), 0]; }); polish(bow, pipe(arc, 0.015, 8, 12), IVORY, 0.2, O); polish(bow, pipe([[0, -0.03, 0], [s * 0.1, -0.02, 0], [s * 0.163, 0.02, 0]], 0.009, 6, 8), BRASS, 0.9, O); }
  polish(bow, kit.ball(0.032, 12), BRASS, 0.9, { ...O, at: [0, -0.03, 0], size: [1, 1, 0.5] }); holder.position.set(wheelAt.x, wheelAt.y, wheelAt.z); holder.rotation.x = wheelAt.tilt; const hand = kit.mesh(join(bow), gloss, 'steering wheel'); group.add(holder); holder.add(hand);
  dull.add(pipe([[wheelAt.x, wheelAt.y - 0.02, wheelAt.z], [wheelAt.x, 0.79, 0.52]], 0.018, 8, 2), DARK, O);
  kit.mesh(join(shine), gloss, 'paint');
  // the glass
  const drop = [], N = 16; polish(drop, skin(inside, (z) => { const [c, y] = rim(z), h = glassAt(z); return Array.from({ length: N + 1 }, (_, i) => { const a = (i / N) * Math.PI; return [c * Math.cos(a), y + 0.012 + h * Math.sin(a) ** 0.9]; }); }), '#a9bbe0', 0.3);
  kit.done(); { const shade = group.getObjectByName('shadow'); shade.geometry.dispose(); shade.material.dispose(); group.remove(shade); }
  const glass = kit.mesh(join(drop), shiny(u, { transparent: true, opacity: 0.05, depthWrite: false }), 'glass'); glass.renderOrder = 13;
  return {
    group, floor: FLYER.floor, sit: FLYER.sit, wheelAt, seats: [-1, 1].map((s) => ({ x: s * SEAT.x, y: SEAT.y, z: SEAT.z })),
    steer(angle) { hand.rotation.z = -1.6 * Math.min(0.5, Math.max(-0.5, angle || 0)); }, warm(k) { u.warm.value = 0.75 + 1.1 * Math.min(1, Math.max(0, k)); }, night(k) { u.night.value = k; }, glass(on) { glass.visible = on; },
    /** The glass swings up from behind, 0 to 1. */
    open(k) { const a = -0.95 * k, y = 0.95, z = MID - LONG; glass.rotation.x = a; glass.position.set(0, y - y * Math.cos(a) + z * Math.sin(a), z - y * Math.sin(a) - z * Math.cos(a)); }, dispose() { kit.dispose(); },
  };
}
