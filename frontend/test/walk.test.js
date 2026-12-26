import { standPose } from '../src/avatar/stand.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { STRIDE, walkPose } from '../src/avatar/walk.js';
import { createAvatar } from '../src/avatar/index.js';

/** Where a foot is, forward of the hips and below them, from the pose. */
const foot = (p, s) => { const h = p.rot[`hip_${s}`][0], k = p.rot[`knee_${s}`][0]; return { z: -0.45 * Math.sin(h) - 0.45 * Math.sin(h + k), y: p.rootY + 0.9 - 0.45 * Math.cos(h) - 0.45 * Math.cos(h + k) }; };

/** The ball and the heel of a foot: it rolls from the heel over the flat sole onto the ball. */
const sole = (p, s) => { const f = foot(p, s), t = p.rot[`hip_${s}`][0] + p.rot[`knee_${s}`][0] + p.rot[`ankle_${s}`][0], up = Math.max(0, t); return { ball: { z: f.z + 0.13 * Math.cos(t) - 0.08 * Math.sin(up), y: f.y - 0.13 * Math.sin(t) }, heel: { y: f.y + 0.05 * Math.sin(t) } }; };

test('the foot that carries stays where it stands while the body goes over it, also where it rolls onto the ball', () => {
  for (const kind of ['', 'male', 'female']) {
    let from = Infinity, to = -Infinity;
    for (let i = 12; i < 54; i++) { const gone = (i / 100) * STRIDE, z = sole(walkPose(gone, 1, false, kind), 'l').ball.z + gone; from = Math.min(from, z); to = Math.max(to, z); }
    assert.ok(to - from < 0.03, `slips ${(to - from).toFixed(4)} m in a step`);
  }
});
test('no foot goes through the floor, and one is always on it', () => {
  for (let i = 0; i < 100; i++) {
    const p = walkPose((i / 100) * STRIDE), low = Math.min(...['l', 'r'].flatMap((s) => { const f = sole(p, s); return [f.ball.y, f.heel.y]; }));
    assert.ok(low > -0.012 && low < 0.012, `${low} at ${i}`); assert.ok(p.rootY <= 0.01 && p.rootY > -0.09, `body ${p.rootY}`);
  }
});
test('a walk of no speed adds nothing; an avatar walks and stops', () => {
  const p = walkPose(0.3, 0); assert.ok(Object.values(p.rot).flat().every((v) => Math.abs(v) < 1e-12) && Math.abs(p.rootY) < 1e-12);
  const a = createAvatar(), hip = () => a.joints.hip_l.rotation.x, run = (n) => { let most = 0; for (let i = 0; i < n; i++) { a.update(1 / 60); most = Math.max(most, Math.abs(hip())); } return most; };
  const before = run(30); a.setWalk(1.3); assert.ok(run(90) > 0.35); a.setWalk(0); run(90); assert.ok(run(30) <= before + 0.01); assert.ok(Math.abs(a.object3d.position.y - standPose(1).rootY) < 1e-3, 'back at the height it stands at');
});
