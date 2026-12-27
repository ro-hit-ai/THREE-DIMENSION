// The ready faces told apart (faces.js, TOLD_APART): with equal skin and hair, by shape alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FACES, FEATURES, TOLD_APART, featureDeltas } from '../src/avatar/faces.js';
import { parseFaceMap } from '../src/avatar/femaleFace.js';
import { parseFaceModel } from '../src/avatar/faceModel.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { FIT_MORPH } from '../src/avatar/headFit.js';
import { DEFAULT_SPEC } from '../src/avatar/spec.js';

test('any two ready faces differ by millimetres in more than one place', { skip: !TOLD_APART }, () => {
  const at = [[0.05, 1.583, 0.04], [0, 1.563, 0.1], [0.02, 1.6173, 0.1], [0, 1.648, 0.125], [0.053, 1.656, 0.06], [0.05, 1.606, 0.05], [0.034, 1.7065, 0.09]], p = Float32Array.from(at.flat()), eyes = [[-0.0325, 1.6845, 0.08], [0.0325, 1.6845, 0.08]];
  for (const kind of ['male', 'female']) {
    const shapes = FACES[kind].map((f) => [f.id, featureDeltas(p, f.features, eyes, () => false)]);
    for (const [i, [a, x]] of shapes.entries()) for (const [b, y] of shapes.slice(i + 1)) { const far = at.filter((_, k) => Math.hypot(x[3 * k] - y[3 * k], x[3 * k + 1] - y[3 * k + 1], x[3 * k + 2] - y[3 * k + 2]) > 0.002).length; assert.ok(far >= 2, `${a} and ${b}: ${far}`); }
    for (const f of FACES[kind]) for (const k of Object.keys(f.features)) assert.ok(FEATURES[k], `${f.id}: ${k}`);
  }
});

test('a face from a photo does not take the shape of a ready face, whichever is chosen', async () => {
  const read = (f) => { const b = fs.readFileSync(new URL(`../public/models/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, load = async (n) => (await new GLTFLoader().parseAsync(read(`${n}/${n}.glb`), '')).scene;
  const faceModel = parseFaceModel(JSON.parse(Buffer.from(read('face-model/face-model.json')).toString('utf8')), read('face-model/face-model.bin'));
  const landmarks = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42], nose: [0.49, 0.632], mouth_right: [0.345, 0.765], mouth_left: [0.652, 0.768] };
  for (const [kind, r] of [['male', buildMaleRig({ model: await load('male08'), faceModel })], ['female', buildFemaleRig({ model: await load('female01'), faceModel, faceMap: parseFaceMap(read('female01/face-map.bin')) })]]) {
    const drawn = () => { const m = r.parts.head, k = m.morphTargetDictionary[FIT_MORPH]; return [Array.from(m.geometry.attributes.position.array), Array.from(m.geometry.morphAttributes.position[k].array), m.morphTargetInfluences[k]]; };
    r.setPhotoFace({ texture: new THREE.Texture(), landmarks }); r.applySpec(DEFAULT_SPEC); const own = drawn();
    for (const f of FACES[kind]) { r.applySpec({ ...DEFAULT_SPEC, ready_face: f.id }); assert.deepEqual(drawn(), own, f.id); }
  }
});
