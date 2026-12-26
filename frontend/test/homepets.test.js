// Pets in a visit (home/pets.js): along with their owners, never in the furniture, and lying where they are in nobody's way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCompany } from '../src/home/company.js';
import { createHomePets, lies } from '../src/home/pets.js';
import { createFollower } from '../src/pets/follow.js';
import { firstPlan } from '../src/home/plan.js';
import { SAMPLES } from '../src/home/samples.js';
import { createFloor } from '../src/home/walk.js';

const FLATS = [{ name: 'the first', plan: firstPlan() }, ...SAMPLES], far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), HAS = { me: true, them: true };
/** The camera as visitStage has it: beside the two, out of the room. */
function eyeOf({ me, them }) { const mx = (me.x + them.x) / 2, mz = (me.z + them.z) / 2, a = Math.atan2(them.x - me.x, them.z - me.z), room = (b) => Math.hypot(mx + 2 * Math.sin(b), mz + 2 * Math.cos(b)), b = [a + Math.PI / 2, a - Math.PI / 2].sort((p, q) => room(p) - room(q))[0]; return [mx + 3.9 * Math.sin(b), mz + 3.9 * Math.cos(b)]; }
function home(plan) {
  const co = createCompany({ plan, first: true, send() {} }), pets = createHomePets(plan), floor = createFloor(plan); let eye = eyeOf(co), was = null, inside = 0;
  const run = (seconds, by = {}) => { for (let i = 0; i < seconds * 30; i++) {
    co.tick(1 / 30); pets.tick(1 / 30, co, HAS, eye); const now = [pets.at('me', by.me ?? null), pets.at('them', by.them ?? null)];
    now.forEach((p, k) => { assert.ok(Number.isFinite(p.x + p.z + p.yaw + p.speed)); if (!floor.free(p.x, p.z, 0.18)) inside++; if (was) assert.ok(far(p, was[k]) < 0.12, `jumps ${far(p, was[k]).toFixed(2)}`); }); was = now;
  } return was; };
  return { co, pets, run, look: () => { eye = eyeOf(co); }, get eye() { return { x: eye[0], z: eye[1] }; }, get inside() { return inside; } };
}
for (const { name, plan } of FLATS) test(`${name}: they come along to every seat and lie down in nobody's way`, () => {
  const h = home(plan); h.run(1); const { co } = h;
  for (const s of co.seats.slice(0, 7)) {
    co.sit(s.id); h.run(7); h.look(); const [a, b] = h.run(7); assert.equal(co.me.seat?.id, s.id);
    for (const [p, o, owner] of [[a, b, co.me], [b, a, co.them]]) { assert.equal(p.speed, 0, `${s.id}: still walking`); assert.ok(far(p, owner) < 3.2, `${s.id}: ${far(p, owner).toFixed(1)} m from its owner`); assert.ok(lies(p, [co.me, co.them], o, h.eye, 0.69), `${s.id}: in the way`); }
  }
  assert.equal(h.inside, 0, 'in the furniture');
});
test('it follows its owner across the room, round the furniture', () => {
  for (const { name, plan } of FLATS) { const h = home(plan), { co } = h; h.run(1); let most = 0; for (const [x, z] of [[3.5, 2.5], [-3.5, -2.4], [3.4, -2.4], [-3.4, 2.4]]) { co.go(x, z); for (let i = 0; i < 24; i++) { const [p] = h.run(0.25); if (co.me.speed > 1) most = Math.max(most, far(p, co.me)); } } assert.ok(most < 2.6, `${name}: ${most.toFixed(1)} m behind`); assert.equal(h.inside, 0, name); }
});
test('to be stroked it comes to the hand of whoever strokes it, and goes back to its place', () => {
  const h = home(FLATS[0].plan), { co } = h; h.run(6);
  for (const by of ['me', 'them']) { const [p] = h.run(4, { me: by }), w = co[by]; assert.ok(far(p, w) < 0.95, `${by}: ${far(p, w).toFixed(2)}`); assert.equal(p.speed, 0); const to = Math.atan2(w.x - p.x, w.z - p.z); assert.ok(Math.cos(to - p.yaw) > 0.95, 'looks at them'); const [q] = h.run(6); assert.ok(lies(q, [co.me, co.them], h.pets.at('them'), h.eye, 0.69)); }
});
test('somebody without a pet, or alone, is no trouble', () => { const { plan } = FLATS[1], pets = createHomePets(plan), me = { x: 0, z: 1.5, yaw: 0, speed: 0, seat: null }; for (let i = 0; i < 60; i++) pets.tick(1 / 30, { me, them: null }, { me: true, them: false }, null); assert.ok(far(pets.at('me'), me) < 3); pets.settle(plan); pets.tick(1 / 30, { me, them: null }); });
test('the pet itself goes where it is led, and its own way again afterwards', () => {
  const f = createFollower(), owner = { x: 0, z: 0, yaw: 0, speed: 0 }; f.call(1); for (let i = 0; i < 40; i++) f.update(1 / 30, { ...owner, at: { x: 2, z: 1, yaw: 0.5, speed: 0.7 } });
  assert.deepEqual([f.state.x, f.state.z, f.state.yaw, f.state.speed, f.called], [2, 1, 0.5, 0.7, false]); for (let i = 0; i < 150; i++) f.update(1 / 30, owner); assert.ok(far(f.state, owner) < 1.2);
});
test('what is in the way: feet, the other pet, the camera and the line from it, but not the metre beside somebody', () => {
  const w = [{ x: 0, z: 0, yaw: Math.PI / 2, seat: null }], eye = { x: 0, z: 4 }; assert.ok(lies({ x: -0.6, z: 0 }, w, null, eye)); assert.ok(!lies({ x: 0.2, z: 0.2 }, w, null, eye)); assert.ok(!lies({ x: 0, z: 2 }, w, null, eye)); assert.ok(!lies({ x: 0.9, z: 3.6 }, w, null, eye)); assert.ok(lies({ x: 0, z: 0.55 }, w, null, eye)); assert.ok(!lies({ x: -0.6, z: 0 }, w, { x: -0.9, z: 0.2 }, eye));
});
test("a pet comes to rest right beside its owner, as at a game's table, from wherever it comes, and still goes round them", () => {
  for (const side of [-1, 1]) for (const [x, z] of [[2, 1], [-2, 1], [0.3, -2], [-1.2, 0.6], [1.2, 0.2], [0.1, 0.9]]) {
    const owner = { x: 0, z: 0, yaw: 0.4, speed: 0, spot: { side, gap: 0.42, ahead: 0.16 } }, f = createFollower(); f.update(0.03, { x, z, yaw: 0, speed: 0, spot: { gap: 0, ahead: 0 } }); let near = 9;
    for (let i = 0; i < 240; i++) { f.update(1 / 30, owner); near = Math.min(near, Math.hypot(f.state.x, f.state.z)); } assert.equal(f.state.speed, 0, `${side}, ${x}, ${z}: still walking`); assert.ok(near > 0.3, `${side}, ${x}, ${z}: through its owner, ${near.toFixed(2)}`);
  }
});
test('after a game they are beside their owners again', () => {
  const { plan } = FLATS[0], pets = createHomePets(plan), me = { x: -3, z: 2, yaw: 0, speed: 0, seat: null }, them = { x: -2.2, z: 2, yaw: 0, speed: 0, seat: null }; pets.tick(1 / 30, { me, them }); Object.assign(me, { x: 1.2, z: 0.6 }); Object.assign(them, { x: 0.4, z: 0.6 });
  pets.forget(); pets.tick(1 / 30, { me, them }); assert.ok(far(pets.at('me'), me) < 1.2 && far(pets.at('them'), them) < 1.2);
});
