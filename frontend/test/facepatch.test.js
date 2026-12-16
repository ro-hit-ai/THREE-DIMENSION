import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FEATURE_Y, SKULL, PATCH_OFFSET, buildPatchGeometry, makePatchMapping, makePhotoMaterial, nosePlacement } from '../src/avatar/facePatch.js';
import { buildStyledRig } from '../src/avatar/styledRig.js';
import { createStyledAvatar } from '../src/avatar/index.js';
import { DEFAULT_SPEC, specToProportions } from '../src/avatar/spec.js';

// A level face as the backend returns it (fractions of the texture): eyes 0.345 apart at v=0.42, mouth below.
const LM = {
  right_eye: [0.327, 0.42], left_eye: [0.673, 0.42], nose: [0.5, 0.58], mouth_right: [0.4, 0.76], mouth_left: [0.6, 0.76], mouth: [0.5, 0.76],
};
const props = (spec = DEFAULT_SPEC) => specToProportions(spec);
const mapping = (lm = LM, spec = DEFAULT_SPEC) => { const p = props(spec); return makePatchMapping(lm, p.headWidth / 2, p.eyeX); };
const near = (a, b, tol = 1e-3, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b}`);

test('texture eyes land on the character eyes, the mouth on the character mouth', () => {
  const p = props(), m = mapping();
  const r = m.point(...LM.right_eye), l = m.point(...LM.left_eye), mo = m.point(...LM.mouth);
  near(r.x, -p.eyeX, 0.0015, 'right eye x'); near(l.x, p.eyeX, 0.0015, 'left eye x');
  near(r.y, FEATURE_Y.eyes, 0.0015, 'eye y'); near(l.y, FEATURE_Y.eyes, 0.0015);
  near(mo.x, 0, 1e-9, 'mouth on the centre line'); near(mo.y, FEATURE_Y.mouth, 0.0015, 'mouth y');
  assert.ok(r.z > 0 && l.z > 0 && mo.z > 0, 'all in front of the head centre');
});

test('mapping follows changes in face proportions (eye spacing, face width)', () => {
  for (const spec of [{ ...DEFAULT_SPEC, eye_spacing: 0.6, face_ratio: 1.0 }, { ...DEFAULT_SPEC, eye_spacing: 0.3, face_ratio: 0.7 }]) {
    const p = props(spec), m = mapping(LM, spec);
    near(m.point(...LM.left_eye).x, p.eyeX, 0.002, JSON.stringify(spec));
    near(m.point(...LM.right_eye).x, -p.eyeX, 0.002);
  }
});

test('every patch point lies on the skull ellipsoid, a hair outside the skin', () => {
  const p = props(), m = mapping(), a = p.headWidth / 2;
  for (let u = 0; u <= 1; u += 0.1) for (let v = 0; v <= 1; v += 0.1) {
    const q = m.point(u, v);
    const e = (q.x / (a + PATCH_OFFSET)) ** 2 + ((q.y - SKULL.cy) / (SKULL.ry + PATCH_OFFSET)) ** 2 + (q.z / (SKULL.rz + PATCH_OFFSET)) ** 2;
    near(e, 1, 1e-9, `u=${u} v=${v}`);
    assert.ok(q.z >= -1e-9, 'never wraps behind the head');
  }
});

test('mapping is monotonic: right in the photo is right on the head, down is down', () => {
  const m = mapping();
  let prev = m.point(0, 0.5).x;
  for (let u = 0.1; u <= 1.0001; u += 0.1) { const x = m.point(u, 0.5).x; assert.ok(x > prev); prev = x; }
  prev = m.point(0.5, 0).y;
  for (let v = 0.1; v <= 1.0001; v += 0.1) { const y = m.point(0.5, v).y; assert.ok(y < prev); prev = y; }
});

test('a tilted-looking or nonsense landmark set is rejected, not mapped', () => {
  assert.throws(() => mapping({ ...LM, left_eye: [0.3, 0.42] }));
  assert.throws(() => mapping({ ...LM, mouth: [0.5, 0.4] }));
  assert.throws(() => mapping({ right_eye: [0.3, 0.4] }));
});

test('nose placement stays near the centre line and at a sane height', () => {
  const m = mapping();
  const n = nosePlacement(m, LM);
  assert.ok(Math.abs(n.x) <= 0.008 && n.y >= 0.085 && n.y <= 0.115);
  const odd = nosePlacement(m, { ...LM, nose: [0.9, 0.99] });
  assert.ok(Math.abs(odd.x) <= 0.008 && odd.y >= 0.085 && odd.y <= 0.115);
});

test('patch geometry: finite, uv in 0..1, faces point outward', () => {
  const g = buildPatchGeometry(mapping(), 20, 20);
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), nrm = g.getAttribute('normal');
  assert.equal(pos.count, 21 * 21);
  for (let i = 0; i < pos.count; i++) {
    assert.ok([pos.getX(i), pos.getY(i), pos.getZ(i)].every(Number.isFinite));
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
    const centre = new THREE.Vector3(0, SKULL.cy, 0), p = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    assert.ok(new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).dot(p.sub(centre)) > 0, 'normal points away from the head centre');
  }
  const mid = (10 * 21 + 10);
  assert.ok(nrm.getZ(mid) > 0.9, 'front of the face looks towards +z');
  // uv: texture top (v=0) is the top of the face, so uv.y = 1 there and the patch's top vertex is the highest
  assert.equal(uv.getY(0), 1); assert.ok(pos.getY(0) > pos.getY(pos.count - 1));
});

test('both lighting modes build a material with the texture', () => {
  const tex = new THREE.Texture();
  const unlit = makePhotoMaterial(tex, 'unlit'), soft = makePhotoMaterial(tex, 'soft');
  assert.equal(unlit.type, 'MeshBasicMaterial'); assert.equal(soft.type, 'MeshStandardMaterial');
  for (const m of [unlit, soft]) { assert.equal(m.map, tex); assert.equal(m.transparent, true); }
});

// ---------- integrated in the rig ----------

test('photo face on: patch added, modelled eyes/brows/mouth hidden, nose kept; off restores everything', () => {
  const rig = buildStyledRig();
  assert.equal(rig.photoMesh, null);
  rig.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM });
  assert.ok(rig.photoMesh);
  assert.ok(rig.faceParts.eyes.every(([e]) => !e.visible) && rig.faceParts.brows.every(([b]) => !b.visible) && !rig.faceParts.mouth.visible);
  assert.ok(rig.faceParts.nose.visible);
  assert.equal(rig.joints.head.children.filter((c) => c.name === 'photo-face').length, 1);
  rig.setPhotoFace(null);
  assert.equal(rig.photoMesh, null);
  assert.ok(rig.faceParts.eyes.every(([e]) => e.visible) && rig.faceParts.mouth.visible);
  assert.equal(rig.joints.head.children.filter((c) => c.name === 'photo-face').length, 0);
});

test('photo face survives spec edits and follows the new head shape; bad landmarks fall back to the modelled face', () => {
  const rig = buildStyledRig();
  rig.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM });
  const w0 = new THREE.Box3().setFromObject(rig.photoMesh).getSize(new THREE.Vector3()).x;
  rig.applySpec({ ...DEFAULT_SPEC, face_ratio: 1.0, hair_style: 'bun', skin_tone: '#8d5524' });
  assert.ok(rig.photoMesh, 'still on after applySpec');
  const w1 = new THREE.Box3().setFromObject(rig.photoMesh).getSize(new THREE.Vector3()).x;
  assert.ok(w1 > w0 * 1.1, `patch widened with the head: ${w0} -> ${w1}`);
  assert.ok(!rig.faceParts.mouth.visible);
  rig.setPhotoFace({ texture: new THREE.Texture(), landmarks: { ...LM, mouth: [0.5, 0.1] } });
  assert.equal(rig.photoMesh, null);
  assert.ok(rig.faceParts.mouth.visible, 'unusable landmarks -> modelled face stays');
});

test('gestures and skeleton are unaffected by the photo face', () => {
  const a = createStyledAvatar(), b = createStyledAvatar();
  b.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM });
  for (const g of ['wave', 'think']) { a.play(g); b.play(g); }
  for (let i = 0; i < 100; i++) { a.update(1 / 60); b.update(1 / 60); }
  for (const n of a.jointNames) {
    for (const ax of ['x', 'y', 'z']) assert.ok(Math.abs(a.joints[n].rotation[ax] - b.joints[n].rotation[ax]) < 1e-12);
  }
});

test('photo patch stays within the front of the head (never reaches behind the ears)', () => {
  const rig = buildStyledRig();
  rig.setPhotoFace({ texture: new THREE.Texture(), landmarks: LM });
  const box = new THREE.Box3().setFromObject(rig.photoMesh);
  assert.ok(box.min.z > -0.001, `patch min z ${box.min.z}`);
  assert.ok(box.max.x <= 0.1025 + 0.002 && box.min.x >= -0.1025 - 0.002);
});
