// Coils (curls.js): shape, size and limits. No graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURLS, LOCKS, buildCurls } from '../src/avatar/curls.js';

const ALL = { ...CURLS, ...LOCKS };
const sound = (h) => {
  const n = h.positions.length / 3;
  for (const [k, size] of [['positions', 3], ['normals', 3], ['along', 3], ['card', 3], ['shade', 1], ['silver', 1], ['hairs', 1]]) { assert.equal(h[k].length, n * size, k); assert.ok(h[k].every(Number.isFinite), k); }
  assert.ok(h.indices.every((i) => i < n));
};

test('curls: the same every time, whole arrays, and light enough for a square full of people', () => {
  for (const style of Object.keys(ALL)) {
    const h = buildCurls(style);
    sound(h); assert.deepEqual(h.positions, buildCurls(style).positions);
    assert.ok(h.strands >= 0.95 * ALL[style].curls * ALL[style].each, `${style}: ${h.strands} strands`);
    assert.ok(h.indices.length / 3 < 360000, `${style}: ${h.indices.length / 3} triangles`);
  }
});

test('curls: none hangs before the eyes', () => {
  for (const style of Object.keys(ALL)) {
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

test('his loose waves: clear of the eyes, off the shoulders, close to the head, and the bob longer than medium wavy', () => {
  const ends = (style) => { const h = buildCurls(style), p = h.positions, n = ALL[style].segments + 1, out = []; for (let s = 0; s < h.strands; s++) out.push(p[6 * (s * n + n - 1) + 1]); return out.sort((a, b) => a - b); };
  for (const style of ['wavy', 'bob']) {
    const p = buildCurls(style).positions, tips = ends(style);
    assert.ok(tips[0] > 1.535 && tips.at(-1) < 1.8, `${style}: ${tips[0]}..${tips.at(-1)}`);
    for (let i = 0; i < p.length; i += 3) {
      assert.ok(!(p[i + 2] > 0.07 && Math.abs(p[i]) < 0.05 && p[i + 1] > 1.6 && p[i + 1] < 1.725), `${style}: over an eye`);
      assert.ok(Math.abs(p[i]) < 0.13, `${style}: ${p[i]} stands out at the side`);
    }
  }
  assert.ok(ends('wavy')[100] > ends('bob')[100] + 0.02);
});
