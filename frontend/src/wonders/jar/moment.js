// One moment in 3D (docs/MEMORY_JAR.md): the person as a relief, the room behind them on a wall that goes round, both from the one kept photo. Metres; the person's middle is at [0, 0, 0], they look towards +z.
import * as THREE from 'three';
import { DEEP, H, W, WIDE, behind } from './shape.js';

const OUT = '\n#include <colorspace_fragment>\n', canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const picture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
/** What a kept moment is drawn from. small: for the jar, where it is a thumb high. -> { m, front, back, mask, dispose () }; throws when the photo cannot be read */
export async function readMoment(m, { small = false } = {}) {
  const image = await createImageBitmap(m.picture), h = Math.min(small ? 192 : 1024, image.height), a = canvas(Math.round(h * WIDE), h); a.getContext('2d').drawImage(image, 0, 0, a.width, a.height); image.close();
  const tiny = canvas(W, H), g = tiny.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0, W, H); const room = behind(g.getImageData(0, 0, W, H).data, m.mask), fill = canvas(room.w, room.h), f = fill.getContext('2d'), alpha = new Uint8ClampedArray(room.rgba);
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) { let most = 0; for (let v = -2; v < 4; v++) for (let u = -2; u < 4; u++) { const X = 2 * x + u, Y = 2 * y + v; if (X >= 0 && Y >= 0 && X < W && Y < H) most = Math.max(most, m.mask[Y * W + X]); } alpha[4 * (y * room.w + x) + 3] = Math.min(255, most * 3); }
  f.putImageData(new ImageData(alpha, room.w, room.h), 0, 0); const b = canvas(small ? 96 : 480, small ? 128 : 640), q = b.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(a, 0, 0, b.width, b.height); q.drawImage(fill, 0, 0, b.width, b.height);
  const soft = canvas(24, 32); soft.getContext('2d').drawImage(b, 0, 0, 24, 32); const up = new Uint8Array(W * H); for (let y = 0; y < H; y++) up.set(m.mask.subarray(y * W, (y + 1) * W), (H - 1 - y) * W); const mask = new THREE.DataTexture(up, W, H, THREE.RedFormat); mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const t = { m, front: picture(a), back: picture(b), soft: picture(soft), mask }; return { ...t, dispose() { for (const k of ['front', 'back', 'soft', 'mask']) t[k].dispose(); } };
}
/** The shape of the person, `tall` high; step: every how many points of the grid. */
export function reliefShape(m, tall, step = 1) {
  const g = new THREE.PlaneGeometry(tall * WIDE, tall, Math.ceil((W - 1) / step), Math.ceil((H - 1) / step)), p = g.attributes.position, uv = g.attributes.uv, k = (DEEP * tall) / m.tall / 255; for (let i = 0; i < p.count; i++) { const x = Math.min(W - 1, Math.max(0, uv.getX(i) * W - 0.5)), y = Math.min(H - 1, Math.max(0, (1 - uv.getY(i)) * H - 0.5)), x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), a = x - x0, b = y - y0, at = (u, v) => m.depth[v * W + u]; p.setZ(i, k * ((at(x0, y0) * (1 - a) + at(x1, y0) * a) * (1 - b) + (at(x0, y1) * (1 - a) + at(x1, y1) * a) * b)); } g.computeBoundingSphere(); return g;
}
/** The person; low: how much of the picture's foot melts away. */
export function reliefLook(t, low = 0.16) {
  return new THREE.ShaderMaterial({ uniforms: { map: { value: t.front }, mask: { value: t.mask }, low: { value: low }, lit: { value: 1 }, much: { value: 1 } }, transparent: true, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map, mask; uniform float low, lit, much; varying vec2 at; void main() { float a = smoothstep(0.42, 0.8, texture2D(mask, at).r) * smoothstep(0.0, low, at.y) * smoothstep(0.0, 0.03, at.x) * smoothstep(0.0, 0.03, 1.0 - at.x) * smoothstep(0.0, 0.02, 1.0 - at.y); if (a < 0.02) discard; gl_FragColor = vec4(texture2D(map, at).rgb * lit, a * much); ${OUT} }` });
}
const ROUND = 1.7, SEES = 2.1; // how far away the wall is; from where the photo's two parts fall together again
/** The room one walks into: tall: how high the person is in it. -> { group, update (time, still), dispose () } */
export function buildMoment(t, tall = 1.2) {
  const group = new THREE.Group(), own = [t], keep = (...x) => { own.push(...x); return x[0]; }, person = new THREE.Mesh(keep(reliefShape(t.m, tall)), keep(reliefLook(t))); person.name = 'person'; person.renderOrder = 2; group.add(person);
  const high = tall * ((ROUND + SEES) / SEES), arc = (high * WIDE) / ROUND, wall = keep(new THREE.CylinderGeometry(ROUND, ROUND, 5.2, 96, 24, true, Math.PI - 1.75, 3.5)), look = keep(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: t.back }, soft: { value: t.soft } },
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map, soft; varying vec3 at; float fold(float x) { x = mod(x, 2.0); return x > 1.0 ? 2.0 - x : x; }
      void main() { vec2 p = vec2(atan(at.x, -at.z) / ${arc.toFixed(4)} + 0.5, at.y / ${high.toFixed(4)} + 0.5); float off = max(max(-p.x, p.x - 1.0), max(-p.y, p.y - 1.0)); vec2 q = vec2(fold(p.x), fold(p.y)); vec3 c = mix(texture2D(map, q).rgb, texture2D(soft, clamp(q, 0.03, 0.97)).rgb, smoothstep(-0.16, 0.05, off)); c *= 1.0 - 0.94 * smoothstep(0.0, 0.62, off); c = mix(c, vec3(0.012, 0.012, 0.03), smoothstep(0.35, 0.8, off)); gl_FragColor = vec4(c * 0.86, 1.0); ${OUT} }` })), back = new THREE.Mesh(wall, look); back.name = 'wall'; group.add(back);
  // dust in the light, gold
  const n = 90, at = new Float32Array(3 * n), seed = new Float32Array(n); for (let i = 0; i < n; i++) { const r = (k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; at.set([(r(1) - 0.5) * 2.4, (r(2) - 0.5) * 2.2, -0.9 + 2 * r(3)], 3 * i); seed[i] = r(4); }
  const dust = keep(new THREE.BufferGeometry()); dust.setAttribute('position', new THREE.BufferAttribute(at, 3)); dust.setAttribute('seed', new THREE.BufferAttribute(seed, 1)); const shine = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, big: { value: 1 } }, vertexShader: 'attribute float seed; uniform float time, big; varying float a; void main() { vec3 p = position; p.y += 0.12 * sin(time * 0.35 + seed * 40.0); p.x += 0.08 * sin(time * 0.23 + seed * 70.0); vec4 v = modelViewMatrix * vec4(p, 1.0); a = (0.35 + 0.65 * seed) * (0.6 + 0.4 * sin(time * 0.9 + seed * 50.0)) * smoothstep(0.25, 0.7, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = big * (0.006 + 0.012 * seed) / -v.z; }', fragmentShader: `varying float a; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.78, 0.42), a * smoothstep(0.5, 0.0, d)); ${OUT} }` })), motes = new THREE.Points(dust, shine); motes.name = 'dust'; motes.frustumCulled = false; motes.renderOrder = 3; group.add(motes);
  return { group, person, high, /** big: how many dots a metre is, a metre away */ update(time, big) { shine.uniforms.time.value = time; shine.uniforms.big.value = big; }, dispose() { own.forEach((x) => x.dispose()); group.removeFromParent(); } };
}
