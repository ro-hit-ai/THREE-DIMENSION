// Pure logic of the base-mesh test page (src/meshtest). The model file itself is not in git, so a small made-up skeleton
// with the same bone names and an A-pose stands in for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { createAvatar } from '../src/avatar/index.js';
import { createRetarget, JOINT_PARENT, JOINT_TO_BONE, proxyJoints } from '../src/meshtest/retarget.js';
import { morphWeights, JAW_MAX } from '../src/meshtest/morphs.js';
import { thinPlateWarp } from '../src/meshtest/warp.js';
import { demoTrack } from '../src/meshtest/demoTrack.js';

/** Bones at given world positions, each with an arbitrary world rotation, as exported skeletons have. */
function skeleton() {
  const at = {
    Hips: [null, 0, 1, 0], Spine: ['Hips', 0, 1.1, 0], Spine2: ['Spine', 0, 1.3, 0], Neck: ['Spine2', 0, 1.5, 0], Head: ['Neck', 0, 1.56, 0],
  };
  for (const [S, s] of [['Left', 1], ['Right', -1]]) Object.assign(at, {
    [`${S}Shoulder`]: ['Spine2', s * 0.03, 1.4, 0], [`${S}Arm`]: [`${S}Shoulder`, s * 0.18, 1.4, 0], [`${S}ForeArm`]: [`${S}Arm`, s * 0.35, 1.2, 0],
    [`${S}Hand`]: [`${S}ForeArm`, s * 0.48, 1.08, 0.17], [`${S}HandMiddle1`]: [`${S}Hand`, s * 0.52, 1.03, 0.25],
    [`${S}UpLeg`]: ['Hips', s * 0.1, 0.93, 0], [`${S}Leg`]: [`${S}UpLeg`, s * 0.15, 0.5, 0], [`${S}Foot`]: [`${S}Leg`, s * 0.19, 0.07, 0],
  });
  const model = new THREE.Group(), bones = {};
  let i = 0;
  for (const [name, [parent, ...p]] of Object.entries(at)) {
    const b = bones[name] = new THREE.Bone();
    b.name = name;
    const world = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.7, i * 1.3, i++ * 0.4)), new THREE.Vector3(1, 1, 1));
    const up = parent ? bones[parent] : model;
    up.add(b);
    up.updateWorldMatrix(true, false);
    world.premultiply(up.matrixWorld.clone().invert()).decompose(b.position, b.quaternion, b.scale);
    b.updateWorldMatrix(true, false);
  }
  return model;
}
const pos = (m, n) => m.getObjectByName(n).getWorldPosition(new THREE.Vector3());
const limb = (m, a, b) => pos(m, b).sub(pos(m, a)).normalize();

test('all 16 joints have a bone, and a missing bone is reported instead of throwing', () => {
  assert.deepEqual(Object.keys(JOINT_TO_BONE).sort(), [...JOINT_NAMES].sort());
  assert.deepEqual(Object.keys(JOINT_PARENT).sort(), [...JOINT_NAMES].sort());
  assert.deepEqual(createRetarget(skeleton()).missing, []);
  const broken = skeleton();
  broken.getObjectByName('LeftHand').removeFromParent();
  assert.deepEqual(createRetarget(broken).missing, ['LeftHand']);
});

test('zero pose: the bent A-pose arms hang straight down, body and legs keep the model pose', () => {
  const m = skeleton(), before = {};
  for (const n of ['Head', 'LeftFoot', 'RightFoot']) before[n] = pos(m, n);
  const r = createRetarget(m), { joints } = proxyJoints();
  r.apply(joints); m.updateMatrixWorld(true);
  for (const [a, b] of [['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightHand', 'RightHandMiddle1']]) assert.ok(limb(m, a, b).y < -0.9999, `${a} hangs`);
  for (const n in before) assert.ok(pos(m, n).distanceTo(before[n]) < 1e-6, `${n} stays`);
});

test('a raised shoulder moves the arm to the same direction as on our own rig, also with a turned spine', () => {
  const m = skeleton(), r = createRetarget(m), { joints } = proxyJoints();
  joints.spine.rotation.y = 0.4; joints.shoulder_r.rotation.z = -1.35; joints.elbow_r.rotation.z = -0.9;
  r.apply(joints); m.updateMatrixWorld(true);
  const spine = new THREE.Quaternion().setFromEuler(joints.spine.rotation);
  const want = (z) => new THREE.Vector3(0, -1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), z).applyQuaternion(spine);
  assert.ok(limb(m, 'RightArm', 'RightForeArm').distanceTo(want(-1.35)) < 1e-6);
  assert.ok(limb(m, 'RightForeArm', 'RightHand').distanceTo(want(-2.25)) < 1e-6);
});

test('the collar and palm options change the shoulder and the hand but not where the upper arm points', () => {
  const m = skeleton(), r = createRetarget(m), { joints } = proxyJoints();
  joints.shoulder_l.rotation.z = 2.5;
  r.apply(joints); m.updateMatrixWorld(true);
  const dir = limb(m, 'LeftArm', 'LeftForeArm'), shoulder = pos(m, 'LeftArm'), hand = m.getObjectByName('LeftHand').getWorldQuaternion(new THREE.Quaternion());
  r.apply(joints, { collar: 1, palm: Math.PI / 2 }); m.updateMatrixWorld(true);
  assert.ok(limb(m, 'LeftArm', 'LeftForeArm').distanceTo(dir) < 1e-6);
  assert.ok(pos(m, 'LeftArm').y > shoulder.y + 0.02, 'the shoulder goes up');
  assert.ok(Math.abs(hand.angleTo(m.getObjectByName('LeftHand').getWorldQuaternion(new THREE.Quaternion())) - Math.PI / 2) < 1e-6);
});

test('the app animator drives the skeleton: wave lifts the right hand and comes back', async () => {
  const m = skeleton(), r = createRetarget(m), p = proxyJoints();
  const avatar = createAvatar({ root: new THREE.Group(), ...p, setExpression: () => r.apply(p.joints) });
  const y = () => { m.updateMatrixWorld(true); return pos(m, 'RightHand').y; };
  const low = y(), done = avatar.play('wave');
  for (let i = 0; i < 28; i++) avatar.update(0.05);
  assert.ok(y() > low + 0.5);
  for (let i = 0; i < 60; i++) avatar.update(0.05);
  await done;
  assert.ok(Math.abs(y() - low) < 0.02);
});

test('morph weights: closed at rest, round for oo, wide for ee, never above 1', () => {
  for (const v of Object.values(morphWeights({}))) assert.equal(v, 0);
  assert.equal(morphWeights({ blink: 1 }).eyeBlinkLeft, 1);
  assert.equal(morphWeights({ open: 1 }).jawOpen, JAW_MAX);
  const oo = morphWeights({ open: 0.8, widthFactor: 0.68 }), ee = morphWeights({ open: 0.8, widthFactor: 1.18 });
  assert.ok(oo.mouthPucker > 0.5 && oo.mouthStretchLeft === 0);
  assert.ok(ee.mouthStretchLeft > 0.4 && ee.mouthPucker === 0);
  for (const v of Object.values(morphWeights({ blink: 9, open: 9, widthFactor: 9 }))) assert.ok(v >= 0 && v <= 1);
});

test('five-point warp: hits every point, is exact for a plain scale and shift, rejects points on one line', () => {
  const from = [[-0.032, 1.65], [0.032, 1.65], [0, 1.614], [-0.026, 1.58], [0.026, 1.58]];
  const to = [[0.33, 0.42], [0.67, 0.42], [0.52, 0.63], [0.36, 0.79], [0.64, 0.8]];
  const w = thinPlateWarp(from, to);
  from.forEach((p, i) => w(...p).forEach((v, k) => assert.ok(Math.abs(v - to[i][k]) < 1e-9)));
  const plain = thinPlateWarp(from, from.map(([x, y]) => [5 * x + 0.5, 9 - 5 * y]));
  const [x, y] = plain(0.05, 1.7);
  assert.ok(Math.abs(x - 0.75) < 1e-9 && Math.abs(y - 0.5) < 1e-9);
  assert.throws(() => thinPlateWarp([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]], to), /degenerate/);
});

test('the silent demo track has the shape of the backend answer', () => {
  const t = demoTrack(6);
  assert.equal(t.envelope.length, 240);
  assert.equal(t.shapes.length, 240);
  assert.ok(t.envelope.every((v) => v >= 0 && v <= 1) && Math.max(...t.envelope) > 0.9);
  assert.equal(t.envelope.at(-1), 0);
  assert.ok(t.beats.length > 0);
});
