// What the 3D places are built with (docs/PLACES.md). All shapes of a place go into a few meshes, and their light is worked out once, for every
// corner, while building: there are no extra lamps and no extra shadows to draw, so a place costs an ordinary laptop very little.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function seeded(a) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export { smooth };

/** A picture painted in code, as a texture; without a page (in the tests) an empty one. */
export function paint(w, h, draw, { repeat = null, seed = 7 } = {}) {
  let tex;
  if (typeof document === 'undefined') tex = new THREE.Texture();
  else {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    draw(c.getContext('2d'), w, h, seeded(seed)); tex = new THREE.CanvasTexture(c);
  }
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(...repeat); }
  return tex;
}
export const fade = (g, x0, y0, x1, y1, stops) => { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; };
export const soft = (g, x, y, r, rgb, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(0.5, `rgba(${rgb},${a * 0.36})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
/** Small uneven spots all over, so a surface does not look like plastic. */
export const grain = (g, w, h, r, n, dark = 0.05, light = 0.05, size = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? `rgba(0,0,0,${dark * r()})` : `rgba(255,255,255,${light * r()})`; const s = 1 + size * r(); g.fillRect(r() * w, r() * h, s, s); } };
const SPOT = (g, w) => soft(g, w / 2, w / 2, w / 2, '255,255,255', 1);

const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d), tube: (r0, r1, h, n = 12) => new THREE.CylinderGeometry(r0, r1, h, n), ball: (r, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)),
  block: (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), // a box without sharp edges: nothing real has them
  ring: (r, t, n = 20) => new THREE.TorusGeometry(r, t, 6, n), turned: (points, n = 16) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n), cone: (r, h, n = 12) => new THREE.ConeGeometry(r, h, n),
};
/** A strip along points, [x, y, z] each, `width(t)` wide, lying across `side`. */
export function strip(points, width, side) {
  const at = [], index = [], n = points.length;
  points.forEach((p, i) => { const w = width(i / (n - 1)) / 2; for (const s of [-1, 1]) at.push(p[0] + side[0] * w * s, p[1] + side[1] * w * s, p[2] + side[2] * w * s); if (i < n - 1) { const a = 2 * i; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
export function pipe(points, r, n = 8, steps = 20) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, n); }

/**
 * @param light { sky, soil: colours from above and below, all: how strong; sun: { from: [x, y, z], colour, power } | null; lamps: [{ at, colour, power, reach }] }
 */
export function createKit(light) {
  const group = new THREE.Group(), solid = [], blobs = [], glows = [], own = new Set(); group.name = 'place';
  const sky = new THREE.Color(light.sky), soil = new THREE.Color(light.soil), sun = light.sun && { dir: new THREE.Vector3(...light.sun.from).normalize(), colour: new THREE.Color(light.sun.colour).multiplyScalar(light.sun.power) };
  const lamps = (light.lamps ?? []).map((l) => ({ at: new THREE.Vector3(...l.at), colour: new THREE.Color(l.colour).multiplyScalar(l.power), reach: l.reach ?? 1.5 }));
  const p = new THREE.Vector3(), n = new THREE.Vector3(), to = new THREE.Vector3(), sum = new THREE.Color(), c = new THREE.Color();

  /** The light on one point. thin: leaves and cloth let light through. */
  function lit(thin) {
    sum.copy(soil).lerp(sky, 0.5 + 0.5 * n.y).multiplyScalar(light.all ?? 1);
    if (sun) { const k = n.dot(sun.dir); sum.add(c.copy(sun.colour).multiplyScalar(thin ? 0.35 + 0.65 * Math.abs(k) : Math.max(0, k))); }
    for (const l of lamps) {
      to.subVectors(l.at, p); const far = to.length(), k = thin ? 0.6 : Math.max(0, 0.15 + 0.85 * n.dot(to.divideScalar(far || 1)));
      sum.add(c.copy(l.colour).multiplyScalar(k / (1 + (far / l.reach) ** 2)));
    }
    return sum;
  }
  function bake(g, colour, { glow = 0, thin = false, floor = true, tint = null } = {}) {
    const pos = g.attributes.position, nor = g.attributes.normal, out = new Float32Array(pos.count * 3), base = new THREE.Color(colour), own = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i); own.copy(base); tint?.(own, p, n);
      if (glow) own.multiplyScalar(glow); else { own.multiply(lit(thin)); if (floor) own.multiplyScalar(0.7 + 0.3 * smooth(0, 0.4, p.y)); }
      out.set([own.r, own.g, own.b], 3 * i);
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
    return g;
  }
  const place = (g, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 } = {}) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), Array.isArray(size) ? new THREE.Vector3(...size) : new THREE.Vector3(size, size, size)));
  const keep = (...list) => { list.forEach((x) => x && own.add(x)); return list[0]; };
  const mesh = (g, m, name) => { keep(g, m); if (m.map) keep(m.map); const o = new THREE.Mesh(g, m); o.name = name; group.add(o); return o; };

  const kit = {
    group, keep, mesh, bake, place,
    /** Any shape, in one colour. o: { at, turn, size, glow, thin, tint(colour, point, normal), inside: a frame { at, turn, size } it belongs to } */
    add(g, colour, o = {}) {
      place(g, o); if (o.inside) place(g, o.inside);
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      bake(g, colour, o); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
      solid.push(g); return kit;
    },
    /** A painted surface: the picture times the light on it. o also: { see: its picture is see-through, glow } */
    sheet(g, map, o = {}) {
      place(g, o); bake(g, 0xffffff, { floor: false, ...o });
      return mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: !!o.see, depthWrite: !o.see, fog: o.fog ?? true, side: o.both ? THREE.DoubleSide : THREE.FrontSide }), o.name ?? 'sheet');
    },
    /** A soft dark spot on the floor under something, so that it stands there. */
    under(x, z, w, d = w, strength = 0.5, turn = 0) { blobs.push([x, z, w, d, strength, turn]); return kit; },
    /** A halo round a lamp; it always faces the viewer. */
    halo(at, size, colour, strength = 1) { glows.push([at, size, new THREE.Color(colour).multiplyScalar(strength)]); return kit; },
    /** Puts everything together. Returns the group. */
    done() {
      if (solid.length) { const g = mergeGeometries(solid); solid.forEach((s) => s.dispose()); mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'things'); }
      if (blobs.length) {
        const g = mergeGeometries(blobs.map(([x, z, w, d, s, turn], i) => { const q = place(new THREE.PlaneGeometry(w, d), { at: [x, 0.004 + i * 0.00005, z], turn: [-Math.PI / 2, 0, turn] }); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 1].flatMap(() => [0, 0, 0, s])), 4)); return q; }));
        mesh(g, new THREE.MeshBasicMaterial({ map: paint(64, 64, SPOT), vertexColors: true, transparent: true, depthWrite: false }), 'under').renderOrder = -2;
      }
      if (glows.length) {
        const g = new THREE.BufferGeometry(), at = new Float32Array(glows.flatMap(([a]) => a)), col = new Float32Array(glows.flatMap(([, , c2]) => [c2.r, c2.g, c2.b])), size = new Float32Array(glows.map(([, s]) => s));
        g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
        const m = new THREE.PointsMaterial({ map: paint(64, 64, SPOT), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, size: 1 });
        m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('uniform float size;', 'attribute float size;'); };
        const o = new THREE.Points(g, m); o.name = 'glow'; o.renderOrder = 3; keep(g, m, m.map); group.add(o); kit.glow = o;
      }
      // the avatar's shadow falls on this: the floor itself is painted and takes none
      const shade = mesh(new THREE.CircleGeometry(2.6, 32).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: light.shadow ?? 0.35, color: light.shadowColour ?? 0x000000, depthWrite: false }), 'shadow');
      shade.position.y = 0.008; shade.receiveShadow = true; shade.renderOrder = -1;
      return group;
    },
    dispose() { own.forEach((x) => x.dispose()); own.clear(); group.removeFromParent(); },
  };
  return Object.assign(kit, G);
}

/** The sky all round: a picture on the inside of a ball. */
export function dome(kit, map, radius = 48) {
  const o = kit.mesh(new THREE.SphereGeometry(radius, 40, 24), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }), 'sky');
  o.renderOrder = 10; return o; // after the other solid things: only where nothing stands before it
}
/** For the places' own small shaders: the same colours as everything else on the screen. */
export const FINISH = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'; // three finds an include only at the start of a line

/**
 * A floor that is polished or wet: over its picture lies the light of what stands round it, the more so the flatter one looks. Worked out in the floor's own shader, nothing is drawn twice.
 * low, high: what it mirrors near the horizon and overhead; lamps: [x, y, z] in the place, their streaks in `glow`; power: how much; wide: how broad a streak is (larger = narrower)
 */
export function shine(material, { low, high, lamps = [], glow = '#ffb060', power = 0.7, wide = 60 }) {
  const n = lamps.length, u = { shineLow: { value: new THREE.Color(low) }, shineHigh: { value: new THREE.Color(high) }, shineGlow: { value: new THREE.Color(glow) }, shineLamps: { value: lamps.map((p) => new THREE.Vector3(...p)) } };
  material.onBeforeCompile = (s) => {
    if (!n) delete u.shineLamps; Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vOn, vEye; void main() { vOn = position; vEye = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform vec3 shineLow, shineHigh, shineGlow; ${n ? `uniform vec3 shineLamps[${n}];` : ''} varying vec3 vOn, vEye;
      vec3 mirror() {
        vec3 way = normalize(vOn - vEye); float level = max(1e-3, length(way.xz)), up = -way.y / level; vec2 d = way.xz / level; d = normalize(d + 0.006 * vec2(sin(vOn.x * 7.0 + vOn.z * 3.0), sin(vOn.z * 8.0 - vOn.x * 2.0)));
        vec3 c = mix(shineLow, shineHigh, smoothstep(0.0, 0.55, up));
        ${n ? `for (int i = 0; i < ${n}; i++) { vec2 to = shineLamps[i].xz - vOn.xz; float on = dot(to, d), side = to.x * d.y - to.y * d.x, above = up * on - shineLamps[i].y; c += step(0.0, on) * exp(-side * side * ${wide.toFixed(1)} - above * above * 1.8) * shineGlow * 1.8; }` : ''}
        return c * ${power.toFixed(2)} * (0.14 + 0.86 * pow(1.0 - min(1.0, -way.y), 2.6));
      }
      void main() {`).replace('#include <opaque_fragment>', 'outgoingLight += mirror();\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => `shine${n}/${power}/${wide}`; // the same words for the same shader, whatever its colours
}
