// What hides somebody from the camera in a flat, and what does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { between } from '../src/home/between.js';

const shelf = { id: 's', kind: 'shelf', cover: 0, x: 0, z: 1, turn: 0 }, table = { id: 't', kind: 'low', cover: 0, x: 0, z: 1, turn: 0 }, plan = (...pieces) => ({ v: 1, wall: 0, floor: 0, light: 'day', pieces });
test('a shelf in the way is found, from both sides and turned; beside or behind the person it is not', () => {
  for (const turn of [0, 0.7, Math.PI / 2, Math.PI]) assert.deepEqual(between(plan({ ...shelf, turn }), [0, 1.6, 3], [0, 1.1, 0]), ['s'], String(turn));
  assert.deepEqual(between(plan(shelf), [0, 1.1, -1], [0, 1.6, 3]), ['s']); assert.deepEqual(between(plan(shelf), [3, 1.6, 3], [3, 1.1, 0]), []); assert.deepEqual(between(plan(shelf), [0, 1.6, 5], [0, 1.1, 2]), []);
});
test('a low table one looks over stays, and so does the seat one sits on', () => { assert.deepEqual(between(plan(table), [0, 1.75, 4], [0, 1.1, 0]), []); assert.deepEqual(between(plan(shelf), [0, 1.6, 3], [0, 1.1, 0], ['s']), []); });
test('a game finds the free part of the floor in every flat', async () => {
  const { around, openSpot } = await import('../src/home/walk.js'), { firstPlan, ROOM } = await import('../src/home/plan.js'), { SAMPLES } = await import('../src/home/samples.js');
  for (const p of [plan(), firstPlan(), ...SAMPLES.map((f) => f.plan)]) { const [x, z] = openSpot(p); assert.ok(Math.abs(x) <= ROOM.x - 1.15 && Math.abs(z) <= ROOM.z - 1.15); assert.ok(around(p, x, z, 1.05).length <= 3, `${around(p, x, z, 1.05)}`); }
  assert.deepEqual(around(plan(shelf), 0, 1, 0.5), ['s']); assert.deepEqual(around(plan(shelf), 0, -2, 0.5), []);
});
