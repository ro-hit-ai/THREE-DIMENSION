// Coils (curls.js) and the hairs of her own ponytail (tail.js): shape, size and limits. No graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURLS, buildCurls } from '../src/avatar/curls.js';
import { buildTail, tailShape } from '../src/avatar/tail.js';

const sound = (h) => {
  const n = h.positions.length / 3;
  for (const [k, size] of [['positions', 3], ['normals', 3], ['along', 3], ['card', 3], ['shade', 1], ['silver', 1], ['hairs', 1]]) { assert.equal(h[k].length, n * size, k); assert.ok(h[k].every(Number.isFinite), k); }
  assert.ok(h.indices.every((i) => i < n));
};

test('curls: the same every time, whole arrays, and light enough for a square full of people', () => {
  for (const style of Object.keys(CURLS)) {
    const h = buildCurls(style);
    sound(h); assert.deepEqual(h.positions, buildCurls(style).positions);
    assert.ok(h.strands >= 0.95 * CURLS[style].curls * CURLS[style].each, `${style}: ${h.strands} strands`);
    assert.ok(h.indices.length / 3 < 360000, `${style}: ${h.indices.length / 3} triangles`);
  }
});

test('curls: none hangs before the eyes', () => {
  for (const style of Object.keys(CURLS)) {
    const p = buildCurls(style).positions;
    for (let i = 0; i < p.length; i += 3) assert.ok(!(p[i + 2] > 0.06 && p[i + 1] < 1.72 && Math.abs(p[i]) < 0.055), `${style}: ${[...p.slice(i, i + 3)].map((v) => v.toFixed(3))}`);
  }
});

test('curls: an afro is as deep as it is wide, and curly hair hangs lower than its roots', () => {
  const span = (p, k) => { let a = 9, b = -9; for (let i = k; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };
  const p = buildCurls('afro').positions, w = span(p, 0), d = span(p, 2);
  assert.ok(Math.abs(w - d) < 0.05, `${w.toFixed(3)} wide, ${d.toFixed(3)} deep`);
  assert.ok(span(buildCurls('curly').positions, 1) > 0.2);
});

test('her tail: strands follow the measured body, stay round it and end unevenly', () => {
  const places = [], tail = [];
  for (let r = 0; r <= 20; r++) for (let a = 0; a < 10; a++) { const y = 1.77 - 0.013 * r, w = 0.01 + 0.03 * Math.sin((Math.PI * r) / 20); places.push(w * Math.cos(a * 0.628), y, -0.16 + w * Math.sin(a * 0.628)); tail.push(1); }
  places.push(0, 1.7, 0.1); tail.push(0); // her face does not count
  const shape = tailShape(places, tail), h = buildTail(shape), ends = [];
  sound(h);
  for (let i = 0; i < h.positions.length; i += 3) assert.ok(Math.abs(h.positions[i]) < 0.055 && Math.abs(h.positions[i + 2] + 0.16) < 0.055);
  const per = h.positions.length / h.strands; for (let s = 1; s <= h.strands; s++) ends.push(h.positions[s * per - 2]);
  assert.ok(Math.max(...ends) - Math.min(...ends) > 0.03);
  assert.equal(tailShape([0, 0, 0], [1]), null);
});
