// Two people in one flat, on two pages with a delay between them: both see the same, nobody stands in the other, a seat is one person's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompany } from '../src/home/company.js';
import { firstPlan } from '../src/home/plan.js';
import { openSpot } from '../src/home/walk.js';
import { SAMPLES as FLATS } from '../src/home/samples.js';

const SAMPLES = FLATS.map((f) => f.plan ?? f);
const EMPTY = { v: 1, wall: 0, floor: 0, light: 'day', pieces: [] };
function two(plan, delay = 0.15) {
  let t = 0, line = []; const post = (to) => (d) => line.push([t + delay, to, JSON.parse(JSON.stringify(d))]); const a = createCompany({ plan, first: true, send: post('b') }), b = createCompany({ plan, first: false, send: post('a') }), pages = { a, b }; let least = 9;
  return { a, b, get least() { return least; }, run(s, pa = null, pb = null) { for (let i = 0; i < s * 30; i++) { t += 1 / 30; const due = line.filter(([at]) => at <= t); line = line.filter(([at]) => at > t); for (const [, to, d] of due) pages[to].take(d); a.tick(1 / 30, pa); b.tick(1 / 30, pb); if (!a.me.seat && !a.them.seat) least = Math.min(least, Math.hypot(a.me.x - a.them.x, a.me.z - a.them.z)); } } };
}
const same = (w, why) => { for (const [p, q] of [[w.a.me, w.b.them], [w.a.them, w.b.me]]) { assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.15, `${why}: ${p.x.toFixed(2)}, ${p.z.toFixed(2)} and ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`); assert.equal(p.seat?.id, q.seat?.id, why); } };
test('they come in beside each other in every flat, also an empty one', () => {
  for (const [i, plan] of [firstPlan(), EMPTY, ...SAMPLES].entries()) { const w = two(plan); assert.ok(Math.hypot(w.a.me.x - w.a.them.x, w.a.me.z - w.a.them.z) >= 0.75, String(i)); same(w, `flat ${i}`); w.run(1); same(w, `flat ${i}`); const [m, t] = w.a.lay(['me', 'x']); assert.deepEqual([m.x, m.z, m.sit], [0, 0, null]); assert.ok(Math.hypot(t.x, t.z) > 0.7); }
});
test('walking: both pages show the same, and nobody walks into the other', () => {
  const w = two(EMPTY); w.a.go(3, -1); w.b.go(3, -1); w.run(9); same(w, 'to the same spot'); assert.ok(Math.hypot(w.a.me.x - w.a.them.x, w.a.me.z - w.a.them.z) > 0.55); w.a.go(-3, 0); w.b.go(-3, 1.5); w.run(8); w.a.go(3, 0); w.run(1); w.b.go(3, 0); w.run(9); same(w, 'one after the other'); assert.ok(w.least > 0.3, `least ${w.least.toFixed(2)}`);
  w.run(1.5, [-1, 0]); w.run(3); same(w, 'with the keys');
});
test('two who come toward each other pass', () => { const w = two(EMPTY); w.a.go(-3, 0.5); w.b.go(3, 0.5); w.run(8); same(w, 'apart'); w.a.go(3, 0.5); w.b.go(-3, 0.5); w.run(9); same(w, 'past'); assert.ok(w.a.me.x > 2 && w.b.me.x < -2, `${w.a.me.x}, ${w.b.me.x}`); });
test('on the sofa: beside each other, never on one seat; the same one at once is the host’s', () => {
  for (const [i, plan] of [firstPlan(), ...SAMPLES].entries()) { const w = two(plan), s = w.a.seats.find((q) => w.a.seats.filter((r) => r.piece === q.piece).length > 1) ?? w.a.seats[0]; w.a.sit(s.id); w.run(9); w.b.sit(s.id); w.run(10); same(w, `flat ${i}`); assert.equal(w.a.me.seat?.id, s.id); assert.ok(w.b.me.seat && w.b.me.seat.id !== s.id); if (w.a.seats.filter((r) => r.piece === s.piece).length > 1) assert.equal(w.b.me.seat.piece, s.piece);
    w.a.stand(); w.b.stand(); w.run(6); same(w, `flat ${i}, up`); assert.equal(w.a.me.seat, null); w.a.sit(s.id); w.b.sit(s.id); w.run(11); same(w, `flat ${i}, both at once`); assert.equal(w.a.me.seat?.id, s.id); assert.ok(w.b.me.seat); }
});
test('a page that comes late, a new thing in the room, and rubbish', () => {
  const w = two(firstPlan()), s = w.a.seats[0]; const late = createCompany({ plan: firstPlan(), first: false, send() {} }); w.a.sit(s.id); w.run(8); for (const d of [null, {}, { walk: 3 }, { walk: { to: [1] } }, { walk: { to: [NaN, 0] } }, { walk: { to: [99, 0] } }, { walk: { to: ['1', 0] } }, { walk: { seat: 'x' } }, { walk: { seat: 7 } }]) late.take(d); late.tick(0.1); assert.equal(late.theirSeat, null);
  late.take({ walk: { seat: s.id } }); for (let i = 0; i < 300; i++) late.tick(1 / 30); assert.equal(late.them.seat.id, s.id); w.a.settle(firstPlan()); w.b.settle(firstPlan()); w.run(1); same(w, 'settled'); assert.equal(w.a.me.seat.id, s.id);
});
test('one is at home alone, and somebody comes in at the door, also a second time after sitting', () => {
  const plan = firstPlan(), a = createCompany({ plan, first: true, send() {} }), s = a.seats[0], door = [a.them.x, a.them.z]; a.sit(s.id); for (let i = 0; i < 300; i++) a.tick(1 / 30); assert.equal(a.me.seat.id, s.id);
  const other = a.seats[1]; a.take({ walk: { seat: other.id } }); for (let i = 0; i < 300; i++) a.tick(1 / 30); assert.ok(a.them.seat); a.arrive(); assert.equal(a.them.seat, null); assert.equal(a.theirSeat, null); assert.ok(Math.hypot(a.them.x - door[0], a.them.z - door[1]) < 0.01); a.tick(1 / 30); assert.ok(!a.them.seat); assert.equal(a.me.seat.id, s.id);
});
test('after a game both stand where they played, on both pages, also out of their seats', () => {
  for (const plan of [firstPlan(), EMPTY, ...SAMPLES]) {
    const w = two(plan), at = openSpot(plan); const s = w.a.seats[0]; if (s) w.a.sit(s.id); w.b.go(2, 1); w.run(4); w.a.gather(at); w.b.gather(at); same(w, 'at once'); w.run(5); same(w, 'and later');
    const { me, them } = w.a; assert.equal(me.seat ?? null, null); assert.ok(Math.hypot(me.x - them.x, me.z - them.z) > 0.55 && Math.hypot(me.x - at[0], me.z - at[1]) < 0.9);
  }
});
