// The photo's face edge, light from one side, beard thickness and unreadable hair widths. Made-up numbers and pictures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSideLight, withFaceEdge } from '../src/avatar/faceOutline.js';
import { FACE_POINTS, eyeballU } from '../src/avatar/maleRig.js';
import { planPhotoHair } from '../src/avatar/hairStyles.js';

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
/** Points whose face edge is an ellipse: half width w, middle 0.4 below the eyes, 1.35 high. snap: every point exactly on a sampled row. */
const mesh = (w, snap = false) => {
  const m = Array.from({ length: 468 }, () => [0, 0, 0]);
  OVAL.forEach((a, i) => { const t = (2 * Math.PI * i) / OVAL.length, y = 0.4 - 1.35 * Math.cos(t); m[a] = [w * Math.sin(t), snap ? Math.round(y * 20) / 20 : y, 0]; });
  return m;
};
const flat = { left: () => 0.5, right: () => 0.5, hairline: 1, chin: 1.75 };

test('without usable points the outline stays as measured', () => {
  const broken = mesh(1); broken[454] = [NaN, 0, 0];
  const hole = mesh(1); hole[10] = null;
  for (const m of [null, undefined, [], [[0, 0, 0]], broken, hole]) assert.equal(withFaceEdge(flat, m), flat);
});

test('a too narrow outline is widened to the face edge, a wide one is kept', () => {
  const o = withFaceEdge(flat, mesh(1));
  assert.ok(Math.abs(o.left(0.4) - 1) < 0.03 && Math.abs(o.right(0.4) - 1) < 0.03);
  assert.equal(withFaceEdge({ ...flat, left: () => 1.2 }, mesh(1)).left(0.4), 1.2);
  assert.equal(o.chin, 1.75);
});

test('points exactly on the sampled rows leave no notch', () => {
  const a = withFaceEdge(flat, mesh(1)), b = withFaceEdge(flat, mesh(1, true));
  for (let y = -0.7; y < 1.5; y += 0.025) for (const s of ['left', 'right']) assert.ok(Math.abs(a[s](y) - b[s](y)) < 0.12, `${s} ${y}`);
});

test('light from one side is measured with its direction; even light gives 0', () => {
  const size = 128, eyes = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42] };
  const picture = (left, right) => { const px = new Uint8ClampedArray(size * size * 4); for (let i = 0; i < size * size; i++) { const v = i % size < size / 2 ? left : right; px.set([v, v * 0.75, v * 0.6, 255], 4 * i); } return px; };
  assert.equal(measureSideLight(picture(200, 200), size, eyes), 0);
  assert.equal(measureSideLight(picture(200, 180), size, eyes), 0); // a window at one side
  assert.ok(measureSideLight(picture(200, 90), size, eyes) > 0.9);
  assert.ok(measureSideLight(picture(90, 200), size, eyes) < -0.9);
});

test('hair measured narrower than the skull counts as not measured, not as a shaved head', () => {
  const hair = { line: [1.17, 1.2, 1.2, 1.2], color: [21, 6, 9], light: 10 };
  assert.ok(!planPhotoHair({ ...hair, volume: 0.45, side: 1.03, outline: [1, null, null, 1, 1.1, 0.8, 1] }).only);
  assert.ok(planPhotoHair({ ...hair, volume: 0.73, side: 1.15 }).only); // a real close cut
});

test('light strands are grey only in hair without much colour', () => {
  const silver = (color) => planPhotoHair({ line: [1.1, 1.1, 1, 0.9], volume: 1.3, side: 1.3, light: 22, color }).silver;
  assert.ok(silver([15, 1, 2]) > 0.4);
  assert.equal(silver([20, 7, 10]), 0);
});

test('an eyeball looks the photo up at the photo\'s own scale from its iris', () => {
  const eyes = [[0.33, 0.42], [0.67, 0.42]], unit = 0.34, half = FACE_POINTS.left_eye[0];
  assert.ok(Math.abs(eyeballU(half, eyes, unit) - 0.67) < 1e-9 && Math.abs(eyeballU(-half, eyes, unit) - 0.33) < 1e-9); // the middle of each eye is its iris
  const step = 0.005, wide = eyeballU(half + step, eyes, unit) - eyeballU(half, eyes, unit), other = eyeballU(-half + step, eyes, unit) - eyeballU(-half, eyes, unit);
  assert.ok(Math.abs(wide - (step / (2 * half)) * unit) < 1e-9 && Math.abs(wide - other) < 1e-9); // the same on both sides, also when the head is turned
  assert.equal(eyeballU(half, undefined, unit), null);
});
