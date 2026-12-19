import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAffine, fitAffine, invertAffine, measureLips, placeLips, DEFAULT_LIPS } from '../src/avatar/mouthMap.js';

test('affine fit recovers a known map (rotation, scale, shift) and inverts it', () => {
  const map = (x, y) => [0.8 * x - 0.1 * y + 0.2, 0.15 * x + 0.9 * y - 0.3];
  const pairs = []; for (let i = 0; i < 40; i++) { const x = Math.sin(i) * 0.3 + 0.5, y = Math.cos(i * 1.7) * 0.3 + 0.5; pairs.push([x, y, ...map(x, y)]); }
  const A = fitAffine(pairs);
  for (const [x, y] of [[0.4, 0.6], [0.7, 0.2]]) { const [u, v] = applyAffine(A, x, y), [eu, ev] = map(x, y); assert.ok(Math.hypot(u - eu, v - ev) < 1e-9); }
  const B = invertAffine(A), [u, v] = applyAffine(A, 0.33, 0.77), [x, y] = applyAffine(B, u, v);
  assert.ok(Math.hypot(x - 0.33, y - 0.77) < 1e-9);
});
test('affine fit refuses too few or collinear points', () => {
  assert.equal(fitAffine([[0, 0, 0, 0]]), null);
  assert.equal(fitAffine([0, 1, 2, 3, 4].map((i) => [i, i, i, i])), null);
  assert.equal(invertAffine([1, 2, 0, 2, 4, 0]), null);
});

const SIZE = 128, LM = { mouth_right: [0.35, 0.75], mouth_left: [0.65, 0.75] }, SKIN = [200, 140, 100];
function face(upperPx, lowerPx, lip = [190, 90, 90]) {
  const px = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) px.set([...SKIN, 255], 4 * i);
  const row0 = Math.round(0.75 * SIZE);
  for (let r = row0 - upperPx; r < row0 + lowerPx; r++) for (let c = 30; c < 98; c++) px.set([...lip, 255], 4 * (r * SIZE + c));
  return px;
}
test('lip thickness is read from colour, in mouth widths', () => {
  const W = 0.3, px = face(5, 7), l = measureLips(px, SIZE, LM, SKIN);
  assert.ok(l.confident);
  assert.ok(Math.abs(l.upper - 5 / SIZE / W) < 0.07 && Math.abs(l.lower - 7 / SIZE / W) < 0.07, JSON.stringify(l));
});
test('no lips found, or lips the colour of the skin: the average lips, marked not confident', () => {
  assert.deepEqual(measureLips(face(0, 0), SIZE, LM, SKIN), DEFAULT_LIPS);
  assert.deepEqual(measureLips(face(6, 6, SKIN), SIZE, LM, SKIN), DEFAULT_LIPS);
  assert.equal(DEFAULT_LIPS.confident, false);
  assert.deepEqual(measureLips(face(6, 6), SIZE, { mouth_right: [0.5, 0.75], mouth_left: [0.5, 0.75] }, SKIN), DEFAULT_LIPS);
  assert.deepEqual(measureLips(face(6, 6), SIZE, { mouth_right: [0.02, 0.99], mouth_left: [0.3, 0.99] }, SKIN), DEFAULT_LIPS);
});

test('fitAffineRobust ignores stray vertices (inside the mouth, seams)', async () => {
  const { fitAffineRobust } = await import('../src/avatar/mouthMap.js');
  const good = [];
  for (let i = 0; i < 40; i++) { const x = (i % 8) / 8, y = Math.floor(i / 8) / 5; good.push([x, y, 0.3 * x + 0.4, -0.4 * y + 0.9]); }
  const bad = Array.from({ length: 25 }, (_, i) => [0.1 + i * 0.03, 0.2, 0.9 - i * 0.02, 0.1 + i * 0.01]);
  const A = fitAffineRobust([...good, ...bad]);
  for (const [k, v] of [[0, 0.3], [1, 0], [2, 0.4], [3, 0], [4, -0.4], [5, 0.9]]) assert.ok(Math.abs(A[k] - v) < 1e-6, `A[${k}] = ${A[k]}`);
});

const EYES = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42] };
const lipLine = (f) => Array.from({ length: 11 }, (_, i) => { const x = -0.36 + 0.072 * i; return [x, f(x)]; });

test('the measured lip line becomes a place in the picture, with its slope and curve', () => {
  const p = placeLips({ line: lipLine((x) => 1.1 + 0.1 * x - 0.4 * x * x), upper: 0.1, lower: 0.18 }, EYES);
  assert.ok(Math.abs(p.mid[0] - 0.5) < 1e-6 && Math.abs(p.mid[1] - (0.42 + 1.1 * 0.34)) < 1e-6);
  assert.ok(Math.abs(p.tilt - 0.1) < 1e-6);
  assert.ok(Math.abs(p.bend + 0.4 * 0.72 * 1.1) < 1e-6);
  assert.ok(Math.abs(p.width - 0.72 * 1.1 * 0.34) < 1e-6);
  assert.ok(p.right[0] < p.mid[0] && p.left[0] > p.mid[0]);
});

test('a missing or odd lip line gives null (the detected corners are used)', () => {
  for (const bad of [null, {}, { line: [] }, { line: [[0, 1], [1, NaN], [2, 1], [3, 1], [4, 1]] }, { line: lipLine(() => 1).map(([x, y]) => [x * 0.1, y]) }]) assert.equal(placeLips(bad, EYES), null);
});
