// Character > Female wears the man's hair styles and Dress up (womanFit.js): built in his measures, hung on her bones as his.
// Read from the shipped GLBs; no pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildFemaleRig, herTail } from '../src/avatar/femaleRig.js';
import { buildHerFineHairs, buildHerTail, buildTailCore, herLine } from '../src/avatar/hairTail.js';
import { createWomanFit } from '../src/avatar/womanFit.js';
import { MALE_BONES } from '../src/avatar/maleBones.js';
import { surfaceAt } from '../src/avatar/hairHang.js';
import { DEFAULT_SPEC, FEMALE_HAIR_STYLES } from '../src/avatar/spec.js';
import { DEFAULT_LOOK } from '../src/avatar/wardrobe.js';
import { readBody } from './glbread.js';

const file = fs.readFileSync(new URL('../public/models/female01/female01.glb', import.meta.url));
const load = async () => (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
const box = (a) => { const b = new THREE.Box3(); for (let i = 0; i < a.length; i += 3) b.expandByPoint(new THREE.Vector3(a[i], a[i + 1], a[i + 2])); return b; };
/** Where a skinned mesh's vertices are drawn now, in the world. */
function drawn(mesh) {
  mesh.updateMatrixWorld(true); mesh.skeleton.update();
  const p = mesh.geometry.attributes.position, out = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); v.toArray(out, 3 * i); }
  return out;
}

test('his bone table is his rest pose, read again from his file', () => {
  const man = readBody();
  for (const n of ['Bip01_Head', 'Bip01_L_Forearm', 'Bip01_R_Finger3', 'Bip01_Pelvis']) {
    const m = man.worldOf(n); for (let k = 0; k < 16; k++) assert.ok(Math.abs(MALE_BONES[n][k] - m[k]) < 2e-6, `${n} ${k}`);
  }
});

test('her head moved into his measures is his size and place, and her bones bring it back exactly', async () => {
  const model = await load(), fit = createWomanFit(model), head = model.getObjectByName('head'), inMan = box(fit.inMan(head)), his = box(readBody().mesh('head').position);
  assert.ok(Math.abs(inMan.max.y - his.max.y) < 0.012, `top of her head ${inMan.max.y.toFixed(3)}, his ${his.max.y.toFixed(3)}`);
  assert.ok(Math.abs(inMan.max.z - his.max.z) < 0.03 && Math.abs(inMan.max.x - his.max.x) < 0.01);
  // a copy of her head bound as his, with its vertices in his measures: drawn where hers is
  const g = head.geometry.clone(); g.setAttribute('position', new THREE.BufferAttribute(fit.inMan(head), 3)); g.morphAttributes = {};
  const copy = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); model.add(copy); copy.bind(fit.skeleton(head.skeleton), head.bindMatrix);
  const a = drawn(copy), b = drawn(head);
  let worst = 0; for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  assert.ok(worst < 0.002, `${worst} m`);
});

test('her own ponytail is found: 200 vertices behind her head, nothing of her face', async () => {
  const head = (await load()).getObjectByName('head'), tail = herTail(head), p = head.geometry.attributes.position;
  let n = 0; for (let i = 0; i < tail.length; i++) if (tail[i]) { n++; assert.ok(p.getZ(i) < -0.14); }
  assert.equal(n, 200);
});

test('long hair, long wavy hair and a bob: her own tail goes under them and comes back', async () => {
  assert.deepEqual(FEMALE_HAIR_STYLES, ['ponytail', 'long', 'longwavy', 'bob', 'curly', 'afro']);
  const r = buildFemaleRig({ model: await load() }), { head, hair } = r.parts, tail = r.root.getObjectByName('hair-ponytail'), tied = head.geometry.index.count, lashes = hair.geometry.index.count;
  assert.ok(tail?.visible, 'her own tail is made of strands');
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'long' });
  assert.equal(r.hairStyle, 'long');
  const tie = (tied - head.geometry.index.count) / 3; assert.ok(tie > 20 && tie < 160, `${tie} triangles of the tie go with the tail, the painted sheets are never drawn`);
  assert.ok(!tail.visible && lashes > 0 && hair.geometry.index.count === lashes, 'the lashes stay');
  const long = r.root.getObjectByName('hair-long-long');
  assert.ok(long?.isSkinnedMesh && long.visible);
  // drawn on her: from the top of her head down past her shoulders, never in front of her face
  r.root.updateMatrixWorld(true);
  const p = drawn(long), b = box(p), top = new THREE.Box3().setFromObject(head).max.y;
  assert.ok(b.max.y > top - 0.03 && b.max.y < top + 0.04, `hair top ${b.max.y.toFixed(3)}, head ${top.toFixed(3)}`);
  assert.ok(b.min.y < 1.3, `hair ends at ${b.min.y.toFixed(3)}`);
  for (const style of ['longwavy', 'bob', 'short']) { r.applySpec({ ...DEFAULT_SPEC, hair_style: style }); assert.equal(r.hairStyle, style === 'short' ? 'ponytail' : style); }
  assert.equal(head.geometry.index.count, tied); assert.equal(hair.geometry.index.count, lashes); assert.ok(tail.visible);
  assert.ok(!long.visible);
});

test('her ponytail: from the tie down, round, ending in a point, and the fine hairs lie on her forehead', async () => {
  const h = buildHerTail(), v = h.positions.length / 3; assert.deepEqual(buildHerTail().positions, h.positions);
  for (const [k, n] of [['normals', 3], ['along', 3], ['card', 3], ['shade', 1], ['silver', 1], ['hairs', 1]]) assert.ok(h[k].length === n * v && h[k].every(Number.isFinite), k);
  const at = (y, k) => { const a = []; for (let i = 0; i < v; i++) if (Math.abs(h.positions[3 * i + 1] - y) < 0.012) a.push(h.positions[3 * i + k]); return Math.max(...a) - Math.min(...a); };
  assert.ok(at(1.55, 0) > 0.07 && at(1.55, 2) > 0.045, 'as a rope, not as a sheet'); assert.ok(at(1.37, 0) < 0.7 * at(1.55, 0));
  for (let i = 0; i < v; i++) assert.ok(h.positions[3 * i + 2] < -0.13 && h.positions[3 * i + 1] > 1.33);
  const core = buildTailCore(); assert.ok(core.positions.every(Number.isFinite) && core.indices.every((i) => i < core.positions.length / 3));
  const head = (await load()).getObjectByName('head'), f = buildHerFineHairs(head.geometry.attributes.position.array, head.geometry.index.array);
  assert.ok(f.strands > 400, `${f.strands} fine hairs`);
  for (let i = 0; i < f.positions.length; i += 3) { const [x, y, z] = f.positions.subarray(i, i + 3); assert.ok(y > herLine(Math.atan2(x, z)) - 0.012 && y < 1.75, 'none on the forehead itself'); }
});

test('long hair lies on her body: front and back measured in his measures (tools/measure-her-body.py)', () => {
  const chest = surfaceAt(0.05, 1.25, 'her'), neck = surfaceAt(0.02, 1.52, 'her');
  assert.ok(chest.front > 0.07 && chest.front < 0.12 && chest.back < -0.1, JSON.stringify(chest));
  assert.ok(neck.front - neck.back < 0.15, JSON.stringify(neck));
  assert.equal(surfaceAt(0.25, 1.25, 'her'), null);
});

test('Dress up fits her: a hat on her head, earrings at her ears, a jacket on her body', async () => {
  const r = buildFemaleRig({ model: await load() }), a = createAvatar(r);
  assert.ok(a.canWear);
  r.wear({ ...DEFAULT_LOOK, hat: 'beanie', earrings: 'hoops', necklace: 'pearls', layer: 'jacket', bottom: 'skirt', wrist: 'bangles', rings: 'band', eyewear: 'round' });
  assert.ok(r.outfit.count >= 6, `${r.outfit.count} pieces`);
  r.root.updateMatrixWorld(true);
  const { head, body } = r.parts, headBox = new THREE.Box3().setFromObject(head), headMid = headBox.getCenter(new THREE.Vector3());
  const onHead = r.root.getObjectByName('Bip01_Head').children.filter((o) => o.name === 'wardrobe').map((g) => [g, new THREE.Box3().setFromObject(g)]).sort((p, q) => q[1].max.y - p[1].max.y);
  assert.ok(onHead.length >= 2, 'a hat and earrings');
  const [, hat] = onHead[0];
  assert.ok(Math.abs(hat.getCenter(new THREE.Vector3()).x - headMid.x) < 0.02 && hat.min.y < headBox.max.y && hat.max.y > headBox.max.y, `hat ${JSON.stringify(hat)} head top ${headBox.max.y}`);
  const x = drawn(head), side = (y) => { let w = 0; for (let i = 0; i < x.length; i += 3) if (Math.abs(x[i + 1] - y) < 0.01) w = Math.max(w, Math.abs(x[i] - headMid.x)); return w; };
  const pieces = []; onHead[1][0].traverse((o) => { if (o.isMesh) pieces.push(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())); });
  const lobes = pieces.filter((c) => Math.abs(c.x - headMid.x) > 0.05);
  assert.ok(lobes.length >= 2, 'earrings on both sides');
  for (const c of lobes) assert.ok(Math.abs(Math.abs(c.x - headMid.x) - side(c.y)) < 0.02, `earring at ${c.x.toFixed(3)}, ${c.y.toFixed(3)}; her head ${side(c.y).toFixed(3)} wide there`);
  // the jacket lies on her body, a little off it
  const jacket = r.root.children.flatMap((c) => [c, ...c.children]).find((o) => o.isSkinnedMesh && o.name === 'wardrobe' && o.geometry.attributes.clothAt);
  assert.ok(jacket, 'a jacket on her own body');
  const j = drawn(jacket), s = drawn(body);
  let far = 0; for (let i = 0; i < j.length; i += 3 * 7) far = Math.max(far, Math.hypot(j[i] - s[i], j[i + 1] - s[i + 1], j[i + 2] - s[i + 2]));
  assert.ok(far < 0.03, `${far} m`);
  r.wear(DEFAULT_LOOK);
  assert.equal(r.outfit.count, 0);
});
