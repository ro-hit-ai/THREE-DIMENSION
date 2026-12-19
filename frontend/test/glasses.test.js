import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGlasses, planGlasses, sideFinder } from '../src/avatar/glasses.js';

const N = 48;
/** Rectangular rims, as the backend sends them; tilt turns both round the middle. */
function measured({ a = 0.42, b = 0.28, tilt = 0 } = {}) {
  const turn = ([x, y]) => [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
  const rims = [-1, 1].map((s) => Array.from({ length: N }, (_, i) => {
    const t = (i / N) * 2 * Math.PI, c = Math.cos(t), d = Math.sin(t), r = Math.min(a / Math.max(Math.abs(c), 1e-9), b / Math.max(Math.abs(d), 1e-9));
    return turn([s * 0.5 + r * c, 0.17 + r * d]);
  }));
  return { rims, thick: [Array(N).fill(0.03), Array(N).fill(0.03)], bridge: [0, 0.035], color: '#4c3325' };
}
const HEAD = { sideAt: () => 0.072, noseZ: 0.14, ear: { y: 1.69, z: 0.012 } };
const box = (p) => [0, 1, 2].map((k) => { const v = p.filter((_, i) => i % 3 === k); return [Math.min(...v), Math.max(...v)]; });

test('the rims keep the measured size, and a crooked frame is levelled without losing its corners', () => {
  const straight = planGlasses(measured()), tilted = planGlasses(measured({ tilt: 0.06 }));
  const w = (p) => Math.max(...p.rim.map((q) => q[0])) - Math.min(...p.rim.map((q) => q[0]));
  assert.ok(Math.abs(w(straight) - 0.84 * 0.065 * 0.97) < 0.001);
  const far = (p) => Math.max(...p.rim.map((q) => Math.hypot(q[0] - 0.5 * 0.063, q[1] - 1.6738)));
  assert.ok(Math.abs(far(straight) - far(tilted)) < 0.0015, `${far(straight)} ${far(tilted)}`);
});

test('the frame is a mirrored object with depth: from in front of the nose to behind the ears, clear of the head', () => {
  const g = buildGlasses(planGlasses(measured()), HEAD), [x, , z] = box(g.frame.position);
  assert.ok(Math.abs(x[0] + x[1]) < 1e-9);
  assert.ok(z[1] > 0.14 && z[1] < 0.15 && z[0] < 0.01, `${z}`);
  for (let i = 0; i < g.frame.position.length; i += 3) if (g.frame.position[i + 2] > 0.02 && g.frame.position[i + 2] < 0.1) assert.ok(Math.abs(g.frame.position[i]) > 0.072, 'the arm does not cut into the head');
  for (const m of [g.frame, g.lenses]) { assert.ok(m.position.every(Number.isFinite)); assert.ok(Math.max(...m.index) < m.position.length / 3); }
});

test('missing or odd measurements give no glasses', () => {
  const ok = measured();
  for (const bad of [null, undefined, {}, { ...ok, rims: [ok.rims[0]] }, { ...ok, color: 'red' }, { ...ok, bridge: [NaN, 1] }, { ...ok, thick: [[], []] }, measured({ a: 0.9 })]) assert.equal(planGlasses(bad), null);
});

test('sideFinder gives the side of the head without the ears', () => {
  const side = sideFinder([0.07, 1.69, 0.05, -0.071, 1.69, 0.05, 0.09, 1.69, 0.01, 0.074, 1.69, 0.01], (y, z) => (z < 0.03 ? 0.077 : Infinity));
  assert.equal(side(1.69, 0.05), 0.071);
  assert.equal(side(1.69, 0.01), 0.074);
});
