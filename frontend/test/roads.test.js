// The streets for a ride: where a car may be (src/world/roads.js), and that the place fits it (src/places/streets.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LANE, MEETS, ROAD, START, leftOf, onRoad } from '../src/world/roads.js';
import { streets } from '../src/places/streets.js';

const near = (a, b, e = 1e-6) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= e, R = 0.95, { half: H, loop: L, bend: B, kerb: K } = ROAD;
test('on the road one stays where one is; beside it one comes to the edge', () => {
  for (const p of [[0, 0], [LANE, -26], [L, 12], [-12, L], [L - B + B * Math.SQRT1_2, L - B + B * Math.SQRT1_2]]) assert.ok(near(onRoad(...p, R), p), `${p}`);
  assert.ok(near(onRoad(9, 25, R), [H - R, 25])); assert.ok(near(onRoad(L + 9, 20, R), [L + H - R, 20])); assert.ok(near(onRoad(25, -200, R), [25, -(L + H - R)]));
});
test('wherever one is, the answer is on the road, finite, and the nearest there is', () => {
  for (const r of [0, R, 1.6]) for (let i = 0; i < 1500; i++) {
    const x = ((i * 0.61803) % 1) * 130 - 65, z = ((i * 0.41421) % 1) * 130 - 65, p = onRoad(x, z, r); assert.ok(p.every(Number.isFinite));
    assert.ok(near(onRoad(...p, r), p, 1e-6), `${x} ${z}: ${p} is not on the road itself`); const d = Math.hypot(p[0] - x, p[1] - z);
    for (let k = 0; k < 8; k++) { const q = [p[0] + 0.05 * Math.sin(k * 0.785), p[1] + 0.05 * Math.cos(k * 0.785)]; if (near(onRoad(...q, r), q)) assert.ok(Math.hypot(q[0] - x, q[1] - z) > d - 1e-3, `${x} ${z}: ${q} is nearer than ${p}`); }
  }
});
test('the edge has no jumps: a small step moves the answer a little', () => { // along the kerb, in and out of the crossings
  for (let v = 4; v < 40; v += 0.05) { const a = onRoad(v, H + 0.4, R), b = onRoad(v + 0.05, H + 0.4, R); assert.ok(near(a, b, 0.2), `${v}: ${a} ${b}`); }
});
test('one can turn left at the crossing without touching the kerb, and drive all round', () => {
  const out = H + K, q = out - LANE; for (let t = 0; t <= Math.PI / 2; t += 0.05) { const p = [out - q * Math.cos(t), -out + q * Math.sin(t)]; assert.ok(near(onRoad(...p, R), p), `${p}`); } // from START, to +x
  for (const off of [LANE, -LANE]) for (let t = 0; t < 2 * Math.PI; t += 0.01) { const c = Math.cos(t), s = Math.sin(t), S = L - B, m = Math.max(Math.abs(c), Math.abs(s)); let x = (c / m) * (L + off), z = (s / m) * (L + off); if (Math.abs(x) > S && Math.abs(z) > S) { const a = Math.atan2(Math.abs(z) - S, Math.abs(x) - S); x = Math.sign(x) * (S + (B + off) * Math.cos(a)); z = Math.sign(z) * (S + (B + off) * Math.sin(a)); } assert.ok(near(onRoad(x, z, R), [x, z]), `${x} ${z}`); }
});
test('one starts in the left lane, on the way to the crossing', () => {
  assert.ok(near(onRoad(START.x, START.z, R), [START.x, START.z])); const [lx, lz] = leftOf(START.yaw); assert.ok(START.x * lx + 0 * lz > R, 'left of the middle line'); assert.ok(START.z < 0 && Math.cos(START.yaw) > 0.99); assert.ok(H - LANE >= 1.6 && H >= 3.2, 'a lane has room to steer');
});
test('the place: light enough, nothing stands on the road, flat at 0, and gone completely afterwards', () => {
  const place = streets(), all = []; place.group.traverse((o) => { assert.ok(!o.isLight); if (o.geometry) all.push(o); }); const triangles = all.reduce((n, o) => n + (o.isPoints ? 0 : o.geometry.index.count / 3), 0);
  assert.ok(triangles < 140000, `${triangles} triangles`); assert.ok(all.length <= 8, `${all.length} meshes`);
  const road = all.find((o) => o.name === 'road').geometry.attributes.position; for (let i = 0; i < road.count; i++) assert.ok(Math.abs(road.getY(i)) < 1e-6);
  const { position: at, color } = all.find((o) => o.name === 'things').geometry.attributes; let lines = 0;
  for (let i = 0; i < at.count; i++) { const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]; assert.ok(Number.isFinite(x + y + z + color.getX(i))); if (Math.abs(y - 0.003) < 1e-4) { lines++; assert.ok(near(onRoad(x, z, 0), [x, z], 0.02), `a line beside the road at ${x} ${z}`); } else if (y > 0.02 && y < 2.2) assert.ok(!near(onRoad(x, z, 0.02), [x, z], 1e-9), `something stands on the road at ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`); }
  assert.ok(lines > 1000); assert.equal(MEETS.length, 5);
  const camera = new THREE.PerspectiveCamera(); camera.position.set(3, 1.5, -4); camera.updateMatrixWorld(); place.group.position.set(-30, 0, 12); place.update(0.1, camera); const sky = all.find((o) => o.name === 'sky'); assert.deepEqual([sky.position.x, sky.position.z], [33, -16]);
  const things = new Set(all.flatMap((o) => [o.geometry, o.material, o.material.map].filter(Boolean))), gone = new Set(); for (const x of things) x.addEventListener('dispose', () => gone.add(x)); place.dispose(); assert.equal(gone.size, things.size);
});
