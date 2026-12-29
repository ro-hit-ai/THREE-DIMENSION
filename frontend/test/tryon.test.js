// Magic Mirror (src/tryon/): the maths that places glasses and earrings on a tracked face, the pieces' shapes, and the canonical face they sit on.
// No browser and no camera: the transforms here are made up, as the tracker would give them. tools/render-tryon.mjs checks the real thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CANON } from '../src/tryon/faceCanon.js';
import { NECK_PIVOT, apply, bodyMatrix, compose, coverCrop, createPoseFilter, createSwing, decompose, faceSamples, facetGlints, jitter, lightFrom, project, roomMap } from '../src/tryon/pose.js';
import { AUREL, CATALOG, HEAD, KINDS, LYRA, MIRA, aurelLens, buildAurel, buildLyra, buildMira, findItem, gem, insideHead, insideNeck, lyraPath, pathLength, pear, tube } from '../src/tryon/items.js';
import { readCanon } from '../tools/make-face-canon.mjs';
import fs from 'node:fs';

const P = (id) => CANON.points.slice(3 * id, 3 * id + 3);
const turnY = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]; // column-major
const mulM = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const at = (m, t) => { const o = m.slice(); o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; return o; };

test('the canonical face is the one in the tracker\'s own model file, 468 points and 898 triangles facing out', () => {
  assert.equal(CANON.points.length, 468 * 3); assert.equal(CANON.triangles.length, 898 * 3);
  assert.deepEqual(readCanon(fs.readFileSync(new URL('../public/models/face-tracker/face_landmarker.task', import.meta.url))), { points: [...CANON.points], triangles: [...CANON.triangles] });
  assert.ok(P(1)[2] > 7 && Math.abs(P(1)[0]) < 1e-6, 'the nose tip is in front, in the middle');
  assert.ok(P(263)[0] > 4 && P(33)[0] < -4, 'the face\'s own left eye (263) is at +x');
  // facing out: summed over the face, the triangles' normals point forwards (+z)
  let nz = 0;
  for (let i = 0; i < CANON.triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => P(CANON.triangles[i + k])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    nz += u[0] * w[1] - u[1] * w[0];
  }
  assert.ok(nz > 0);
});

test('a transform taken apart and put together again is the same', () => {
  const m = at(mulM(turnY(0.6), [1.08, 0, 0, 0, 0, 1.08, 0, 0, 0, 0, 1.08, 0, 0, 0, 0, 1]), [3, -2, -48]);
  const d = decompose(m);
  assert.ok(Math.abs(d.s - 1.08) < 1e-9);
  compose(d).forEach((v, i) => assert.ok(Math.abs(v - m[i]) < 1e-9, `${i}: ${v} vs ${m[i]}`));
});

test('a point is projected where a camera of the tracker\'s field of view sees it', () => {
  assert.deepEqual(project([0, 0, -50], 4 / 3), [0.5, 0.5]);
  const top = project([0, 50 * Math.tan((31.5 * Math.PI) / 180), -50], 4 / 3);
  assert.ok(Math.abs(top[1]) < 1e-9, 'the top of the picture is 31.5 degrees up');
  const right = project([10, 0, -50], 16 / 9);
  assert.ok(right[0] > 0.5, 'x to the right of the picture');
});

test('cover: a picture fills the screen, cut at the sides or at the top and bottom, centred', () => {
  assert.deepEqual(coverCrop(16 / 9, 16 / 9), [0, 0, 1, 1]);
  const tall = coverCrop(16 / 9, 9 / 19.5); // a landscape camera on a phone held upright
  assert.ok(Math.abs(tall[0] + tall[2] - 1) < 1e-9 && tall[1] === 0 && tall[3] === 1 && tall[2] - tall[0] < 0.3);
  const wide = coverCrop(3 / 4, 16 / 9);
  assert.ok(wide[0] === 0 && wide[2] === 1 && Math.abs(wide[1] + wide[3] - 1) < 1e-9);
});

test('the smoothing keeps a still face still and follows a moving face closely', () => {
  let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2; };
  const f = createPoseFilter(), base = at(turnY(0.1), [0, 0, -50]);
  let rawJitter = 0, outJitter = 0, last = null;
  for (let i = 0; i < 90; i++) { // the tracker's shake: half a millimetre and a few hundredths of a degree
    const m = at(mulM(turnY(0.1 + noise() * 0.004), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), [noise() * 0.05, noise() * 0.05, -50 + noise() * 0.15]);
    const o = f.update(m, 1 / 30);
    if (i > 30) { rawJitter += Math.abs(m[12] - base[12]) + Math.abs(m[8] - base[8]); if (last) outJitter += Math.abs(o[12] - last[12]) + Math.abs(o[8] - last[8]); }
    last = o;
  }
  assert.ok(outJitter < rawJitter * 0.35, `shake ${outJitter.toFixed(3)} after smoothing vs ${rawJitter.toFixed(3)}`);
  // a quick turn of the head: half a radian in a third of a second; the smoothed face is close behind within a few frames
  const g = createPoseFilter(); let o;
  for (let i = 0; i <= 10; i++) o = g.update(at(turnY(0.5 * Math.min(1, i / 10)), [0, 0, -50]), 1 / 30);
  for (let i = 0; i < 4; i++) o = g.update(at(turnY(0.5), [0, 0, -50]), 1 / 30);
  const yaw = Math.atan2(o[8], o[10]);
  assert.ok(yaw > 0.45, `turned ${yaw.toFixed(3)} of 0.5`);
  assert.equal(g.update(null, 1 / 30), null, 'no face, nothing');
});

test('the light: a face lit from its own left gets a main lamp from that side; a dim room dims the shine', () => {
  const skin = (v) => [v * 1.3, v * 0.95, v * 0.72];
  const side = lightFrom({ left: skin(0.5), right: skin(0.12), top: skin(0.3), bottom: skin(0.28), all: [0.2, 0.2, 0.2] });
  assert.ok(side.key[0] > 0.4, `key ${side.key}`);
  const even = lightFrom({ left: skin(0.3), right: skin(0.3), top: skin(0.3), bottom: skin(0.3), all: [0.3, 0.3, 0.3] });
  assert.ok(Math.abs(even.key[0]) < 0.05 && even.around > side.around, 'even light: from the front, and more of it all round');
  const dim = lightFrom({ left: skin(0.03), right: skin(0.03), top: skin(0.03), bottom: skin(0.03), all: [0.02, 0.02, 0.02] });
  assert.ok(dim.exposure < even.exposure);
  const tint = lightFrom({ left: [0.4, 0.3, 0.3], right: [0.4, 0.3, 0.3], top: [0.4, 0.3, 0.3], bottom: [0.4, 0.3, 0.3], all: [0.3, 0.3, 0.3] }).tint;
  assert.ok(tint.every((c) => c > 0.6 && c <= 1), 'the tint stays near white');
});

test('the light is sampled from the face where the landmarks are', () => {
  const w = 40, h = 30, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = 4 * (y * w + x), v = x >= w / 2 ? 230 : 40; rgba[k] = rgba[k + 1] = rgba[k + 2] = v; rgba[k + 3] = 255; }
  const lm = []; for (let i = 0; i < 478; i++) lm.push({ x: 0.5, y: 0.5 });
  for (const id of [425, 411, 280, 454]) lm[id] = { x: 0.8, y: 0.5 }; for (const id of [205, 187, 50, 234]) lm[id] = { x: 0.2, y: 0.5 };
  const s = faceSamples(rgba, w, h, lm);
  assert.ok(s.left[0] > 0.5 && s.right[0] < 0.1, 'the face\'s own left is at the right of the picture');
});

test('a drop earring hangs straight down, swings when the head moves, and settles', () => {
  const s = createSwing({ length: 1.5 });
  let b = s.step([0, 0, 0], 1 / 30);
  assert.deepEqual(b, [0, -1.5, 0]);
  for (let i = 0; i < 30; i++) b = s.step([0, 0, 0], 1 / 30);
  assert.ok(Math.abs(b[0]) < 1e-6 && Math.abs(b[1] + 1.5) < 1e-6);
  // the head moves 4 cm to the right in a tenth of a second and stops: the stone lags, swings past and comes to rest under the stud
  let most = 0;
  for (let i = 1; i <= 3; i++) { b = s.step([4 * i / 3, 0, 0], 1 / 30); }
  for (let i = 0; i < 90; i++) { b = s.step([4, 0, 0], 1 / 30); most = Math.max(most, Math.abs(b[0] - 4)); assert.ok(Math.abs(Math.hypot(b[0] - 4, b[1], b[2]) - 1.5) < 1e-6, 'it stays on its link'); }
  assert.ok(most > 0.3, `it swung ${most.toFixed(2)} cm`);
  b = s.step([4, 0, 0], 2);
  for (let i = 0; i < 60; i++) b = s.step([4, 0, 0], 1 / 30);
  assert.ok(Math.abs(b[0] - 4) < 0.02, `settled at ${b[0].toFixed(3)}`);
  // flung hard, it never goes further out than its limit
  const t = createSwing({ length: 1.5, most: 1.1 }); t.step([0, 0, 0], 1 / 60);
  for (let i = 0; i < 20; i++) { const q = t.step([i * 3, 0, 0], 1 / 60); const ang = Math.acos(-(q[1]) / 1.5); assert.ok(ang <= 1.1 + 1e-6, `angle ${ang}`); }
});

test('the catalogue: one pair of glasses in four finishes, one pair of earrings, one necklace, one ring and one watch in three each, every id different', () => {
  assert.deepEqual(KINDS, ['glasses', 'earrings', 'necklaces', 'rings', 'watches']);
  assert.ok(CATALOG.rings.length === 3 && CATALOG.rings.every((i) => i.name === 'Sol') && CATALOG.watches.length === 3 && CATALOG.watches.every((i) => i.name === 'Tide'));
  assert.ok(CATALOG.necklaces.length === 3 && CATALOG.necklaces.every((i) => i.name === 'Lyra'));
  const ids = KINDS.flatMap((k) => CATALOG[k].map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(findItem('mira-ruby').kind, 'earrings');
  assert.equal(findItem('nope'), null);
  assert.ok(CATALOG.glasses.every((i) => i.name.startsWith('Aurel')) && CATALOG.earrings.every((i) => i.name === 'Mira'));
});

// the height of the canonical face's surface under a point, looking along -z (-Infinity where the face is not)
function faceZ(x, y) {
  let best = -Infinity; const T = CANON.triangles;
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => P(T[i + k])), d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l3 = 1 - l1 - l2;
    if (l1 >= 0 && l2 >= 0 && l3 >= 0) best = Math.max(best, l1 * a[2] + l2 * b[2] + l3 * c[2]);
  }
  return best;
}
const points = (part) => Array.from({ length: part.position.length / 3 }, (_, i) => part.position.slice(3 * i, 3 * i + 3));

test('Aurel sits in front of the face: frame and lenses clear of the skin, pads just off the nose, the lens in front of the eye', () => {
  const a = buildAurel();
  for (const [name, part, gap] of [['frame', a.metal, 0.2], ['lens', a.lens, 0.5], ['pad', a.pad, 0.03]]) {
    let least = Infinity; for (const [x, y, z] of points(part)) { const f = faceZ(x, y); if (f > -Infinity) least = Math.min(least, z - f); }
    assert.ok(least >= gap, `${name}: ${least.toFixed(3)} cm from the face`);
  }
  let pads = Infinity; for (const [x, y, z] of points(a.pad)) { const f = faceZ(x, y); if (f > -Infinity) pads = Math.min(pads, z - f); }
  assert.ok(pads < 0.2, `the pads rest on the nose (${pads.toFixed(3)} cm off)`);
  const pupil = [(P(386)[0] + P(374)[0]) / 2, (P(386)[1] + P(374)[1]) / 2, P(386)[2]]; // the face's own left eye, behind the lens at +x
  const lensZ = AUREL.frontZ - AUREL.curve * pupil[0] ** 2;
  assert.ok(lensZ - pupil[2] > 1 && lensZ - pupil[2] < 1.9, `the lens is ${(lensZ - pupil[2]).toFixed(2)} cm in front of the eye`);
  // the pupil is inside the lens, a little above its middle
  const rim = aurelLens(72).filter((p) => p[0] > 0), ys = rim.map((p) => p[1]), xs = rim.map((p) => p[0]);
  assert.ok(pupil[0] > Math.min(...xs) + 1 && pupil[0] < Math.max(...xs) - 1 && pupil[1] > (Math.min(...ys) + Math.max(...ys)) / 2);
});

test('Aurel is the size of real glasses and the same on both sides', () => {
  const a = buildAurel(), xs = points(a.metal).filter((p) => p[2] > 3.5).map((p) => p[0]);
  const front = Math.max(...xs) - Math.min(...xs);
  assert.ok(front > 12.8 && front < 14.2, `front ${front.toFixed(2)} cm wide`);
  const lens = aurelLens(72), w = Math.max(...lens.map((p) => p[0])) - Math.min(...lens.map((p) => p[0])), bridge = 2 * Math.min(...lens.map((p) => p[0]));
  assert.ok(w > 4.6 && w < 5.0 && bridge > 1.7 && bridge < 2.3, `lens ${w.toFixed(2)}, bridge ${bridge.toFixed(2)}`);
  const sum = points(a.metal).reduce((s, p) => s + p[0], 0);
  assert.ok(Math.abs(sum) < 1e-6, 'mirrored');
});

test('the temples run outside the head and the face\'s edge; their ends go behind the ear, inside what hides them', () => {
  const a = buildAurel();
  for (const p of points(a.metal)) assert.ok(!insideHead(p), `the frame is not inside the head at ${p.map((v) => v.toFixed(2))}`);
  for (const id of [127, 356, 34, 264]) { const [x, , z] = P(id), at = points(a.metal).filter((p) => Math.abs(p[2] - z) < 0.4 && Math.sign(p[0]) === Math.sign(x)); if (at.length) assert.ok(Math.min(...at.map((p) => Math.abs(p[0]))) > Math.abs(x), `temple outside landmark ${id}`); }
  const tipEnd = points(a.tip).reduce((b, p) => (p[2] < b[2] ? p : b));
  assert.ok(tipEnd[2] < -4.5, 'the ends reach behind the ear');
});

test('the egg that hides the back of the head stays behind the face and inside the head\'s edge', () => {
  for (let i = 0; i < 468; i++) { const p = P(i); if (Math.abs(p[0]) < 6.5 && p[2] > 0) assert.ok(!insideHead([p[0], p[1], p[2] - 0.15]), `face point ${i} is in front of it`); }
  for (const id of [127, 356, 234, 454]) assert.ok(!insideHead(P(id)), 'the face\'s edge is outside it, so nothing on the near side is cut off');
  assert.ok(insideHead([0, 2, -8]), 'the back of the head is inside it');
  assert.ok(HEAD.radii[0] < Math.abs(P(127)[0]));
});

test('Mira hangs from the lobe behind the face\'s edge; the stone is a cut stone, the size of a real one', () => {
  assert.ok(MIRA.lobe[0] > Math.abs(P(93)[0]) && MIRA.lobe[2] < P(93)[2] && MIRA.lobe[1] < P(234)[1]);
  assert.ok(!insideHead(MIRA.lobe));
  const m = buildMira(), stone = points(m.drop.stone), ys = stone.map((p) => p[1]), xs = stone.map((p) => p[0]);
  assert.ok(Math.max(...ys) < m.pivot[1] - 0.4, 'the stone hangs under its link');
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - MIRA.stoneLength) < 0.15 && Math.abs(Math.max(...xs) - Math.min(...xs) - MIRA.stoneWidth) < 0.12);
  assert.equal(m.drop.stone.flat, true);
});

test('the shapes face outwards (their lighting depends on it)', () => {
  const outwards = (part, centre) => {
    const p = points(part); let ok = 0, all = 0;
    for (let i = 0; i < part.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p[part.index[i + k]]), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], mid = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3 - centre(mid0(a, b, c))[k]);
      if (Math.hypot(...n) < 1e-12) continue;
      all++; if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] > 0) ok++;
    }
    return ok / all;
  };
  const mid0 = (a, b, c) => [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
  const path = [[0, 0, 0], [1, 0.2, 0], [2, 0.1, 0.3], [3, -0.2, 0.2]];
  const nearest = (q) => { // the nearest point on the path
    let best = null, bd = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], d = path[i + 1].map((v, k) => v - a[k]), t = Math.max(0, Math.min(1, d.reduce((s, v, k) => s + v * (q[k] - a[k]), 0) / d.reduce((s, v) => s + v * v, 0)));
      const p = a.map((v, k) => v + d[k] * t), dist = Math.hypot(...p.map((v, k) => v - q[k])); if (dist < bd) { bd = dist; best = p; }
    }
    return best;
  };
  assert.ok(outwards(tube(path, 0.1, { caps: false }), nearest) > 0.95, 'a tube');
  const g = gem(pear(1.2, 0.8), 0.5);
  assert.ok(outwards(g, () => [0, -0.05, 0]) > 0.95, 'a cut stone');
});

test('the tracker\'s depth wobble does not make the glasses grow and shrink, and turns are followed closely', () => {
  let seed = 11; const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2; };
  const frameAt = (yaw, z) => { const s = -z / 50, m = turnY(yaw).map((v, k) => (k < 12 && k % 4 < 3 ? v * s : v)); m[14] = z; return m; }; // depth and size wobble together: the face looks the same
  const width = (m) => (project(apply(m, [6.5, 3, 4]), 4 / 3)[0] - project(apply(m, [-6.5, 3, 4]), 4 / 3)[0]) * 960;
  const f = createPoseFilter(), widths = [];
  for (let i = 0; i < 120; i++) widths.push(width(f.update(frameAt(0, -50 + noise() * 0.8), 1 / 30)));
  const wobble = jitter(widths.slice(30).map((w) => [w, 0]));
  assert.ok(wobble < 0.02, `the frame's width wobbles ${wobble.toFixed(3)} px`);
  // a head turning to and fro (half a radian, about a third of a turn a second): the drawn bridge stays within a few pixels of the face
  const g = createPoseFilter(); let lag = 0;
  for (let i = 0; i < 150; i++) {
    const m = frameAt(0.5 * Math.sin(2 * i / 30), -50), o = g.update(m, 1 / 30), p = (x) => project(apply(x, [0, 3.9, 5.84]), 4 / 3).map((c, k) => c * (k ? 720 : 960));
    if (i > 20) lag = Math.max(lag, Math.hypot(p(o)[0] - p(m)[0], p(o)[1] - p(m)[1]));
  }
  assert.ok(lag < 8, `at most ${lag.toFixed(1)} px behind on a 960 px wide picture`);
});

test('a facet glints when it mirrors a lamp into the camera, and not when it is turned away', () => {
  const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -40, 1]; // a stone 40 cm in front of the camera, facing it
  const front = { dir: [0, 0, 1], power: 1 }; // a lamp by the camera
  assert.equal(facetGlints([[0, 0, 0]], [[0, 0, 1]], m, [front]).length, 1);
  assert.equal(facetGlints([[0, 0, 0]], [[0, 0, -1]], m, [front]).length, 0, 'a facet facing away');
  assert.equal(facetGlints([[0, 0, 0]], [[0.6, 0, 0.8]], m, [front]).length, 0, 'a tilted facet sends the lamp elsewhere');
  const tilted = facetGlints([[0, 0, 0]], [[0.6, 0, 0.8]].map((n) => n), m, [{ dir: [0.96, 0, 0.28], power: 1 }]);
  assert.equal(tilted.length, 1, 'but a lamp off to that side glints in it');
  assert.equal(jitter([[0, 0], [0, 0], [3, 4]]), Math.sqrt(12.5));
});

test('the reflected room: the camera\'s picture behind the person, its lamp as a bright patch where it is', () => {
  const pw = 8, ph = 4, rgba = new Uint8ClampedArray(pw * ph * 4);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const k = 4 * (y * pw + x); rgba[k] = x < pw / 2 ? 200 : 20; rgba[k + 1] = 60; rgba[k + 2] = 60; rgba[k + 3] = 255; } // red on the picture's left
  const w = 64, h = 32, map = roomMap(rgba, pw, ph, [{ dir: [0.6, 0.3, 0.74], power: 8, width: 0.25 }], w, h);
  assert.equal(map.length, w * h * 4);
  const at = (d) => { const lat = Math.asin(d[1]), lon = Math.atan2(d[2], d[0]), i = Math.min(w - 1, Math.floor((lon / (2 * Math.PI) + 0.5) * w)), j = Math.min(h - 1, Math.floor((lat / Math.PI + 0.5) * h)); return [...map.slice(4 * (j * w + i), 4 * (j * w + i) + 3)]; };
  const lamp = at([0.6, 0.3, 0.74]), away = at([-0.6, 0.3, 0.74]);
  assert.ok(lamp[0] > 5 && away[0] < 1, `the lamp ${lamp[0].toFixed(2)}, elsewhere ${away[0].toFixed(2)}`);
  const behindLeft = at([-0.5, 0, -0.86]), behindRight = at([0.5, 0, -0.86]);
  assert.ok(behindLeft[0] > behindRight[0] * 3, 'behind the person, the picture\'s left is to the left');
  assert.ok(at([0, 0.95, -0.3])[1] > at([0, -0.95, -0.3])[1], 'lighter above than below');
});

test('on a slow computer the earring does not fly up when the head has jumped between two frames', () => {
  const s = createSwing({ length: 1.6 }); s.step([0, 0, 0], 1 / 30);
  let b; for (let i = 1; i <= 6; i++) b = s.step([i * 6, 0, 0], 0.4); // 6 cm between frames that come 0.4 s apart
  const up = Math.acos(-(b[1]) / 1.6);
  assert.ok(up < 0.35, `it hangs ${up.toFixed(2)} radians from straight down`);
});

test('Lyra is a 45 cm chain round the base of the neck, lowest in front, behind the neck at the back', () => {
  const l = buildLyra();
  assert.ok(l.length > 42 && l.length < 47, `${l.length.toFixed(1)} cm long`);
  assert.ok(Math.abs(pathLength(lyraPath(480)) - l.length) < 1e-9);
  const ys = l.path.map((p) => p[1]), lowest = l.path[ys.indexOf(Math.min(...ys))];
  assert.ok(Math.abs(lowest[0]) < 0.3 && lowest[2] > LYRA.neck.z + LYRA.neck.rz, 'the lowest point is in front, in the middle');
  assert.ok(lowest[1] < P(152)[1] - 9, `it hangs ${(P(152)[1] - lowest[1]).toFixed(1)} cm under the chin`);
  for (const p of l.path) assert.ok(!insideNeck(p), `the chain lies on the neck, not inside it (${p.map((v) => v.toFixed(2))})`);
  const back = l.path.reduce((b, p) => (p[2] < b[2] ? p : b));
  assert.ok(back[2] < LYRA.neck.z - LYRA.neck.rz * 0.9 && back[1] > lowest[1] + 6, 'behind the neck it sits higher, where the neck hides it from the front');
  // the links: one every 1.3 mm, each turned a quarter from the last
  assert.ok(Math.abs(l.links.length - l.length / LYRA.link) < 2);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  assert.ok(Math.abs(dot(l.links[10].across, l.links[11].across)) < 0.2 && Math.abs(dot(l.links[10].along, l.links[10].across)) < 0.2);
  assert.ok(Math.abs(l.hang[0]) < 1e-6, 'the pendant hangs in the middle');
});

test('the neck stays where the head sits on it, and turns only a little when the head turns', () => {
  const straight = at(turnY(0), [0, 0, -50]), turned = at(turnY(0.6), [0, 0, -50]);
  const a = bodyMatrix(straight), b = bodyMatrix(turned);
  const throat = [0, -18.6, 2.7];
  apply(a, throat).forEach((v, i) => assert.ok(Math.abs(v - apply(straight, throat)[i]) < 1e-9, 'with the head straight, as the face'));
  const pa = apply(turned, NECK_PIVOT), pb = apply(b, NECK_PIVOT);
  pa.forEach((v, i) => assert.ok(Math.abs(v - pb[i]) < 1e-9, 'the head sits on it'));
  const yaw = Math.atan2(b[8], b[10]);
  assert.ok(yaw > 0.12 && yaw < 0.25, `the neck turned ${yaw.toFixed(2)} of the head's 0.6`);
  // the front of the chain moves far less than the chin when the head turns
  const chin = Math.hypot(...apply(turned, P(152)).map((v, i) => v - apply(straight, P(152))[i])), chain = Math.hypot(...apply(b, throat).map((v, i) => v - apply(a, throat)[i]));
  assert.ok(chain < chin * 0.6, `chin moves ${chin.toFixed(1)} cm, the chain's front ${chain.toFixed(1)} cm`);
});
