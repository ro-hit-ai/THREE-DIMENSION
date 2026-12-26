// Clothes made as cloth: sewn, put on the body and left to hang (tools/clothes), each kept as a light mesh with its folds in one picture and its
// fabric in another, once for the man (him) and once for the woman (her, in the man's rest pose). Colours, patterns and prints are still the person's
// own. Bound to the body's bones like every other garment (outfit.js).
import * as THREE from 'three';
import { CLOTH_GLSL, PRINT_GLSL } from './cloth.js';
import { PATTERNS } from './wardrobe.js';

export const CLOTHES_URL = '/models/clothes/';
const coming = new Map();

/** The file: a length, a JSON head, then positions, normals, uvs, bones, weights and triangles, each starting at a multiple of 4. */
export function readGarment(buffer) {
  const size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))), n = head.vertices;
  let at = 4 + size;
  const take = (Type, count) => { const a = new Type(buffer, at, count); at += Math.ceil(a.byteLength / 4) * 4; return a; };
  const packed = take(Uint16Array, 3 * n), normal = take(Int8Array, 4 * n), uv = take(Uint16Array, 2 * n), bones = take(Uint8Array, 4 * n), weight = take(Uint8Array, 4 * n), index = take(Uint16Array, head.indices);
  const position = Float32Array.from(packed, (v, i) => head.min[i % 3] + (v / 65535) * (head.max[i % 3] - head.min[i % 3]));
  return { head, position, normal, uv, bones, weight, index };
}

/** @returns {Promise<{data, folds: THREE.Texture, cloth: THREE.Texture}>} loaded once; a failed load may be tried again */
export function loadTailored(name) {
  if (!coming.has(name)) {
    const picture = (end) => new THREE.TextureLoader().loadAsync(`${CLOTHES_URL}${name}-${end}.webp`).then((t) => { t.anisotropy = 8; return t; });
    const file = fetch(`${CLOTHES_URL}${name}.bin`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); });
    coming.set(name, Promise.all([file, picture('normal'), picture('cloth')]).then(([b, folds, cloth]) => ({ data: readGarment(b), folds, cloth })));
    coming.get(name).catch(() => coming.delete(name));
  }
  return coming.get(name);
}

/** Says that someone has the garment on. When nobody has had it on for a while its pictures leave the graphics memory; they go back by themselves. */
export function wearing(kept) {
  kept.users = (kept.users ?? 0) + 1;
  return { off() { kept.users--; const t = setTimeout(() => { if (!kept.users) { kept.folds.dispose(); kept.cloth.dispose(); } }, 5000); t.unref?.(); } };
}

/** cloth picture: red = trim (embroidery, stitching, cords), green = light that reaches into folds and seams, blue = metal (zips, snaps) */
function material({ folds, cloth, data: { head } }, { a, b, kind, print }) {
  const m = new THREE.MeshStandardMaterial({ color: a, roughness: head.rough, normalMap: folds, side: THREE.DoubleSide });
  const uniforms = { clothMap: { value: cloth }, clothA: { value: m.color }, clothB: { value: new THREE.Color(b) }, clothKind: { value: Math.max(0, PATTERNS.indexOf(kind)) }, trimIs: { value: new THREE.Vector2(head.metal, head.trimRough) }, printMap: { value: print }, printOn: { value: print ? 1 : 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `varying vec3 vCloth;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCloth = position;');
    s.fragmentShader = `uniform sampler2D clothMap; uniform vec3 clothA, clothB; uniform int clothKind; uniform vec2 trimIs; float clothShine = 0.0;\n${CLOTH_GLSL}\n${PRINT_GLSL}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sewn = texture2D(clothMap, vNormalMapUv).rgb; float outside = gl_FrontFacing ? 1.0 : 0.0, thread = outside * smoothstep(0.2, 0.7, sewn.r), glint = outside * smoothstep(0.15, 0.6, sewn.b);
        int part = vNormalMapUv.x > 0.765 ? 1 : 0; // the sleeves lie at the right of the picture
        vec3 made = clothPattern(clothKind, clothAt(vCloth, part), clothA, clothB, clothShine);
        if (part == 0) made = withPrint(made, vCloth);
        diffuseColor.rgb = mix(mix(made, clothB, thread), vec3(0.55, 0.56, 0.58), glint) * mix(0.4, sewn.g, outside);`)
      // where a raised arm stretches the cloth its folds may point away from the eye, which would shine like glass
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 eye = normalize(vViewPosition); normal = normalize(normal + eye * max(0.0, 0.3 - dot(normal, eye))); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(roughnessFactor, 0.25, clothShine), trimIs.y, thread), 0.3, glint);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = max(max(0.7 * clothShine, trimIs.x * thread), 0.85 * glint);');
  };
  m.customProgramCacheKey = () => 'tailored';
  return m;
}

/** @param skeleton the bones to bind to (hers, bound as his, on the woman) @returns {THREE.SkinnedMesh[]} the garment and its buttons, if it has any */
export function sewTailored(kept, body, { a, b, metal, kind = 'plain', print = null, skeleton = body.skeleton }) {
  const { head, position, normal, uv, bones, weight, index } = kept.data, own = head.bones.map((n) => skeleton.bones.findIndex((x) => x.name === n));
  if (own.includes(-1)) throw new Error('other bones');
  const bind = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.bind(skeleton, body.bindMatrix); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; return o; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(bones, (i) => own[i]), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true)); g.setIndex(new THREE.BufferAttribute(index, 1));
  const coat = bind(g, material(kept, { a, b, kind, print }));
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
