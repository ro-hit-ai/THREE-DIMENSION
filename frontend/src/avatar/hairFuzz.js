// Short hair as fuzz: the top of the head is drawn again in many thin layers, each a little further out, and every layer keeps only the spots
// where a hair passes through. It grows on the head's own surface (it shares the head's vertices, bones and shape changes), so it can neither
// float nor overhang, and its edge is single hairs instead of a cut-out. Built in code, one draw call.
import * as THREE from 'three';
import { BROW_GLSL, CURVE_GLSL, HEAD_TOP, browOf, curveOf, edgesOf, fuzzOf, hairHigher, skinAlong } from './hairStyles.js';
import { HAIR_LIGHT, darkHairShine } from './surface.js';

export const LAYERS = 16;
const BEARD = { top: 0.004, sides: 0.004, front: 0, higher: 0, sideRise: 0, recede: 0, soft: 0.012, width: 1, comb: [0, -0.7, 0.25], grey: 0, full: 0.72 };
/** Soft edges without sorting: the hair's alpha only decides how many samples of a pixel it covers. The picture's own alpha is left alone, or the page would shine through. */
export const HAIR_BLEND = {
  alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};
/** The layers of short hair lie on the skin from the inside outwards and are drawn in that order, so they can be blended: a covered share of a pixel, not one of four steps (which shows as square dots). */
const FUZZ_BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
const CELL = 0.0006; // metres between hairs

/** Whether a point of the shipped head belongs to the ear: everything beside the ear canal, and what stands off the skull up to the ear's top. */
export function onEar(x, y, z) {
  if (Math.abs(x) < 0.07 || y > 1.695 || z < -0.017 || z > 0.019) return false;
  const { c, r } = HEAD_TOP, q = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]], l = Math.hypot(...q), d = q.map((v) => v / l);
  return y < 1.68 || (l - skinAlong(d)) * Math.hypot(d[0] * r[0], d[1] * r[1], d[2] * r[2]) > 0.001;
}
/** The triangles of the head that can carry hair: above the nape and behind the face, ears left out. */
export function scalpIndex(position, index) {
  const out = [], ok = (i) => {
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    return y > 1.585 && !(z > 0.07 && y < 1.7) && !(x > 0.086 && y < 1.7) && !onEar(x, y, z);
  };
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (t.every(ok)) out.push(...t);
  }
  return out;
}

// the same hairline as hairStyles.js (hairlineY, hairRise, browRise)
/**
 * Where a beard grows on the side of the face, which no front photo shows: a narrow sideburn in front of the ear, then along the jaw to the chin.
 * Metres inside the edge (negative: outside). Used for the fuzz and for the darker skin painted under it.
 */
export const BEARD_GLSL = /* glsl */`
  float beardInside(vec3 p) {
    float upper = mix(1.694, 1.628, smoothstep(0.036, 0.084, p.z)) - 0.012 * smoothstep(0.085, 0.112, p.z), lower = mix(1.609, 1.561, smoothstep(0.035, 0.115, p.z));
    float back = mix(0.024, 0.036, smoothstep(1.6, 1.635, p.y)) + 0.012 * (1.0 - smoothstep(1.6, 1.625, p.y));
    float wobble = 0.0015 * sin(p.z * 420.0 + 2.0 * sin(p.y * 310.0));
    float edge = min(min(upper - p.y, p.y - lower), 0.26 * (1.692 - p.y)), rear = 0.6 * (p.z - back), h = clamp(0.5 + 0.5 * (rear - edge) / 0.012, 0.0, 1.0); // the sideburn thins out upwards, the corner at the jaw is round, and towards the ear it thins out over a finger's width
    return mix(rear, edge, h) - 0.012 * h * (1.0 - h) + wobble;
  }`;
/** The jaw and the cheek in front of the ear. */
export function jawIndex(position, index) {
  const out = [], ok = (i) => { const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i); return y > 1.55 && y < 1.7 && z > 0.01 && (y < 1.6 || (z < 0.125 && x > 0.018)) && !(x > 0.0835 && z < 0.035); };
  for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (t.every(ok)) out.push(...t); }
  return out;
}
const BEARD_PLACE = /* glsl */`
  uniform vec4 fuzzLine, fuzzLength;
  vec3 headDir(vec3 p) { return vec3(0.0); }
  float softness(vec3 p) { return fuzzLine.w; }
  float aboveLine(vec3 p) { return min(beardInside(p), max((0.114 - p.z) * 0.5, 1.592 - p.y)); } // in front the photo (or the painted beard) takes over, but no front photo shows the underside of the chin`;

const HAIRLINE_GLSL = /* glsl */`
  uniform vec4 fuzzEdges; // nape, sideburn, softness at the sides, grey at the temples (hairStyles.js, edgesOf)
  uniform float fuzzSoft; // 1: a front edge of its own (styles from here); 0: the hair of a photo, whose line was measured
  uniform vec4 fuzzLine; uniform vec4 fuzzLength; // line: higher, side rise, recede, softness; length: sides, top, front, strand width
  const vec3 HC = vec3(${HEAD_TOP.c.map((v) => v.toFixed(4)).join(', ')}), HR = vec3(${HEAD_TOP.r.map((v) => v.toFixed(4)).join(', ')});
  vec3 headDir(vec3 p) { return normalize((p - HC) / HR); }
  // the sides and back are faded: the change from skin to hair takes longer than at the forehead (three times, for short hair)
  float softness(vec3 p) { return fuzzLine.w * mix(fuzzEdges.z, 1.0, smoothstep(0.35, 0.7, headDir(p).z)) * (1.0 + 1.1 * fuzzSoft); }
  float aboveLine(vec3 p) {
    vec3 d = headDir(p);
    float front = max(0.0, d.z), back = max(0.0, -d.z), x = abs(d.x);
    float line = 1.69 + 0.067 * pow(front, 1.3) - 0.06 * back * smoothstep(0.3, 1.0, back) + fuzzLine.x + fuzzLine.y * smoothstep(0.45, 0.95, x)
      - fuzzEdges.x * smoothstep(0.3, 0.7, back)
      + 0.032 * smoothstep(0.03, 0.08, p.z) * smoothstep(0.5, 0.85, x) // in front of the ear the hairline climbs steeply to the corner of the forehead
      + fuzzLine.z * smoothstep(0.25, 0.5, x) * (1.0 - smoothstep(0.7, 0.95, x)) * smoothstep(0.1, 0.5, d.z) + browRise(d);
    line = curved(line, p); // the hairline of the person in the photo
    // a hairline is never a ruled line
    line += (1.0 - 0.6 * fuzzSoft) * 0.0012 * sin(p.x * 140.0 + 2.5 * sin(p.x * 61.0 + p.z * 90.0)) + 0.0007 * sin(p.x * 530.0 + p.z * 390.0);
    // at the forehead it goes in and out by some millimetres, lock by lock, and begins a little higher beside the middle
    float brow = fuzzSoft * smoothstep(0.25, 0.6, d.z);
    line += brow * (0.0011 * sin(p.x * 151.0 + 2.6 * sin(p.x * 67.0 + 0.7)) + 0.0006 * sin(p.x * 430.0 + 2.9 * sin(p.x * 119.0)) + 0.0035 * smoothstep(0.012, 0.045, abs(p.x)));
    if (fuzzEdges.y <= 0.0) return p.y - line;
    // a sideburn: a strip in front of the ear, narrower towards its end, as far down as the hair in the photo reaches
    float strip = min(min(mix(0.45, 0.16, fuzzSoft) * (p.y - fuzzEdges.y), p.z - 0.02), mix(0.036, 0.056, smoothstep(fuzzEdges.y, 1.735, p.y)) - p.z) + mix(0.0012, 0.0004, fuzzSoft) * sin(p.y * 900.0 + 3.0 * sin(p.z * 700.0));
    strip -= 0.003 * fuzzSoft; // a cut from here fades out in front of the ear, too: no block with an end
    return max(p.y - line, step(0.05, abs(p.x)) * strip * softness(p) / mix(0.008, 0.014, fuzzSoft) - step(abs(p.x), 0.05));
  }`;

/** part: { at, open, soft }: a parting where the skin shows (herHair.js): metres to her left at the forehead, half its width, and how softly the hairline fades */
export function buildFuzz(head, style, { higher = 0, part = null } = {}) {
  const beard = style === 'beard', PLACE = beard ? BEARD_GLSL + BEARD_PLACE : CURVE_GLSL + BROW_GLSL + HAIRLINE_GLSL;
  const src = head.geometry, geo = new THREE.InstancedBufferGeometry();
  for (const n of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(n, src.attributes[n]);
  geo.morphAttributes = src.morphAttributes; geo.morphTargetsRelative = src.morphTargetsRelative;
  geo.setIndex((beard ? jawIndex : scalpIndex)(src.attributes.position, src.index));
  geo.setAttribute('layer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => i / (LAYERS - 1)), 1));
  geo.instanceCount = LAYERS;
  (src.userData.sharedWith ??= []).push(geo); // see setFit
  const f = beard ? BEARD : fuzzOf(style), material = new THREE.MeshStandardMaterial({ name: `fuzz-${style}`, roughness: 0.9, ...FUZZ_BLEND });
  material.userData.cartoon = { hair: true, start: `hairVary = 0.25;${beard ? ' if (vLayer > 0.001 && fuzzFull < 0.55) discard;' : ''}`, calm: beard ? '' : darkHairShine({ how: 'round', vary: '(0.4 + 0.6 * hairGlint) * hairOpen', most: 0.045 }) }; // a thin beard is a soft shade when stylized: its few single hairs show as specks
  const uniforms = {
    fuzzLine: { value: new THREE.Vector4((beard ? 0 : hairHigher(style) + higher) + f.higher, f.sideRise, f.recede, part?.soft || f.soft) },
    fuzzLength: { value: new THREE.Vector4(f.sides, f.top, f.front, f.width) },
    fuzzCurve: { value: new THREE.Vector4(...(curveOf(style)?.[0].map((v) => v + (f.behind ?? 0)) ?? [0, 0, 0, 0])) }, fuzzCurveR: { value: new THREE.Vector4(...(curveOf(style)?.[1].map((v) => v + (f.behind ?? 0)) ?? [0, 0, 0, 0])) },
    fuzzEdges: { value: new THREE.Vector4(...(beard ? [0, 0, 3, 0] : edgesOf(style))) },
    fuzzComb: { value: new THREE.Vector3(...f.comb) },
    fuzzBrow: { value: beard ? 0 : browOf(style) }, fuzzSoft: { value: beard || style === 'photo' ? 0 : 1 }, fuzzGrey: { value: f.grey ?? 0 }, fuzzFull: { value: f.full ?? 1 },
    fuzzPart: { value: new THREE.Vector2(part?.at ?? 0, part?.open ?? 0) }, fuzzSkin: { value: new THREE.Color(0.5, 0.3, 0.2) },
  };
  material.customProgramCacheKey = () => (beard ? 'fuzz-beard' : 'fuzz-hair'); // the same function makes two different shaders: three.js would reuse the first for both
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `attribute float layer; uniform vec3 fuzzComb; varying vec3 vRoot, vHairAlong; varying float vLayer;\n${PLACE}\n${s.vertexShader}`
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
    s.fragmentShader = `varying vec3 vRoot, vHairAlong; varying float vLayer; float hairRandom = 0.5, hairOpen = 1.0, hairGlint = 1.0, hairVary = 1.0;
      vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      uniform float fuzzGrey, fuzzFull; uniform vec2 fuzzPart; uniform vec3 fuzzSkin;\n${PLACE}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', /* glsl */`
// hairs keep about a pixel between them: further away several are drawn as one, so nothing flickers
        float px = max(length(dFdx(vRoot)), length(dFdy(vRoot))), cell = ${CELL} * fuzzLength.w;
        cell *= exp2(ceil(max(0.0, log2(px * 1.1 / cell))));
        vec3 lie = vec3(vRoot.x, vRoot.y, vRoot.z + 0.45 * vRoot.y); // a short hair is a line, not a dot: down the head and a little back
        lie.xz += 0.0006 * sin(vRoot.y * vec2(310.0, 270.0) + vRoot.zx * vec2(190.0, 230.0)); // and never quite like the next one
        vec3 q = lie / cell / vec3(1.0, ${beard ? '1.6' : '5.0'}, 1.0); q.y += 7.0 * hash3(vec3(floor(q.x), 5.0, floor(q.z))).x; // neighbours begin at their own heights
        vec3 id = floor(q), rnd = hash3(id + 61.0), in1 = fract(q) - 0.5;
        hairRandom = rnd.z;
        hairGlint = ${beard ? '0.7 + 0.5' : '0.4 + 1.2'} * fract(rnd.z * 13.7); // some hairs catch the light, some do not
        float fuzzFront = ${beard ? '0.0' : 'fuzzSoft * smoothstep(0.35, 0.7, headDir(vRoot).z)'};
        float edge = smoothstep(-softness(vRoot), softness(vRoot), aboveLine(vRoot)); // towards the hairline: fewer hairs, and shorter
        ${beard ? '' : `// the ear carries no hair: around it a thin edge runs out before the skin of the ear begins
        float byEar = length(vec2((vRoot.z - 0.001) / 0.021, (vRoot.y - 1.67) / 0.026));
        edge *= mix(mix(1.0, smoothstep(1.0, 1.45, byEar), step(0.055, abs(vRoot.x))), 1.0, smoothstep(0.45, 0.8, edge));`}
        float own = (0.5 + 0.5 * rnd.x) * step(rnd.y + 0.03, edge * mix(0.75, 1.2, edge) * mix(1.0, smoothstep(0.08, 0.4, edge), fuzzFront) * fuzzFull);
        if (vLayer < 0.001) diffuseColor.a = smoothstep(0.3 * fuzzFront, 0.95, edge) * (1.0 - 0.25 * rnd.x * (1.0 - edge)) * fuzzFull; // the skin between the hairs is in shade and tinted
        else {
          float thick = mix(0.2, 0.55, edge) * (1.0 - 0.6 * vLayer / max(own, 0.01)), soft = clamp(0.6 * px / cell, 0.12, 0.6), away = length(in1.xz - 0.25 * (rnd.xz - 0.5)); // finer towards the edge
          diffuseColor.a = own > vLayer ? (1.0 - smoothstep(thick - soft, thick + soft, away)) * (1.0 - smoothstep(0.25, 0.5, abs(in1.y))) : 0.0;
        }
        if (vLayer > 0.001) { // single hairs at the hairline are far thinner than a pixel: show them faintly. Their layers lie on top of each other there, so each gets its share only
          diffuseColor.a *= mix(mix(0.34, 0.3, fuzzFront), 1.0, smoothstep(0.35, 1.0, edge));
          diffuseColor.a = 1.0 - pow(1.0 - min(diffuseColor.a, 0.995), mix(1.0 / max(1.0, own * ${(LAYERS - 1).toFixed(1)}), 1.0, smoothstep(0.75, 1.0, edge)));
        }
        ${beard ? `// a thin beard shows skin between its hairs: at full strength each of them is a black dot, so they are drawn as faint as they are thin
        float thin = 1.0 - smoothstep(0.25, 0.6, fuzzFull);
        if (vLayer > 0.001) diffuseColor.a *= mix(1.0, 0.4, thin);` : ''}
        float parted = 0.0;
        if (fuzzPart.y > 0.0) { vec3 pd = headDir(vRoot); float along = clamp((pd.y - 0.55) / 0.4, 0.0, 1.0), mid = fuzzPart.x * (1.0 - 0.7 * along * step(0.0, pd.z)) + 0.0006 * sin(vRoot.z * 210.0);
          parted = (1.0 - smoothstep(fuzzPart.y, fuzzPart.y * 2.2, abs(vRoot.x - mid))) * smoothstep(0.42, 0.55, pd.y) * smoothstep(-0.25, 0.1, pd.z); }
        if (vLayer > 0.001) diffuseColor.a *= 1.0 - parted;
        if (diffuseColor.a < 0.012) discard;
        hairOpen = smoothstep(0.1, 0.9, vLayer);
        diffuseColor.rgb *= mix(mix(1.1, ${beard ? '0.55' : 'mix(0.55, 1.15, fuzzFront)'}, smoothstep(0.3, 0.95, edge)), 1.25, hairOpen) * // where the hair is thin nothing shades its roots
           mix(1.0, ${beard ? '0.88 + 0.24' : '0.7 + 0.6'} * rnd.y, hairVary);
        if (fract(rnd.z * 7.31) < fuzzGrey * (1.0 + 1.5 * smoothstep(0.08, 0.115, vRoot.z))) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.26) * mix(0.5, 1.0, hairOpen), 0.45); // a grey hair: more of them at the chin
        ${beard ? '' : `if (fract(rnd.z * 5.17) < 0.7 * fuzzEdges.w * smoothstep(0.05, 0.075, abs(vRoot.x)) * smoothstep(-0.03, 0.02, vRoot.z) * (1.0 - smoothstep(1.73, 1.77, vRoot.y))) diffuseColor.rgb = vec3(0.13, 0.12, 0.11) * mix(0.4, 1.0, hairOpen); // and at the temples`}`)
      .replace('#include <lights_physical_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, fuzzSkin * 0.8, parted);\n#include <lights_physical_fragment>\n material.specularColor *= 0.15; material.specularF90 = 0.1;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR_LIGHT}`);
  };
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = `fuzz-${style}`;
  mesh.bind(head.skeleton, head.bindMatrix);
  mesh.morphTargetDictionary = head.morphTargetDictionary;
  mesh.morphTargetInfluences = head.morphTargetInfluences; // the same list: shape changes of the head move the hair
  mesh.renderOrder = -1; // before glasses and other clear things
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.skin = uniforms.fuzzSkin.value; // the colour of the skin in the parting
  /** 0.2 (a few days' growth) .. 1 (full): shorter hairs with more skin between them. */
  mesh.userData.density = (d) => { uniforms.fuzzFull.value = (f.full ?? 1) * d ** 0.8; uniforms.fuzzLength.value.set(f.sides * d ** 1.3, f.top * d ** 1.3, f.front, f.width); };
  return mesh;
}
