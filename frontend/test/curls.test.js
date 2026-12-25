// Coils (curls.js): shape, size and limits. No graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURLS, HER_CURLS, LOCKS, buildCurls } from '../src/avatar/curls.js';

const ALL = { ...CURLS, ...LOCKS };
const wrong = (p, bad) => { for (let i = 0; i < p.length; i += 3) if (bad(p[i], p[i + 1], p[i + 2])) return [...p.slice(i, i + 3)].map((v) => v.toFixed(3)).join(' '); return null; };
const sound = (h) => {
  const n = h.positions.length / 3;
  for (const [k, size] of [['positions', 3], ['normals', 3], ['along', 3], ['card', 3], ['shade', 1], ['silver', 1], ['hairs', 1]]) { assert.equal(h[k].length, n * size, k); assert.ok(h[k].every(Number.isFinite), k); }
  assert.ok(h.indices.every((i) => i < n));
};

test('curls: the same every time, whole arrays, and light enough for a square full of people', () => {
  for (const style of Object.keys(ALL)) {
    const h = buildCurls(style);
    sound(h); assert.equal(Buffer.compare(Buffer.from(h.positions.buffer), Buffer.from(buildCurls(style, {}).positions.buffer)), 0);
    assert.ok(h.strands >= 0.95 * ALL[style].curls * ALL[style].each, `${style}: ${h.strands} strands`);
    assert.ok(h.indices.length / 3 < 360000, `${style}: ${h.indices.length / 3} triangles`);
  }
});

test('curls: none hangs before the eyes', () => {
  for (const style of Object.keys(ALL)) {
    const p = buildCurls(style).positions;
    assert.equal(wrong(p, (x, y, z) => z > 0.06 && y < 1.72 && Math.abs(x) < 0.055), null, style);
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
    assert.equal(wrong(p, (x, y, z) => z > 0.07 && Math.abs(x) < 0.05 && y > 1.6 && y < 1.725), null, `${style}: over an eye`);
    assert.equal(wrong(p, (x) => Math.abs(x) > 0.13), null, `${style}: stands out at the side`);
  }
  assert.ok(ends('wavy')[100] > ends('bob')[100] + 0.02);
});

test('tied hair: pulled along the head to the tie, close to it, with a tail or a knot behind', () => {
  for (const style of ['ponytail', 'topknot']) {
    const h = buildCurls(style), n = LOCKS[style].segments + 1, heads = LOCKS[style].curls * LOCKS[style].each, to = LOCKS[style].to;
    assert.equal(h.strands, heads + LOCKS[style].extras);
    let far = 0; for (let s = 0; s < heads; s++) { const i = 6 * (s * n + n - 1); if (Math.hypot(...to.map((v, j) => h.positions[i + j] - v)) > 0.04) far++; }
    assert.ok(far < 0.01 * heads, `${style}: ${far} of ${heads} do not reach the tie`);
  }
});

test('her curls and her afro cover the sides over the ears and the nape, which his leave short', () => {
  const count = (p, inside) => { let n = 0; for (let i = 0; i < p.length; i += 3) if (inside(p[i], p[i + 1], p[i + 2])) n++; return n; };
  const nape = (x, y, z) => Math.abs(x) < 0.05 && y < 1.64 && z < -0.05, ear = (x, y, z) => Math.abs(x) > 0.085 && y > 1.63 && y < 1.67 && Math.abs(z) < 0.03;
  for (const [his, hers] of Object.entries(HER_CURLS)) {
    const a = buildCurls(his).positions, b = buildCurls(hers).positions;
    for (const [name, place] of [['nape', nape], ['ear', ear]]) assert.ok(count(b, place) > 1500 && count(b, place) > 1.5 * count(a, place), `${hers}, ${name}: ${count(b, place)}, his ${count(a, place)}`);
    let top = 0; for (let i = 1; i < b.length; i += 3) top = Math.max(top, b[i]);
    assert.ok(top < 1.93, `${hers}: a curl stands up to ${top.toFixed(3)}`);
  }
});

test('a tied-back man: his nape and sides are combed up too, no hair on the ear, and the tail hangs close behind the neck', () => {
  for (const style of ['ponytail', 'topknot']) {
    const h = buildCurls(style), n = LOCKS[style].segments + 1, heads = LOCKS[style].curls * LOCKS[style].each, p = h.positions;
    let nape = 0; for (let i = 0; i < 6 * n * heads; i += 3) { if (p[i + 1] < 1.66 && p[i + 2] < -0.04) nape++; assert.ok(!(Math.abs(p[i]) > 0.082 && p[i + 1] < 1.68 && Math.abs(p[i + 2]) < 0.02), `${style}: on the ear`); }
    assert.ok(nape > 50, `${style}: ${nape} at the nape`);
    if (style === 'ponytail') { let far = 0; for (let i = 6 * n * heads; i < p.length; i += 3) far = Math.min(far, p[i + 2]); assert.ok(far > -0.17, `the tail stands off to ${far}`); }
  }
});

test('the ponytail bends: tied hair goes with the head, the end of the tail with the back; a knot goes with the head alone', () => {
  const { positions: p, head } = buildCurls('ponytail'), tied = 2 * (LOCKS.ponytail.segments + 1) * LOCKS.ponytail.curls * LOCKS.ponytail.each;
  assert.equal(head.length, p.length / 3);
  assert.ok(head.subarray(0, tied).every((v) => v === 1));
  for (let i = tied; i < head.length; i++) assert.ok(p[3 * i + 1] > 1.7 ? head[i] === 1 : p[3 * i + 1] < 1.52 ? head[i] < 0.5 : head[i] > 0 && head[i] <= 1);
  assert.equal(buildCurls('topknot').head, null);
});
