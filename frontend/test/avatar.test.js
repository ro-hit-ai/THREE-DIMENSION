import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAvatar } from '../src/avatar/index.js';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { GESTURES, GESTURE_NAMES, idle } from '../src/avatar/gestures.js';
import { createStance, standPose } from '../src/avatar/stand.js';

const world = (avatar, name) => {
  avatar.object3d.updateMatrixWorld(true);
  return avatar.joints[name].getWorldPosition(new THREE.Vector3());
};
/** Advance the avatar by `seconds` in 1/60 s steps. */
const run = (avatar, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) avatar.update(1 / 60); };
/** Play a gesture and step to `at` seconds; returns the avatar. */
const playTo = (name, at, reduced = false) => {
  const a = createAvatar();
  a.setReducedMotion(reduced);
  a.play(name);
  run(a, at);
  return a;
};

test('rig exposes every named joint as an Object3D', () => {
  const a = createAvatar();
  assert.deepEqual(a.jointNames, JOINT_NAMES);
  for (const n of JOINT_NAMES) assert.ok(a.joints[n] instanceof THREE.Object3D, n);
});

test('every gesture only references known joints, with finite numbers', () => {
  for (const ctx of [{ reduced: false }, { reduced: true }]) {
    for (const name of [...GESTURE_NAMES, 'idle']) {
      const duration = name === 'idle' ? 12 : GESTURES[name].duration;
      for (let t = 0; t <= duration; t += 0.05) {
        const pose = name === 'idle' ? idle(t, ctx) : GESTURES[name].pose(t, ctx);
        for (const [joint, v] of Object.entries(pose.rot)) {
          assert.ok(JOINT_NAMES.includes(joint), `${name} uses unknown joint ${joint}`);
          assert.equal(v.length, 3);
          assert.ok(v.every(Number.isFinite), `${name}/${joint} not finite at t=${t}`);
        }
      }
    }
  }
});

test('wave: right hand goes above the shoulder', () => {
  const a = playTo('wave', 1.4);
  assert.ok(world(a, 'wrist_r').y > world(a, 'shoulder_r').y + 0.1);
});

test('think: right hand ends up near the chin and in front of the face', () => {
  const a = playTo('think', 1.7);
  const wrist = world(a, 'wrist_r');
  a.joints.head.updateMatrixWorld(true);
  const chin = a.joints.head.localToWorld(new THREE.Vector3(0, 0.02, 0.09));
  const d = wrist.distanceTo(chin);
  assert.ok(d < 0.2, `wrist is ${d.toFixed(3)} m from the chin`);
});

test('nod: head pitches down and comes back', () => {
  const a = createAvatar();
  a.play('nod');
  let max = 0;
  for (let i = 0; i < 60; i++) { a.update(1 / 60); max = Math.max(max, a.joints.head.rotation.x); }
  assert.ok(max > 0.15, `max head pitch ${max}`);
});

test('success: both hands above the head, and the body hops', () => {
  const a = createAvatar();
  a.play('success');
  let maxY = 0;
  for (let i = 0; i < 120; i++) { a.update(1 / 60); maxY = Math.max(maxY, a.object3d.position.y); }
  assert.ok(world(a, 'wrist_l').y > world(a, 'head').y);
  assert.ok(world(a, 'wrist_r').y > world(a, 'head').y);
  assert.ok(maxY > 0.02, `max hop ${maxY}`);
});

test('reduced motion: no hop and no sway', () => {
  const a = createAvatar();
  a.setReducedMotion(true);
  a.play('success');
  let maxY = 0;
  for (let i = 0; i < 200; i++) { a.update(1 / 60); maxY = Math.max(maxY, a.object3d.position.y); }
  assert.equal(maxY, 0);
  assert.equal(idle(3, { reduced: true }).rot.hips[2], 0);
});

test('gesture promise resolves and the avatar returns to idle', async () => {
  const a = createAvatar();
  let done = false;
  const p = a.play('wave').then(() => { done = true; });
  run(a, GESTURES.wave.duration + 1);
  await p;
  assert.ok(done);
  assert.equal(a.isPlaying, false);
  const r = a.joints.shoulder_r.rotation.z;
  assert.ok(Math.abs(r - (-0.08 + standPose(1).rot.shoulder_r[2])) < 0.03, `shoulder_r.z=${r} should be near rest`);
});

test('interrupting a gesture blends instead of snapping, and both promises resolve', async () => {
  const a = createAvatar();
  const first = a.play('wave');
  run(a, 1.2);
  const before = a.joints.shoulder_r.rotation.z;
  a.play('success');
  a.update(1 / 60);
  assert.ok(Math.abs(a.joints.shoulder_r.rotation.z - before) < 0.2, 'no pose snap on interrupt');
  run(a, 5);
  await first;
  assert.equal(a.isPlaying, false);
});

test('unknown gesture rejects', async () => {
  await assert.rejects(createAvatar().play('moonwalk'), /Unknown gesture/);
});

test('standing: the feet stay flat on the same two places whichever leg carries, and the head stays over them', () => {
  const at = {};
  for (const side of [1, 0.5, 0, -0.5, -1]) {
    const a = createAvatar(), { rot, rootY, shift } = standPose(side);
    for (const n of JOINT_NAMES) a.joints[n].rotation.set(...(rot[n] ?? [0, 0, 0]));
    a.object3d.updateMatrixWorld(true);
    for (const n of ['ankle_l', 'ankle_r', 'head']) {
      const p = world(a, n).add(new THREE.Vector3(shift, rootY, 0)), first = (at[n] ??= p.clone());
      assert.ok(Math.abs(p.x - first.x) < (n === 'head' ? 0.06 : 0.02) && Math.abs(p.y - first.y) < 0.015 && Math.abs(p.z - first.z) < 0.03, `${n} at ${side}: ${p.toArray().map((v) => v.toFixed(3))}, was ${first.toArray().map((v) => v.toFixed(3))}`);
    }
    const sole = new THREE.Vector3(0, 1, 0).applyQuaternion(a.joints.ankle_l.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(sole.y > 0.995, `the sole is flat at ${side}`);
  }
});

test('the weight goes over to the other leg now and then, softly; not with reduced motion', () => {
  const s = createStance({ rng: () => 0.5 }), seen = new Set(); let last = s.update(0), step = 0;
  for (let i = 0; i < 60 * 60; i++) { const v = s.update(1 / 60); step = Math.max(step, Math.abs(v - last)); last = v; if (Math.abs(v) === 1) seen.add(v); }
  assert.deepEqual([...seen].sort(), [-1, 1]); assert.ok(step < 0.05, `largest step ${step}`);
  const still = createStance({ rng: () => 0 }); for (let i = 0; i < 3600; i++) assert.equal(still.update(1 / 60, true), 1);
});
