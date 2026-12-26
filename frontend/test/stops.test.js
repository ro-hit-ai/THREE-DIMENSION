// The stops of a car ride (world/stops.js) and the way to them along the roads (world/roads.js): two pages against each other. docs/WORLD.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASKS, REACH, STOPS, askAt, atStop, stopAt, toStop } from '../src/world/stops.js';
import { ROAD, START, along, lengthOf, onRoad, routeTo } from '../src/world/roads.js';
import { RADIUS, createRide } from '../src/world/ride.js';

const road = (x, z) => onRoad(x, z, RADIUS), off = (p) => { const [x, z] = road(p.x, p.z); return Math.hypot(x - p.x, z - p.z); };
/** Two pages: a drives at first. go(s): whoever drives follows the arrows the page shows. */
function pair() {
  let a, b; const count = { a: [], b: [] };
  a = createRide({ first: true, start: START, onRoad: road, send: (d) => b.take(JSON.parse(JSON.stringify(d))), onStop: (n) => count.a.push(n) });
  b = createRide({ first: false, start: START, onRoad: road, send: (d) => a.take(JSON.parse(JSON.stringify(d))), onStop: (n) => count.b.push(n) });
  const push = (r) => { const { way } = toStop(r.car, r.stops), side = way === '←' ? -1 : way === '→' || way === '↓' ? 1 : 0; return [side, side && r.car.v > 4 ? 0.5 : r.car.v > 7 ? 0 : -1]; };
  return { a, b, count, go(s, until = () => false) { for (let i = 0; i < s * 30 && !until(); i++) for (const r of [a, b]) r.tick(1 / 30, r.driving ? push(r) : null); } };
}
test('all stops are on the road, far enough apart, and the first is ahead of where the car starts', () => {
  for (const s of STOPS) { assert.ok(off(s) < 1e-6, `${s.name} is beside the road`); assert.ok(s.name); }
  STOPS.forEach((s, i) => { const t = stopAt(i + 1); assert.ok(Math.hypot(s.x - t.x, s.z - t.z) > REACH * 2.5, `${s.name} and ${t.name}`); });
  assert.equal(toStop(START, 0).way, '↑'); assert.ok(!atStop(START, 0)); assert.equal(askAt(1), ASKS[0]); assert.equal(askAt(ASKS.length + 1), ASKS[0]);
  assert.ok(REACH > ROAD.half * Math.SQRT2, 'a corner that is cut still counts');
});
test('the way keeps to the road, from anywhere, and leads there', () => {
  for (let i = 0; i < 400; i++) {
    const [x, z] = road(((i * 0.61803) % 1) * 110 - 55, ((i * 0.41421) % 1) * 110 - 55), n = i % STOPS.length, way = routeTo({ x, z, yaw: i }, [stopAt(n).x, stopAt(n).z]), all = lengthOf(way); assert.ok(all < 230, `${x} ${z} to ${stopAt(n).name}: ${all} m`);
    for (let d = 0; d <= all; d += 2) assert.ok(off(along(way, d)) < 0.3, `${x} ${z}: beside the road after ${d} m`);
    const end = along(way, all + 1); assert.ok(Math.hypot(end.x - stopAt(n).x, end.z - stopAt(n).z) < 1.2);
  }
});
test('it shows the turn before the corner, and turning round only when that is much shorter', () => {
  assert.equal(toStop({ x: 0, z: -9, yaw: 0 }, 1).way, '←', 'to the park gate, which is on the left'); assert.equal(toStop({ x: 0, z: -9, yaw: 0 }, 5).way, '→'); assert.equal(toStop({ x: 30, z: 0, yaw: -Math.PI / 2 }, 2).way, '↓');
  assert.equal(toStop({ x: 0, z: -30, yaw: Math.PI }, 0).way, '↓');
});
test('following the arrows is enough for a whole round, and both see the same stop', () => {
  const w = pair(); w.go(180, () => w.a.stops >= STOPS.length + 1); assert.equal(w.a.stops, STOPS.length + 1, `stands at ${JSON.stringify(w.a.car)}`); w.go(0.3); assert.equal(w.b.stops, w.a.stops); assert.deepEqual(w.count.b, w.count.a);
});
test('the count survives handing over the wheel, and goes on from there on the other page', () => {
  const w = pair(); w.go(60, () => w.a.stops === 2); w.b.want(); w.a.answer(true); w.go(8, () => w.b.driving); assert.ok(w.b.driving && !w.a.driving); const n = w.b.stops; assert.ok(n >= 2); assert.equal(w.a.stops, n);
  w.go(60, () => w.b.stops > n); w.go(0.3); assert.equal(w.b.stops, n + 1); assert.equal(w.a.stops, n + 1); assert.equal(w.count.a.at(-1), n + 1);
  w.a.alone(); assert.ok(w.a.driving); assert.equal(w.a.stops, n + 1, 'and when the other one gets out');
});
test('who hops in later gets the count without a cheer; what is not a count is ignored', () => {
  const seen = [], b = createRide({ first: false, start: START, onRoad: road, send() {}, onStop: (n) => seen.push(n) }), at = [2, -20, 0, 0, 0];
  b.take({ ride: { at, n: 5 } }); assert.equal(b.stops, 5); assert.deepEqual(seen, []); b.take({ ride: { at, n: 6 } }); assert.deepEqual(seen, [6]);
  for (const n of [-1, 1.5, '7', NaN, Infinity, 1e9, null, {}, [7]]) b.take({ ride: { at, n } }); assert.equal(b.stops, 6); b.take({ ride: { at } }); assert.equal(b.stops, 6);
  const a = createRide({ first: true, start: START, onRoad: road, send() {} }); a.take({ ride: { at, n: 9 } }); assert.equal(a.stops, 0, 'who drives counts');
});
test('a kerb turns the car along it instead of holding it', () => {
  const r = createRide({ first: true, start: { x: 0, z: -20, yaw: 1.5 }, onRoad: road, send() {} }); for (let i = 0; i < 180; i++) r.tick(1 / 30, [0, -1]);
  assert.ok(Math.hypot(r.car.x, r.car.z + 20) > 6, JSON.stringify(r.car)); assert.ok(off(r.car) < 1e-6);
});
