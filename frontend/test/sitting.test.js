// Sitting down while out together (world/sitting.js, places/sits.js): two pages against each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SITS } from '../src/places/sits.js';
import { frameFor, keepBoth, petAside, placeAll } from '../src/rooms/group.js';
import { createSitting } from '../src/world/sitting.js';

function pair(place = 'rooftop') {
  let a, b; const lost = { now: false }, on = (get, from) => (d) => { if (!lost.now) get().take(from, JSON.parse(JSON.stringify(d))); };
  a = createSitting({ me: () => 'p1', send: on(() => b, 'p1') }); b = createSitting({ me: () => 'p2', send: on(() => a, 'p2') }); a.begin(SITS[place]); b.begin(SITS[place]);
  const run = (s) => { let r; for (let i = 0; i < s * 60; i++) r = [a.tick(1 / 60, ['me', 'p2'], placeAll(2)), b.tick(1 / 60, ['me', 'p1'], placeAll(2))]; return r; };
  return { a, b, run, lost };
}
test('one walks to the seat and sits; the other stands beside it until they sit down themselves', () => {
  const w = pair(); assert.deepEqual(w.run(0.1), [null, null]); w.a.toggle(); let [a, b] = w.run(0.5); assert.ok(a[0].speed > 1 && a[0].sit === null); [a, b] = w.run(6);
  assert.ok(a[0].sit > 0.4 && a[0].speed === 0 && a[1].sit === null); assert.ok(Math.hypot(a[0].x - b[1].x, a[0].z - b[1].z) < 0.02, 'both pages see the same'); assert.ok(Math.hypot(a[0].x, a[0].z) < 1.2, 'in the middle of the picture');
  w.b.toggle(); [a, b] = w.run(6); assert.ok(a.every((p) => p.sit) && Math.abs(Math.hypot(a[0].x - a[1].x, a[0].z - a[1].z) - 0.76) < 0.05, 'beside each other');
  w.a.toggle(); w.b.toggle(); assert.deepEqual(w.run(12), [null, null], 'back where they were'); assert.deepEqual(w.a.middle, [0, 0]);
});
test('to a lounger nobody walks through one, nor through the other person, whoever takes which; and back the same way', () => {
  const beds = SITS.beach.seats.map((s) => ({ x: s.x - 0.62 * Math.sin(s.yaw), z: s.z - 0.62 * Math.cos(s.yaw), yaw: s.yaw })), deep = (x, z) => Math.max(...beds.map((l) => { const a = x - l.x, b = z - l.z, f = a * Math.sin(l.yaw) + b * Math.cos(l.yaw), side = a * Math.cos(l.yaw) - b * Math.sin(l.yaw); return Math.min(0.925 - f, 0.335 - Math.abs(side)); }));
  for (const mine of [0, 1]) for (const late of [0, 6]) {
    const s = createSitting({ me: () => 'a', send() {} }); s.begin(SITS.beach); let near = 9, most = -9, r;
    const go = (sec) => { for (let i = 0; i < sec * 60; i++) { r = s.tick(1 / 60, ['me', 'b'], placeAll(2)); if (!r) return; near = Math.min(near, Math.hypot(r[0].x - r[1].x, r[0].z - r[1].z)); for (const p of r) if (p.speed > 0.3) most = Math.max(most, deep(p.x + s.middle[0], p.z + s.middle[1])); } };
    s.sit(mine); go(late); s.take('b', { sit: 1 - mine }); go(8); assert.ok(r.every((p) => p.sit && !p.speed), 'both sit'); assert.ok(most < 0.12, `${mine} ${late}: ${most.toFixed(2)} into it`); assert.ok(near > 0.3, `${near.toFixed(2)} from each other`);
    s.toggle(); s.take('b', { sit: null }); near = 9; go(14); assert.equal(r, null, 'back'); assert.ok(near > 0.3, `${near.toFixed(2)} on the way back`);
  }
});
test('both press at once: whoever came first keeps the seat, the other one gets the next', () => {
  const w = pair(); w.lost.now = true; w.a.toggle(); w.b.toggle(); w.lost.now = false; w.run(3); const [a, b] = w.run(6); assert.ok(a.every((p) => p.sit) && b.every((p) => p.sit)); assert.ok(Math.hypot(a[0].x - b[1].x, a[0].z - b[1].z) < 0.02 && Math.hypot(a[0].x - a[1].x, a[0].z - a[1].z) > 0.5);
});
test('someone who leaves frees the seat; what is not right is ignored', () => {
  const w = pair('beach'); w.b.toggle(); assert.ok(w.a.any); w.a.tick(0.1, ['me'], placeAll(1)); assert.ok(!w.a.any);
  for (const bad of [null, {}, { sit: 9 }, { sit: -1 }, { sit: '0' }, { sit: 0.5 }]) w.a.take('p2', bad); assert.ok(!w.a.any); w.a.begin(null); w.a.toggle(); w.a.take('p2', { sit: 0 }); assert.ok(!w.a.any && !w.a.can);
});
test('every place: room for each of six, and nobody stands in a seat or in somebody else', () => {
  for (const [name, p] of Object.entries(SITS)) { const all = [...p.seats, ...p.stand]; assert.ok(p.seats.length >= 2 && p.stand.length >= 5, name); all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.45, `${name}: ${JSON.stringify([a, b])}`))); }
});
test('pets stay on the outer side of whoever sits, not in the fire between the two', () => {
  assert.deepEqual([0, 1].map((i) => petAside(i, SITS.mountains.seats).side), [-1, 1]);
});
test('upright on a phone both stay in the picture when one or both sit down', () => {
  const half = Math.tan((30 * Math.PI) / 360) * 0.6, back = frameFor(2).position[2];
  for (const { middle, seats, stand } of Object.values(SITS)) for (const two of [[seats[0], seats[1]], [stand[0], seats[0]], [seats[0], stand[0]]]) {
    const at = two.map((p) => ({ x: p.x - middle[0], z: p.z - middle[1] })), v = keepBoth(at, half, back);
    assert.ok(v.z >= 0); for (const p of at) assert.ok(Math.abs(p.x - v.x) + 0.4 <= half * (back + v.z - p.z), `${p.x} is cut off`);
  }
  assert.equal(keepBoth([{ x: -0.1, z: 0 }, { x: 0.1, z: 0 }], 1, 3).z, 0, 'near enough already: it does not come closer');
});
