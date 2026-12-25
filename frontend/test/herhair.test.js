// Loose hair of Character > Female (src/avatar/herHair.js). Numbers only, no photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HER_HAIR, HIS_HAIR, buildHerHair, herStyleFromPhoto } from '../src/avatar/herHair.js';
import { HEAD_TOP, skinAlong } from '../src/avatar/hairStyles.js';
import { surfaceAt } from '../src/avatar/hairHang.js';
import { FEMALE_HAIR_STYLES } from '../src/avatar/spec.js';

const made = Object.fromEntries(Object.keys(HER_HAIR).map((s) => [s, buildHerHair(s)]));
/** The middle line of every strand: [[x, y, z], ...]. */
function lines(style) {
  const { positions: p, strands } = made[style], n = HER_HAIR[style].segments + 1, out = [];
  for (let s = 0; s < strands; s++) out.push(Array.from({ length: n }, (_, i) => [0, 1, 2].map((k) => (p[6 * (s * n + i) + k] + p[6 * (s * n + i) + 3 + k]) / 2)));
  return out;
}

test('her loose styles: complete arrays of finite numbers, the same every time', () => {
  for (const [s, h] of Object.entries(made)) {
    const v = h.positions.length / 3;
    assert.ok(FEMALE_HAIR_STYLES.includes(s));
    for (const [k, size] of [['normals', 3], ['along', 3], ['card', 3], ['shade', 1], ['silver', 1], ['hairs', 1], ['head', 1]]) { assert.equal(h[k].length, size * v, `${s} ${k}`); assert.ok(h[k].every(Number.isFinite), `${s} ${k}`); }
    assert.ok(h.positions.every(Number.isFinite) && h.indices.every((i) => i < v), s);
  }
  assert.deepEqual(buildHerHair('bob').positions, made.bob.positions);
});

test('no strand over the eyes, nose or mouth', () => {
  for (const s of Object.keys(made)) assert.equal(lines(s).flat().filter(([x, y, z]) => z > 0.07 && Math.abs(x) < 0.05 && y > 1.6 && y < 1.725).length, 0, s);
});

test('strands stay out of the head', () => {
  for (const s of Object.keys(made)) {
    const inside = lines(s).flat().filter((p) => {
      if (p[1] < 1.68) return false; // below: the jaw and the neck, not the skull
      const q = p.map((v, i) => (v - HEAD_TOP.c[i]) / HEAD_TOP.r[i]), l = Math.hypot(...q);
      return l < 0.985 * skinAlong(q.map((v) => v / l));
    });
    assert.equal(inside.length, 0, s);
  }
});

test('the top of the head is covered: no bare parting or crown', () => {
  for (const s of Object.keys(made)) {
    const cells = new Set(lines(s).flatMap((l) => l.slice(0, 8)).filter((p) => p[1] > 1.76).map((p) => `${Math.round(p[0] / 0.012)},${Math.round(p[2] / 0.012)}`));
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 7; z++) if (Math.hypot(x * 0.012 / 0.06, (z * 0.012 - 0.02) / 0.075) < 0.85) assert.ok(cells.has(`${x},${z}`), `${s}: bare at ${x * 0.012}, ${z * 0.012}`);
  }
});

test('lengths: a bob ends at the jaw, long hair on the chest and back; it lies on her, not in her', () => {
  const low = (s) => lines(s).map((l) => l.at(-1)[1]).sort((a, b) => a - b);
  assert.ok(low('bob')[0] > 1.54 && low('bob').at(-1) < 1.61);
  for (const s of ['long', 'longwavy']) {
    const ends = low(s), middle = ends[ends.length >> 1];
    assert.ok(ends[0] > 1.18 && middle < 1.31 && ends.at(-1) < 1.46, `${s}: ${ends[0]} ${middle} ${ends.at(-1)}`); // most of it on the chest and back; layers beside the face end higher, below the collar bone
    let deep = 0, all = 0;
    for (const [x, y, z] of lines(s).flat()) { if (y > 1.48) continue; const b = surfaceAt(x, y, 'her'); if (!b) continue; all++; if (z < b.front - 0.004 && z > b.back + 0.004) deep++; }
    assert.ok(deep / all < 0.01, `${s}: ${deep} of ${all} points in her body`);
    assert.ok(lines(s).some((l) => l.at(-1)[2] > 0.03) && lines(s).some((l) => l.at(-1)[2] < -0.08), `${s}: in front of the shoulders and behind`);
  }
});

test('wavy hair waves, straight hair does not', () => {
  const bends = (s) => { let sum = 0, n = 0; for (const l of lines(s)) { const f = l.filter((p) => p[1] < 1.5); for (let i = 1; i < f.length - 1; i++) { sum += Math.abs(f[i - 1][0] - 2 * f[i][0] + f[i + 1][0]) / Math.max(1e-6, (f[i - 1][1] - f[i + 1][1]) ** 2); n++; } } return sum / n; };
  assert.ok(bends('longwavy') > 3 * bends('long'), `${bends('longwavy')} against ${bends('long')}`);
});

test('her style from the photo', () => {
  const style = (m) => herStyleFromPhoto(m && { kind: 'hair', ...m }), oneWay = [70, 60, null, -60, -70], anyWay = [null, 20, null, null, null];
  assert.equal(style({ low: 1.58, comb: oneWay }), 'long');
  assert.equal(style({ low: 1.58, comb: anyWay }), 'longwavy');
  assert.equal(style({ low: 1.58 }), 'long');
  assert.equal(style({ low: 1.05, comb: anyWay }), 'bob');
  assert.equal(style({ low: 1.34, side: 1.8, comb: oneWay }), 'long'); // past the jaw
  assert.equal(style({ low: 0.04, side: 1.47, comb: anyWay }), 'longwavy'); // lost in a dark background, but wide beside the forehead
  assert.equal(style({ low: 0.04, side: 1.38, comb: oneWay }), 'ponytail');
  assert.equal(style({ low: -0.4, side: 1.6, comb: oneWay }), 'ponytail'); // big hair tied up
  assert.equal(style({ low: -0.4, comb: oneWay }), 'ponytail');
  for (const m of [null, undefined, {}, { low: null }, { low: NaN }]) assert.equal(style(m), 'ponytail');
  assert.equal(herStyleFromPhoto({ kind: 'bald' }), 'ponytail');
  for (let low = -1; low < 2; low += 0.1) assert.ok(FEMALE_HAIR_STYLES.includes(style({ low })));
});

test('her loose hair falls in locks: at the tips it stands in bundles with gaps between them, at the crown it does not', () => {
  for (const s of ['long', 'longwavy']) {
    // how uneven the hair is spread round her back, at a height: the share of narrow slices with less than half their part of the strands
    const thin = (from, to) => { const at = new Array(60).fill(0); for (const l of lines(s)) for (const [x, y, z] of l) if (y > from && y < to && z < -0.05 && Math.abs(x) < 0.066) at[Math.min(59, Math.floor((x + 0.066) / 0.0022))]++; const mean = at.reduce((a, b) => a + b) / 60; return at.reduce((a, v) => a + (v - mean) ** 2, 0) / 60 / mean ** 2; };
    assert.ok(thin(1.24, 1.3) > 1.5 * thin(1.66, 1.72), `${s}: ${thin(1.24, 1.3)} against ${thin(1.66, 1.72)}`);
  }
});

const his = Object.fromEntries(Object.keys(HIS_HAIR).map((s) => [s, buildHerHair(s, { figure: 'male' })]));
const count = (p, inside) => { let n = 0; for (let i = 0; i < p.length; i += 3) if (inside(p[i], p[i + 1], p[i + 2])) n++; return n; };

test('his longer cuts are his own: clear of the face, close to the head, each longer than the one before', () => {
  const low = (p) => { let m = 9; for (let i = 1; i < p.length; i += 3) m = Math.min(m, p[i]); return m; };
  for (const [s, h] of Object.entries(his)) {
    const p = h.positions;
    assert.ok(p.every(Number.isFinite), s);
    assert.equal(count(p, (x, y, z) => z > 0.07 && Math.abs(x) < 0.05 && y > 1.6 && y < 1.725), 0, `${s}: over the face`);
    assert.equal(count(p, (x, y) => y > 1.6 && Math.abs(x) > 0.135), 0, `${s}: stands out at the side`);
  }
  for (const s of ['long', 'longwavy']) assert.ok(low(his[s].positions) > low(made[s].positions) + 0.05, `${s}: shorter than hers`);
  const [wavy, bob, long] = ['wavy', 'bob', 'long'].map((s) => low(his[s].positions));
  assert.ok(wavy > bob && bob > 1.53 && long < bob - 0.08, `${wavy}, ${bob}, ${long}`);
});

test('his longer hair falls beside the face and covers the temples: not combed back like a mane with bare sides', () => {
  for (const [s, h] of Object.entries(his)) for (const side of [-1, 1]) assert.ok(count(h.positions, (x, y, z) => side * x > 0.06 && y > 1.71 && y < 1.74 && z > 0.02 && z < 0.06) > 200, `${s}: bare at the temple`);
});
