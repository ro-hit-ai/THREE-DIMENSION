import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHair, buildScalp, hairlineY, PROCEDURAL_STYLES, skinAlong, skullOf } from '../src/avatar/hairStyles.js';

const max = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity), min = (a) => a.reduce((m, v) => (v < m ? v : m), Infinity);
const built = new Map(), hair = (s) => built.get(s) ?? built.set(s, buildHair(s)).get(s); // a head of hair takes up to half a second: built once for all the tests that only look at it

test('hair is the same every time for the same style and seed', () => {
  for (const s of PROCEDURAL_STYLES) {
    const a = hair(s), b = buildHair(s);
    assert.deepEqual(a.positions, b.positions);
    assert.notDeepEqual(buildHair(s, { seed: 8 }).positions, a.positions);
  }
});

test('every strand starts above the hairline and no point is inside the skull', () => {
  for (const s of PROCEDURAL_STYLES) {
    const { c, r } = skullOf(s); // cropped and swept-back hair sits on the measured head top
    const h = hair(s);
    assert.ok(h.strands > 1500, `${s}: ${h.strands} strands`);
    assert.equal(h.positions.length / 3, h.shade.length);
    for (let i = 0; i < h.positions.length; i += 3) {
      const q = Math.hypot((h.positions[i] - c[0]) / r[0], (h.positions[i + 1] - c[1]) / r[1], (h.positions[i + 2] - c[2]) / r[2]);
      // hair from the photo, the cuts that lie in locks like it, and the fine hairs along the forehead, lie on the real head, which is inside the ellipsoid at the temples
      const skin = !['bob', 'long', 'longwavy', 'cropped'].includes(s) ? Math.min(1, skinAlong([0, 1, 2].map((k) => (h.positions[i + k] - c[k]) / r[k] / q))) : 1;
      assert.ok(q > 0.97 * skin, `${s}: point inside the head (${q.toFixed(3)})`);
      assert.ok(Number.isFinite(h.positions[i]));
    }
    assert.ok(max(h.indices) < h.positions.length / 3);
  }
});

test('wavy hair hangs lower than swept-up hair, which stands up in front', () => {
  const lowest = (s) => min(hair(s).positions.filter((_, i) => i % 3 === 1));
  const highest = (s) => max(hair(s).positions.filter((_, i) => i % 3 === 1));
  assert.ok(lowest('wavy') < 1.66, `wavy reaches ${lowest('wavy')}`);
  assert.ok(lowest('quiff') > lowest('wavy') + 0.03);
  assert.ok(highest('quiff') > 1.84, `quiff top ${highest('quiff')}`); // up above the skull (1.822)
});

test('the hairline is high on the forehead and low at the nape', () => {
  assert.ok(hairlineY([0, 0, 1]) > 1.74);
  assert.ok(hairlineY([0, 0, -1]) < 1.65);
  assert.throws(() => buildHair('beehive'));
});

test('the scalp cap is a closed list of valid triangles', () => {
  const s = buildScalp();
  assert.ok(max(s.indices) < s.positions.length / 3);
  assert.ok(s.positions.every(Number.isFinite));
});

test('swept-back hair starts higher than the natural hairline and the scalp cap follows it', async () => {
  const { buildScalp, hairHigher } = await import('../src/avatar/hairStyles.js');
  assert.ok(hairHigher('swept') > 0 && hairHigher('wavy') === 0);
  const low = (s) => min(hair(s).positions.filter((_, i) => i % 3 === 1));
  assert.ok(hair('swept').strands > 3000);
  assert.ok(low('swept') > low('wavy') + 0.03, 'short sides, nothing hangs low');
  const cap = (h) => { const p = buildScalp(1.012, h).positions, ys = []; for (let i = 0; i < p.length; i += 3) if (p[i + 2] > 0.04) ys.push(p[i + 1]); return min(ys); }; // the front of the cap
  assert.ok(cap(0.04) > cap(0) + 0.02, 'the cap ends higher with a higher hairline');
});

test('swept back: the hairline rises above the ears, the front and back stay as they are', async () => {
  const { hairRise } = await import('../src/avatar/hairStyles.js');
  assert.ok(hairRise('swept', [1, 0, 0]) >= 0.05);
  assert.equal(hairRise('swept', [0, 0, 1]), 0);
  assert.equal(hairRise('wavy', [1, 0, 0]), 0);
});

test('cropped: close-cut on the measured head top, receding at the corners of the forehead', async () => {
  const { hairRise, HEAD_TOP, SKULL } = await import('../src/avatar/hairStyles.js');
  const h = hair('cropped');
  assert.ok(h.strands > 8000);
  // short: no point is more than 3 cm off the head top, and nothing hangs below the ears
  let far = 0, low = 9;
  for (let i = 0; i < h.positions.length; i += 3) {
    const [x, y, z] = [h.positions[i], h.positions[i + 1], h.positions[i + 2]];
    const q = Math.hypot((x - HEAD_TOP.c[0]) / HEAD_TOP.r[0], (y - HEAD_TOP.c[1]) / HEAD_TOP.r[1], (z - HEAD_TOP.c[2]) / HEAD_TOP.r[2]);
    far = Math.max(far, q); low = Math.min(low, y);
  }
  assert.ok(far < 1.3, `strands stay close to the head (${far.toFixed(2)})`);
  assert.ok(low > 1.6);
  assert.ok(HEAD_TOP.c[2] > SKULL.c[2], 'the head top is further forward than the skull ellipsoid of the longer styles');
  // receding: the corners of the forehead start higher than the middle
  const corner = hairRise('cropped', [0.45, 0.3, 0.84]), middle = hairRise('cropped', [0, 0.3, 0.95]);
  assert.ok(corner > middle + 0.02);
});

test('his front line is not straight: lower in the middle, corners set back, not the same on both sides; a photo and her hair keep their own line', async () => {
  const { BROW_GLSL, browOf, browRise, lineOf } = await import('../src/avatar/hairStyles.js');
  const at = (x) => { const y = 0.45; return [x, y, Math.sqrt(1 - y * y - x * x)]; }, line = (x, style = 'short') => lineOf(style, at(x));
  for (const side of [-1, 1]) assert.ok(line(side * 0.5) > line(0) + 0.006, `corner ${side}: ${line(side * 0.5) - line(0)}`);
  assert.ok(Math.abs(line(0.35) - line(-0.35)) > 0.0008, 'the two sides differ');
  const xs = Array.from({ length: 141 }, (_, i) => -0.7 + i / 100), rise = xs.map((x) => browRise('short', at(x)));
  const turns = rise.filter((v, i) => i > 0 && i < rise.length - 1 && (v - rise[i - 1]) * (rise[i + 1] - v) < 0).length;
  assert.ok(turns <= 5, `broad and soft, no zigzag (${turns} turns)`);
  assert.ok(browOf('swept') < 0.3 && browOf('cropped') < 0.3, 'deep corners do not get deeper');
  for (const style of ['photo', 'curly-her', 'afro-her', 'bob', 'ponytail', 'topknot', 'long', 'longwavy']) assert.equal(browRise(style, at(0.5)), 0, style);
  assert.ok(Math.abs(browRise('short', [0, 0, -1])) < 1e-9, 'nothing at the back');
  for (const v of ['0.01400', '0.00300', '0.00160', '0.00100']) assert.ok(BROW_GLSL.includes(v), 'the shader has the same numbers');
});
