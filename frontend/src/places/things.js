// Things that stand in more than one place. kit: see kit.js; r: random numbers.
import * as THREE from 'three';
import { FINISH, pipe, strip } from './kit.js';

export const BRASS = '#b98d4e';

/** Floorboards, going on at the picture's edges. hue, strong, light: their colour, as in hsl(). */
export const boards = (hue = 27, strong = 38, light = 41) => (g, w, h, r) => {
  const n = 22, d = h / n;
  for (let i = 0; i < n; i++) for (let k0 = 0, x0 = r() * w * 0.5, cut = w * (0.35 + 0.3 * r()); k0 < 2; k0++) for (const [x, l, c] of [[x0 + (k0 ? cut : 0), k0 ? w - cut : cut, `hsl(${hue + 5 * r()},${strong + 8 * r()}%,${light + 9 * r()}%)`]].flatMap(([a, b, c]) => [[a, b, c], [a - w, b, c]])) { // two boards to a row, going on at the other side
    g.fillStyle = c; g.fillRect(x, i * d, l, d);
    for (let k = 0; k < 9; k++) { const y = i * d + r() * d; g.strokeStyle = `rgba(58,30,12,${0.05 + 0.13 * r()})`; g.lineWidth = 0.6 + 1.4 * r(); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + 5 * (r() - 0.5), x + l * 0.7, y + 5 * (r() - 0.5), x + l, y); g.stroke(); }
    g.fillStyle = 'rgba(30,14,6,0.55)'; g.fillRect(x, i * d, 2, d);
  }
  for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(30,14,6,0.55)'; g.fillRect(0, i * d, w, 2); g.fillStyle = 'rgba(255,226,180,0.12)'; g.fillRect(0, i * d + 2, w, 1.5); }
};

/** A bistro chair; turn 0 looks away from the viewer's side. */
export function chair(kit, x, z, turn) {
  const inside = { at: [x, 0, z], turn: [0, turn, 0] }, c = '#5e3a22';
  kit.under(x, z, 0.75, 0.75, 0.5).add(kit.tube(0.2, 0.19, 0.035, 20), '#a87143', { at: [0, 0.455, 0], inside });
  for (const [lx, lz] of [[-0.14, -0.13], [0.14, -0.13]]) kit.add(kit.tube(0.013, 0.016, 0.46, 8), c, { at: [lx * 1.1, 0.23, lz * 1.1], turn: [0.09, 0, Math.sign(lx) * 0.08], inside });
  for (const s of [-1, 1]) kit.add(pipe([[s * 0.18, 0, 0.19], [s * 0.165, 0.45, 0.15], [s * 0.16, 0.72, 0.19], [s * 0.1, 0.885, 0.215], [0, 0.915, 0.22]], 0.014, 8, 16), c, { inside }).add(pipe([[s * 0.06, 0.46, 0.16], [s * 0.075, 0.68, 0.18], [s * 0.03, 0.9, 0.215]], 0.009, 6, 8), c, { inside });
}
/** A small chair in velvet on brass legs; as high as chair(), and its back is on the same side. */
export function velvetChair(kit, x, z, turn, cloth = '#6d2636') {
  const inside = { at: [x, 0, z], turn: [0, turn, 0] }, deep = '#' + new THREE.Color(cloth).multiplyScalar(0.8).getHexString();
  kit.under(x, z, 0.78, 0.78, 0.55).add(kit.block(0.43, 0.085, 0.42, 0.034), cloth, { at: [0, 0.432, 0], inside })
    .add(new THREE.LatheGeometry([[0.225, 0.42], [0.262, 0.43], [0.285, 0.76], [0.272, 0.8], [0.25, 0.8], [0.238, 0.76], [0.225, 0.42]].map(([a, b]) => new THREE.Vector2(a, b)), 14, -0.36 * Math.PI, 0.72 * Math.PI), deep, { at: [0, 0, -0.03], inside });
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.add(kit.tube(0.013, 0.008, 0.4, 6), BRASS, { at: [lx * 0.175, 0.2, lz * 0.165], turn: [-lz * 0.07, 0, lx * 0.07], inside });
}
/** A round table: a stone top with a soft edge on a dark foot. top: how high its face is. */
export function stoneTable(kit, x, z, top = 0.762, wide = 0.39, stone = '#ded3c4') {
  kit.add(kit.turned([[0.001, 0], [wide - 0.03, 0], [wide - 0.004, 0.007], [wide, 0.016], [wide - 0.004, 0.025], [wide - 0.014, 0.03], [0.001, 0.03]], 36), stone, { at: [x, top - 0.03, z] }).add(kit.tube(wide - 0.03, wide - 0.05, 0.014, 32), BRASS, { at: [x, top - 0.037, z] })
    .add(kit.tube(0.022, 0.026, top - 0.08, 12), '#29211f', { at: [x, top / 2, z] }).add(kit.ring(0.034, 0.008, 14), BRASS, { at: [x, 0.1, z], turn: [Math.PI / 2, 0, 0] }).add(kit.turned([[0.001, 0.06], [0.035, 0.055], [0.16, 0.022], [0.2, 0.012], [0.205, 0], [0.001, 0]], 24), '#29211f', { at: [x, 0, z] });
}
/** A globe of milk glass on its cord, with a cap of brass. */
export function globe(kit, x, y, z, ceiling, size = 0.13, { colour = '#ffdfae', halo = 1.3, much = 0.42 } = {}) {
  kit.add(kit.tube(0.005, 0.005, ceiling - y - size, 5), '#1c1718', { at: [x, (ceiling + y + size) / 2, z] }).add(kit.turned([[0.012, 0.07], [0.02, 0.05], [0.052, 0.035], [0.062, 0], [0.001, 0]], 16), BRASS, { at: [x, y + size * 0.88, z] })
    .add(kit.ball(size, 20), colour, { at: [x, y, z], glow: 1.3, tint: (c, p, n) => c.multiplyScalar(0.92 - 0.14 * n.y) }).halo([x, y, z], halo, '#ffa658', much);
}
/** A candle in its holder, lit. */
export function candle(kit, x, y, z) {
  kit.add(kit.turned([[0.001, 0], [0.05, 0], [0.046, 0.012], [0.02, 0.02], [0.02, 0.04], [0.001, 0.04]], 16), '#c79a4b', { at: [x, y, z] }).add(kit.tube(0.014, 0.014, 0.13, 10), '#fff1d6', { at: [x, y + 0.102, z], glow: 0.95 })
    .add(kit.ball(0.011, 8), '#ffdf94', { at: [x, y + 0.185, z], size: [1, 2.1, 1], glow: 2.2 }).halo([x, y + 0.187, z], 0.62, '#ff9a3c', 0.62);
}
export function wineGlass(kit, x, y, z) {
  kit.add(kit.turned([[0.001, 0], [0.03, 0], [0.004, 0.008], [0.004, 0.075], [0.03, 0.1], [0.035, 0.13], [0.03, 0.165]], 14), '#7c1f2c', { at: [x, y, z], tint: (c, p) => { if (p.y < y + 0.087 || p.y > y + 0.137) c.set('#d8c8b8'); } });
}
/** A plant with broad leaves in a clay pot, or in another. */
export function plant(kit, r, x, y, z, size, leaves, { pot = '#c8694a', green = ['#3c7a45', '#4f9150', '#2d6440'] } = {}) {
  kit.add(kit.turned([[0.001, 0], [0.13, 0], [0.18, 0.3], [0.165, 0.3], [0.15, 0.25], [0.001, 0.25]], 20), pot, { at: [x, y, z], size, tint: (c, p) => { if (p.y > y + 0.24 * size && Math.hypot(p.x - x, p.z - z) < 0.12 * size) c.set('#3d2a1e'); } });
  for (let k = 0; k < leaves; k++) {
    const a = k * 2.4 + r(), d = 0.35 + 0.35 * r(), h = 0.55 + 0.75 * r(), points = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [d * t * Math.cos(a), 0.26 + h * (1.55 * t - 0.72 * t * t), d * t * Math.sin(a)]; });
    kit.add(strip(points, (t) => (t < 0.35 ? 0.012 : 0.24 * Math.sin(Math.PI * Math.min(1, (t - 0.3) / 0.7)) + 0.004), [-Math.sin(a), 0, Math.cos(a)]), green[k % 3], { at: [x, y, z], size, thin: true });
  }
}

/**
 * Lamps hanging down, each with its light as a cone in the haze. list: [colour, x, y, z]; the floor is at 0, where the light has faded.
 * Returns one group for each lamp: turn it, and the light turns.
 */
export function beams(kit, list, { long = 5.4, wide = 0.66, strength = 0.66 } = {}) {
  const ray = kit.keep(new THREE.CylinderGeometry(0.07, wide, long, 48, 1, true).translate(0, -long / 2, 0)), base = kit.keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, uniforms: { colour: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 at; varying float edge, high; void main() { at = uv; high = (modelMatrix * vec4(position, 1.0)).y; vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); edge = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 colour; varying vec2 at; varying float edge, high; void main() { gl_FragColor = vec4(colour * (0.12 + 0.88 * pow(at.y, 1.5)) * pow(edge, 2.4) * smoothstep(0.0, 1.5, high) * ${strength.toFixed(2)}, 1.0); ${FINISH} }`,
  }));
  return list.map(([c, x, y, z]) => {
    const o = new THREE.Group(), m = kit.keep(base.clone()); m.uniforms.colour.value.set(c); const cone = new THREE.Mesh(ray, m); cone.renderOrder = 2; cone.name = 'beam'; o.add(cone); o.position.set(x, y, z); kit.group.add(o);
    kit.add(kit.tube(0.11, 0.13, 0.26, 16), '#24242f', { at: [x, y, z] }).add(kit.box(0.3, 0.08, 0.16), '#2c2c38', { at: [x, y + 0.15, z] }).add(kit.tube(0.1, 0.1, 0.02, 16), c, { at: [x, y - 0.135, z], glow: 1.8 }).halo([x, y - 0.17, z], 1.3, c, 0.6);
    return o;
  });
}
/** A soft cushion, one metre each way: `size` makes it what it is to be. */
export function cushion() {
  const g = new THREE.SphereGeometry(1, 24, 16), at = g.attributes.position, press = (v) => 0.5 * Math.sign(v) * Math.abs(v) ** 0.42;
  for (let i = 0; i < at.count; i++) at.setXYZ(i, press(at.getX(i)), press(at.getY(i)), press(at.getZ(i)));
  g.computeVertexNormals(); return g;
}

/** A couch for two, 1.7 m wide; the front is +z before `inside` turns it. */
export function couch(kit, inside, cloth, pillow) {
  const w = 1.7, wood = '#6b4634', back = '#' + new THREE.Color(cloth).multiplyScalar(0.86).getHexString();
  kit.under(inside.at[0], inside.at[2], w + 0.5, 1.5, 0.55, inside.turn[1]).add(kit.box(w, 0.14, 0.8), wood, { at: [0, 0.2, 0], inside }).add(cushion(), back, { at: [0, 0.52, -0.37], size: [w, 0.74, 0.2], inside });
  for (const s of [-1, 1]) {
    kit.add(cushion(), back, { at: [s * (w / 2), 0.4, 0], size: [0.2, 0.5, 0.84], inside }).add(cushion(), cloth, { at: [s * 0.38, 0.36, 0.04], size: [0.75, 0.24, 0.76], inside }).add(cushion(), cloth, { at: [s * 0.38, 0.66, -0.25], turn: [-0.14, 0, 0], size: [0.72, 0.42, 0.16], inside });
    for (const z of [-0.3, 0.3]) kit.add(kit.box(0.07, 0.14, 0.07), wood, { at: [s * (w / 2 - 0.1), 0.07, z], inside });
  }
  kit.add(cushion(), pillow, { at: [0, 0.6, -0.14], turn: [-0.3, 0, 0.12], size: [0.34, 0.34, 0.14], inside });
}
