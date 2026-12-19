import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHair, buildScalp, hairlineY, HEAD_TOP, PROCEDURAL_STYLES, skullOf } from '../src/avatar/hairStyles.js';

const max = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity), min = (a) => a.reduce((m, v) => (v < m ? v : m), Infinity);

test('hair is the same every time for the same style and seed', () => {
  for (const s of PROCEDURAL_STYLES) {
    const a = buildHair(s), b = buildHair(s);
    assert.deepEqual(a.positions, b.positions);
    assert.notDeepEqual(buildHair(s, { seed: 8 }).positions, a.positions);
  }
});

test('every strand starts above the hairline and no point is inside the skull', () => {
  for (const s of PROCEDURAL_STYLES) {
    const { c, r } = skullOf(s); // cropped and swept-back hair sits on the measured head top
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
  assert.ok(hairHigher('swept') > 0 && hairHigher('wavy') === 0);
  const low = (s) => min(buildHair(s).positions.filter((_, i) => i % 3 === 1));
  assert.ok(buildHair('swept').strands > 3000);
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
  const { buildHair, hairRise, HEAD_TOP, SKULL } = await import('../src/avatar/hairStyles.js');
  const h = buildHair('cropped');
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

// the hair measured in a photo (backend app/hair.py); made-up numbers
const FULL = { line: [1.1, 1.1, 1.0, 0.85], top: 1.82, volume: 1.15, side: 1.14, low: -0.5, soft: 0.08, light: 15 };
const CLOSE = { line: [1.2, 1.17, 1.03, 0.72], top: 1.84, volume: 0.94, side: 1.16, low: -0.6, soft: 0.26, light: 12 };
/** How far the points of a style stand off the head, in metres, at the upper corners of the head. */
function standing(h, HEAD_TOP) {
  const out = [], { c, r } = HEAD_TOP;
  for (let i = 0; i < h.positions.length; i += 3) {
    const q = [0, 1, 2].map((k) => (h.positions[i + k] - c[k]) / r[k]), m = Math.hypot(...q);
    if (Math.abs(q[0] / m) > 0.5 && q[1] / m > 0.5) out.push((m - 1) * 0.1);
  }
  return out.sort((a, b) => a - b)[Math.floor(out.length * 0.95)];
}

test('hair from the photo: fuller hair in the photo stands further off the head, close-cut hair is fuzz only', async () => {
  const { HEAD_TOP, buildHair, fuzzOf, fuzzOnly, setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  const at = (volume) => { setPhotoStyle({ ...FULL, volume }); return standing(buildHair('photo'), HEAD_TOP); };
  const flat = at(1.0), full = at(1.15);
  assert.ok(full > flat + 0.004, `${full} against ${flat}`);
  assert.ok(full < 0.03, 'a haircut, not a hedgehog');
  assert.equal(fuzzOnly('photo'), false);
  setPhotoStyle(CLOSE);
  assert.equal(fuzzOnly('photo'), true);
  assert.ok(fuzzOf('photo').top < 0.01 && fuzzOf('photo').soft > 0.02, 'short, with a gradual hairline');
  setPhotoStyle(null);
});

test('hair from the photo: the hairline follows the measured one, and no strand starts on the forehead', async () => {
  const { HEAD_TOP, buildHair, curveOf, lineOf, setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  setPhotoStyle(CLOSE);
  const [curve] = curveOf('photo');
  assert.ok(Math.abs((curve[0] - curve[3]) / 0.065 - 0.48) < 0.01, 'the corners are as much lower as measured');
  const high = curve[0];
  setPhotoStyle(FULL);
  assert.ok(Math.abs((high - curveOf('photo')[0][0]) / 0.065 - 0.1) < 0.01);
  assert.ok(Math.abs(lineOf('photo', [0, 0.5, 0.866]) - curveOf('photo')[0][0]) < 1e-6);
  assert.equal(curveOf('short'), null, 'the other styles keep their own');
  const h = buildHair('photo'), per = h.positions.length / h.strands;
  for (let i = 0; i < h.positions.length; i += per) if (Math.abs(h.positions[i]) < 0.015 && h.positions[i + 2] > HEAD_TOP.c[2] + 0.08) assert.ok(h.positions[i + 1] > curveOf('photo')[0][0] - 0.012);
  assert.ok(h.positions.every(Number.isFinite));
  setPhotoStyle(null);
});

test('hair from the photo: missing or odd numbers still give hair', async () => {
  const { buildHair, setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  for (const m of [null, {}, { line: [null, 1, 1, 1], volume: null }, { line: 'x', volume: 99, side: -5, soft: NaN }]) {
    setPhotoStyle(m);
    assert.ok(buildHair('photo').positions.every(Number.isFinite));
  }
  setPhotoStyle(null);
});


test('hair from the photo: fuller on one side in the photo, fuller on that side of the head; each side has its own hairline', async () => {
  const { buildHair, curveOf, setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  setPhotoStyle({ ...FULL, outline: [1.36, 1.6, 1.33, 1.24, 1.15, 1.1, 1.05], line_sides: [[1.1, 1.1, 1.05, 0.95], [1.1, 1.1, 0.95, 0.75]] });
  const [left, right] = curveOf('photo');
  assert.equal(left[0], right[0]);
  assert.ok(left[3] > right[3] + 0.005);
  const p = buildHair('photo').positions, reach = [0, 0];
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] > 1.75) reach[p[i] < 0 ? 0 : 1] = Math.max(reach[p[i] < 0 ? 0 : 1], Math.abs(p[i]));
  assert.ok(reach[0] > reach[1] + 0.004, `${reach}`);
  setPhotoStyle(null);
});

test('hair from the photo: strands seen going up stand up from the hairline and lean as in the photo; curls and unreadable hair stay as they were', async () => {
  const { HEAD_TOP, buildHair, setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  const front = (comb) => { // mean run of the strands that start just above the forehead, and how high they get there
    setPhotoStyle({ ...FULL, volume: 1.0, comb });
    const h = buildHair('photo'), per = h.positions.length / h.strands, run = [0, 0, 0]; let n = 0;
    for (let i = 0; i < h.positions.length; i += per) {
      const p = (k) => [0, 1, 2].map((c) => (h.positions[i + 6 * k + c] + h.positions[i + 6 * k + 3 + c]) / 2), a = p(0), b = p(5);
      if (Math.abs(a[0]) > 0.02 || a[2] < HEAD_TOP.c[2] + 0.075) continue;
      n++; for (const c of [0, 1, 2]) run[c] += b[c] - a[c];
    }
    assert.ok(n > 20 && h.positions.every(Number.isFinite));
    return run.map((v) => v / n);
  };
  const plain = front(undefined), up = front([0, 0, 0, 0, 0]), left = front([-40, -40, -40, -40, -40]), right = front([40, 40, 40, 40, 40]);
  assert.ok(up[1] > plain[1] + 0.003, `${up} against ${plain}`);
  assert.ok(up[2] < 0.004, 'not out over the forehead');
  assert.ok(left[0] < up[0] - 0.005 && right[0] > up[0] + 0.005, `${left} ${right}`);
  for (const bad of [[10, null, null, null, 5], 'x', [1, 2], [NaN, NaN, NaN, 3, 4]]) assert.deepEqual(front(bad), plain);
  setPhotoStyle(null);
});
