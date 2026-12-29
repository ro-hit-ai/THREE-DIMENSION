// Magic Mirror, step 4 ("Wear it in the world"): Aurel, Mira and Lyra, tried on in the mirror, worn by the avatar (avatar/mirrorWear.js);
// step 5: Sol and Tide too, on its hand.
// Read from the shipped GLBs; no pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { DEFAULT_LOOK, FROM_MIRROR, WARDROBE, fromMirror, normalizeLook } from '../src/avatar/wardrobe.js';
import { wearing } from '../src/card/designs.js';
import { CATALOG } from '../src/tryon/items.js';
import { SCALE, headWarp } from '../src/avatar/mirrorWear.js';
import { HANDOFF, mirrorPatch, takeHandoff, wearInWorld } from '../src/tryon/toWorld.js';

globalThis.self ??= globalThis;
const glb = (name) => { const f = fs.readFileSync(new URL(`../public/models/${name}/${name}.glb`, import.meta.url)); return new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), ''); };
const man = async () => buildMaleRig({ model: (await glb('male08')).scene });
const woman = async () => buildFemaleRig({ model: (await glb('female01')).scene });
const boxOf = (o) => new THREE.Box3().setFromObject(o);
const named = (r, name) => { const l = []; r.root.traverse((o) => { if (o.name === name) l.push(o); }); return l; };
const meshes = (o) => { const l = []; o.traverse((m) => { if (m.isMesh) l.push(m); }); return l; };

test('every piece of Magic Mirror can be chosen on the avatar too, and a look keeps it', () => {
  assert.deepEqual(FROM_MIRROR.eyewear.map(([id]) => id), CATALOG.glasses.map((i) => i.id));
  assert.deepEqual(FROM_MIRROR.earrings.map(([id]) => id), CATALOG.earrings.map((i) => i.id));
  assert.deepEqual(FROM_MIRROR.necklace.map(([id]) => id), CATALOG.necklaces.map((i) => i.id));
  assert.deepEqual(FROM_MIRROR.rings.map(([id]) => id), CATALOG.rings.map((i) => i.id));
  assert.deepEqual(FROM_MIRROR.wrist.map(([id]) => id), CATALOG.watches.map((i) => i.id));
  for (const [key, list] of Object.entries(FROM_MIRROR)) for (const [id] of list) { assert.ok(WARDROBE[key].some(([v]) => v === id)); assert.equal(normalizeLook({ [key]: id })[key], id); assert.ok(fromMirror(id)); }
  assert.ok(!fromMirror('pendant') && !fromMirror('aurel-gold-fake'));
  assert.deepEqual(wearing({ eyewear: 'aurel-sun', necklace: 'lyra-ruby' }), ['Aurel Sun glasses', 'Lyra ruby']);
});

test('the mirror hands what is worn to the avatar once, only its own pieces, and opens the World', () => {
  assert.deepEqual(mirrorPatch({ glasses: 'aurel-black', earrings: null, necklaces: 'lyra-sapphire' }), { eyewear: 'aurel-black', necklace: 'lyra-sapphire' });
  assert.deepEqual(mirrorPatch({ glasses: 'round', earrings: 'mira-ruby', necklaces: 'lyra-ruby-x' }), { earrings: 'mira-ruby' });
  assert.deepEqual(mirrorPatch({ rings: 'sol-ruby', watches: 'tide-navy' }), { rings: 'sol-ruby', wrist: 'tide-navy' });
  assert.deepEqual(mirrorPatch({ rings: 'gem', watches: 'watch' }), {}, 'only the mirror\'s own');
  const m = {}, storage = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }, went = [];
  assert.equal(wearInWorld({ glasses: null, earrings: null, necklaces: null }, { storage, go: (u) => went.push(u) }), false);
  assert.deepEqual(went, []); assert.equal(m[HANDOFF], undefined);
  assert.ok(wearInWorld({ glasses: 'aurel-sun', earrings: 'mira-emerald', necklaces: null }, { storage, go: (u) => went.push(u), now: 1000 }));
  assert.deepEqual(went, ['/?go=world']);
  assert.deepEqual(takeHandoff(storage, 5000), { eyewear: 'aurel-sun', earrings: 'mira-emerald' });
  assert.equal(takeHandoff(storage, 6000), null, 'only once');
  wearInWorld({ glasses: 'aurel-gold' }, { storage, go: () => {}, now: 0 }); assert.equal(takeHandoff(storage, 11 * 60 * 1000), null, 'an old note is dropped');
  m[HANDOFF] = '{"look":{"eyewear":"aviator","hat":"crown"},"at":0}'; assert.equal(takeHandoff(storage, 1), null, 'nothing else comes through it');
  m[HANDOFF] = '{broken'; assert.equal(takeHandoff(storage, 1), null);
  assert.equal(normalizeLook({ ...DEFAULT_LOOK, layer: 'blazer', ...takeHandoff(storage) }).layer, 'blazer');
});

test('on the avatar the glasses keep their front and stretch their temples back to its ears, off the side of the head', () => {
  const sideAt = (y, z) => (z < 0.12 ? 0.074 : 0.05), warp = headWarp({ sideAt, noseZ: 0.142, ear: { y: 1.689, z: 0.012 } });
  const [lx, ly] = warp([3.15115, 2.6246, 5.2]); assert.ok(Math.abs(lx - 0.0325) < 1e-6 && Math.abs(ly - 1.6845) < 1e-6, 'its eyes are the avatar\'s');
  assert.ok(Math.abs(warp([0, 2.4733, 5.7886])[2] - 0.142) < 1e-6, 'its bridge on the nose');
  const back = warp([8.02, 3.1, -3.6]); assert.ok(Math.abs(back[2] - 0.012) < 0.002 && back[0] >= 0.0755, `over the ear: ${back}`);
  assert.ok(Math.abs(back[1] - 1.689) < 0.004, 'at the ear\'s height');
  assert.ok(SCALE > 0.0095 && SCALE < 0.011);
});

for (const [who, make] of [['man', man], ['woman', woman]]) test(`the ${who} wears Aurel, Mira and Lyra where they belong`, async () => {
  const r = await make(); r.root.updateMatrixWorld(true);
  const headBox = boxOf(r.parts.head), mid = headBox.getCenter(new THREE.Vector3());
  for (const { id } of CATALOG.glasses) {
    r.wear({ eyewear: id }); r.root.updateMatrixWorld(true);
    const [g] = named(r, 'glasses'); assert.ok(g, `${id} worn`);
    for (const m of meshes(g)) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), id);
    const b = boxOf(g), c = b.getCenter(new THREE.Vector3());
    assert.ok(Math.abs(c.x - mid.x) < 0.006, `${id} straight on the face`);
    assert.ok(b.max.z > headBox.max.z - 0.03 && b.max.z < headBox.max.z + 0.03, `${id} front at the face: ${b.max.z.toFixed(3)} (head ${headBox.max.z.toFixed(3)})`);
    assert.ok(b.min.z < mid.z + 0.03, `${id} temples back to the ears: ${b.min.z.toFixed(3)}`);
    assert.ok(b.max.x - b.min.x > 0.14 && b.max.x - b.min.x < 0.19, `${id} as wide as the head: ${(b.max.x - b.min.x).toFixed(3)}`);
  }
  r.wear({ earrings: 'mira-emerald' }); r.root.updateMatrixWorld(true);
  const ear = named(r, 'wardrobe').map(boxOf).filter((b) => b.max.y > 1.55);
  assert.ok(ear.length, 'earrings worn');
  const pieces = named(r, 'wardrobe').flatMap((w) => meshes(w)).map((m) => boxOf(m).getCenter(new THREE.Vector3()));
  for (const s of [1, -1]) { const here = pieces.filter((p) => Math.sign(p.x - mid.x) === s && Math.abs(p.x - mid.x) > 0.05 && p.y > headBox.min.y && p.y < mid.y + 0.02); assert.ok(here.length >= 3, `stud and drop on side ${s}: ${pieces.map((p) => p.toArray().map((v) => v.toFixed(3)).join(' ')).join(' | ')}; head ${headBox.min.y.toFixed(3)} to ${headBox.max.y.toFixed(3)}, middle ${mid.toArray().map((v) => v.toFixed(3))}`); }
  r.wear({ necklace: 'lyra-ruby' }); r.root.updateMatrixWorld(true);
  const parts = named(r, 'wardrobe').flatMap((w) => meshes(w)), chain = parts.find((m) => m.isInstancedMesh);
  assert.ok(chain && chain.count > 200, 'a fine chain of many links');
  assert.ok(chain.instanceMatrix.array.every(Number.isFinite));
  const pendant = named(r, 'pendant')[0], p = boxOf(pendant), c = boxOf(chain), M = new THREE.Matrix4(), at = new THREE.Vector3();
  let lowest = null; for (let i = 0; i < chain.count; i++) { chain.getMatrixAt(i, M); at.setFromMatrixPosition(M).applyMatrix4(chain.matrixWorld); if (!lowest || at.y < lowest.y) lowest = { i, y: at.y, x: at.x, z: at.z, local: new THREE.Vector3().setFromMatrixPosition(M).toArray() }; }
  const top = new THREE.Vector3(); pendant.getWorldPosition(top);
  assert.ok(Math.abs(p.getCenter(new THREE.Vector3()).x - mid.x) < 0.01 && Math.abs(top.y - lowest.y) < 0.004 && p.max.z > c.max.z - 0.03, `the pendant hangs at the front, at the bottom of the chain: pendant ${JSON.stringify(p)} from ${top.toArray()}, chain ${JSON.stringify(c)}, lowest link ${JSON.stringify(lowest)} of ${chain.count}, pendant at ${pendant.position.toArray()}`);
  assert.ok(c.min.y > headBox.max.y - 0.55 && c.max.y < headBox.max.y - 0.2, `round the neck and on the chest: ${c.min.y.toFixed(3)} to ${c.max.y.toFixed(3)}, the top of the head at ${headBox.max.y.toFixed(3)}`);
  r.wear({}); assert.equal(named(r, 'glasses').length, 0); assert.equal(named(r, 'pendant').length, 0);
});

for (const [who, make] of [['man', man], ['woman', woman]]) test(`the ${who} wears Sol on the left ring finger and Tide on the left wrist`, async () => {
  const r = await make(); r.root.updateMatrixWorld(true);
  const bone = (n) => { let b = null; r.root.traverse((o) => { if (o.name === n && !b) b = o; }); return b.getWorldPosition(new THREE.Vector3()); };
  for (const { id } of CATALOG.rings) {
    r.wear({ rings: id }); r.root.updateMatrixWorld(true);
    const [ring] = named(r, 'mirror-ring'); assert.ok(ring, `${id} worn`);
    for (const m of meshes(ring)) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    const b = boxOf(ring), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    const base = bone('Bip01_L_Finger3'), next = bone('Bip01_L_Finger31');
    assert.ok(c.distanceTo(base.clone().lerp(next, 0.5)) < 0.03, `${id} on the ring finger: ${c.toArray().map((v) => v.toFixed(3))}`);
    assert.ok(Math.max(size.x, size.y, size.z) < 0.04 && Math.max(size.x, size.y, size.z) > 0.012, `${id} a ring's size: ${size.toArray().map((v) => v.toFixed(3))}`);
  }
  for (const { id } of CATALOG.watches) {
    r.wear({ wrist: id }); r.root.updateMatrixWorld(true);
    const [watch] = named(r, 'mirror-watch'); assert.ok(watch, `${id} worn`);
    for (const m of meshes(watch)) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    const b = boxOf(watch), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    assert.ok(c.distanceTo(bone('Bip01_L_Hand')) < 0.09 && c.x * bone('Bip01_L_Hand').x > 0, `${id} on the left wrist: ${c.toArray().map((v) => v.toFixed(3))}`);
    assert.ok(Math.max(size.x, size.y, size.z) < 0.11 && Math.max(size.x, size.y, size.z) > 0.04, `${id} a watch's size: ${size.toArray().map((v) => v.toFixed(3))}`);
  }
  r.wear({}); assert.equal(named(r, 'mirror-ring').length + named(r, 'mirror-watch').length, 0);
});
