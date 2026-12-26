// Selfies at home (home/selfie.js), in every flat we have, from every pair of seats and from all over the floor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { between } from '../src/home/between.js';
import { ROOM, firstPlan } from '../src/home/plan.js';
import { SAMPLES } from '../src/home/samples.js';
import { selfieSpot } from '../src/home/selfie.js';
import { canSit, createFloor, seatsOf } from '../src/home/walk.js';

const FLATS = [{ name: 'the first', plan: firstPlan() }, ...SAMPLES], turn = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
function good(name, plan, me, them) {
  const s = selfieSpot(plan, me, them), at = `${name}: ${[me, them].map((w) => w.seat?.id ?? `${w.x.toFixed(1)},${w.z.toFixed(1)}`).join(' and ')}`; assert.ok(s, `${at}: none`);
  const { from, to, fov } = s, floor = createFloor(plan), half = (fov / 2) * (Math.PI / 180); assert.ok(Math.abs(from[0]) < ROOM.x && Math.abs(from[2]) < ROOM.z && from[1] > 0.8 && from[1] < 2.2, `${at}: the camera is in the wall`); assert.ok(fov >= 28 && fov <= 54, `${at}: ${fov}`);
  const ahead = Math.atan2(to[0] - from[0], to[2] - from[2]), sat = s.me.sit !== null, stay = sat ? [me.seat.piece, them.seat.piece] : [], xs = [];
  for (const [w, who] of [[s.me, me], [s.them, them]]) {
    const face = [w.x, w.sit === null ? 1.6 : w.sit + 0.74, w.z], dx = face[0] - from[0], dz = face[2] - from[2], d = Math.hypot(dx, dz), side = turn(Math.atan2(dx, dz) - ahead); xs.push(Math.atan2(dx, dz));
    assert.ok(side + 0.14 / d < half, `${at}: a face is cut off at the side`); assert.ok(Math.abs(Math.atan2(face[1] - from[1], d) - Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2]))) + 0.2 / d < half, `${at}: cut off above`);
    assert.ok(turn(w.yaw - Math.atan2(-dx, -dz)) < 1.05, `${at}: turned away`); assert.deepEqual(between(plan, from, face, stay), [], `${at}: something is in front`);
    if (sat) assert.ok(w.x === who.x && w.z === who.z, `${at}: moved from the seat`); else assert.ok(floor.free(w.x, w.z, 0.19), `${at}: in the furniture`);
  }
  assert.ok(turn(xs[0] - xs[1]) > 0.1, `${at}: one hides the other`); return s;
}
for (const { name, plan } of FLATS) test(`${name}: wherever the two are, both faces are in the picture and nothing before them`, () => {
  const floor = createFloor(plan), seats = seatsOf(plan).filter((s) => canSit(floor, s)), sits = (s) => ({ x: s.x, z: s.z, yaw: s.yaw, seat: s }), spots = []; let stayed = 0;
  for (let x = -4; x <= 4; x += 2) for (let z = -2.6; z <= 2.6; z += 1.7) if (floor.free(x, z)) spots.push({ x, z, yaw: x + z, seat: null });
  for (const a of seats) for (const b of seats) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 1.35 && good(name, plan, sits(a), sits(b)).me.sit !== null) stayed++;
  spots.forEach((p, i) => { good(name, plan, p, { ...p, x: p.x + 0.8 }); good(name, plan, p, i % 2 ? spots[(i * 5 + 1) % spots.length] : sits(seats[i % seats.length])); }); assert.ok(stayed > 0, 'nobody can stay on a seat for it');
});
