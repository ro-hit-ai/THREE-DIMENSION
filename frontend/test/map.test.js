// The demo passengers know the same places as the page (backend/app/demo.py, world/goals.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GOALS } from '../src/world/goals.js';
import { standsAt } from '../src/world/map.js';
import { nobodyHere } from '../src/world/lobby.js';
test('the small map steps aside only while the car stands before a place', () => {
  for (const [k, g] of Object.entries(GOALS)) { assert.equal(standsAt({ x: g.x, z: g.z, v: 0 }), true, k); assert.equal(standsAt({ x: g.x, z: g.z, v: 5 }), false, k); }
  assert.equal(standsAt({ x: 2, z: -26, v: 0 }), false, 'where a ride begins');
});
test('with nobody on the square it still says who is out driving with a free seat', () => {
  assert.match(nobodyHere(), /^Nobody else is here yet/); assert.match(nobodyHere([{ name: 'Mia' }]), /Mia is out for a drive with a free seat/); assert.match(nobodyHere([{ name: 'Mia' }, { name: 'Leo' }]), /Mia and Leo are out/); assert.match(nobodyHere([], [{}]), /hangout you can join/);
});
test('a demo passenger only wishes for places there are', () => { const py = fs.readFileSync(new URL('../../backend/app/demo.py', import.meta.url), 'utf8'); const list = py.match(/GOALS, WISHES = \(([^)]+)\)/)[1]; assert.deepEqual([...list.matchAll(/"(\w+)"/g)].map((m) => m[1]), Object.keys(GOALS)); });
