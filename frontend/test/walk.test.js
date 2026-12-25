import { standPose } from '../src/avatar/stand.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { STRIDE, walkPose } from '../src/avatar/walk.js';
import { createAvatar } from '../src/avatar/index.js';

/** Where a foot is, forward of the hips and below them, from the pose. */
const foot = (p, s) => { const h = p.rot[`hip_${s}`][0], k = p.rot[`knee_${s}`][0]; return { z: -0.45 * Math.sin(h) - 0.45 * Math.sin(h + k), y: p.rootY + 0.9 - 0.45 * Math.cos(h) - 0.45 * Math.cos(h + k) }; };

test('the foot that carries stays where it stands while the body goes over it', () => {
  let worst = 0;
  for (let i = 3; i < 47; i++) { // the left foot carries during the first half of the stride
    const gone = (i / 100) * STRIDE, d = STRIDE / 100, a = foot(walkPose(gone), 'l'), b = foot(walkPose(gone + d), 'l');
    worst = Math.max(worst, Math.abs(b.z - a.z + d));
  }
  assert.ok(worst < 0.0125, `slips ${worst.toFixed(4)} m in a hundredth of a stride`);
});
test('no foot goes through the floor, and one is always on it', () => {
  for (let i = 0; i < 100; i++) { const p = walkPose((i / 100) * STRIDE), low = Math.min(foot(p, 'l').y, foot(p, 'r').y); assert.ok(Math.abs(low) < 1e-9); assert.ok(p.rootY <= 0 && p.rootY > -0.1); }
});
test('a walk of no speed adds nothing; an avatar walks and stops', () => {
  const p = walkPose(0.3, 0); assert.ok(Object.values(p.rot).flat().every((v) => Math.abs(v) < 1e-12) && Math.abs(p.rootY) < 1e-12);
  const a = createAvatar(), hip = () => a.joints.hip_l.rotation.x, run = (n) => { let most = 0; for (let i = 0; i < n; i++) { a.update(1 / 60); most = Math.max(most, Math.abs(hip())); } return most; };
  const before = run(30); a.setWalk(1.3); assert.ok(run(90) > 0.35); a.setWalk(0); run(90); assert.ok(run(30) <= before + 0.01); assert.ok(Math.abs(a.object3d.position.y - standPose(1).rootY) < 1e-3, 'back at the height it stands at');
});
