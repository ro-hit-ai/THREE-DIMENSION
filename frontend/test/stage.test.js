import { skinNearPhoto } from '../src/avatar/spec.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { partShown, viewPose } from '../src/stage.js';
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

test('with the photo face on, a far-off skin colour cannot turn the body black', () => {
  const photo = '#df9164', rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  assert.equal(skinNearPhoto('#c98055', photo), '#c98055', 'a close colour is used as picked');
  for (const picked of ['#262322', '#382519', '#000000', '#ffffff']) {
    const out = skinNearPhoto(picked, photo), d = Math.hypot(...rgb(out).map((v, i) => v - rgb(photo)[i]));
    assert.ok(d > 55 && d < 62, `${picked} gave ${out}`);
  }
  assert.ok(rgb(skinNearPhoto('#262322', photo))[0] < rgb(photo)[0], 'still darker, as asked');
  assert.equal(skinNearPhoto('#262322', null), '#262322', 'no photo: any colour');
});

test('the avatar stands beside the middle or larger: the part of the picture that is shown', () => {
  assert.deepEqual(partShown({ x: 0.14 }), { x: -0.14, y: 0, size: 1 }, 'not larger: only moved');
  for (const p of [{ x: 0, y: 0.09, zoom: 1.4 }, { x: 0.17, y: 0.11, zoom: 1.4 }]) { const { x, y, size } = partShown(p); assert.ok(Math.abs((0.5 - x) / size - (0.5 + p.x)) < 1e-9); assert.ok(Math.abs((0.5 - y) / size - (0.5 + p.y)) < 1e-9); }
});
