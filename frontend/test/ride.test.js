// The car ride for two (world/ride.js): driving, riding along and handing over the wheel, two pages against each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BACK, TOP, createRide } from '../src/world/ride.js';

const START = { x: 0, z: 0, yaw: 0 }, wide = (x, z) => [x, z];
function pair(onRoad = wide) {
  const log = []; let a, b; a = createRide({ first: true, start: START, onRoad, send: (d) => { log.push(d); b.take(JSON.parse(JSON.stringify(d))); } }); b = createRide({ first: false, start: START, onRoad, send: (d) => { log.push(d); a.take(d); } });
  return { a, b, log, run(s, pa = null, pb = null) { for (let i = 0; i < s * 60; i++) { a.tick(1 / 60, pa); b.tick(1 / 60, pb); } } };
}
test('one drives, the other rides along to the same spot; the passenger’s keys do nothing', () => {
  const w = pair(); w.run(3, [0, -1], [1, 1]); assert.ok(w.a.car.z > 8 && w.a.car.v <= TOP); assert.ok(Math.hypot(w.a.car.x - w.b.car.x, w.a.car.z - w.b.car.z) < 0.6); assert.ok(w.b.car.rolled > 0);
  w.run(8); assert.equal(w.a.car.v, 0); w.run(1); assert.ok(Math.hypot(w.a.car.x - w.b.car.x, w.a.car.z - w.b.car.z) < 0.03 && Math.abs(w.a.car.yaw - w.b.car.yaw) < 0.01);
});
test('left is left, forwards and backwards, and it never goes too fast', () => {
  const w = pair(); w.run(1, [0, -1]); w.run(1, [-1, -1]); assert.ok(w.a.car.yaw > 0.2 && w.a.car.x > 0, 'the front is +z, so left is +x'); w.run(30, [0, -1]); assert.ok(w.a.car.v <= TOP);
  const r = pair(); r.run(5, [0, 1]); assert.ok(Math.abs(r.a.car.v + BACK) < 1e-9 && r.a.car.z < -5); r.run(0.6, [0, -1]); assert.ok(r.a.car.v > 0, 'first it brakes');
});
test('at the edge of the road it slows down and is turned along it; backwards it stops there', () => {
  const edge = (x, z) => [x, Math.max(-10, Math.min(z, 10))], w = pair(edge); let slowest = 9; for (let i = 0; i < 320; i++) { w.run(1 / 60, [0, -1]); if (w.a.car.z > 9.99) slowest = Math.min(slowest, w.a.car.v); }
  assert.ok(w.a.car.z <= 10 && slowest < 2, String(slowest)); assert.ok(Math.abs(Math.abs(w.a.car.yaw) - Math.PI / 2) < 0.1 && Math.abs(w.a.car.x) > 3, 'and goes on beside it');
  const r = pair(edge); r.run(9, [0, 1]); assert.ok(r.a.car.z >= -10 && Math.abs(r.a.car.v) < 1 && Math.abs(r.a.car.yaw) < 0.01, String(r.a.car.v));
});
test('the wheel is handed over: asked, yes, the car stops first, then the other one drives', () => {
  const w = pair(); w.run(3, [0, -1]); w.b.want(); assert.equal(w.a.ask, 'asks'); assert.equal(w.b.ask, 'asked'); w.a.answer(true); w.run(0.2, [0, -1]); assert.ok(w.a.driving && !w.b.driving && w.a.car.v < TOP);
  w.run(2, [0, -1]); assert.ok(!w.a.driving && w.b.driving); const z = w.b.car.z; w.run(2, null, [0, -1]); assert.ok(w.b.car.z > z + 3 && Math.abs(w.a.car.z - w.b.car.z) < 0.7);
});
test('no is no, and asking can be taken back', () => {
  const w = pair(); w.b.want(); w.a.answer(false); assert.equal(w.b.ask, 'no'); assert.ok(w.a.driving); w.b.want(); w.b.want(false); assert.equal(w.a.ask, 'none'); w.a.answer(true); w.run(1); assert.ok(w.a.driving && !w.b.driving);
});
test('whoever is left alone has the wheel; what is not right is ignored', () => {
  const w = pair(); for (const bad of [null, {}, { ride: 5 }, { ride: { at: [1, 2, 3] } }, { ride: { at: [1e9, 0, 0, 0, 0] } }, { ride: { yours: [0, 0, 0, NaN, 0] } }, { ride: { at: ['1', 0, 0, 0, 0] } }]) w.b.take(bad);
  w.b.tick(0.1); assert.deepEqual([w.b.car.x, w.b.car.z, w.b.driving], [0, 0, false]); w.a.take({ ride: { yours: [5, 5, 0, 0, 0] } }); assert.equal(w.a.car.x, 0, 'a driver is not moved by the other page'); w.b.alone(); assert.ok(w.b.driving);
});
