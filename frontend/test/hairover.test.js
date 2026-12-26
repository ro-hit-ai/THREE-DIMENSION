// Long hair lies on the clothes made as cloth (hairOver.js): on both bodies, on every garment, and it is as built again without them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildHerHair } from '../src/avatar/herHair.js';
import { hairOver } from '../src/avatar/hairOver.js';
import { TAILORED } from '../src/avatar/outfit.js';
import { readGarment } from '../src/avatar/tailored.js';

const load = (name) => { const f = readFileSync(new URL(`../public/models/clothes/${name}.bin`, import.meta.url)); return readGarment(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); };
const names = ['Bip01_Head', 'Bip01_Spine2'];
function hung(style, figure, garments) {
  const h = buildHerHair(style, { figure }), n = h.head.length, g = new THREE.BufferGeometry(), joints = new Uint16Array(4 * n), weights = new Float32Array(4 * n), all = [...new Set([...names, ...garments.flatMap((c) => c.head.bones)])];
  for (let i = 0; i < n; i++) { joints[4 * i + 1] = 1; weights[4 * i] = h.head[i]; weights[4 * i + 1] = 1 - h.head[i]; }
  g.setAttribute('position', new THREE.BufferAttribute(h.positions.slice(), 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(g); mesh.bind(new THREE.Skeleton(all.map((name) => Object.assign(new THREE.Bone(), { name }))), new THREE.Matrix4());
  return { h, mesh, dress: hairOver(mesh, h.strands), n: n / h.strands };
}
/** The share of the hair over the back or the chest that is inside the garment, against its own corners close by. */
function inside({ position }, p, strands, n) {
  const near = new Map(), key = (x, y) => `${Math.round(x / 0.01)} ${Math.round(y / 0.01)}`;
  for (let i = 0; i < position.length; i += 3) if (Math.abs(position[i]) < 0.12 && position[i + 1] > 1.2) { const k = key(position[i], position[i + 1]), z = position[i + 2], m = near.get(k); if (m) { m[0] = Math.min(m[0], z); m[1] = Math.max(m[1], z); } else near.set(k, [z, z]); }
  let all = 0, bad = 0;
  for (let s = 0; s < strands; s += 7) { const front = p[3 * (s * n + n - 1) + 2] > -0.02; for (let i = s * n; i < s * n + n; i++) { const m = near.get(key(p[3 * i], p[3 * i + 1])); if (!m || (front ? m[1] < 0 : m[0] > -0.04)) continue; all++; if (front ? p[3 * i + 2] < m[1] - 0.004 : p[3 * i + 2] > m[0] + 0.004) bad++; } }
  return bad / all;
}

for (const [who, figure] of [['him', 'male'], ['her', 'her']]) test(`long hair lies on every garment, on ${who}, and takes its own shape again`, () => {
  const garments = TAILORED.map((t) => load(`${t}-${who}`));
  for (const style of ['long', 'longwavy']) {
    const { h, mesh, dress, n } = hung(style, figure, garments), { position, skinIndex, skinWeight } = mesh.geometry.attributes, before = [position, skinIndex, skinWeight].map((a) => a.array.slice());
    for (const [i, g] of garments.entries()) {
      dress(g, h.positions); const name = `${who} ${style} ${TAILORED[i]}`;
      if (TAILORED[i] !== 'waistcoat') { const was = inside(g, h.positions, h.strands, n), now = inside(g, position.array, h.strands, n); assert.ok(now < 0.02, `${name}: ${(100 * now).toFixed(1)}% inside (was ${(100 * was).toFixed(1)}%)`); }
      let far = 0; for (let k = 0; k < position.array.length; k += 3) { assert.equal(position.array[k + 1], h.positions[3 * (k / 3) + 1]); if (h.positions[k + 1] > 1.75) far = Math.max(far, Math.abs(position.array[k + 2] - h.positions[k + 2])); }
      assert.ok(far < 0.004, `${name}: the hair on the head stays (${far})`);
      for (let k = 0; k < skinWeight.array.length; k += 4 * 101) { const w = skinWeight.array.subarray(k, k + 4); assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-5, name); assert.ok([0, 1, 2, 3].every((j) => skinIndex.array[k + j] < mesh.skeleton.bones.length), name); }
    }
    dress(null, h.positions); [position, skinIndex, skinWeight].forEach((a, k) => assert.deepEqual(a.array, before[k]));
  }
});
