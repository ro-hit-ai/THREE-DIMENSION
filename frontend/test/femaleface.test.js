// A photo's face on the female head (src/avatar/femaleFace.js). Computer-made faces only; no graphics chip needed for the shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { FRAME, HER_POINTS, HER_READING, allToMale, faceModelForHer, herHalfWidth, isLash, parseFaceMap, toMale } from '../src/avatar/femaleFace.js';
import { parseFaceModel, shapeDeltas, syntheticMesh } from '../src/avatar/faceModel.js';
import { FIT_MORPH, MODEL_OVAL } from '../src/avatar/headFit.js';

const read = (p) => { const b = fs.readFileSync(new URL(`../public/models/${p}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const load = async () => (await new GLTFLoader().parseAsync(read('female01/female01.glb'), '')).scene;
const faceModel = parseFaceModel(JSON.parse(Buffer.from(read('face-model/face-model.json')).toString('utf8')), read('face-model/face-model.bin'));
const faceMap = parseFaceMap(read('female01/face-map.bin'));
const LM = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42], nose: [0.5, 0.62], mouth_right: [0.38, 0.79], mouth_left: [0.62, 0.79] };
const OVAL = { rows: [-0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4], half: [1.12, 1.14, 1.14, 1.12, 1.09, 1.05, 0.99, 0.9, 0.74], chin: 1.75, top: 0.8 };
const person = Float64Array.from(HER_READING, (v, k) => v + ([1.5, -1, 0.8, 1.2][k] ?? 0)); // a made-up face
const shown = (mesh) => { // where each vertex is drawn: rest position plus the fit morph
  const k = mesh.morphTargetDictionary[FIT_MORPH], w = mesh.morphTargetInfluences[k], m = mesh.geometry.morphAttributes.position[k].array;
  return Float32Array.from(mesh.geometry.attributes.position.array, (v, i) => v + w * m[i]);
};
const most = (a, b, pick = () => true) => a.reduce((s, v, i) => (pick((i / 3) | 0) ? Math.max(s, Math.abs(v - b[i])) : s), 0);
const build = async () => { const r = buildFemaleRig({ model: await load(), faceModel, faceMap }); return { r, head: r.parts.head, hair: r.parts.hair, was: shown(r.parts.head), hairWas: shown(r.parts.hair) }; };
const texture = () => new THREE.Texture();

test('her head brought into the man\'s measures has eyes and mouth where his are', async () => {
  const { r, was } = await build(), eye = r.root.getObjectByName('Bip01_LEye');
  r.root.updateMatrixWorld(true);
  // measured on the head as it was modelled: her neck is made shorter (build.js), and the whole head comes down with it
  const mesh = r.parts.head, i = mesh.skeleton.bones.findIndex((b) => b.name === 'Bip01_Head'), bone = mesh.skeleton.bones[i];
  const place = eye.getWorldPosition(new THREE.Vector3()).applyMatrix4(bone.matrixWorld.clone().invert()).applyMatrix4(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  const down = place.y - mesh.worldToLocal(eye.getWorldPosition(new THREE.Vector3())).y; assert.ok(down > 0.008 && down < 0.025, `the neck is ${down} m shorter`);
  const [x, y] = toMale(...place.toArray());
  assert.ok(Math.abs(x - 0.0325) < 0.002 && Math.abs(y - 1.6845) < 0.003, `${x} ${y}`);
  const p = allToMale(was), uv = r.parts.head.geometry.attributes.uv; // the corner of the mouth has the same place in both head pictures
  let corner = 0;
  for (let i = 0; i < uv.count; i++) if (Math.hypot(uv.getX(i) - 0.546, uv.getY(i) - 0.593) < Math.hypot(uv.getX(corner) - 0.546, uv.getY(corner) - 0.593)) corner = i;
  assert.ok(Math.hypot(p[3 * corner] - HER_POINTS.mouth_left[0], p[3 * corner + 1] - HER_POINTS.mouth_left[1]) < 0.002);
  assert.ok(herHalfWidth(1.3) < herHalfWidth(0.5) && herHalfWidth(9) === 0.3 && herHalfWidth(-9) === 0.9);
});

test('the face map fits both heads', () => {
  assert.equal(faceMap.count * 3, faceMap.weights.length);
  for (let i = 0; i < faceMap.count; i++) {
    const w = faceMap.weights.subarray(3 * i, 3 * i + 3);
    assert.ok(Math.abs(w[0] + w[1] + w[2] - 1) < 1e-5 && Math.min(...w) >= 0);
    assert.ok(faceMap.corners.subarray(3 * i, 3 * i + 3).every((c) => c < faceModel.head) && faceMap.mirror[i] < faceMap.count);
  }
  assert.throws(() => parseFaceMap(new ArrayBuffer(100)));
  assert.equal(faceModelForHer(faceModel, null), null);
});

test('what the model reads from her own picture changes nothing; another face does, the eyes and the back of the neck stay', async () => {
  const { was } = await build(), her = faceModelForHer(faceModel, faceMap), male = allToMale(was);
  assert.ok(shapeDeltas(her, HER_READING, 'head', male, { from: HER_READING }).every((v) => Math.abs(v) < 1e-6));
  const moved = shapeDeltas(her, person, 'head', male, { from: HER_READING });
  let face = 0;
  for (let i = 0; i < male.length; i += 3) {
    const d = Math.hypot(moved[i], moved[i + 1], moved[i + 2]);
    if (male[i + 2] > 0.06) face = Math.max(face, d);
    if (male[i + 1] < 1.48) assert.ok(d < 1e-4, 'the neck stays joined to the body');
    if (Math.min(...faceModel.headEyes.map((e) => Math.hypot(male[i] - e[0], male[i + 1] - e[1], male[i + 2] - e[2]))) < 0.018) assert.ok(d < 1e-4, 'the lids stay round the eyeballs');
  }
  assert.ok(face > 0.003 && face < 0.03, `${face}`);
});

test('a photo with 3D points shapes her head with the face model; the lashes stay, and without the photo she is exactly as before', async () => {
  const { r, head, hair, was, hairWas } = await build(), uv = hair.geometry.attributes.uv;
  r.setPhotoFace({ texture: texture(), landmarks: LM, faceMesh: syntheticMesh(faceModel, person) });
  assert.equal(r.faceShape().used, true, JSON.stringify(r.faceShape()));
  assert.ok(r.hasPhoto);
  const by = most(shown(head), was);
  assert.ok(by > 0.003 && by < 0.03, `${by}`);
  assert.equal(most(shown(hair), hairWas, (i) => isLash(uv, i)), 0);
  assert.ok(most(shown(hair), hairWas) < 0.02);
  r.setPhotoFace(null);
  assert.equal(r.faceShape(), null);
  assert.ok(!r.hasPhoto);
  assert.deepEqual(shown(head), was);
  assert.deepEqual(shown(hair), hairWas);
});

test('without 3D points the measured outline is used, against her own outline, and the reason is told', async () => {
  const { r, head, was } = await build(), wide = (p) => { let m = 0; for (let i = 0; i < p.length; i += 3) { const [x, y, z] = toMale(p[i], p[i + 1], p[i + 2]); if (y > 1.63 && y < 1.66 && z > 0.05) m = Math.max(m, Math.abs(x)); } return m; };
  r.setPhotoFace({ texture: texture(), landmarks: LM, fit: OVAL });
  assert.match(r.faceShape().reason, /no 3D points/);
  const grown = wide(shown(head)) / wide(was);
  assert.ok(grown > 1.04 && grown < 1.2, `${grown}`);
  assert.ok(MODEL_OVAL.half[6] > 0.93, 'the man keeps his own outline');
  const none = buildFemaleRig({ model: await load() }); // the files could not be loaded
  none.setPhotoFace({ texture: texture(), landmarks: LM, faceMesh: syntheticMesh(faceModel, person) });
  assert.match(none.faceShape().reason, /could not be loaded/);
});

test('unusable landmarks leave her own face, and gestures and speech go on', async () => {
  const { r, head, was } = await build(), a = createAvatar(r);
  a.setPhotoFace({ texture: texture(), landmarks: { ...LM, nose: [NaN, NaN] } });
  assert.ok(!r.hasPhoto);
  assert.deepEqual(shown(head), was);
  a.setPhotoFace({ texture: texture(), landmarks: LM });
  a.setMouth({ open: 1 }); a.setSpeaking(true); a.play('wave');
  for (let i = 0; i < 20; i++) a.update(0.05);
  a.setPhotoMatch(0.5); a.setPhotoCast([1, 1, 1]); a.applySpec({ height: 1.05 });
  assert.equal(r.root.scale.y, 1.05);
  assert.ok(FRAME.scale > 1);
});
