// Sitting on the square: the seats (world/seats.js), walking to one (world/lobby.js) and the pose (avatar/sit.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SEAT, SEATS, benchAt, seatAlong, seatNear } from '../src/world/seats.js';
import { EDGE, createLobby } from '../src/world/lobby.js';
import { createAvatar } from '../src/avatar/index.js';
import { sitPose } from '../src/avatar/sit.js';

function start() {
  const sent = [], o = {}, storage = { getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = v; } }; let on;
  const lobby = createLobby({ storage, random: () => '0123456789abcdef-key', describe: () => ({ name: 'Asha', avatar: {} }), connect(x) { on = x; return { open: false, send: (m) => sent.push(m), close() {} }; } });
  const say = (type, more = {}) => on.message({ type, ...more }); lobby.enter(); on.state('open');
  say('lobby', { you: { id: 'p1', x: 0, z: 5, yaw: 0 }, people: [{ id: 'p2', name: 'Ravi', avatar: {}, open: true, x: 3, z: 5, yaw: 0 }, { id: 'p3', name: 'Mia', avatar: {}, x: 0, z: -6, yaw: 0, seat: 9 }] }); sent.length = 0;
  return { lobby, sent, say, me: lobby.state.me, run(s, push) { for (let i = 0; i < s * 60; i++) lobby.tick(1 / 60, push); } };
}

test('sixteen places, on the ground one can walk, looking at the fountain; the server has the same (test_lobby.py)', () => {
  assert.equal(SEATS.length, 16); assert.deepEqual([0, 5].map((n) => [SEATS[n].x, SEATS[n].z, SEATS[n].yaw].map((v) => +v.toFixed(2))), [[0.37, 8.6, 3.14], [8.6, 0.37, -1.57]]);
  for (const s of SEATS) { assert.ok(Math.hypot(...s.front) <= EDGE && Math.hypot(s.x, s.z) - EDGE > 0.5, 'one walks up to it, not into it'); assert.ok(Math.sin(s.yaw) * s.x + Math.cos(s.yaw) * s.z < -8); }
  assert.equal([0, 1, 2, 3, 4, 5, 6, 7].filter((i) => benchAt(i).couch).length, 4); assert.equal(seatNear(0, 0, 3), null); assert.equal(seatNear(0.4, 8, 3), 0); assert.equal(seatNear(0.4, 8, 3, (n) => n !== 0), 1);
});
test('one walks to the seat, asks for it, sits when the server says so, and walking on stands one up', () => {
  const w = start(); w.lobby.sit(0); w.run(4); assert.deepEqual(w.sent.at(-1), { type: 'lobby-sit', seat: 0 }); assert.equal(w.me.seat, null, 'not before the server has said it');
  w.say('lobby-sit', { id: 'p1', seat: 0 }); w.run(2); assert.equal(w.me.seat, 0); assert.ok(Math.hypot(w.me.x - SEATS[0].x, w.me.z - SEATS[0].z) < 0.01 && w.me.speed === 0); w.sent.length = 0; w.run(1); assert.equal(w.sent.length, 0);
  w.run(0.5, [0, -1]); assert.deepEqual(w.sent[0], { type: 'lobby-sit', seat: null }); assert.equal(w.me.seat, null); assert.ok(w.me.z < 8);
});
test('pointing at any part of a couch means its nearest free place; the ground stays the ground', () => {
  const at = (x, y, z, free) => { const o = [0, 1.7, 3], d = [x - o[0], y - o[1], z - o[2]], l = Math.hypot(...d); return seatAlong(o, d.map((v) => v / l), free); };
  for (const y of [0.1, 0.47, 0.85]) { assert.equal(at(0.5, y, 8.5), 0); assert.equal(at(-0.5, y, 8.5), 1); } assert.equal(at(0.5, 0.5, 8.5, (n) => n !== 0), 1); assert.equal(at(0.5, 0.5, 8.5, () => false), null); assert.equal(at(0, 0, 6), null); assert.equal(at(0, 3, 8), null);
});
test('Stand steps off the seat without a jump, and nobody walks into or behind a couch', () => {
  const w = start(); w.lobby.sit(0); w.run(4); w.say('lobby-sit', { id: 'p1', seat: 0 }); w.run(2); w.lobby.stand(); let z = w.me.z;
  for (let i = 0; i < 90; i++) { w.lobby.tick(1 / 60); assert.ok(Math.hypot(w.me.x - SEATS[0].x, w.me.z - z) < 0.06); z = w.me.z; } assert.ok(Math.hypot(w.me.x, w.me.z) <= EDGE + 0.05);
  w.lobby.go(0.3, 12); w.run(3); assert.ok(Math.hypot(w.me.x, w.me.z) <= EDGE + 0.05); w.run(2, [0.2, 1]); assert.ok(Math.hypot(w.me.x, w.me.z) <= EDGE + 0.05);
});
test('a question on the way does not stop one from sitting down beside them', () => { const w = start(); w.lobby.sit(1); w.run(0.5); w.say('lobby-near', { id: 'p2' }); w.run(4); assert.ok(w.sent.some((m) => m.type === 'lobby-sit' && m.seat === 1)); });
test('a taken seat is said to be taken, and is not offered', () => {
  const w = start(); assert.equal(w.lobby.people[1].seat, 9); assert.notEqual(w.lobby.seatBy(SEATS[9].x, SEATS[9].z, 1), 9);
  w.lobby.sit(0); w.run(4); w.say('lobby-sit', { id: 'p1', seat: null, taken: true }); assert.match(w.lobby.state.note, /sitting there/); assert.equal(w.me.seat, null);
  w.say('lobby-sit', { id: 'p2', seat: 4 }); w.run(3); const p = w.lobby.people[0]; assert.ok(p.seat === 4 && p.speed === 0 && Math.hypot(p.x - SEATS[4].x, p.z - SEATS[4].z) < 0.05); w.say('lobby-sit', { id: 'p2', seat: 99 }); assert.equal(p.seat, null);
});
test('sitting: the thighs level, the shins upright, also for tall and small ones; a wave does not lift one off the seat', () => {
  for (const s of [0.85, 1, 1.15]) { const p = sitPose(SEAT, s); assert.ok(p.legs.hip_l[0] < -1.1 && Math.abs(p.legs.hip_l[0] + p.legs.knee_l[0]) < 0.1); assert.ok(Math.abs(0.92 * s + p.rootY - SEAT - 0.1) < 1e-9); }
  const a = createAvatar(), run = (s) => { for (let i = 0; i < s * 60; i++) a.update(1 / 60); }; a.setSit(SEAT); run(1.5); const low = a.object3d.position.y; assert.ok(Math.abs(low - (SEAT + 0.1 - 0.92)) < 0.01);
  a.play('dance'); run(1); assert.ok(Math.abs(a.object3d.position.y - low) < 0.01 && a.joints.hip_l.rotation.x < -1.2); run(8); a.setSit(null); run(1.5); assert.ok(Math.abs(a.object3d.position.y) < 0.02);
});
