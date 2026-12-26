// The sun going down over a sea (docs/PLACES.md): the evening's colours, and the sky that is laid over the day's. k: 0 = day, 1 = the stars are out.
import * as THREE from 'three';
import { FINISH, smooth } from './kit.js';

/** Where it goes down: straight out over the sea, a little beside the umbrella's pole, so that two on the loungers have it between them. */
const ASIDE = -0.05, SUN = 0.03; // radians: from straight ahead; half its width
/** The evening, step by step. top, mid, low: the sky from above to the sea's edge; glow: round the sun; sun: itself; cloud, under: clouds and their lit undersides; near,
 * sea, deep: the water from the shore outward; all: what sand, palms and loungers are multiplied by; lamps: on the people, who stay well seen until the end. */
const STEPS = [
  { k: 0, top: '#1f7fd0', mid: '#93cff0', low: '#bfe6f2', glow: '#000000', sun: '#fff6d8', cloud: '#ffffff', under: '#ffffff', near: '#74e0d8', sea: '#1fa3bd', deep: '#0f6f9f', shine: '#ffffff', all: '#ffffff', key: 1.22, keyTint: '#fff0d4', rim: 1.35, rimTint: '#fff2d8' },
  { k: 0.2, top: '#4d8cc4', mid: '#e8cf9c', low: '#ffd58c', glow: '#8a5a1c', sun: '#fff2c0', cloud: '#fff0d6', under: '#ffd89a', near: '#a6d3bd', sea: '#4d9da6', deep: '#3d7a96', shine: '#ffe9c4', all: '#ffe6bf', key: 1.2, keyTint: '#ffdca6', rim: 1.9, rimTint: '#ffc873' },
  { k: 0.45, top: '#4a5c9c', mid: '#ef9a6a', low: '#ffab58', glow: '#b8601c', sun: '#fff0b0', cloud: '#c98f94', under: '#ffb070', near: '#c79c88', sea: '#7d7690', deep: '#4c5784', shine: '#ffcf9c', all: '#f2bd92', key: 1.12, keyTint: '#ffc48c', rim: 2.3, rimTint: '#ff9a4c' },
  { k: 0.68, top: '#2f3270', mid: '#b04a6c', low: '#f0603c', glow: '#8c2408', sun: '#ffc060', cloud: '#7d4a70', under: '#ff6a58', near: '#8f6078', sea: '#5c4672', deep: '#33335f', shine: '#ec9c8c', all: '#b98690', key: 1.04, keyTint: '#ffbf9a', rim: 2.4, rimTint: '#ff7050' },
  { k: 0.85, top: '#151a48', mid: '#4c3a72', low: '#a04c66', glow: '#3c100c', sun: '#ff8a40', cloud: '#3a2f58', under: '#a04a68', near: '#50557c', sea: '#34386a', deep: '#1c2350', shine: '#a894c0', all: '#7d7499', key: 0.98, keyTint: '#f2d2cc', rim: 2.1, rimTint: '#c084b8' },
  { k: 1, top: '#070c28', mid: '#142150', low: '#2f3f72', glow: '#060408', sun: '#ff5a30', cloud: '#1a2348', under: '#26305c', near: '#2f4a78', sea: '#1b2f5e', deep: '#0c1738', shine: '#8ea4d8', all: '#56648f', key: 0.95, keyTint: '#dbe4ff', rim: 2, rimTint: '#7f9cff' },
].map((s) => Object.fromEntries(Object.entries(s).map(([n, v]) => [n, typeof v === 'string' ? new THREE.Color(v) : v])));

/** All colours at k, and `high`: how far the sun is over the sea's edge, in radians. */
export function eveningAt(k) {
  const at = Math.min(1, Math.max(0, Number.isFinite(k) ? k : 0)), i = Math.max(1, STEPS.findIndex((s) => s.k >= at)), a = STEPS[i - 1], b = STEPS[i], t = (at - a.k) / (b.k - a.k);
  const now = Object.fromEntries(Object.keys(a).map((n) => [n, a[n].isColor ? a[n].clone().lerp(b[n], t) : a[n] + (b[n] - a[n]) * t]));
  return { ...now, k: at, high: 0.15 - 0.21 * Math.min(1, at / 0.8) ** 2 };
}

/** What sky and sea share, so that they meet without an edge: the light round the sun. `aside`: from the sun, along the horizon; `up`: over the sea's edge; radians. */
export const GLOW_GLSL = `uniform vec3 glow; uniform float high;
  float aside(vec3 d) { return atan(d.x, -d.z) - (${ASIDE.toFixed(3)}); }
  vec3 glowing(float a, float up) { return glow * (exp(-3.2 * length(vec2(a * 0.55, up - max(high, 0.0)))) + 0.5 * exp(-11.0 * length(vec2(a * 0.7, up - max(high, 0.0))))); }`;
export const glowUniforms = () => ({ glow: { value: new THREE.Color(0) }, high: { value: 1 } });

/** The evening sky, laid over the day's picture; not drawn at all by day. clouds: a picture of the day's clouds alone, white on black. */
export function eveningSky(kit, clouds, radius) {
  kit.keep(clouds); const uniforms = { ...glowUniforms(), clouds: { value: clouds }, much: { value: 0 }, stars: { value: 0 }, time: { value: 0 } };
  for (const n of ['top', 'mid', 'low', 'sun', 'cloud', 'under', 'near']) uniforms[n] = { value: new THREE.Color() };
  const o = kit.mesh(new THREE.SphereGeometry(radius, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 at; varying vec2 on; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; on = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 at; varying vec2 on; uniform sampler2D clouds; uniform vec3 top, mid, low, sun, cloud, under, near; uniform float much, stars, time; ${GLOW_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        vec3 d = normalize(at - cameraPosition); float up = d.y + 0.03, a = aside(d); // the sea ends a little below eye level
        vec3 c = mix(low, mid, smoothstep(0.0, 0.26, up)); c = mix(c, top, smoothstep(0.14, 0.72, up)); c += glowing(a, max(up, 0.0));
        float cover = texture2D(clouds, on).r, below = texture2D(clouds, on - vec2(0.0, 0.012)).r;
        if (stars > 0.0 && up > 0.03) {
          vec2 q = vec2(atan(d.x, -d.z) * 46.0, asin(d.y) * 46.0), cell = floor(q); float h = hash(cell); vec2 spot = vec2(hash(cell + 7.0), hash(cell + 13.0)) * 0.7 + 0.15;
          float size = 0.035 + 0.055 * hash(cell + 3.0); c += vec3(0.86, 0.91, 1.0) * step(0.62, h) * smoothstep(size, size * 0.3, length(q - cell - spot)) * (0.75 + 0.25 * sin(time * 1.3 + h * 90.0)) * stars * smoothstep(0.03, 0.22, up) * (1.0 - cover);
        }
        float disk = length(vec2(a * cos(asin(d.y)), up - high)); c = mix(c, sun * vec3(1.7, 1.5, 1.2) * (0.92 + 0.3 * clamp((up - high) / 0.03, -1.0, 1.0) * vec3(0.1, 0.45, 0.6)), smoothstep(${(SUN * 1.06).toFixed(4)}, ${(SUN * 0.94).toFixed(4)}, disk));
        vec3 lit = mix(cloud, under, clamp((cover - below) * 2.6 + 0.55 * exp(-2.4 * abs(a)), 0.0, 1.0)); c = mix(c, lit + 0.4 * glowing(a, max(up, 0.0)), cover * 0.82);
        c = mix(c, near * 0.9, (1.0 - smoothstep(-0.07, -0.03, up))); // through the shallow water at the shore one looks as far as here
        gl_FragColor = vec4(c, much);
        ${FINISH}
      }`,
  }), 'evening');
  o.renderOrder = -10; o.visible = false; // over the day's sky, under the sea
  return { mesh: o, show(e) { o.visible = e.k > 0; for (const n of ['top', 'mid', 'low', 'sun', 'cloud', 'under', 'near', 'glow']) uniforms[n].value.copy(e[n]); uniforms.high.value = e.high; uniforms.much.value = smooth(0, 0.16, e.k); uniforms.stars.value = smooth(0.74, 1, e.k); }, tick(t) { uniforms.time.value = t; } };
}
