// The ready faces told apart (faces.js, TOLD_APART): with equal skin and hair, by shape alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACES, FEATURES, TOLD_APART, featureDeltas } from '../src/avatar/faces.js';

test('any two ready faces differ by millimetres in more than one place', { skip: !TOLD_APART }, () => {
  const at = [[0.05, 1.583, 0.04], [0, 1.563, 0.1], [0.02, 1.6173, 0.1], [0, 1.648, 0.125], [0.053, 1.656, 0.06], [0.05, 1.606, 0.05], [0.034, 1.7065, 0.09]], p = Float32Array.from(at.flat()), eyes = [[-0.0325, 1.6845, 0.08], [0.0325, 1.6845, 0.08]];
  for (const kind of ['male', 'female']) {
    const shapes = FACES[kind].map((f) => [f.id, featureDeltas(p, f.features, eyes, () => false)]);
    for (const [i, [a, x]] of shapes.entries()) for (const [b, y] of shapes.slice(i + 1)) { const far = at.filter((_, k) => Math.hypot(x[3 * k] - y[3 * k], x[3 * k + 1] - y[3 * k + 1], x[3 * k + 2] - y[3 * k + 2]) > 0.002).length; assert.ok(far >= 2, `${a} and ${b}: ${far}`); }
    for (const f of FACES[kind]) for (const k of Object.keys(f.features)) assert.ok(FEATURES[k], `${f.id}: ${k}`);
  }
});
