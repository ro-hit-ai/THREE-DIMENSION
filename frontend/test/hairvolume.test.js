// The volume of the photo hair, checked the way the backend measures a photo: the built hair and the shipped head are seen from a camera at arm's
// length, cut into hair.py's window (50 pixels per eye distance), cleaned as hair.py cleans its mask, and measured with its numbers (side, volume,
// outline). Drawn measurements only, no photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EDGE_HAIRS, FLYAWAYS, HEAD_TOP, SEEN, buildHair, curveOf, fuzzOf, hairRise, setPhotoStyle, skinAlong } from '../src/avatar/hairStyles.js';

const EYE = 0.065, EYE_Y = 1.6845, EYE_Z = 0.11, CAMERA = 0.65; // metres; the camera this far in front of the eyes
const view = (p) => { const k = CAMERA / (EYE_Z + CAMERA - p[2]); return [p[0] * k, EYE_Y + (p[1] - EYE_Y) * k]; };

/** The shipped head's skin as points: every triangle filled, so its outline has no gaps. */
function headPoints() {
  const b = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url)), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString());
  const bin = b.subarray(20 + l + 8), prim = j.meshes[j.nodes.find((n) => n.name === 'head').mesh].primitives[0];
  const at = (a) => { const v = j.bufferViews[a.bufferView]; return (v.byteOffset ?? 0) + (a.byteOffset ?? 0); };
  const pa = j.accessors[prim.attributes.POSITION], po = at(pa), stride = j.bufferViews[pa.bufferView].byteStride ?? 12;
  const p = (i) => [0, 1, 2].map((k) => bin.readFloatLE(po + i * stride + 4 * k));
  const ia = j.accessors[prim.indices], io = at(ia), idx = (i) => (ia.componentType === 5125 ? bin.readUInt32LE(io + 4 * i) : bin.readUInt16LE(io + 2 * i));
  const out = [];
  for (let t = 0; t < ia.count; t += 3) {
    const [a, c, e] = [0, 1, 2].map((k) => p(idx(t + k)));
    for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) out.push(view([0, 1, 2].map((k) => (a[k] * u + c[k] * v + e[k] * (6 - u - v)) / 6)));
  }
  return out;
}
const HEAD = headPoints();

// hair.py's window, in eye distances: x to the right, y down from the eyes
const PX = 50, X0 = -2.4, Y0 = -3.4, W = 4.8 * PX, H = 5.6 * PX;
const disc = (r) => { const o = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) o.push(y * W + x); return o; };
function grow(a, d, keep) { // keep: erode (a pixel stays only if all around it are set); otherwise dilate
  const o = new Uint8Array(a.length);
  for (let r = 6; r < H - 6; r++) for (let c = 6; c < W - 6; c++) { const i = r * W + c; let v = keep ? 1 : 0; for (const k of d) if (keep ? !a[i + k] : a[i + k]) { v = 1 - v; break; } o[i] = v; }
  return o;
}
/** hair.py's numbers for the person seen from the camera: hair (if any) and head. */
function measured(hair) {
  const n = new Uint8Array(W * H);
  const add = ([x, y]) => { const c = Math.floor((x / EYE - X0) * PX), r = Math.floor(((EYE_Y - y) / EYE - Y0) * PX); if (c >= 0 && c < W && r >= 0 && r < H) n[r * W + c] = Math.min(9, n[r * W + c] + 1); };
  HEAD.forEach(add);
  if (hair) for (let i = 0; i < hair.positions.length; i += 3) add(view([hair.positions[i], hair.positions[i + 1], hair.positions[i + 2]]));
  let m = n.map((v) => (v >= 2 ? 1 : 0));
  const small = disc(3), big = disc(5);
  m = grow(grow(m, small, false), small, true); // closed: no holes between the strands (hair.py: a disc of 0.1)
  m = grow(grow(m, big, true), big, false); // opened: single loose hairs do not count (hair.py: a disc of 0.2)
  const row = (v) => Math.round((v - Y0) * PX), col = (v) => Math.round((v - X0) * PX), median = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  const half = (y0, y1) => { const w = []; for (let r = row(y0); r < row(y1); r++) { const on = []; for (let c = col(-1.9); c < col(1.9); c++) if (m[r * W + c]) on.push(c); if (on.length) w.push((on.at(-1) - on[0] + 1) / 2 / PX); } return median(w); };
  const outline = [-75, -50, -25, 0, 25, 50, 75].map((deg) => median([-8, -4, 0, 4, 8].map((da) => {
    const a = (deg + da) / 57.2958; let far = null;
    for (let s = 0.5; s < 2.2; s += 0.5 / PX) { if (m[row(-0.6 - s * Math.cos(a)) * W + col(s * Math.sin(a))]) far = s; else if (far !== null && s - far > 0.15) break; }
    return far;
  })));
  return { side: half(-0.8, -0.6), volume: half(-1.35, -1.15), outline, temple: half(-0.5, -0.3) };
}
const hairOf = (m) => { setPhotoStyle(m); const h = buildHair('photo'); setPhotoStyle(null); return h; };

// drawn measurements of four heads of hair, from lying close to full and wide at the sides
const BASE = { line: [1.1, 1.1, 1.0, 0.85], top: 1.82, low: -0.5, soft: 0.08, light: 15 };
const HEADS = [
  { ...BASE, volume: 1.0, side: 1.14, outline: [1.2, 1.25, 1.25, 1.25, 1.25, 1.25, 1.2] },
  { ...BASE, volume: 1.15, side: 1.2, outline: [1.28, 1.35, 1.35, 1.33, 1.35, 1.35, 1.28] },
  { ...BASE, volume: 1.25, side: 1.32, outline: [1.42, 1.45, 1.42, 1.38, 1.42, 1.45, 1.42] },
  { ...BASE, volume: 1.35, side: 1.45, outline: [1.55, 1.58, 1.5, 1.45, 1.5, 1.58, 1.55] },
];

test('hair volume: the shipped head without hair, seen from the camera, measures what hair.py takes for a head without hair', () => {
  const bare = measured(null);
  assert.ok(Math.abs(bare.side - 1.1) < 0.03, `side ${bare.side}`);
  assert.ok(Math.abs(bare.volume - 0.9) < 0.08, `volume ${bare.volume}`);
  // the sides of the head, 11 cm behind the eyes, look this much smaller than the eyes from there
  assert.ok(Math.abs(CAMERA / (CAMERA + 0.1) - SEEN) < 0.02);
});

test('hair volume: the avatar\'s hair measures as wide and as high as the hair it was built from', () => {
  for (const m of HEADS) {
    const got = measured(hairOf(m)), say = `asked ${JSON.stringify({ side: m.side, volume: m.volume, outline: m.outline })}, got ${JSON.stringify(got)}`;
    assert.ok(Math.abs(got.side - m.side) < 0.07, say);
    assert.ok(Math.abs(got.volume - m.volume) < 0.1, say);
    m.outline.forEach((v, i) => assert.ok(Math.abs(got.outline[i] - v) < 0.1, `${say} (direction ${i})`));
  }
});

test('hair volume: full hair beside the forehead stays full down the temples, and fuller hair is wider everywhere', () => {
  const got = HEADS.map((m) => measured(hairOf(m)));
  for (let i = 1; i < got.length; i++) {
    assert.ok(got[i].side > got[i - 1].side && got[i].temple >= got[i - 1].temple, JSON.stringify(got));
    assert.ok(got[i].outline.every((v, k) => v > got[i - 1].outline[k] - 0.03), JSON.stringify(got));
  }
  assert.ok(got[3].temple > got[0].temple + 0.15, `temples ${got[0].temple} and ${got[3].temple}`);
});

test('hair volume: hair combed back close to the head stays close to it', () => {
  const back = { line: [1.11, 1.15, 1.13, 0.98], outline: [1.15, 1.19, 1.2, null, 1.1, 1.22, 1.19], volume: 1, side: 1.15, low: 0.18, soft: 0.1, color: [21, 3.6, 5.7], light: 18.6, comb: [72, -37, -40, 12, null], contrast: 6.4 };
  const got = measured(hairOf(back));
  assert.ok(got.side < back.side + 0.1, JSON.stringify(got));
  // (where the photo's outline is inside that of a head without hair, the hair cannot follow it: it starts on the skin)
  back.outline.forEach((v, i) => v !== null && assert.ok(got.outline[i] < Math.max(v, 1.15) + 0.1, `${JSON.stringify(got)} (direction ${i})`));
});

/** Strands as { root, pts, hairs }: the middle line of every ribbon and how many hairs it stands for at the root. */
const strandsOf = (h) => {
  const n = h.positions.length / 6 / h.strands, p = h.positions;
  return Array.from({ length: h.strands }, (_, i) => ({ hairs: h.hairs[2 * i * n], pts: Array.from({ length: n }, (_, k) => [0, 1, 2].map((c) => (p[6 * (i * n + k) + c] + p[6 * (i * n + k) + 3 + c]) / 2)) }));
};
/** Metres off the skin (HEAD_SKIN's surface), along the line from the middle of the head. */
const offSkin = (p) => { const { c, r } = HEAD_TOP, q = p.map((v, k) => (v - c[k]) / r[k]), l = Math.hypot(...q), d = q.map((v) => v / l); return (l - skinAlong(d)) * Math.hypot(...d.map((v, k) => v * r[k])); };

test('hair edges: loose hairs bend back to the hair instead of standing out like bristles', () => {
  const all = strandsOf(hairOf(HEADS[0])), loose = all.slice(-(FLYAWAYS + EDGE_HAIRS), -EDGE_HAIRS); // built last: the loose hairs, then the hairline's
  assert.ok(loose.length === FLYAWAYS && loose.every((s) => s.hairs === 1));
  const thick = all.slice(0, -(FLYAWAYS + EDGE_HAIRS)).reduce((m, s) => Math.max(m, ...s.pts.map(offSkin)), 0);
  for (const s of loose) assert.ok(Math.max(...s.pts.map(offSkin)) < thick + 0.008, `${Math.max(...s.pts.map(offSkin))} against ${thick}`);
  const falls = loose.filter((s) => { const o = s.pts.map(offSkin); return o.at(-1) < Math.max(...o) + 1e-6 && o.indexOf(Math.max(...o)) < o.length - 1; }).length;
  assert.ok(falls > 0.6 * loose.length, `${falls} of ${loose.length} bend back`);
});

test('hair edges: at the forehead the hair starts thin and fine and gets full further up', () => {
  setPhotoStyle(HEADS[0]);
  const line = curveOf('photo')[0][0], front = strandsOf(buildHair('photo')).filter((s) => Math.abs(s.pts[0][0]) < 0.015 && s.pts[0][2] > 0.08);
  setPhotoStyle(null);
  const between = (a, b) => front.filter((s) => s.pts[0][1] - line >= a && s.pts[0][1] - line < b), tufts = (l) => l.filter((s) => s.hairs > 1);
  const low = tufts(between(0, 0.007)), high = tufts(between(0.014, 0.021)), mean = (l) => l.reduce((n, s) => n + s.hairs, 0) / l.length;
  assert.ok(low.length > 0 && low.length < 0.5 * high.length, `${low.length} tufts at the edge, ${high.length} above it`);
  assert.ok(mean(low) < 0.75 * mean(high), `${mean(low)} hairs in a tuft at the edge, ${mean(high)} above it`);
  const single = between(-0.004, 0.004).filter((s) => s.hairs === 1).length;
  assert.ok(single > 40, `${single} single short hairs at the edge`);
});

test('hair edges: the short hair at the sides goes further down than the long hair, so it ends in a taper', () => {
  for (const m of HEADS) { setPhotoStyle(m); assert.ok(fuzzOf('photo').sideRise < hairRise('photo', [1, 0, 0]) - 0.01); }
  setPhotoStyle(null);
});

test('hair combed back: the short hair under the strands starts behind the hairline, so the strands make the edge; hair combed forward keeps it at the line', () => {
  setPhotoStyle({ ...HEADS[0], line: [1.1, 1.1, 1.05, 1.0] }); assert.ok(fuzzOf('photo').behind >= 0.003 && fuzzOf('photo').behind <= 0.008);
  setPhotoStyle({ ...BASE, line: [0.7, 0.7, 0.7, 0.6], volume: 1.1, side: 1.2 }); assert.equal(fuzzOf('photo').behind, 0);
  setPhotoStyle(null);
});
