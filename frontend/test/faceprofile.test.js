// Nose, lips and chin of the head: size from the front photo, depth from the optional side photo. On the shipped head, no pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CHIN_LIMIT, FEATURE_POINTS, NOSE_LIMIT, featurePairs, middleLine, placeFeatures, planProfile, profileOffset } from '../src/avatar/faceProfile.js';
import { FACE_POINTS, buildMaleRig } from '../src/avatar/maleRig.js';

const E = 0.065, EYE_Y = 1.6845;
const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
const rig = async () => buildMaleRig({ model: (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene });
const LM = { right_eye: [0.35, 0.4], left_eye: [0.65, 0.4], nose: [0.5, 0.56], mouth_right: [0.38, 0.71], mouth_left: [0.62, 0.71] };
const FEATURES = { nose_right: [-0.3, 0.63], nose_left: [0.3, 0.63], nose_base: [0, 0.72], lip_top: [0, 0.94], lip_bottom: [0, 1.19], mouth: [0, 1.035], chin: [0, 1.752] };
const head = (r) => { const m = r.parts.head, p = m.geometry.attributes.position.array.slice(), i = m.morphTargetDictionary.shape_fit; const d = m.geometry.morphAttributes.position[i].array, w = m.morphTargetInfluences[i]; return { at: p.map((v, k) => v + d[k] * w), index: m.geometry.index.array }; };
const ROWS = Array.from({ length: 45 }, (_, i) => +(-0.3 + 0.05 * i).toFixed(2));
/** The head's own profile in the form the backend sends, changed by change(row) metres. */
const profileOf = ({ at, index }, change = () => 0) => {
  const z = middleLine(at, index, ROWS).map((v, i) => (v + change(ROWS[i])) / E), bridge = Math.min(...z.filter((_, i) => ROWS[i] >= -0.1 && ROWS[i] <= 0.151));
  return { rows: ROWS, depth: z.map((v) => v - bridge) };
};
const near = (r, a) => Math.exp(-(((r - a) / 0.15) ** 2));
const face = (o) => ({ texture: new THREE.Texture(), landmarks: LM, ...o });
const depthAt = (h, row) => middleLine(h.at, h.index, [row])[0];

test('feature points: average ones land where the head has them, wide ones only as far as the limit, the same on both sides', () => {
  const points = { ...FACE_POINTS }, own = Object.fromEntries(Object.entries(FEATURE_POINTS).map(([n, [x, y]]) => [n, [x / E, (EYE_Y - y) / E]]));
  const p = placeFeatures(own, points, LM);
  for (const n of Object.keys(FEATURE_POINTS)) assert.ok(Math.hypot(p.head[n][0] - FEATURE_POINTS[n][0], p.head[n][1] - FEATURE_POINTS[n][1]) < 1e-9, n);
  const wide = placeFeatures({ ...own, nose_left: [0.6, 0.63] }, points, LM).head;
  assert.ok(wide.nose_left[0] <= FEATURE_POINTS.nose_left[0] + 0.005 + 1e-12 && wide.nose_left[0] === -wide.nose_right[0]);
  assert.ok(Math.abs(p.photo.lip_top[0] - 0.5) < 1e-9 && p.photo.lip_top[1] > LM.nose[1]);
});

test('feature points that are missing, broken or in the wrong order are not used', () => {
  for (const f of [null, undefined, {}, { ...FEATURES, lip_top: null }, { ...FEATURES, chin: undefined, nose_base: [0, NaN] }, { ...FEATURES, lip_top: [0, 1.15], lip_bottom: [0, 1.05] }]) assert.equal(placeFeatures(f, { ...FACE_POINTS }, LM), null);
  assert.equal(placeFeatures(FEATURES, { ...FACE_POINTS }, { ...LM, left_eye: LM.right_eye }), null);
});

test('the profile of the head itself changes nothing', async () => {
  const h = head(await rig()), plan = planProfile(profileOf(h), h.at, h.index);
  assert.ok(plan.push.every((v) => Math.abs(v) < 0.0007), `${Math.max(...plan.push.map(Math.abs))}`);
});

test('a longer nose or a weaker chin moves that part only, within the limits', async () => {
  const h = head(await rig());
  const at = (plan, row) => plan.push[plan.rows.findIndex((r) => Math.abs(r - row) < 0.01)];
  const nose = planProfile(profileOf(h, (r) => 0.006 * near(r, 0.55)), h.at, h.index);
  assert.ok(at(nose, 0.55) > 0.0045 && Math.abs(at(nose, 1.2)) < 0.001);
  const chin = planProfile(profileOf(h, (r) => -0.006 * near(r, 1.55)), h.at, h.index);
  assert.ok(at(chin, 1.55) < -0.0045 && Math.abs(at(chin, 0.55)) < 0.001);
  const absurd = planProfile(profileOf(h, (r) => (r > 0.2 ? 0.2 : 0)), h.at, h.index);
  absurd.push.forEach((v, i) => assert.ok(Math.abs(v) <= (absurd.rows[i] < 0.8 ? NOSE_LIMIT : CHIN_LIMIT) + 1e-3));
});

test('eyes, neck, ears and the back of the head never move, and both sides move alike', async () => {
  const h = head(await rig()), plan = planProfile(profileOf(h, (r) => (r > 0.2 ? 0.008 : 0)), h.at, h.index);
  for (const [x, y, z] of [[0.0325, EYE_Y, 0.08], [0, 1.72, 0.1], [0, 1.5, 0.05], [0.075, 1.65, 0], [0, 1.65, -0.08], [0.06, 1.62, 0.05]]) assert.ok(Math.abs(profileOffset(plan, x, y, z)) < 1e-9, `${x} ${y} ${z}`);
  assert.ok(profileOffset(plan, 0, 1.65, 0.13) > 0.004);
  assert.equal(profileOffset(plan, 0.01, 1.6, 0.11), profileOffset(plan, -0.01, 1.6, 0.11));
});

test('an unusable profile gives no plan', async () => {
  const h = head(await rig()), good = profileOf(h);
  for (const p of [null, undefined, {}, { rows: [0, 1], depth: [0, 1] }, { ...good, depth: good.depth.slice(1) }, { ...good, depth: good.depth.map((v, i) => (i === 9 ? NaN : v)) }, { ...good, rows: [...good.rows].reverse() }]) assert.equal(planProfile(p, h.at, h.index), null);
});

test('on the head: the side photo brings the nose forward, and taking it away brings the old nose back', async () => {
  const r = await rig();
  r.setPhotoFace(face({ features: FEATURES }));
  const before = head(r), side = profileOf(before, (x) => 0.006 * near(x, 0.55));
  r.setPhotoFace(face({ features: FEATURES, profile: side }));
  const after = head(r);
  assert.ok(depthAt(after, 0.55) - depthAt(before, 0.55) > 0.004);
  assert.ok(Math.abs(depthAt(after, 0) - depthAt(before, 0)) < 1e-6);
  r.setPhotoFace(face({ features: FEATURES }));
  assert.deepEqual(head(r).at, before.at);
  r.setPhotoFace(face({ features: FEATURES, profile: { rows: 'x' } })); // broken: as if there were none
  assert.deepEqual(head(r).at, before.at);
});

test('rows of the person are matched with rows of the head, chin included', async () => {
  const h = head(await rig()), placed = placeFeatures(FEATURES, { ...FACE_POINTS }, LM), pairs = featurePairs(FEATURES, FACE_POINTS, placed, h.at, h.at);
  assert.equal(pairs.length, 5);
  assert.ok(pairs.every(([a, b]) => Math.abs(a - b) < 0.12));
  assert.deepEqual(featurePairs(null, FACE_POINTS, null, h.at, h.at), []);
});
