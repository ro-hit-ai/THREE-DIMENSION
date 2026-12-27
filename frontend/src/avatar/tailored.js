// Clothes made as cloth: sewn, put on the body and left to hang (tools/clothes), each kept as a light mesh with its folds in one picture and its
// fabric in another, once for the man (him) and once for the woman (her, in the man's rest pose). Colours, patterns and prints are still the person's
// own. Bound to the body's bones like every other garment (outfit.js).
import * as THREE from 'three';
import { ARM, CLOTH_GLSL, PRINT_GLSL } from './cloth.js';
import { PATTERNS } from './wardrobe.js';

export const CLOTHES_URL = '/models/clothes/';
const coming = new Map(), here = new Map();

/** The file: a length, a JSON head, then positions, normals, uvs, bones, weights and triangles, each starting at a multiple of 4. */
export function readGarment(buffer) {
  const size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))), n = head.vertices;
  let at = 4 + size;
  const take = (Type, count) => { const a = new Type(buffer, at, count); at += Math.ceil(a.byteLength / 4) * 4; return a; };
  const packed = take(Uint16Array, 3 * n), normal = take(Int8Array, 4 * n), uv = take(Uint16Array, 2 * n), bones = take(Uint8Array, 4 * n), weight = take(Uint8Array, 4 * n), index = take(Uint16Array, head.indices);
  const position = Float32Array.from(packed, (v, i) => head.min[i % 3] + (v / 65535) * (head.max[i % 3] - head.min[i % 3]));
  takeIn(position, ['torso', 'back'].includes(head.hide));
  return { head, position, normal, uv, bones, weight, index };
}

const [SHOULDER, ELBOW, HAND] = [ARM.shoulder, ARM.elbow, ARM.hand].map((a) => new THREE.Vector3(...a)), step = THREE.MathUtils.smoothstep;
/** Taken in by a tailor: the clothes were cut wide, which reads as a box on a small picture. Sleeves go closer to the arm, a jacket follows the waist, a collar lies nearer to the neck. Changes the positions (metres, the man's rest pose). */
export function takeIn(position, sleeveless = false) { // sleeveless: its shoulders come down onto the shirt's, which hang lower than they were sewn, most of all behind
  const q = new THREE.Vector3(), a = new THREE.Vector3(), d1 = ELBOW.clone().sub(SHOULDER), d2 = HAND.clone().sub(ELBOW), l1 = d1.length(), l2 = d2.length(); d1.divideScalar(l1); d2.divideScalar(l2);
  for (let i = 0; i < position.length / 3; i++) {
    const x = position[3 * i], side = Math.sign(x) || 1; q.set(Math.abs(x), position[3 * i + 1], position[3 * i + 2]);
    const cap = step(q.x, 0.13, 0.2) * step(q.y, 1.36, 1.42) * (1 - step(q.x, 0.24, 0.31)); if (cap > 0) q.y -= Math.max(0, q.y - 1.435) * 0.3 * cap; // the shoulder lies on the shoulder: no padding
    if (sleeveless) q.y -= 0.026 * step(q.x, 0.115, 0.19) * step(q.y, 1.4, 1.46) * (0.45 + 0.2 * step(-q.z, -0.02, 0.04));
    if (sleeveless) { const tip = step(q.x, 0.13, 0.19) * step(q.y, 1.36, 1.43); q.x -= 0.024 * tip; q.y -= 0.02 * tip * step(-q.z, -0.01, 0.05); } // and end on it, not past it: behind, the arm that hangs takes its shoulder down
    const sleeve = step(q.x, 0.215, 0.29) * step(q.y, 0.98, 1.05); // from its place alone, so that both sides of a seam move alike
    if (sleeve > 0) {
      let h = q.clone().sub(SHOULDER).dot(d1); const low = h > l1; if (low) { h = q.clone().sub(ELBOW).dot(d2); a.copy(ELBOW).addScaledVector(d2, h); } else a.copy(SHOULDER).addScaledVector(d1, h);
      q.sub(a).multiplyScalar(1 - 0.17 * sleeve).add(a);
    } else {
      const waist = step(q.y, 0.93, 1.1) * (1 - step(q.y, 1.16, 1.34)); q.x *= 1 - 0.07 * waist; q.z *= 1 - 0.04 * waist;
      const up = step(q.y, 1.47, 1.53) * (1 - step(q.x, 0.115, 0.16)); if (up > 0) { const r = Math.hypot(q.x, q.z + 0.01), most = 0.088 - 0.012 * step(q.y, 1.5, 1.58), k = r > most ? (most + (r - most) * (1 - (0.5 - 0.35 * step(-q.z, 0, 0.04)) * up)) / r : 1; q.x *= k; q.z = (q.z + 0.01) * k - 0.01; }
    }
    position[3 * i] = side * q.x; position[3 * i + 1] = q.y; position[3 * i + 2] = q.z;
  }
}

/** His suit jacket ends at the hip and follows the waist: it was sewn as long and wide as a coat. */
export function shorten(data) {
  const { position, head } = data, from = 1.02, k = 0.72, up = (y) => (y < from ? from - (from - y) * k : y);
  for (let i = 0; i < position.length; i += 3) {
    const y = position[i + 1]; if (Math.abs(position[i]) > 0.21) continue; // the sleeves stay
    const slim = 1 - step(y, 1.12, 1.36); position[i] *= 1 - 0.065 * slim; position[i + 2] *= 1 - 0.05 * slim * step(y, 0.85, 1.0); position[i + 1] = up(y);
  }
  data.head = { ...head, hem: up(head.hem), buttons: head.buttons.map((b) => ({ ...b, at: [b.at[0], up(b.at[1]), b.at[2] * (1 - 0.05 * step(b.at[1], 0.85, 1.0))] })), open: head.open?.map(([y, w]) => [up(y), w]) };
}

/** The two halves of the hood meet at the throat: they were sewn two centimetres apart, which left a square step. */
export function closeHood(position) {
  for (let i = 0; i < position.length; i += 3) {
    const x = Math.abs(position[i]), on = step(position[i + 1], 1.425, 1.45) * step(position[i + 2], 0.03, 0.05);
    if (x < 0.055 && on > 0) position[i] = Math.sign(position[i]) * THREE.MathUtils.lerp(x, (0.055 * Math.max(0, x - 0.011)) / 0.044, on);
  }
}

/** @returns {Promise<{data, folds: THREE.Texture, cloth: THREE.Texture}>} loaded once; a failed load may be tried again */
export function loadTailored(name) {
  if (!coming.has(name)) {
    const picture = (end) => new THREE.TextureLoader().loadAsync(`${CLOTHES_URL}${name}-${end}.webp`).then((t) => { t.anisotropy = 8; return t; });
    const file = fetch(`${CLOTHES_URL}${name}.bin`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); });
    coming.set(name, Promise.all([file, picture('normal'), picture('cloth')]).then(([b, folds, cloth]) => { const k = { data: readGarment(b), folds, cloth }; if (name.startsWith('hoodie')) closeHood(k.data.position); if (name === 'blazer-him') shorten(k.data); here.set(name, k); return k; }));
    coming.get(name).catch(() => coming.delete(name));
  }
  return coming.get(name);
}

/** The garment when its files are here already, else null: then it is on at once. */
export const tailoredHere = (name) => here.get(name) ?? null;

/**
 * The garment from inside, for what is worn under it: for 48 directions round the body (0 = front) at a height, how far out it is (r) and how much each
 * thigh moves it there (l, t: 0..1). Where the front stands open it is what is beside it (open: true). null: below the hem.
 */
export function insideOf({ head, position, bones, weight }, y) {
  if (y < head.hem - 0.004) return null;
  const least = new Array(48).fill(null), thigh = [head.bones.findIndex((b) => b.endsWith('L_Thigh')), head.bones.findIndex((b) => b.endsWith('R_Thigh'))];
  for (let i = 0; i < head.vertices; i++) {
    const x = position[3 * i], z = position[3 * i + 2]; if (Math.abs(position[3 * i + 1] - y) > 0.016 || Math.abs(x) > 0.3) continue;
    const a = ((Math.atan2(x, z) / (2 * Math.PI)) * 48 + 48) % 48, r = Math.hypot(x, z); for (const k of [Math.floor(a) % 48, Math.ceil(a) % 48]) if (!least[k] || r < least[k].r) least[k] = { r, i };
  }
  if (!least.some(Boolean)) return null;
  const pull = (i, bone) => { let w = 0; for (let c = 0; c < 4; c++) if (bones[4 * i + c] === bone) w += weight[4 * i + c] / 255; return w; };
  return least.map((_, k) => { let d = 0; while (!least[(k + d) % 48] && !least[(k - d + 48) % 48]) d++; const { r, i } = least[(k + d) % 48] ?? least[(k - d + 48) % 48]; return { r, l: pull(i, thigh[0]), t: pull(i, thigh[1]), open: d > 0 }; });
}

/** Says that someone has the garment on. When nobody has had it on for a while its pictures leave the graphics memory; they go back by themselves. */
export function wearing(kept) {
  kept.users = (kept.users ?? 0) + 1;
  return { off() { kept.users--; const t = setTimeout(() => { if (!kept.users) { kept.folds.dispose(); kept.cloth.dispose(); } }, 5000); t.unref?.(); } };
}

/** What each garment is made of: the same colour looks like another cloth on each (FABRIC_GLSL). */
export const FABRICS = ['cotton', 'denim', 'wool', 'leather', 'silk', 'knit'];
export const MADE_OF = { denim: 'denim', blazer: 'wool', overcoat: 'wool', waistcoat: 'wool', jacket: 'leather', sherwani: 'silk', anarkali: 'silk', nehru: 'silk', sweater: 'knit', hoodie: 'cotton', kurta: 'cotton' };
const is = (name) => `fabric == ${FABRICS.indexOf(name)}`;
/** Weave, stitches and wear, on top of the person's own colour or pattern. p: metres on the garment (clothAt); ridge: 0 in a fold or seam, 1 outside. What is finer than two pixels fades out, so it never shimmers. */
const FABRIC_GLSL = /* glsl */`
  uniform int fabric; float fabricRough = 0.0, grainShine = 1.0;
  float fineAs(float size, float px) { return 1.0 - smoothstep(0.25, 0.5, px / size); }
  vec3 fabricTone(vec3 c, vec2 p, float ridge, float px) {
    if (${is('denim')}) { // washed out in soft patches and where it rubs, with the slanting lines of its weave
      float worn = smoothstep(0.35, 0.8, 0.6 * clothNoise(p / 0.07) + 0.4 * clothNoise(p / 0.022 + 7.0)) * smoothstep(0.55, 0.95, ridge);
      float twill = (abs(fract((p.x + 0.6 * p.y) / 0.0032) - 0.5) - 0.25) * fineAs(0.0032, px), yarn = (clothNoise(vec2(p.x / 0.0016, p.y / 0.02)) - 0.5) * fineAs(0.0016, px);
      return mix(c, c * 1.45 + 0.035, 0.6 * worn) * (1.0 + 0.5 * twill + 0.3 * yarn);
    }
    if (${is('wool')}) return c * (1.0 + 0.3 * (clothNoise(p / 0.002) - 0.5) * fineAs(0.002, px) + 0.09 * (clothNoise(p / 0.006) - 0.5)); // flecked
    if (${is('leather')}) { float grain = clothNoise(p / 0.003) * fineAs(0.003, px), crease = clothNoise(vec2(p.x / 0.05, p.y / 0.014)); fabricRough = 0.14 * (crease - 0.5) + 0.1 * grain; return c * (0.94 + 0.1 * crease - 0.08 * grain); }
    if (${is('knit')}) { // columns of stitches, each a small V
      vec2 q = p / vec2(0.0085, 0.0065); float col = abs(fract(q.x) - 0.5) * 2.0, v = abs(fract(q.y + 0.55 * col) - 0.5) * 2.0;
      return c * (1.0 - (0.42 * smoothstep(0.6, 1.0, col) + 0.22 * smoothstep(0.55, 1.0, v)) * fineAs(0.0085, px) - 0.08 * clothNoise(p / 0.05));
    }
    return c;
  }`;
/** How each cloth takes the lamps, after the ordinary light: silk gleams along its folds in its own colour, wool and knit have a soft down at the edge. */
const FABRIC_LIGHT = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  if (gl_FrontFacing && fabric > 1) {
    vec3 clothV = normalize(vViewPosition); float down = pow(1.0 - saturate(dot(normal, clothV)), 2.5);
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      vec3 clothL = directionalLights[i].direction; float on = smoothstep(-0.1, 0.5, dot(normal, clothL)), h = saturate(dot(normal, normalize(clothL + clothV)));
      if (${is('silk')}) reflectedLight.directSpecular += directionalLights[i].color * on * (0.3 * pow(h, 9.0) + 0.16 * pow(h, 45.0)) * (diffuseColor.rgb + 0.03);
      else if (${is('wool')} || ${is('knit')}) reflectedLight.directDiffuse += directionalLights[i].color * on * down * 0.16 * (diffuseColor.rgb + 0.02);
    }
  }
  #endif`;

/** cloth picture: red = trim (embroidery, stitching, cords), green = light that reaches into folds and seams, blue = metal (zips, snaps) */
function material({ folds, cloth, data: { head } }, { a, b, kind, print, fabric }, skirt) {
  const m = new THREE.MeshStandardMaterial({ color: a, roughness: head.rough, normalMap: folds, side: THREE.DoubleSide });
  const uniforms = { clothMap: { value: cloth }, clothA: { value: m.color }, clothB: { value: new THREE.Color(b) }, clothKind: { value: Math.max(0, PATTERNS.indexOf(kind)) }, trimIs: { value: new THREE.Vector2(head.metal, head.trimRough) }, printMap: { value: print }, printOn: { value: print ? 1 : 0 }, sleeveless: { value: ['torso', 'back'].includes(head.hide) }, fabric: { value: Math.max(0, FABRICS.indexOf(fabric)) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, skirt?.uniforms);
    s.vertexShader = `varying vec3 vCloth;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCloth = position;');
    if (skirt) s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>${LEGS_GLSL}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>${LEGS_MAIN}`);
    s.fragmentShader = `uniform sampler2D clothMap; uniform vec3 clothA, clothB; uniform int clothKind; uniform vec2 trimIs; uniform bool sleeveless; float clothShine = 0.0;\n${CLOTH_GLSL}\n${PRINT_GLSL}\n${FABRIC_GLSL}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sewn = texture2D(clothMap, vNormalMapUv).rgb; float outside = gl_FrontFacing ? 1.0 : 0.0; if (sleeveless && !gl_FrontFacing && vCloth.y > 1.41 && abs(vCloth.x) > 0.08) discard; // its lining at the armhole, which stood over the shirt as a black edge
        if (!sleeveless && ${is('wool')} && !gl_FrontFacing && vCloth.z > 0.03 && vCloth.y > 1.42 && vCloth.y < 1.53 && abs(vCloth.x) < 0.1) discard; // and where collar and lapel meet, a dark corner turned outwards
        float thread = outside * smoothstep(0.2, 0.7, sewn.r), glint = outside * smoothstep(0.15, 0.6, sewn.b);
        int part = vNormalMapUv.x > 0.765 ? 1 : 0; // the sleeves lie at the right of the picture
        vec2 onIt = clothAt(vCloth, part); vec3 made = clothPattern(clothKind, onIt, clothA, clothB, clothShine);
        made = fabricTone(made, onIt, sewn.g, max(length(dFdx(vCloth)), length(dFdy(vCloth))));
        if (part == 0) made = withPrint(made, vCloth);
        diffuseColor.rgb = mix(mix(made, clothB, thread), vec3(0.55, 0.56, 0.58), glint) * mix(0.4, sewn.g, outside);`)
      // where a raised arm stretches the cloth its folds may point away from the eye, which would shine like glass
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 eye = normalize(vViewPosition); normal = normalize(normal + eye * max(0.0, 0.3 - dot(normal, eye))); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(clamp(roughnessFactor + grainShine * fabricRough, 0.2, 1.0), 0.25, clothShine), trimIs.y, thread), 0.3, glint);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = max(max(0.7 * clothShine, trimIs.x * thread), 0.85 * glint);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n if (${is('leather')}) material.specularColor *= 1.0 + 0.7 * grainShine;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FABRIC_LIGHT}`);
  };
  m.userData.cartoon = { start: 'grainShine = 0.0;' }; // drawing.js: its one painted highlight broke into specks on the leather's grain
  m.customProgramCacheKey = () => (skirt ? 'tailored skirt' : 'tailored');
  return m;
}

/** Long skirts: whatever the legs do, the cloth stays outside them. Each leg is a thigh and a shin; a point that a leg has reached is moved outwards, away from the middle of the skirt, to the leg's surface. */
const LEGS_GLSL = `
uniform vec4 legFrom[4]; uniform vec4 legTo[4]; uniform float legBone[4]; uniform float hangs; attribute vec4 outward;
float outOfLeg(vec3 p, vec3 o, vec3 a, vec3 b, float ra, float rb) {
  vec3 d = b - a; float l = length(d); d /= l; vec3 m = p - a; float h = dot(m, d), r = mix(ra, rb, clamp(h / l, 0.0, 1.0)), past = max(0.0, max(-h, h - l));
  r *= sqrt(max(0.0, 1.0 - past * past / (r * r)));
  vec3 mm = m - d * h, oo = o - d * dot(o, d); float k = dot(oo, oo); if (k < 0.02 || r < 0.001) return 0.0;
  float mid = -dot(mm, oo) / k, q = length(mm + mid * oo), far = mid + sqrt(max(0.0, r * r - q * q)) / sqrt(k);
  return clamp(far, 0.0, 0.16) * (1.0 - smoothstep(r, r + 0.07, q)) * smoothstep(0.3, 0.65, k) * (1.0 - smoothstep(r + 0.05, r + 0.12, length(mm))); // only across a leg, and only near it
}`, LEGS_MAIN = `
  if (outward.w > 0.0) {
    mat3 turn = mat3(bindMatrixInverse) * mat3(skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * mat3(bindMatrix); vec3 o = normalize(turn * outward.xyz); float far = 0.0;
    if (hangs > 0.0) { // with the weight on one leg both thighs lean to one side: the cloth hangs down all the same
      mat4 l = bindMatrixInverse * getBoneMatrix(legBone[0]), r = bindMatrixInverse * getBoneMatrix(legBone[2]); vec3 hip = ((l * vec4(legFrom[0].xyz, 1.0)).xyz + (r * vec4(legFrom[2].xyz, 1.0)).xyz) * 0.5, knee = ((l * vec4(legTo[0].xyz, 1.0)).xyz + (r * vec4(legTo[2].xyz, 1.0)).xyz) * 0.5;
      float drop = hip.y - knee.y; if (drop > 0.2) transformed.x -= hangs * outward.w * smoothstep(0.25, 0.36, drop) * clamp((knee.x - hip.x) / drop, -0.3, 0.3) * max(0.0, hip.y + 0.03 - transformed.y);
    }
    for (int i = 0; i < 4; i++) { mat4 leg = bindMatrixInverse * getBoneMatrix(legBone[i]); far = max(far, outOfLeg(transformed, o, (leg * vec4(legFrom[i].xyz, 1.0)).xyz, (leg * vec4(legTo[i].xyz, 1.0)).xyz, legFrom[i].w, legTo[i].w)); }
    transformed += o * far * outward.w;
  }`;
/** where the skirt's legs are, for LEGS_GLSL, and which way is out for every point */
function legs({ head, position }, skeleton) {
  const at = (n) => skeleton.bones.findIndex((b) => b.name.endsWith(n)), joint = (n) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[at(n)].clone().invert()), v4 = (n, r) => new THREE.Vector4(...joint(n), r);
  if (['L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'].some((n) => at(n) < 0)) return null;
  const from = [], to = [], bone = []; for (const s of ['L', 'R']) { from.push(v4(`${s}_Thigh`, 0.085), v4(`${s}_Calf`, 0.068)); to.push(v4(`${s}_Calf`, 0.068), v4(`${s}_Foot`, 0.066)); bone.push(at(`${s}_Thigh`), at(`${s}_Calf`)); }
  const out = new Float32Array(4 * head.vertices), z = joint('L_Thigh').z;
  for (let i = 0; i < head.vertices; i++) { const x = position.getX(i), d = position.getZ(i) - z, r = Math.hypot(x, d) || 1, y = position.getY(i); out.set([x / r, 0, d / r, Math.abs(x) > 0.42 ? 0 : THREE.MathUtils.smoothstep(-y, -0.95, -0.8)], 4 * i); }
  return { uniforms: { legFrom: { value: from }, legTo: { value: to }, legBone: { value: bone }, hangs: { value: 0 } }, outward: new THREE.BufferAttribute(out, 4) };
}

/** The same for a skirt made in code (outfit.js): sets its points' way out and lets its own material know where the legs are. */
export function keepOffLegs(mesh, loose) { // loose: 0..1 per point, 0 where a garment lies over it (it stays inside that)
  const at = mesh.geometry.attributes.position, m = mesh.material, own = m.onBeforeCompile, key = m.customProgramCacheKey(), l = legs({ head: { vertices: at.count }, position: at }, mesh.skeleton);
  if (!l) return;
  l.uniforms.hangs.value = 0.85;
  loose.forEach((v, i) => l.outward.setW(i, v * l.outward.getW(i))); mesh.geometry.setAttribute('outward', l.outward);
  m.onBeforeCompile = (s, renderer) => {
    own.call(m, s, renderer); Object.assign(s.uniforms, l.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>${LEGS_GLSL}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>${LEGS_MAIN}`);
  };
  m.customProgramCacheKey = () => `${key} over legs`;
}

/** @param skeleton the bones to bind to (hers, bound as his, on the woman) @returns {THREE.SkinnedMesh[]} the garment and its buttons, if it has any */
export function sewTailored(kept, body, { a, b, metal, kind = 'plain', print = null, fabric = 'cotton', skeleton = body.skeleton }) {
  const { head, position, normal, uv, bones, weight, index } = kept.data, own = head.bones.map((n) => skeleton.bones.findIndex((x) => x.name === n));
  if (own.includes(-1)) throw new Error('other bones');
  const bind = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.bind(skeleton, body.bindMatrix); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; return o; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(bones, (i) => own[i]), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true)); g.setIndex(new THREE.BufferAttribute(index, 1));
  if (head.open) g.setAttribute('noInk', new THREE.BufferAttribute(Float32Array.from({ length: head.vertices }, (_, i) => (position[3 * i + 1] > 1.4 && position[3 * i + 2] > 0.02 && Math.abs(position[3 * i]) < 0.11 ? 1 : 0)), 1)); // drawing.js: no line along the open neck, or one sees into its shell
  const skirt = head.hem < 0.75 ? legs({ head, position: g.attributes.position }, skeleton) : null; if (skirt) g.setAttribute('outward', skirt.outward);
  const coat = bind(g, material(kept, { a, b, kind, print, fabric }, skirt));
  if (!head.buttons.length) return [coat];
  const gold = head.button.color === 'gold', one = new THREE.SphereGeometry(head.button.size, 14, 8), p = [], n = [], si = [], sw = [], ix = [];
  for (const k of head.buttons) {
    const from = p.length / 3; for (const i of one.index.array) ix.push(from + i);
    for (let i = 0; i < one.attributes.position.count; i++) { p.push(k.at[0] + one.attributes.position.getX(i), k.at[1] + one.attributes.position.getY(i), k.at[2] + (gold ? 0.6 : 0.32) * one.attributes.position.getZ(i)); n.push(...one.attributes.normal.array.subarray(3 * i, 3 * i + 3)); si.push(...k.bones.map((j) => own[j])); sw.push(...k.weights); }
  }
  one.dispose();
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); h.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); h.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); h.setIndex(ix);
  return [coat, bind(h, new THREE.MeshStandardMaterial(gold ? { color: metal, roughness: 0.28, metalness: 0.9 } : { color: head.button.color, roughness: 0.42 }))];
}
