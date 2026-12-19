// Short hair as fuzz: the top of the head is drawn again in many thin layers, each a little further out, and every layer keeps only the spots
// where a hair passes through. It grows on the head's own surface (it shares the head's vertices, bones and shape changes), so it can neither
// float nor overhang, and its edge is single hairs instead of a cut-out. Built in code, one draw call.
import * as THREE from 'three';
import { HEAD_TOP, fuzzOf, hairHigher } from './hairStyles.js';
import { HAIR_LIGHT } from './surface.js';

export const LAYERS = 18;
/** Soft edges without sorting: the hair's alpha only decides how many samples of a pixel it covers. The picture's own alpha is left alone, or the page would shine through. */
export const HAIR_BLEND = {
  alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};
const CELL = 0.0006; // metres between hairs

/** The triangles of the head that can carry hair: above the nape and behind the face, ears left out. */
export function scalpIndex(position, index) {
  const out = [], ok = (i) => {
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    return y > 1.6 && !(z > 0.07 && y < 1.7) && !(x > 0.086 && y < 1.7);
  };
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (t.every(ok)) out.push(...t);
  }
  return out;
}

// the same hairline as hairStyles.js (hairlineY, hairRise)
const HAIRLINE_GLSL = /* glsl */`
  uniform vec4 fuzzLine; uniform vec4 fuzzLength; // line: higher, side rise, recede, softness; length: sides, top, front, strand width
  const vec3 HC = vec3(${HEAD_TOP.c.map((v) => v.toFixed(4)).join(', ')}), HR = vec3(${HEAD_TOP.r.map((v) => v.toFixed(4)).join(', ')});
  vec3 headDir(vec3 p) { return normalize((p - HC) / HR); }
  // the sides and back are faded: the change from skin to hair takes three times as long as at the forehead
  float softness(vec3 p) { return fuzzLine.w * mix(3.0, 1.0, smoothstep(0.35, 0.7, headDir(p).z)); }
  float aboveLine(vec3 p) {
    vec3 d = headDir(p);
    float front = max(0.0, d.z), back = max(0.0, -d.z), x = abs(d.x);
    float line = 1.69 + 0.067 * pow(front, 1.3) - 0.06 * back * smoothstep(0.3, 1.0, back) + fuzzLine.x + fuzzLine.y * smoothstep(0.45, 0.95, x)
      + 0.032 * smoothstep(0.03, 0.08, p.z) * smoothstep(0.5, 0.85, x) // in front of the ear the hairline climbs steeply to the corner of the forehead
      + fuzzLine.z * smoothstep(0.25, 0.5, x) * (1.0 - smoothstep(0.7, 0.95, x)) * smoothstep(0.1, 0.5, d.z);
    // a hairline is never a ruled line
    line += 0.0012 * sin(p.x * 140.0 + 2.5 * sin(p.x * 61.0 + p.z * 90.0)) + 0.0007 * sin(p.x * 530.0 + p.z * 390.0);
    return p.y - line;
  }`;

export function buildFuzz(head, style) {
  const src = head.geometry, geo = new THREE.InstancedBufferGeometry();
  for (const n of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(n, src.attributes[n]);
  geo.morphAttributes = src.morphAttributes; geo.morphTargetsRelative = src.morphTargetsRelative;
  geo.setIndex(scalpIndex(src.attributes.position, src.index));
  geo.setAttribute('layer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => i / (LAYERS - 1)), 1));
  geo.instanceCount = LAYERS;
  (src.userData.sharedWith ??= []).push(geo); // see setFit
  const f = fuzzOf(style), material = new THREE.MeshStandardMaterial({ name: `fuzz-${style}`, roughness: 0.9, ...HAIR_BLEND });
  const uniforms = {
    fuzzLine: { value: new THREE.Vector4(hairHigher(style) + f.higher, f.sideRise, f.recede, f.soft) },
    fuzzLength: { value: new THREE.Vector4(f.sides, f.top, f.front, f.width) },
    fuzzComb: { value: new THREE.Vector3(...f.comb) },
  };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `attribute float layer; uniform vec3 fuzzComb; varying vec3 vRoot, vHairAlong; varying float vLayer;\n${HAIRLINE_GLSL}\n${s.vertexShader}`
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        vec3 up0 = normalize(normal), hd = headDir(position);
        float topK = smoothstep(0.3, 0.85, hd.y), frontK = smoothstep(0.2, 0.8, hd.z);
        float len = (mix(fuzzLength.x, fuzzLength.y, topK) + fuzzLength.z * topK * frontK) * smoothstep(-softness(position), 0.02, aboveLine(position));
        vec3 combed = fuzzComb - up0 * dot(fuzzComb, up0);
        vec3 along = normalize(up0 + combed * (0.4 + 1.6 * layer));
        transformed += 0.00025 * up0 + len * (up0 * layer + combed * (0.9 * layer + 1.1 * layer * layer)) / (1.0 + length(combed));
        vRoot = position; vLayer = layer;
        #ifdef USE_SKINNING
          along = (skinMatrix * vec4(along, 0.0)).xyz;
        #endif
        vHairAlong = normalMatrix * along;`);
    s.fragmentShader = `varying vec3 vRoot, vHairAlong; varying float vLayer; float hairRandom = 0.5, hairOpen = 1.0;
      vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      ${HAIRLINE_GLSL}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', /* glsl */`
        // hairs keep more than a pixel between them: further away several are drawn as one, so nothing flickers
        float px = max(length(dFdx(vRoot)), length(dFdy(vRoot))), cell = ${CELL} * fuzzLength.w;
        cell *= exp2(ceil(max(0.0, log2(px * 1.4 / cell))));
        vec3 q = vRoot / cell, id = floor(q), rnd = hash3(id + 61.0);
        hairRandom = rnd.z;
        float edge = smoothstep(-softness(vRoot), softness(vRoot), aboveLine(vRoot)); // towards the hairline: fewer hairs, and shorter
        float own = (0.5 + 0.5 * rnd.x) * step(rnd.y + 0.03, edge * 1.2), away = length(fract(q) - (0.35 + 0.3 * rnd));
        if (vLayer < 0.001) diffuseColor.a = smoothstep(0.1, 0.8, edge) + 0.5 * (rnd.x - 0.5) * smoothstep(0.02, 0.25, edge) * (1.0 - smoothstep(0.6, 0.85, edge)); // uneven, or the few steps a pixel can be covered in show as bands // the skin between the hairs is in shade and tinted
        else {
          float thick = mix(0.42, 0.6, edge) * (1.0 - 0.6 * vLayer / max(own, 0.01));
          diffuseColor.a = own > vLayer ? 1.0 - smoothstep(thick * 0.75, thick, away) : 0.0;
        }
        // single hairs at the hairline are far thinner than a pixel: show them faintly, not as dots
        if (vLayer > 0.001) diffuseColor.a *= mix(0.3, 1.0, smoothstep(0.25, 0.85, edge));
        if (diffuseColor.a < 0.04) discard;
        hairOpen = smoothstep(0.1, 0.9, vLayer);
        diffuseColor.rgb *= mix(0.55, 1.25, hairOpen) * (0.7 + 0.6 * rnd.y);`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.15; material.specularF90 = 0.1;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR_LIGHT}`);
  };
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = `fuzz-${style}`;
  mesh.bind(head.skeleton, head.bindMatrix);
  mesh.morphTargetDictionary = head.morphTargetDictionary;
  mesh.morphTargetInfluences = head.morphTargetInfluences; // the same list: shape changes of the head move the hair
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}
