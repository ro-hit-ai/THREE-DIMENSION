// The car driving by itself (world/autopilot.js), going into a place and out again (world/ride.js, world/goals.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/world/ride.js';
import { GOALS } from '../src/world/goals.js';
import { LANE, START, leftOf, onRoad } from '../src/world/roads.js';
import { STOPS } from '../src/world/stops.js';
import { REAL_PLACES } from '../src/places/index.js';
import { ICON_NAMES } from '../src/ui/icons.js';

const alone = (start) => createRide({ first: true, start, onRoad, send() {} });
function pair() { const log = []; let a, b; a = createRide({ first: true, start: START, onRoad, send: (d) => { log.push(d); b.take(JSON.parse(JSON.stringify(d))); } }); b = createRide({ first: false, start: START, onRoad, send: (d) => a.take(JSON.parse(JSON.stringify(d))) });
  return { a, b, log, run(s, pa = null) { for (let i = 0; i < s * 60; i++) { a.tick(1 / 60, pa); b.tick(1 / 60, null); } } }; }

test('every place is on the road, has a sign and a scene of its own', () => {
  for (const [k, g] of Object.entries(GOALS)) { assert.deepEqual(onRoad(g.x, g.z, 0.95), [g.x, g.z], k); assert.ok(g.door || REAL_PLACES[g.scene], k); assert.ok(ICON_NAMES.includes(g.sign), k); assert.ok(Math.hypot(g.at[0] - g.x, g.at[1] - g.z) < 16, k); }
});
test('from everywhere to every place: it gets there, in good time, without standing at a kerb', () => {
  const starts = [START, ...[[0, 1], [0, -1], [1, 0], [-1, 0]].flatMap(([dx, dz]) => { const yaw = Math.atan2(dx, dz), [lx, lz] = leftOf(yaw); return [[0, -20], [0, 25], [20, 0], [-25, 0], [44, 15], [-44, -20], [18, 44], [-15, -44], [0, 0], [38, 38]].map(([x, z]) => ({ x: x + lx * LANE, z: z + lz * LANE, yaw })); })];
  let most = 0; for (const from of starts) for (const k of Object.keys(GOALS)) {
    const [x, z] = onRoad(from.x, from.z, 0.95), r = alone({ ...from, x, z }); r.head(k, true); let t = 0, stood = 0; for (; t < 120 && !(r.inside || (GOALS[k].door && r.near === k && !r.auto)); t += 1 / 30) { r.tick(1 / 30); stood = r.car.v < 0.2 ? stood + 1 / 30 : 0; assert.ok(stood < 4, `stands: ${JSON.stringify(from)} to ${k}`); }
    if (GOALS[k].door) { assert.equal(r.near, k); assert.equal(r.inside, null); r.enter(); assert.equal(r.inside, null, 'only when both said whose place'); r.enter(true); }
    assert.equal(r.inside, k, `${JSON.stringify(from)} to ${k}: at ${r.car.x.toFixed(1)}, ${r.car.z.toFixed(1)}`); most = Math.max(most, t);
  }
  assert.ok(most < 75, `the longest took ${most.toFixed(0)} s`);
});
test('it keeps left on a straight road', () => { const r = alone({ x: LANE, z: -30, yaw: 0 }); r.head('hotel', true); for (let i = 0; i < 240; i++) { r.tick(1 / 60); assert.ok(Math.abs(r.car.x - LANE) < 0.5, String(r.car.x)); } });
test('a round through the town passes all the stops by itself', () => { const r = alone(START); r.head(null, true); let t = 0; for (; t < 200 && r.stops < STOPS.length; t += 1 / 30) r.tick(1 / 30); assert.equal(r.stops, STOPS.length); assert.ok(r.auto && !r.inside); });
test('touching the pad takes the wheel; the place stays, and one goes in when one wants', () => {
  const w = pair(); w.a.head('cafe', true); w.run(1); assert.ok(w.b.auto && w.b.goal === 'cafe'); w.run(0.3, [0, -1]); assert.ok(!w.a.auto && !w.b.auto && w.b.goal === 'cafe');
  w.a.enter(); assert.equal(w.a.inside, null, 'not there yet'); Object.assign(w.a.car, { x: -10, z: 1, v: 0 }); w.run(1); assert.equal(w.a.near, 'cafe'); assert.equal(w.a.inside, null); w.a.enter(); w.run(0.2); assert.equal(w.b.inside, 'cafe');
  const at = w.a.car.x; w.run(2, [0, -1]); assert.equal(w.a.car.x, at, 'the car waits'); w.b.back(); w.run(0.2); assert.deepEqual([w.a.inside, w.b.inside, w.b.goal], [null, null, null], 'whoever rides along may say it too');
});
test('whoever rides along wishes, whoever drives decides', () => {
  const w = pair(); w.b.head('beach', true); assert.deepEqual([w.a.wish, w.a.goal, w.b.goal], ['beach', null, null]); w.a.grant(false); assert.equal(w.a.wish, null); w.b.head('beach'); w.a.grant(true); w.run(0.2); assert.ok(w.a.auto && w.b.goal === 'beach');
  w.b.want(); w.a.answer(true); w.run(3); assert.ok(w.b.driving && !w.b.auto && w.b.goal === 'beach', 'the place goes along with the wheel');
});
test('left alone in it, the car drives on; someone who comes later is told where everybody is; nonsense is ignored', () => {
  const w = pair(); w.a.head('hotel', true); w.run(1); w.b.alone(); assert.ok(w.b.driving && w.b.auto && w.b.goal === 'hotel');
  const v = pair(); v.a.head('cafe'); Object.assign(v.a.car, { x: -12, z: 1 }); v.a.enter(); v.run(3); const late = createRide({ first: false, start: START, onRoad, send() {} }); late.take(v.log.at(-1)); assert.equal(late.inside, 'cafe');
  for (const t of [5, { to: 'moon', in: ['cafe'], auto: 'yes' }, { to: 'toString' }]) v.b.take({ ride: { at: [0, 0, 0, 0, 0], trip: t } }); assert.equal(v.b.goal, null); v.a.back(); v.a.take({ ride: { wish: 'constructor' } }); assert.equal(v.a.wish, null); v.a.head('moon', true); assert.equal(v.a.goal, null);
});
test('chosen shortly before a crossing it still turns there, and does not go round the block after promising a few metres', () => {
  for (const x of [LANE, -2]) for (const k of ['cafe', 'beach', 'mountains', 'hotel']) for (const v of [0, 6]) for (let z = -30; z <= 0; z += 3) {
    if (v && !z) continue; // in the middle of it at full speed nobody turns any more
    const r = alone({ x, z, yaw: 0 }); r.car.v = v; r.head(k, true); const { far } = r.way(); let t = 0, went = 0; for (; t < 90 && !r.inside; t += 1 / 60) { r.tick(1 / 60); went += Math.abs(r.car.rolled); }
    assert.equal(r.inside, k); assert.ok(went < far + 15, `${k} from ${x}, ${z}: ${went.toFixed(0)} m, said ${far.toFixed(0)}`);
  }
});
