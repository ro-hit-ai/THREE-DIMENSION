import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAvatar, createStyledAvatar } from '../src/avatar/index.js';
import { buildRig, JOINT_NAMES } from '../src/avatar/rig.js';
import { buildStyledRig, skullSurfaceZ } from '../src/avatar/styledRig.js';
import { GESTURES, GESTURE_NAMES, idle } from '../src/avatar/gestures.js';
import { DEFAULT_SPEC, HAIR_STYLES, SPEC_RANGES, normalizeSpec, specToColors, specToProportions } from '../src/avatar/spec.js';

const world = (a, n) => { a.object3d.updateMatrixWorld(true); return a.joints[n].getWorldPosition(new THREE.Vector3()); };
const run = (a, s) => { for (let i = 0; i < Math.round(s * 60); i++) a.update(1 / 60); };
const hex = (m) => `#${m.color.getHexString()}`;

// ---------- the joint contract ----------

test('styled rig exposes every joint the gestures use, as Object3D', () => {
  const used = new Set(Object.keys(idle(0, {}).rot));
  for (const g of GESTURE_NAMES) for (const t of [0, 0.5, 1, 2]) for (const j of Object.keys(GESTURES[g].pose(t, {}).rot)) used.add(j);
  const rig = buildStyledRig();
  for (const j of used) assert.ok(rig.joints[j] instanceof THREE.Object3D, `missing joint ${j}`);
  for (const j of JOINT_NAMES) assert.ok(rig.joints[j], j);
  assert.equal(Object.keys(rig.joints).length, JOINT_NAMES.length, 'no extra or missing joints');
  assert.equal(createStyledAvatar().kind, 'styled');
  assert.equal(createAvatar().kind, 'mannequin');
});

test('styled rig keeps the mannequin skeleton: same rest pose and joint positions', () => {
  const a = createAvatar(), b = createStyledAvatar(DEFAULT_SPEC);
  assert.deepEqual(b.jointNames, a.jointNames);
  for (const n of JOINT_NAMES) {
    assert.ok(world(a, n).distanceTo(world(b, n)) < 1e-9, `${n} moved`);
  }
  const m = buildRig(), s = buildStyledRig();
  assert.deepEqual(s.rest, m.rest);
});

// ---------- gestures still work on the styled rig (same numeric checks as the mannequin) ----------

const SPECS = {
  default: DEFAULT_SPEC,
  narrow_tall_slim: { ...DEFAULT_SPEC, face_ratio: 0.7, height: 1.15, build: 0.85 },
  wide_small_broad: { ...DEFAULT_SPEC, face_ratio: 1.0, height: 0.85, build: 1.15, hair_style: 'long' },
};
for (const [label, spec] of Object.entries(SPECS)) {
  test(`gestures on the styled rig (${label})`, () => {
    let a = createStyledAvatar(spec); a.play('wave'); run(a, 1.4);
    assert.ok(world(a, 'wrist_r').y > world(a, 'shoulder_r').y + 0.1, 'wave raises the hand');

    a = createStyledAvatar(spec); a.play('think'); run(a, 1.7);
    a.joints.head.updateMatrixWorld(true);
    const chin = a.joints.head.localToWorld(new THREE.Vector3(0, 0.02, 0.09));
    const d = world(a, 'wrist_r').distanceTo(chin) / spec.height;
    assert.ok(d < 0.2, `think: wrist ${d.toFixed(3)} m from chin`);

    a = createStyledAvatar(spec); a.play('success');
    let hop = 0;
    for (let i = 0; i < 120; i++) { a.update(1 / 60); hop = Math.max(hop, a.object3d.position.y); }
    assert.ok(world(a, 'wrist_l').y > world(a, 'head').y && world(a, 'wrist_r').y > world(a, 'head').y);
    assert.ok(hop > 0.02);

    a = createStyledAvatar(spec); a.play('nod');
    let pitch = 0;
    for (let i = 0; i < 60; i++) { a.update(1 / 60); pitch = Math.max(pitch, a.joints.head.rotation.x); }
    assert.ok(pitch > 0.15);
  });
}

// ---------- spec -> colours and proportions ----------

test('specToColors passes the sRGB hex values through and the material shows exactly them', () => {
  const spec = { ...DEFAULT_SPEC, skin_tone: '#C68642', hair_color: '#8b3a1a', shirt_color: '#112233', trouser_color: '#445566' };
  assert.deepEqual(specToColors(spec), { skin: '#c68642', hair: '#8b3a1a', shirt: '#112233', trousers: '#445566' });
  const rig = buildStyledRig(spec);
  assert.equal(hex(rig.materials.skin), '#c68642');
  assert.equal(hex(rig.materials.hair), '#8b3a1a');
  assert.equal(hex(rig.materials.shirt), '#112233');
  assert.equal(hex(rig.materials.pants), '#445566');
});

test('specToProportions maps ratios to metres', () => {
  const p = specToProportions({ ...DEFAULT_SPEC, face_ratio: 0.8, eye_spacing: 0.5, mouth_width: 0.4, build: 1.1, height: 0.9 });
  assert.ok(Math.abs(p.headWidth - 0.2) < 1e-9);
  assert.ok(Math.abs(p.eyeX - 0.05) < 1e-9, 'each eye is half the spacing from the centre');
  assert.ok(Math.abs(p.mouthWidth - 0.08) < 1e-9);
  assert.equal(p.build, 1.1);
  assert.equal(p.scale, 0.9);
});

test('normalizeSpec fills defaults, clamps and ignores junk', () => {
  const s = normalizeSpec({ face_ratio: 9, eye_spacing: -1, skin_tone: 'red', hair_style: 'beehive', build: 'x', height: null });
  assert.equal(s.face_ratio, SPEC_RANGES.face_ratio.max);
  assert.equal(s.eye_spacing, SPEC_RANGES.eye_spacing.min);
  assert.equal(s.skin_tone, DEFAULT_SPEC.skin_tone);
  assert.equal(s.hair_style, 'short');
  assert.equal(s.build, 1);
  assert.equal(s.height, 1);
  assert.deepEqual(normalizeSpec(undefined), { ...DEFAULT_SPEC });
});

test('applySpec updates the face and body live without touching the skeleton', () => {
  const rig = buildStyledRig();
  const before = JOINT_NAMES.map((n) => rig.joints[n].position.toArray().join());
  rig.applySpec({ ...DEFAULT_SPEC, face_ratio: 0.7, eye_spacing: 0.6, mouth_width: 0.5, build: 1.15, height: 1.1 });
  const a = 0.25 * 0.7 / 2;
  const [eyeL, s] = rig.faceParts.eyes[1];
  assert.equal(s, 1);
  assert.ok(Math.abs(eyeL.position.x - 0.6 * a) < 1e-9);
  assert.ok(Math.abs(rig.root.scale.y - 1.1) < 1e-9);
  assert.deepEqual(JOINT_NAMES.map((n) => rig.joints[n].position.toArray().join()), before);
  // face features sit on the skull surface, never inside it
  assert.ok(eyeL.position.z > 0 && eyeL.position.z <= 0.115);
  assert.ok(skullSurfaceZ(0, 0.125, a) > 0.11);
  assert.equal(skullSurfaceZ(a * 2, 0.125, a), 0);
});

test('every hair style builds; bald removes the hair; style changes rebuild it', () => {
  const rig = buildStyledRig();
  const counts = {};
  for (const style of HAIR_STYLES) {
    rig.applySpec({ ...DEFAULT_SPEC, hair_style: style });
    counts[style] = rig.hairGroup.children.length;
  }
  assert.equal(counts.bald, 0);
  for (const s of ['short', 'buzz', 'long', 'bun']) assert.ok(counts[s] >= 1, s);
  assert.ok(counts.long >= 2 && counts.bun >= 2);
});

test('spec ranges match the documented backend ranges', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(SPEC_RANGES).map(([k, v]) => [k, [v.min, v.max]])), {
    face_ratio: [0.6, 1.1], eye_spacing: [0.3, 0.6], mouth_width: [0.25, 0.6], jaw_width: [0.8, 1.2], chin: [0.8, 1.2], nose_width: [0.8, 1.2], chin_shorten: [0, 0.5], colour_cast: [0, 1], build: [0.85, 1.15], height: [0.85, 1.15],
  });
});
