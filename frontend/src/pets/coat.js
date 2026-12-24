// The coat of a pet: its two colours in a pattern, worked out for every point of the picture (so a stripe has a clean edge near and far), short fur and
// the soft light along its edge. One shader for all pets; the colours are numbers in it, so changing them is instant. docs/PETS.md.
import * as THREE from 'three';
import { PATTERN_NAMES } from './pet.js';

const HEAD = /* glsl */`
  uniform vec3 coatA, coatB; uniform float coatPattern, coatSize; varying vec3 vRest; varying vec4 vZone;
  float coatHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float coatNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(coatHash(i), coatHash(i + vec3(1, 0, 0)), f.x), mix(coatHash(i + vec3(0, 1, 0)), coatHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(coatHash(i + vec3(0, 0, 1)), coatHash(i + vec3(1, 0, 1)), f.x), mix(coatHash(i + vec3(0, 1, 1)), coatHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float coatSecond(vec3 p, float edge) { // how much of the second colour is here
    if (coatPattern < 0.5) return 0.0;
    if (coatPattern < 1.5) return smoothstep(0.42, 0.58, vZone.x + edge * 0.3);
    if (coatPattern < 2.5) return smoothstep(0.54, 0.58, coatNoise(p * 7.5 + 3.7) + edge * 0.05);
    if (coatPattern < 3.5) { vec3 q = p * 17.0, i = floor(q), f = fract(q); float near = 9.0;
      for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 o = vec3(x, y, z), c = i + o; vec3 at = o + 0.2 + 0.6 * vec3(coatHash(c), coatHash(c + 11.0), coatHash(c + 23.0)) - f; near = min(near, length(at) / (0.55 + 0.5 * coatHash(c + 5.0))); }
      return 1.0 - smoothstep(0.44, 0.52, near + edge * 0.12); }
    if (coatPattern < 4.5) { float wob = 2.6 * coatNoise(p * 9.0), line = mix(sin((p.z * 1.15 + p.y * 0.25) * 46.0 + wob), sin(p.y * 57.0 + wob), smoothstep(0.35, 0.65, -vZone.z));
      return smoothstep(0.25, 0.5, line + edge * 0.35) * (1.0 - 0.85 * vZone.w) * (1.0 - vZone.x * step(vZone.y, 0.99) * 0.6); }
    return smoothstep(0.4, 0.62, vZone.y + edge * 0.25);
  }`;

export function coatMaterial(size) {
  const uniforms = { coatA: { value: new THREE.Color() }, coatB: { value: new THREE.Color() }, coatPattern: { value: 0 }, coatSize: { value: size } };
  const m = new THREE.MeshStandardMaterial({ name: 'pet-coat', roughness: 0.92, metalness: 0 });
  m.userData.cartoon = { shine: false };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `attribute vec4 zone; varying vec3 vRest; varying vec4 vZone;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position; vZone = zone;');
    s.fragmentShader = `${HEAD}\n${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 coatAt = vRest / coatSize;
      float coatFine = coatNoise(coatAt * vec3(210.0, 62.0, 130.0)), coatEdge = coatNoise(coatAt * vec3(90.0, 34.0, 60.0)) - 0.5;
      diffuseColor.rgb = mix(coatA, coatB, coatSecond(coatAt, coatEdge));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + 0.02, vZone.w * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.42, 0.40), max(vZone.z, 0.0) * 0.75);
      diffuseColor.rgb *= 0.84 + 0.26 * coatFine;`)
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * 0.42 * pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.6); // fur catches the light along the edge
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'pet-coat';
  m.userData.paint = ({ coat, second, pattern }) => { uniforms.coatA.value.set(coat); uniforms.coatB.value.set(second); uniforms.coatPattern.value = PATTERN_NAMES.indexOf(pattern); };
  return m;
}
