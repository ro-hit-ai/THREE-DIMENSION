// Clothes made as cloth: a coat that was sewn, dropped on the body and left to hang (tools/clothes), kept as a light mesh with its folds and its
// embroidery in two pictures. The colours are still the person's own. Bound to the body's bones like every other garment (outfit.js).
import * as THREE from 'three';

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

/** cloth picture: red = thread of the embroidery, green = light that reaches into the folds */
function material({ folds, cloth }, a, b) {
  const m = new THREE.MeshStandardMaterial({ color: a, roughness: 0.62, normalMap: folds, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.clothMap = { value: cloth }; s.uniforms.threadColor = { value: new THREE.Color(b) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform sampler2D clothMap; uniform vec3 threadColor;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sewn = texture2D(clothMap, vNormalMapUv).rgb; float thread = gl_FrontFacing ? smoothstep(0.2, 0.7, sewn.r) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, threadColor, thread) * (gl_FrontFacing ? sewn.g : 0.4);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.38, thread);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.55, thread);');
  };
  m.customProgramCacheKey = () => 'tailored';
  return m;
}

/** @returns {THREE.SkinnedMesh[]} the coat and its buttons, on the bones of `body` */
export function sewTailored(kept, body, { a, b, metal }) {
  const { head, position, normal, uv, bones, weight, index } = kept.data, own = head.bones.map((n) => body.skeleton.bones.findIndex((x) => x.name === n));
  if (own.includes(-1)) throw new Error('other bones');
  const bind = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.bind(body.skeleton, body.bindMatrix); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; return o; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(bones, (i) => own[i]), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true)); g.setIndex(new THREE.BufferAttribute(index, 1));
  const one = new THREE.SphereGeometry(0.0066, 14, 8), p = [], n = [], si = [], sw = [], ix = [];
  for (const k of head.buttons) {
    const from = p.length / 3; for (const i of one.index.array) ix.push(from + i);
    for (let i = 0; i < one.attributes.position.count; i++) { p.push(k.at[0] + one.attributes.position.getX(i), k.at[1] + one.attributes.position.getY(i), k.at[2] + 0.6 * one.attributes.position.getZ(i)); n.push(...one.attributes.normal.array.subarray(3 * i, 3 * i + 3)); si.push(...k.bones.map((j) => own[j])); sw.push(...k.weights); }
  }
  one.dispose();
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); h.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); h.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); h.setIndex(ix);
  return [bind(g, material(kept, a, b)), bind(h, new THREE.MeshStandardMaterial({ color: metal, roughness: 0.28, metalness: 0.9 }))];
}
