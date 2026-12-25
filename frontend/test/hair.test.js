import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHair, buildScalp, hairlineY, HEAD_TOP, PROCEDURAL_STYLES, skinAlong, skullOf } from '../src/avatar/hairStyles.js';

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
      // hair from the photo, the cuts that lie in locks like it, and the fine hairs along the forehead, lie on the real head, which is inside the ellipsoid at the temples
      const skin = !['bob', 'long', 'longwavy', 'cropped'].includes(s) ? Math.min(1, skinAlong([0, 1, 2].map((k) => (h.positions[i + k] - c[k]) / r[k] / q))) : 1;
      assert.ok(q > 0.97 * skin, `${s}: point inside the head (${q.toFixed(3)})`);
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

// what hair.py reads from a photo of dark hair combed back, with grey in it
const BACK = { line: [1.11, 1.15, 1.13, 0.98], outline: [1.15, 1.19, 1.2, null, 1.1, 1.22, 1.19], volume: 1, side: 1.15, low: 0.18, soft: 0.1, color: [21, 3.6, 5.7], light: 18.6, comb: [72, -37, -40, 12, null], contrast: 6.4 };
const strandsOf = (h) => { // middle line of every strand
  const per = h.positions.length / h.strands / 6, out = [];
  for (let i = 0; i < h.strands; i++) out.push(Array.from({ length: per }, (_, k) => [0, 1, 2].map((c) => (h.positions[6 * (i * per + k) + c] + h.positions[6 * (i * per + k) + 3 + c]) / 2)));
  return out;
};
const lengthOf = (s) => s.slice(1).reduce((n, p, i) => n + Math.hypot(...p.map((v, k) => v - s[i][k])), 0);

test('hair from the photo: the table of the head\'s surface is the shipped head (ears aside)', async () => {
  const fs = await import('node:fs'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
  const p = (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene.getObjectByName('head').geometry.attributes.position;
  const { c, r } = HEAD_TOP; let n = 0;
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    if (v[1] < 1.73) continue; // above the ears and the face
    const q = v.map((x, k) => (x - c[k]) / r[k]), l = Math.hypot(...q);
    if (l < 0.85) continue; // inside the head (the eye sockets)
    n++; assert.ok(Math.abs(l - skinAlong(q.map((x) => x / l))) < 0.035, `${v.map((x) => x.toFixed(3))}: ${l.toFixed(3)}`);
  }
  assert.ok(n > 50);
});

test('hair from the photo: combed back it is long, runs back over the ears, and covers the back of the head down to the nape but not the collar', async () => {
  const { setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  setPhotoStyle(BACK);
  const long = strandsOf(buildHair('photo'));
  setPhotoStyle({ ...BACK, line: [1.1, 1.05, 0.9, 0.6], comb: undefined }); // corners low: not combed back
  const other = strandsOf(buildHair('photo'));
  setPhotoStyle(null);
  const mean = (list) => list.reduce((n, s) => n + lengthOf(s), 0) / list.length, top = (list) => list.filter((s) => s[0][1] > 1.76);
  assert.ok(mean(top(long)) > 0.055 && mean(top(long)) > 1.4 * mean(top(other)), `${mean(top(long))} ${mean(top(other))}`);
  const temple = long.filter((s) => Math.abs(s[0][0]) > 0.06 && s[0][2] > 0.02 && s[0][1] < 1.75);
  assert.ok(temple.length > 200 && temple.filter((s) => s.at(-1)[2] < s[0][2] - 0.02).length > 0.9 * temple.length);
  const ends = long.flat().map((q) => q[1]);
  assert.ok(min(ends) > 1.585 && min(ends) < 1.62, `${min(ends)}`);
  // no bare patch: every place on the back of the head has hair near it
  const back = long.flat().filter((q) => q[2] < -0.02);
  for (let x = -0.06; x <= 0.061; x += 0.02) for (let y = 1.64; y <= 1.76; y += 0.02) assert.ok(back.filter((q) => Math.hypot(q[0] - x, q[1] - y) < 0.01).length > 40, `bare at ${x.toFixed(2)}, ${y.toFixed(2)}`);
});

test('hair from the photo: grey only where dark hair has much lighter strands, most of it at the temples', async () => {
  const { setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  const grey = (m) => {
    setPhotoStyle(m); const h = buildHair('photo'), per = h.silver.length / h.strands, at = { temple: [], rest: [] };
    strandsOf(h).forEach(([p], i) => at[Math.abs(p[0]) > 0.065 && p[2] > 0.01 && p[1] < 1.75 ? 'temple' : 'rest'].push(h.silver[i * per]));
    setPhotoStyle(null);
    return Object.fromEntries(Object.entries(at).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
  };
  const g = grey(BACK);
  assert.ok(g.temple > 0.2 && g.temple < 0.8 && g.rest < 0.4 * g.temple, JSON.stringify(g));
  assert.deepEqual(grey({ ...BACK, light: 10 }), { temple: 0, rest: 0 });
  assert.deepEqual(grey({ ...BACK, color: [60, 5, 25] }), { temple: 0, rest: 0 }, 'light hair has light strands without being grey');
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
