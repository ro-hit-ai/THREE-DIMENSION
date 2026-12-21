// The eyes (eyes.js and how the realistic body uses it). No pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EYE_VERGENCE, eyeAngles, eyeballRadius, lidFollow, lidShade } from '../src/avatar/eyes.js';
import { createGaze } from '../src/avatar/faceAnim.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';

const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
const load = async () => (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
function seeded(a = 9) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

test('each eye turns in by the same small angle; the gaze itself is kept', () => {
  assert.deepEqual(eyeAngles([0, 0], 1), [-EYE_VERGENCE, 0]);
  assert.deepEqual(eyeAngles([0, 0], -1), [EYE_VERGENCE, 0]);
  const [l, r] = [eyeAngles([0.05, 0.03], 1), eyeAngles([0.05, 0.03], -1)];
  assert.ok(Math.abs((l[0] + r[0]) / 2 - 0.05) < 1e-12 && l[1] === 0.03 && r[1] === 0.03);
});

test('on the shipped body both eyes point slightly inwards, towards someone in front of the face', async () => {
  const r = buildMaleRig({ model: await load() });
  r.setExpression({ gaze: [0, 0] });
  r.root.updateMatrixWorld(true);
  for (const [name, inward] of [['Bip01_LEye', -1], ['Bip01_REye', 1]]) {
    const b = r.root.getObjectByName(name), centre = b.getWorldPosition(new THREE.Vector3());
    // a point straight ahead of the eye in the rest pose, carried along by the eye's turn
    const rest = buildMaleRig({ model: await load() }).root;
    rest.updateMatrixWorld(true);
    const rb = rest.getObjectByName(name), ahead = rb.worldToLocal(rb.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 1)));
    const now = b.localToWorld(ahead.clone()).sub(centre).normalize();
    assert.ok(Math.sign(now.x) === inward && Math.abs(now.x) > 0.01 && Math.abs(now.x) < 0.03, `${name}: ${now.toArray()}`);
    assert.ok(Math.abs(now.y) < 1e-3, 'no up or down');
  }
});

test('the upper lids follow the eyes down a little, never up, and never close them', () => {
  assert.equal(lidFollow(0), 0);
  assert.equal(lidFollow(-0.07), 0);
  assert.ok(lidFollow(0.05) > 0.05 && lidFollow(0.05) < 0.1);
  assert.ok(lidFollow(1) <= 0.15);
});

test('looking down lowers the lid shapes on the shipped body; blinks still close fully', async () => {
  const r = buildMaleRig({ model: await load() }), { head } = r.parts;
  const w = () => head.morphTargetInfluences[head.morphTargetDictionary.eyeBlinkLeft];
  r.setExpression({ gaze: [0, 0.06] });
  assert.ok(w() > 0.05 && w() < 0.15, `${w()}`);
  r.setExpression({ gaze: [0, -0.06] });
  assert.equal(w(), 0);
  r.setExpression({ blink: 1, gaze: [0, 0.06] });
  assert.equal(w(), 1);
});

test('the lids shade the eyeball: most under the upper lid, a little in the corners, none in the open middle', () => {
  assert.equal(lidShade([0, -0.07, 1]), 1);
  assert.ok(lidShade([0, 0.15, 0.99]) < 0.7);
  assert.ok(lidShade([0.7, -0.07, 0.7]) < 0.85 && lidShade([0.7, -0.07, 0.7]) > lidShade([0, 0.15, 0.99]));
  assert.ok(lidShade([0, 0.2, 0.98]) >= 0.45);
  assert.equal(lidShade([2, 2, 0]), 1, 'not on an eyeball');
});

test('the eyeballs of the shipped head are found around their bones, at their real size', async () => {
  const model = await load();
  model.updateMatrixWorld(true);
  const head = model.getObjectByName('head'), pos = head.geometry.attributes.position.array, uv = head.geometry.attributes.uv.array;
  for (const n of ['Bip01_LEye', 'Bip01_REye']) {
    const c = head.worldToLocal(model.getObjectByName(n).getWorldPosition(new THREE.Vector3())).toArray();
    const radius = eyeballRadius(pos, uv, c);
    assert.ok(radius > 0.015 && radius < 0.02, `${n}: ${radius}`);
  }
  assert.equal(eyeballRadius(pos, uv, [0, 0, 0]), 0, 'nothing there');
});

test('a glance away is reported once, when it starts, and never with reduced motion', () => {
  const g = createGaze({ rng: seeded() });
  let jumps = 0, frames = 0;
  for (let i = 0; i < 60 * 60; i++) { g.update(1 / 60); if (g.jumped) { jumps++; frames++; } }
  assert.ok(jumps > 3 && jumps < 40, `${jumps} glances in a minute`);
  const q = createGaze({ rng: seeded() });
  for (let i = 0; i < 60 * 60; i++) { q.update(1 / 60, [0, 0], true); assert.equal(q.jumped, false); }
});
