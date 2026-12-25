// The realistic female body, read from the shipped GLB (public/models/female01). No pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar } from '../src/avatar/index.js';
import { FACE_HEIGHT, buildFemaleRig, hairGain } from '../src/avatar/femaleRig.js';
import { GESTURES, GESTURE_NAMES } from '../src/avatar/gestures.js';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { DEFAULT_SPEC, FEMALE_HAIR } from '../src/avatar/spec.js';
import { EDITABLE } from '../src/specEditor.js';

const DIR = new URL('../public/models/female01/', import.meta.url);
const file = fs.readFileSync(new URL('female01.glb', DIR));
const load = async () => (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
const rig = async () => buildFemaleRig({ model: await load() });
const at = (r, joint) => { r.root.updateMatrixWorld(true); return r.bones[joint].getWorldPosition(new THREE.Vector3()); };
const run = (a, seconds) => { for (let i = 0; i < seconds * 40; i++) a.update(0.025); };

test('the female body is light, has its licence and pictures beside it, and has every joint', async () => {
  const r = await rig();
  const tris = Object.values(r.parts).reduce((s, m) => s + m.geometry.index.count / 3, 0);
  assert.ok(tris < 9000, `${tris} triangles`);
  const files = fs.readdirSync(DIR);
  assert.ok(files.reduce((s, f) => s + fs.statSync(new URL(f, DIR)).size, 0) < 5e6);
  for (const f of ['head.jpg', 'body.jpg', 'hair.webp', 'skin-mask.png']) assert.ok(files.includes(f), f);
  assert.match(fs.readFileSync(new URL('LICENSE.md', DIR), 'utf8'), /MIT License[\s\S]*Microsoft/);
  for (const n of JOINT_NAMES) assert.ok(r.bones[n] && r.joints[n], n);
  assert.equal(createAvatar(r).kind, 'female');
});

test('all gestures play and end where they began; feet stay on the ground', async () => {
  const r = await rig(), a = createAvatar(r);
  a.setReducedMotion(true);
  const hand = at(r, 'wrist_r'), foot = at(r, 'ankle_l');
  for (const g of GESTURE_NAMES) {
    const done = a.play(g);
    run(a, Math.max(4.5, GESTURES[g].duration + 1.2));
    await done;
    assert.ok(at(r, 'wrist_r').distanceTo(hand) < 0.03, g);
    assert.ok(at(r, 'ankle_l').distanceTo(foot) < 0.02, g);
  }
});

test('wave lifts the hand beside the head; think brings it under the chin, in front of the chest', async () => {
  const r = await rig(), a = createAvatar(r);
  a.play('wave'); run(a, 1.5);
  assert.ok(at(r, 'wrist_r').y > 1.42 && at(r, 'wrist_r').x < -0.25, JSON.stringify(at(r, 'wrist_r')));
  run(a, 3);
  a.play('think'); run(a, 1.6);
  const w = at(r, 'wrist_r'), e = at(r, 'elbow_r');
  assert.ok(w.y > 1.3 && w.y < 1.48 && Math.abs(w.x) < 0.14 && w.z > 0.1, JSON.stringify(w));
  assert.ok(e.z > 0.08, 'the elbow is in front of the body');
});

test('blink, mouth and gaze reach the face', async () => {
  const r = await rig(), { head } = r.parts, w = (n) => head.morphTargetInfluences[head.morphTargetDictionary[n]];
  r.setExpression({ blink: 1, open: 1, widthFactor: 1 });
  assert.equal(w('eyeBlinkLeft'), 1); assert.equal(w('eyeBlinkRight'), 1);
  assert.ok(w('jawOpen') > 0.4);
  r.setExpression({ blink: 0, open: 0, widthFactor: 1 });
  assert.ok(head.morphTargetInfluences.every((v) => v === 0));
  const eye = r.root.getObjectByName('Bip01_LEye'), before = eye.quaternion.clone();
  r.setExpression({ gaze: [0.3, 0] });
  assert.ok(eye.quaternion.angleTo(before) > 0.1);
});

test('skin, hair and height can be changed; her standard hair is the shipped picture untouched', async () => {
  assert.deepEqual(EDITABLE.female, ['skin_tone', 'colour_cast', 'hair_color', 'hair_style', 'height']);
  const r = await rig(), a = createAvatar(r);
  a.applySpec({ ...DEFAULT_SPEC, hair_color: FEMALE_HAIR, height: 1.1 });
  assert.equal(r.root.scale.y, 1.1);
  assert.ok(Math.abs(a.viewScale - 1.1 * FACE_HEIGHT) < 1e-9);
  assert.ok(r.colours.headHair.value.distanceTo(new THREE.Vector3(1, 1, 1)) < 1e-6);
  const dark = hairGain('#2b1f1a', FEMALE_HAIR);
  assert.ok(dark.x < 0.2 && dark.y < 0.2 && dark.z < 0.2);
  for (const f of [() => a.setPhotoFace({}), () => a.setPhotoFace(null), () => a.setPhotoHair({}) /* not for her yet */, () => a.wear({}), () => a.setPhotoMatch(1), () => a.setPhotoCast(null)]) f(); // harmless
  assert.ok(a.canWear && a.faceShape() === null); // Dress up: womanfit.test.js
});
