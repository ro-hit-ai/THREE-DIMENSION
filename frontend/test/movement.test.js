// Small movements at rest and while talking (gestures.js idle, faceAnim.js gaze, faceMorphs.js). No graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { breath, idle, wander } from '../src/avatar/gestures.js';
import { createGaze } from '../src/avatar/faceAnim.js';
import { morphWeights } from '../src/avatar/faceMorphs.js';

function seeded(a = 3) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

test('a breath fills faster than it empties and rests before the next one', () => {
  const at = (s) => breath(s * 4.2);
  assert.equal(at(0), 0);
  assert.ok(Math.abs(at(0.4) - 1) < 1e-9, 'full in at 40%');
  assert.ok(at(0.39) < 1 && at(0.41) < 1 && at(0.85) > 0, 'filling takes 40% of the breath, emptying 50%');
  assert.equal(at(0.95), 0, 'a pause at the end');
  for (let t = 0; t < 20; t += 0.01) assert.ok(breath(t) >= 0 && breath(t) <= 1);
  assert.ok(Math.abs(breath(-1.3) - breath(-1.3 + 4.2)) < 1e-9, 'repeats every 4.2 s, before 0 too');
});

test('the sway wanders within its range and does not repeat on a short period', () => {
  let lo = 1, hi = -1;
  for (let t = 0; t < 200; t += 0.05) { const v = wander(t); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  assert.ok(lo >= -1 && hi <= 1 && hi - lo > 1, `${lo}..${hi}`);
  for (const p of [4.2, 7.3, 11.1]) assert.ok(Math.abs(wander(5) - wander(5 + p)) > 1e-3, `not periodic at ${p} s`);
});

test('at rest the head leans a little to one side, never upright and never far; with reduced motion it does not sway or tilt', () => {
  let least = 1, most = 0;
  for (let t = 0; t < 30; t += 0.1) { const v = idle(t, {}).rot.head[2]; least = Math.min(least, v); most = Math.max(most, v); }
  assert.ok(least > 0.01 && most > least + 0.005 && most < 0.06, `tilt ${least}..${most}`);
  for (let t = 0; t < 30; t += 0.1) { const r = idle(t, { reduced: true }).rot; assert.ok(r.head[1] === 0 && r.head[2] === 0 && r.hips[2] === 0); }
});

test('holding the viewer, the eyes move between the viewer\'s two eyes and now and then to the mouth', () => {
  const g = createGaze({ rng: seeded() });
  const yaws = [], pitches = [];
  for (let i = 0; i < 60 * 60; i++) { const [y, p] = g.update(1 / 60); yaws.push(y); pitches.push(p); }
  assert.ok(yaws.filter((y) => y > 0.006).length > 300 && yaws.filter((y) => y < -0.006).length > 300, 'both of the viewer\'s eyes');
  assert.ok(pitches.some((p) => p > 0.025), 'down to the mouth now and then');
});

test('while talking the mouth corners move a little and unevenly; still when silent', () => {
  const quiet = morphWeights({ open: 0.5 });
  assert.equal(quiet.mouthSmileLeft, 0); assert.equal(quiet.mouthSmileRight, 0);
  const talking = morphWeights({ open: 0.5, talk: 1 });
  assert.ok(talking.mouthSmileLeft > talking.mouthSmileRight && talking.mouthSmileLeft < 0.2);
});
