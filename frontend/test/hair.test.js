import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHair, buildScalp, hairlineY, PROCEDURAL_STYLES, SKULL } from '../src/avatar/hairStyles.js';

const max = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity), min = (a) => a.reduce((m, v) => (v < m ? v : m), Infinity);

test('hair is the same every time for the same style and seed', () => {
  for (const s of PROCEDURAL_STYLES) {
    const a = buildHair(s), b = buildHair(s);
    assert.deepEqual(a.positions, b.positions);
    assert.notDeepEqual(buildHair(s, { seed: 8 }).positions, a.positions);
  }
});

test('every strand starts above the hairline and no point is inside the skull', () => {
  const { c, r } = SKULL;
  for (const s of PROCEDURAL_STYLES) {
    const h = buildHair(s);
    assert.ok(h.strands > 1500, `${s}: ${h.strands} strands`);
    assert.equal(h.positions.length / 3, h.shade.length);
    for (let i = 0; i < h.positions.length; i += 3) {
      const q = Math.hypot((h.positions[i] - c[0]) / r[0], (h.positions[i + 1] - c[1]) / r[1], (h.positions[i + 2] - c[2]) / r[2]);
      assert.ok(q > 0.97, `${s}: point inside the head (${q.toFixed(3)})`);
      assert.ok(Number.isFinite(h.positions[i]));
    }
    assert.ok(max(h.indices) < h.positions.length / 3);
  }
});

test('wavy hair hangs lower than swept-up hair, which stands up in front', () => {
  const lowest = (s) => min(buildHair(s).positions.filter((_, i) => i % 3 === 1));
  const highest = (s) => max(buildHair(s).positions.filter((_, i) => i % 3 === 1));
  assert.ok(lowest('wavy') < 1.66, `wavy reaches ${lowest('wavy')}`);
  assert.ok(lowest('quiff') > lowest('wavy') + 0.03);
  assert.ok(highest('quiff') > 1.84, `quiff top ${highest('quiff')}`); // up above the skull (1.822)
});

test('the hairline is high on the forehead and low at the nape', () => {
  assert.ok(hairlineY([0, 0, 1]) > 1.74);
  assert.ok(hairlineY([0, 0, -1]) < 1.65);
  assert.throws(() => buildHair('mohawk'));
});

test('the scalp cap is a closed list of valid triangles', () => {
  const s = buildScalp();
  assert.ok(max(s.indices) < s.positions.length / 3);
  assert.ok(s.positions.every(Number.isFinite));
});

test('swept-back hair starts higher than the natural hairline and the scalp cap follows it', async () => {
  const { buildScalp, hairHigher } = await import('../src/avatar/hairStyles.js');
  assert.ok(hairHigher('swept') > hairHigher('quiff') && hairHigher('wavy') === 0);
  const low = (s) => min(buildHair(s).positions.filter((_, i) => i % 3 === 1));
  assert.ok(buildHair('swept').strands > 3000);
  assert.ok(low('swept') > low('wavy') + 0.03, 'short sides, nothing hangs low');
  const cap = (h) => { const p = buildScalp(1.012, h).positions, ys = []; for (let i = 0; i < p.length; i += 3) if (p[i + 2] > 0.04) ys.push(p[i + 1]); return min(ys); }; // the front of the cap
  assert.ok(cap(0.04) > cap(0) + 0.02, 'the cap ends higher with a higher hairline');
});

test('swept back: the hairline rises above the ears, the front and back stay as they are', async () => {
  const { hairRise } = await import('../src/avatar/hairStyles.js');
  assert.ok(hairRise('swept', [1, 0, 0]) > 0.05);
  assert.equal(hairRise('swept', [0, 0, 1]), 0);
  assert.equal(hairRise('wavy', [1, 0, 0]), 0);
});
