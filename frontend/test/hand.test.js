// Magic Mirror on the hand (step 5, src/tryon/hand.js): from a hand as the tracker would report it to where the ring and the watch go, and the
// shapes of Sol and Tide (src/tryon/items.js). No browser and no camera: the hands here are made up. tools/render-tryon.mjs checks the real thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FINGER_PER_PALM, RING_AT, armEdges, backOfHand, handPoints, handsAt, isLeft, ringFrame, segment, watchFrame, wristLine } from '../src/tryon/hand.js';
import { FOV_DEGREES } from '../src/tryon/pose.js';
import { CATALOG, HAND_KINDS, SOL, TIDE, band, buildSol, findItem, insideWrist, tideDial, tidePath, tidePin, tideStrap } from '../src/tryon/items.js';

// a right hand, flat, its back to the camera and its fingers up: seen from the camera, the thumb is on the left and the little finger on the right
const RIGHT = [[0, 0, 0], [-2.5, 2, 0.6], [-4, 4, 0.8], [-5, 6, 0.9], [-5.8, 7.5, 1], [-2.6, 8.5, 0], [-2.8, 12.5, -0.3], [-2.9, 14.8, -0.5], [-3, 16.6, -0.7],
  [-0.8, 8.9, 0], [-0.9, 13.4, -0.3], [-0.9, 16, -0.5], [-1, 18, -0.7], [1, 8.5, 0], [1.1, 12.6, -0.3], [1.2, 15, -0.5], [1.3, 16.8, -0.7],
  [2.7, 7.6, 0], [2.9, 10.8, -0.3], [3.1, 12.6, -0.5], [3.2, 14, -0.7]];
const ASPECT = 16 / 9, T = Math.tan((FOV_DEGREES * Math.PI) / 360);
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v), unit = (v) => v.map((c) => c / len(v));
const col = (m, c) => [m[4 * c], m[4 * c + 1], m[4 * c + 2]];

/** The tracker's report of a hand whose points are `cam` (camera space, cm): picture places with relative depth, and the true shape in metres. */
function report(cam, label) {
  const D = cam.map((p) => -p[2]), mid = [0, 5, 9, 13, 17].reduce((s, i) => s + D[i], 0) / 5, across = 2 * T * ASPECT;
  const image = cam.map(([x, y], i) => [0.5 + x / D[i] / across, 0.5 - y / D[i] / (2 * T), -((mid - D[i]) / mid) / across]);
  const c = cam.reduce((a, p) => a.map((v, k) => v + p[k] / cam.length), [0, 0, 0]);
  return { image, world: cam.map((p) => sub(p, c).map((v) => v / 100)), label };
}
const place = (pts, at, flip = 1) => pts.map(([x, y, z]) => [flip * x + at[0], y + at[1], z + at[2]]);

test('a hand\'s points are found again in the camera\'s space from what the tracker reports, to a few millimetres', () => {
  const cam = place(RIGHT, [3, -6, -42]), { points, palm, far } = handPoints(report(cam, 'Right'), ASPECT);
  assert.ok(Math.abs(far - 42) < 1.5, `distance ${far}`);
  assert.ok(Math.abs(palm - len(sub(RIGHT[5], RIGHT[17]))) < 1e-6);
  for (const i of [0, 5, 9, 13, 14, 17]) assert.ok(len(sub(points[i], cam[i])) < 0.9, `point ${i} off by ${len(sub(points[i], cam[i]))}`);
  // twice as far: the same hand, found twice as far
  assert.ok(Math.abs(handPoints(report(place(RIGHT, [3, -6, -84]), 'Right'), ASPECT).far - 84) < 3);
});

test('on the camera\'s own picture the tracker\'s "Left" is a left hand; on a mirrored one, a right hand', () => {
  assert.equal(isLeft('Right'), false); assert.equal(isLeft('Left'), true);
  assert.equal(isLeft('Right', true), true);
});

test('the back of the hand is found on the right side, for a right and a left hand, facing the camera or away', () => {
  const right = handPoints(report(place(RIGHT, [0, -5, -40]), 'Right'), ASPECT).points;
  assert.ok(backOfHand(right, false)[2] > 0.95, 'a right hand\'s back, towards the camera');
  const left = handPoints(report(place(RIGHT, [0, -5, -40], -1), 'Left'), ASPECT).points; // its mirror image: a left hand, its back to the camera
  assert.ok(backOfHand(left, true)[2] > 0.95, 'a left hand\'s back, towards the camera');
  // the same right hand turned round (the palm to the camera: x and z turned over): its back is away
  const turned = handPoints(report(RIGHT.map(([x, y, z]) => [-x, y - 5, -z - 40]), 'Right'), ASPECT).points;
  assert.ok(backOfHand(turned, false)[2] < -0.95, 'the palm to the camera');
});

test('Sol sits on the ring finger\'s first segment, its stone on the back of the hand, sized to the finger', () => {
  const cam = place(RIGHT, [0, -5, -40]), { points, palm } = handPoints(report(cam, 'Right'), ASPECT), { matrix, radius } = ringFrame(points, palm, false);
  const want = cam[13].map((v, i) => v + (cam[14][i] - v) * RING_AT);
  assert.ok(len(sub(matrix.slice(12, 15), want)) < 0.8, 'on the finger');
  assert.ok(unit(col(matrix, 2))[2] > 0.95, 'the stone towards the camera, on the back of the hand');
  assert.ok(unit(col(matrix, 1))[1] > 0.95, 'along the finger');
  assert.ok(Math.abs(radius - (FINGER_PER_PALM * palm) / 2) < 1e-9 && radius > 0.62 && radius < 1.1);
  assert.ok(Math.abs(len(col(matrix, 0)) - radius / SOL.inner) < 1e-6, 'scaled to the finger');
  // a left hand: the stone still on its back
  const l = handPoints(report(place(RIGHT, [0, -5, -40], -1), 'Left'), ASPECT);
  assert.ok(unit(col(ringFrame(l.points, l.palm, true).matrix, 2))[2] > 0.95);
});

test('Tide sits on the wrist above the hand, its dial on the back of the wrist and 12 o\'clock towards the little finger', () => {
  const cam = place(RIGHT, [0, -5, -40]), { points, palm } = handPoints(report(cam, 'Right'), ASPECT), { matrix, wrist } = watchFrame(points, palm, false);
  assert.ok(matrix[13] < cam[0][1] - 0.2 && matrix[13] > cam[0][1] - 1.5, 'just up the arm from the wrist point');
  assert.ok(Math.abs(len(col(matrix, 0)) - 1) < 1e-9, 'a watch at its own size, whatever the wrist');
  assert.ok(unit(col(matrix, 2))[2] > 0.95, 'the dial towards the camera');
  assert.ok(unit(col(matrix, 0))[0] > 0.9, 'a right hand from behind: the little finger is to the right');
  assert.ok(Math.abs(wrist.across * 2 - 0.86 * palm) < 1e-9 && wrist.deep < wrist.across);
  const l = handPoints(report(place(RIGHT, [0, -5, -40], -1), 'Left'), ASPECT), lw = watchFrame(l.points, l.palm, true).matrix;
  assert.ok(unit(col(lw, 2))[2] > 0.95 && unit(col(lw, 0))[0] < -0.9, 'a left hand: its little finger is to the left');
  // right-handed axes either way, so the dial is not drawn mirrored
  for (const m of [matrix, lw]) { const [x, y, z] = [0, 1, 2].map((c) => unit(col(m, c))); const c = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; assert.ok(c[0] * z[0] + c[1] * z[1] + c[2] * z[2] > 0.99); }
});

test('the watch\'s hands tell the time, the seconds hand ticking', () => {
  const h = handsAt(new Date(2026, 11, 29, 3, 15, 30, 500));
  const m = 15 + 30.5 / 60;
  assert.ok(Math.abs(h.minute - (m / 60) * 2 * Math.PI) < 1e-9);
  assert.ok(Math.abs(h.hour - ((3 + m / 60) / 12) * 2 * Math.PI) < 1e-9);
  assert.ok(Math.abs(h.second - (30 / 60) * 2 * Math.PI) < 1e-9);
  assert.ok(Math.abs(handsAt(new Date(2026, 0, 1, 15, 0, 0)).hour - Math.PI / 2) < 1e-9, '3 in the afternoon is 3 o\'clock');
});

test('a segment of the hand becomes a cylinder from one point to the other', () => {
  const pts = Array.from({ length: 21 }, () => [0, 0, 0]); pts[9] = [1, 2, -30]; pts[10] = [1, 6, -30];
  const m = segment(pts, 9, 10, 0.8);
  assert.deepEqual(m.slice(12, 15), [1, 4, -30]); assert.ok(Math.abs(len(col(m, 1)) - 4) < 1e-9 && Math.abs(len(col(m, 0)) - 0.8) < 1e-9);
});

test('Sol: a closed band round the finger, the stone above it in four claws, every triangle of the band facing out', () => {
  const s = buildSol(), b = band(SOL.inner, SOL.width, SOL.thick), p = b.position;
  for (let i = 0; i < p.length; i += 3) { const r = Math.hypot(p[i], p[i + 2]); assert.ok(r >= SOL.inner - 1e-6 && r <= SOL.inner + SOL.thick + 1e-6); assert.ok(Math.abs(p[i + 1]) <= SOL.width / 2 + 1e-6); }
  let outward = 0;
  for (let i = 0; i < b.index.length; i += 3) {
    const [a, c, d] = [0, 1, 2].map((k) => p.slice(3 * b.index[i + k], 3 * b.index[i + k] + 3)), n = [(c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1]), (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]), (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0])];
    const mid = [a, c, d].reduce((m, q) => m.map((v, k) => v + q[k] / 3), [0, 0, 0]), r = Math.hypot(mid[0], mid[2]), out = [mid[0] / r, 0, mid[2] / r];
    const inner = r < SOL.inner + SOL.thick / 2; outward += Math.sign((n[0] * out[0] + n[2] * out[2]) * (inner ? -1 : 1));
  }
  assert.ok(outward > (b.index.length / 3) * 0.6, 'the band faces out of itself');
  const zs = s.stone.position.filter((_, i) => i % 3 === 2);
  assert.ok(Math.min(...zs) > SOL.inner + SOL.thick, 'the stone stands above the band, on the back of the finger');
  assert.ok(Math.abs(s.girdle - (SOL.inner + SOL.thick + SOL.lift + SOL.stoneDepth * 0.64)) < 1e-9);
});

test('Tide: the strap is one piece from the spring bar at one end of the case all the way round the wrist to the other', () => {
  for (const wrist of [{}, { across: TIDE.ax, deep: TIDE.az * 0.8 }, { across: TIDE.ax, deep: TIDE.az * 1.2 }]) {
    const deep = wrist.deep ?? TIDE.az, path = tidePath(48, TIDE, wrist), pin = tidePin(deep);
    const inside = ([x, , z]) => (x / TIDE.ax) ** 2 + (z / deep) ** 2 < 1;
    for (const p of path) assert.ok(!inside(p), 'outside the wrist');
    assert.ok(Math.hypot(path[1][0] - pin.x, path[1][2] - pin.z) < 1e-9 && Math.hypot(path.at(-2)[0] + pin.x, path.at(-2)[2] - pin.z) < 1e-9, 'round the two spring bars');
    assert.ok(path[0][0] < TIDE.case && path.at(-1)[0] > -TIDE.case && path[0][2] + TIDE.strapThick / 2 < deep + TIDE.strapThick * 0.6, 'its ends in under the case, no gap to it');
    assert.ok(Math.min(...path.map((p) => p[2])) < -deep, 'under the wrist');
    assert.ok(Math.max(...path.map((p) => p[0])) > TIDE.ax && Math.min(...path.map((p) => p[0])) < -TIDE.ax, 'down both sides of the wrist');
    for (let i = 1; i < path.length; i++) assert.ok(Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]) < 0.8, 'no gap in it');
    assert.ok(pin.x > TIDE.case && pin.x < TIDE.ax && pin.z > deep, 'the bars just out of the case, over the wrist');
  }
  const s = tideStrap(); assert.equal(s.index.length % 3, 0); assert.ok(s.index.every((i) => i < s.position.length / 3));
  assert.ok(tideDial()[2] > TIDE.az + TIDE.strapThick);
  assert.ok(TIDE.case / TIDE.ax > 0.6 && TIDE.case / TIDE.ax < 0.72, 'a 38 mm case covers about two thirds of an adult wrist');
});

test('the arm\'s edges are found in the picture, either side of the watch', () => {
  const w = 160, h = 120, px = new Uint8ClampedArray(w * h * 4), dir = [Math.SQRT1_2, -Math.SQRT1_2];
  // an arm going down to the right, 50 px wide, its middle 6 px off the line's start; shaded darker to its edges; a blue shirt behind
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = (x - 80) * dir[0] + (y - 60) * dir[1] - 6, i = 4 * (y * w + x), on = Math.abs(d) < 25, shade = 1 - 0.35 * (d / 25) ** 2;
    px.set(on ? [205 * shade, 130 * shade, 92 * shade, 255] : [40, 62, 105, 255], i);
  }
  const e = armEdges(px, w, h, [80, 60], dir, 22);
  assert.ok(Math.abs(e.a - 31) < 2 && Math.abs(e.b - 19) < 2, JSON.stringify(e));
  const none = armEdges(new Uint8ClampedArray(w * h * 4).fill(180), w, h, [80, 60], dir, 22);
  assert.ok(none.a == null && none.b == null, 'no edge, no width');
});

test('Tide fits the arm seen: its strap round the arm\'s width, the watch on the arm\'s middle; a wrong edge is not believed', () => {
  const cam = place(RIGHT, [0, -5, -40]), { points, palm } = handPoints(report(cam, 'Right'), ASPECT), guess = watchFrame(points, palm, false);
  const line = wristLine(points, palm, false, ASPECT), at = guess.matrix.slice(12, 15);
  const seen = [0.5 + (at[0] / -at[2]) / (2 * T * ASPECT), 0.5 - (at[1] / -at[2]) / (2 * T)];
  assert.ok(Math.hypot(line.centre[0] - seen[0], line.centre[1] - seen[1]) < 1e-9, 'the line goes through the watch');
  assert.ok(Math.abs(line.dir[0]) > 0.95, 'an upright arm: the line goes across it');
  const wider = watchFrame(points, palm, false, { a: guess.wrist.across * 1.3, b: guess.wrist.across * 1.1, u: line.u });
  assert.ok(Math.abs(wider.wrist.across - guess.wrist.across * 1.2) < 0.02 && Math.abs(wider.wrist.deep / wider.wrist.across - guess.wrist.deep / guess.wrist.across) < 1e-9);
  assert.ok(Math.abs(wider.matrix[12] - at[0] - Math.sign(line.u[0]) * guess.wrist.across * 0.1) < 0.02, 'moved to the arm\'s middle');
  const wrong = watchFrame(points, palm, false, { a: guess.wrist.across * 3, b: guess.wrist.across * 0.4, u: line.u });
  assert.deepEqual(wrong.wrist, guess.wrist);
});

test('the catalogue of the hand: Sol and Tide, worn on the hand', () => {
  assert.deepEqual(HAND_KINDS, ['rings', 'watches']);
  assert.equal(findItem('sol-ruby').kind, 'rings'); assert.equal(findItem('tide-cream').kind, 'watches');
  for (const i of CATALOG.rings) assert.ok(['gold', 'rose', 'silver'].includes(i.metal) && ['diamond', 'ruby', 'sapphire'].includes(i.stone));
  for (const i of CATALOG.watches) assert.ok(['navy', 'cream', 'black'].includes(i.dial) && ['brown', 'tan', 'black'].includes(i.strap));
});
