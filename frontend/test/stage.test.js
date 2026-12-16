import test from 'node:test';
import assert from 'node:assert/strict';
import { viewPose } from '../src/stage.js';
import { createFpsMeter } from '../src/stats.js';

test('face view turns around the head, follows the body height and zooms closer than the full view', () => {
  const face = viewPose('face'), body = viewPose('body'), tall = viewPose('face', 1.1);
  assert.ok(face.target.y > 1.6 && face.target.y < 1.7);
  assert.ok(Math.abs(tall.target.y - face.target.y * 1.1) < 1e-9);
  assert.ok(face.min < 0.4 && face.min < body.min);
  for (const p of [face, body]) { const d = p.position.distanceTo(p.target); assert.ok(d > p.min && d < p.max); }
  body.target.set(9, 9, 9);
  assert.notEqual(viewPose('body').target.x, 9, 'a pose can be changed without changing the next one');
});

test('the frame-rate meter reports the rate and its slow moments', () => {
  const m = createFpsMeter();
  let t = 0;
  for (let i = 0; i < 200; i++) m.frame(t += i % 10 === 0 ? 40 : 20);
  const f = m.read();
  assert.ok(Math.abs(f.average - 1000 / 22) < 1, String(f.average));
  assert.ok(Math.abs(f.slow - 25) < 0.1);
  m.reset();
  assert.equal(m.read(), null);
});
