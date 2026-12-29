// The holograms of the story (docs/STORY.md): how heavy they are, that they stand and walk on the ground, and the phone in the hand.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { normalizeSpec } from '../src/avatar/spec.js';
import { createHoloAnimal } from '../src/story/holo/animals.js';
import { createHoloPhone } from '../src/story/holo/phone.js';

const run = (a, seconds, each) => { for (let i = 0; i < seconds * 60; i++) { a.update(1 / 60); each?.(i); } };
const place = (a, bone) => { a.object3d.updateMatrixWorld(true); return a.bones[bone].getWorldPosition(new THREE.Vector3()); };

for (const [kind, most, size] of [['lion', 12000, [2, 3]], ['elephant', 8000, [4, 6]], ['whale', 8000, [9, 12]]]) test(`${kind}: light enough, as big as in nature, two draw calls`, () => {
  const a = createHoloAnimal(kind), meshes = []; a.object3d.traverse((o) => { if (o.isMesh) meshes.push(o); }); assert.ok(a.triangles <= most, `${a.triangles}`); assert.equal(meshes.length, 2);
  const g = meshes[0].geometry; g.computeBoundingBox(); const { min, max } = g.boundingBox; assert.ok(max.z - min.z > size[0] && max.z - min.z < size[1]); if (kind !== 'whale') assert.ok(Math.abs(min.y) < 0.03, `feet at 0: ${min.y}`);
  for (const k of ['position', 'normal', 'skinWeight']) assert.ok(g.attributes[k].array.every(Number.isFinite)); a.dispose();
});

test('it walks on the spot with its paws on the ground, and stands still again', () => {
  for (const kind of ['lion', 'elephant']) {
    const a = createHoloAnimal(kind), rest = place(a, 'fl_paw'); let low = 9, high = -9, far = 0; a.walk(true);
    run(a, 5, () => { const p = place(a, 'fl_paw'); low = Math.min(low, p.y - rest.y); high = Math.max(high, p.y - rest.y); far = Math.max(far, Math.abs(p.z - rest.z)); });
    assert.ok(low > -0.03 && high > 0.03 && far > 0.2, `${kind} ${low} ${high} ${far}`); assert.equal(a.object3d.position.length(), 0); a.walk(false); run(a, 3); assert.ok(place(a, 'fl_paw').distanceTo(rest) < 0.02);
  }
});

test('Noor lies down, looks at a place, goes out, and can become real', () => {
  const a = createHoloAnimal('lion'), high = place(a, 'chest').y; a.lie(true); run(a, 4); assert.ok(place(a, 'chest').y < high - 0.3);
  a.lie(false); a.look([3, 1.3, 2]); run(a, 4); assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(a.bones.head.getWorldQuaternion(new THREE.Quaternion())).x > 0.4);
  a.light(0); run(a, 0.1); assert.ok(a.object3d.visible); run(a, 2); assert.ok(!a.object3d.visible); a.solid(1); run(a, 3); assert.ok(a.object3d.visible);
});

test('the phone lies in the hand of every body, before the chest, and the arm is given back', async () => {
  const load = async (kind) => { const b = fs.readFileSync(new URL(`../public/models/${kind}/${kind}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene; };
  for (const [sex, height] of [['male', 1], ['male', 1.15], ['female', 1], ['female', 0.85]]) {
    const a = createAvatar(sex === 'male' ? buildMaleRig({ model: await load('male08') }, { spec: normalizeSpec({ sex, height }) }) : buildFemaleRig({ model: await load('female01') }, { spec: normalizeSpec({ sex, height }) }));
    const p = createHoloPhone(a), both = { update(dt) { a.update(dt); p.update(dt); } }, at = (o) => { a.object3d.updateMatrixWorld(true); return o.getWorldPosition(new THREE.Vector3()); }, hand = a.object3d.getObjectByName('Bip01_R_Finger2'), hung = at(hand).y;
    p.ring(); run(both, 1); assert.ok(p.object3d.visible); p.open(); run(both, 3); const big = a.object3d.scale.y, phone = at(p.object3d);
    assert.ok(phone.distanceTo(at(hand)) < 0.09 * big, `${sex} ${height}: ${phone.distanceTo(at(hand))}`); assert.ok(phone.y > 1.05 * big && phone.y < 1.45 * big && phone.z > 0.2 * big, `${phone.toArray()}`);
    assert.ok(Math.abs(p.object3d.getWorldScale(new THREE.Vector3()).y - 1) < 0.25);
    p.close(); run(both, 3); assert.ok(!p.object3d.visible); assert.ok(at(hand).y < hung + 0.12 * big); p.ring(); run(both, 1); assert.ok(p.object3d.visible); p.dispose(); run(both, 0.5); assert.equal(p.object3d.parent, null);
  }
});
test('in a story of another year an animal that is hidden stays hidden in every frame, and the others are real', async () => {
  const { ofItsTime } = await import('../src/story/cast.js'), { default: old } = await import('../src/story/lamplighter.js').then((m) => ({ default: m.default ?? Object.values(m).find((x) => x?.hide) }));
  const all = new Map([['lion', 'lion'], ['whale', 'whale'], ['elephant0', 'elephant']].map(([id, kind]) => [id, createHoloAnimal(kind)])); assert.deepEqual(old.hide, ['whale']);
  ofItsTime(all, { real: old.real, hide: old.hide }); for (let i = 0; i < 90; i++) { for (const a of all.values()) a.update(1 / 30); assert.equal(all.get('whale').object3d.visible, false, `frame ${i}`); }
  assert.ok(all.get('lion').object3d.visible && all.get('elephant0').object3d.visible); const plain = createHoloAnimal('whale'); ofItsTime(new Map([['whale', plain]]), {}); plain.update(0.1); assert.ok(plain.object3d.visible, 'in the first story she swims');
});
