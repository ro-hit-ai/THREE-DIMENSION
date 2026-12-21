// Face fullness: the shipped head is a lean face, so a photo of a round face looked "skinny" on it even with the width matched.
// How round the face is in the photo (measurements.face_ratio_raw) now adds soft tissue at the cheeks, jaw and under the chin.
// Synthetic faces only: a round one, a typical one and a long one, as the ratios the backend measures; no photo is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { FULL_REACH, fullOffset } from '../src/avatar/headShape.js';
import { fullnessOf } from '../src/avatar/spec.js';

const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
const rig = async () => buildMaleRig({ model: (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene });
const LM = { right_eye: [0.327, 0.42], left_eye: [0.673, 0.42], nose: [0.5, 0.58], mouth_right: [0.4, 0.76], mouth_left: [0.6, 0.76], mouth: [0.5, 0.76] };
const ROUND = 0.88, TYPICAL = 0.82, LONG = 0.74; // width / height of the face from the landmarks

/** The head as it stands now: rest positions plus every morph at its weight. */
function morphed(m) {
  const pos = m.geometry.attributes.position, deltas = m.geometry.morphAttributes.position, out = [];
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    for (const k of Object.values(m.morphTargetDictionary)) { const w = m.morphTargetInfluences[k] || 0; if (w) { x += w * deltas[k].getX(i); y += w * deltas[k].getY(i); z += w * deltas[k].getZ(i); } }
    out.push([x, y, z, pos.getX(i), pos.getY(i), pos.getZ(i)]);
  }
  return out;
}
/** Half the face's width as seen from the front between two heights (rest heights), its front surface only. */
const halfWidth = (pts, y0, y1) => Math.max(...pts.filter((p) => p[4] > y0 && p[4] < y1 && p[5] > 0.035).map((p) => Math.abs(p[0])));
const lowest = (pts) => Math.min(...pts.filter((p) => Math.abs(p[3]) < 0.01 && p[5] > 0.03 && p[4] > 1.5).map((p) => p[1]));

async function faceFor(ratio) {
  const r = await rig();
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM, baseline: { face_ratio: ratio } });
  return morphed(r.parts.head);
}

test('a round face in the photo gets fuller cheeks and jaw than a typical one, and a long face none', async () => {
  assert.equal(fullnessOf(null), 0); assert.equal(fullnessOf(undefined), 0);
  assert.ok(fullnessOf(ROUND) > fullnessOf(TYPICAL) && fullnessOf(TYPICAL) > fullnessOf(LONG));
  assert.equal(fullnessOf(LONG), 0); assert.ok(fullnessOf(9) <= 1.2);
  const [round, typical, long] = [await faceFor(ROUND), await faceFor(TYPICAL), await faceFor(LONG)];
  const cheek = (p) => halfWidth(p, 1.61, 1.645), jaw = (p) => halfWidth(p, 1.57, 1.6);
  assert.ok(cheek(round) - cheek(long) > 0.003, `cheeks ${cheek(round)} vs ${cheek(long)}`);
  assert.ok(jaw(round) - jaw(long) > 0.002, `jaw ${jaw(round)} vs ${jaw(long)}`);
  assert.ok(cheek(round) > cheek(typical) && cheek(typical) > cheek(long));
  assert.ok(lowest(round) < lowest(long), 'the hollow under the chin fills');
});

test('fullness leaves the eyes, nose, lips, back of the head and the head without a photo alone', async () => {
  for (const [x, y, z] of [[0.032, 1.69, 0.08], [0, 1.66, 0.11], [0, 1.615, 0.1], [0.02, 1.612, 0.09], [0, 1.72, -0.09], [0.07, 1.7, -0.02]]) {
    const d = fullOffset(x, y, z);
    assert.ok(Math.hypot(d.dx, d.dy, d.dz) < 0.0012, `(${x}, ${y}, ${z}) moved ${JSON.stringify(d)}`);
  }
  const most = Math.max(...[...Array(41)].flatMap((_, i) => [...Array(21)].map((_, j) => { const d = fullOffset(0.03 + j * 0.002, 1.54 + i * 0.004, 0.06); return Math.hypot(d.dx, d.dy, d.dz); })));
  assert.ok(most <= FULL_REACH * 1.05 && most > FULL_REACH * 0.5, `largest move ${most}`);
  const r = await rig();
  assert.equal(r.parts.head.morphTargetInfluences[r.parts.head.morphTargetDictionary.shape_full], 0);
});
