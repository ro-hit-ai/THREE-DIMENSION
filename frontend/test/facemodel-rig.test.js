// The 3D face model on the realistic body: with the photo's 3D points the head takes the model's shape; without them, or with points it
// cannot trust, the head keeps the outline fit and says why. Computer-made faces only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { SHIPPED_READING, parseFaceModel, shapeDeltas, syntheticMesh } from '../src/avatar/faceModel.js';
import { FIT_MORPH, trimToOutline } from '../src/avatar/headFit.js';

const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
const load = async () => (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
const DIR = new URL('../public/models/face-model/', import.meta.url), bytes = fs.readFileSync(new URL('face-model.bin', DIR));
const faceModel = parseFaceModel(JSON.parse(fs.readFileSync(new URL('face-model.json', DIR), 'utf8')), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const LM = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42], nose: [0.5, 0.62], mouth_right: [0.37, 0.79], mouth_left: [0.63, 0.79] };
const OVAL = { rows: [-0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4], half: [1.01, 1.03, 1.04, 1.03, 1.01, 0.98, 0.93, 0.85, 0.72], chin: 1.81, top: 0.75 };
const round = Float64Array.from({ length: faceModel.K }, (_, k) => [1.5, -1, 0.8, 1.2][k] ?? 0); // a made-up face, wider than the shipped one
const shown = (mesh) => { // where each vertex is drawn: rest position plus the fit morph
  const p = mesh.geometry.attributes.position.array, m = mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary[FIT_MORPH]].array, w = mesh.morphTargetInfluences[mesh.morphTargetDictionary[FIT_MORPH]];
  return Float32Array.from(p, (v, i) => v + w * m[i]);
};

for (const [outline, fit] of [['no measured outline: exactly that', null], ['a measured outline: with its edge held to it', OVAL]]) test(`with 3D points the head is drawn in the face model's shape (${outline}), and the panel is told`, async () => {
  const r = buildMaleRig({ model: await load(), faceModel }), head = r.parts.head, shipped = head.geometry.attributes.position.array.slice();
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM, fit, faceMesh: syntheticMesh(faceModel, round), baseline: { face_ratio: 0.9 } });
  const state = r.faceShape();
  assert.equal(state.used, true, JSON.stringify(state));
  const want = shapeDeltas(faceModel, state.fit.id.map((v) => Math.max(-3.5, Math.min(3.5, v))), 'head', shipped, { from: SHIPPED_READING }), now = shown(head), trim = trimToOutline(shipped, want, head.geometry.index.array, fit);
  assert.equal(trim !== null, fit !== null);
  trim?.forEach((v, i) => { want[i] += v; });
  let off = 0, moved = 0;
  for (let i = 0; i < now.length; i++) {
    moved = Math.max(moved, Math.abs(want[i]));
    if (shipped[i - (i % 3) + 2] > 0.06) off = Math.max(off, Math.abs(now[i] - shipped[i] - want[i])); // the face (the ears get their own fit on top)
  }
  assert.ok(moved > 0.003, `the head changes (${moved})`);
  assert.ok(off < 1e-5, `the face is drawn ${off} m from where it should be`);
  assert.equal(head.morphTargetInfluences[head.morphTargetDictionary.shape_full], 0, 'no extra fullness on top of the model');
  r.setPhotoFace(null);
  assert.equal(r.faceShape(), null);
  assert.deepEqual(shown(head), shipped);
});

test('without 3D points, or with a turned head, the outline fit is used and the reason is given', async () => {
  const r = buildMaleRig({ model: await load(), faceModel });
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM, fit: OVAL });
  assert.equal(r.faceShape().used, false); assert.match(r.faceShape().reason, /no 3D points/);
  const outline = shown(r.parts.head);
  const turned = syntheticMesh(faceModel, round).map(([x, y, z]) => [Math.cos(0.6) * x - Math.sin(0.6) * z, y, Math.sin(0.6) * x + Math.cos(0.6) * z]);
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM, fit: OVAL, faceMesh: turned });
  assert.match(r.faceShape().reason, /turned/);
  assert.deepEqual(shown(r.parts.head), outline, 'the same head as with the outline alone');
  const none = buildMaleRig({ model: await load() }); // the model file could not be loaded
  none.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM, faceMesh: syntheticMesh(faceModel, round) });
  assert.match(none.faceShape().reason, /could not be loaded/);
});

test('the hair goes with the head the face model makes: it lies on the reshaped skin, and back on the shipped one without a photo', async () => {
  const r = buildMaleRig({ model: await load(), faceModel, textures: null });
  r.setPhotoHair({ line: [1.1, 1.1, 1.0, 0.85], volume: 1.1, side: 1.2, low: -0.4, soft: 0.1, light: 12 });
  r.applySpec({ hair_style: 'photo' });
  let strands = null; r.root.traverse((o) => { if (o.parent?.name === 'hair-photo' && o.geometry.attributes.along) strands = o.geometry.attributes.position; });
  const before = strands.array.slice(), head = r.parts.head, shipped = head.geometry.attributes.position.array.slice();
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM, fit: OVAL, faceMesh: syntheticMesh(faceModel, round) });
  const now = shown(head), side = (p, q) => { let most = 0; for (let i = 0; i < p.length; i += 3) if (q[i + 1] > 1.74 && q[i + 1] < 1.77 && Math.abs(q[i + 2]) < 0.02) most = Math.max(most, Math.abs(p[i])); return most; };
  const skin = side(now, shipped) - side(shipped, shipped), hair = side(strands.array, before) - side(before, before);
  assert.ok(Math.abs(skin) > 0.001 && Math.abs(hair - skin) < 0.002, `the skin moved ${skin} m, the hair ${hair} m`);
  r.setPhotoFace(null);
  assert.deepEqual(strands.array, before);
});
