// Building the streets and the car a little in every frame (places/ahead.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParty } from '../src/party.js';
import { createAhead, whole } from '../src/places/ahead.js';
import { rooftop, rooftopInSteps } from '../src/places/rooftop.js';
import { streets, streetsInSteps } from '../src/places/streets.js';

function* counting(n, log, value) { for (let i = 0; i < n; i++) { log.push(i); yield; } return value; }
test('a little in every frame, then what is good to have; taken early it is whole at once', () => {
  let t = 0; const log = [], more = [], ahead = createAhead({ budget: 3, now: () => t++ }), job = ahead.start(counting(10, log, 'car'), () => counting(2, more));
  ahead.tick(); assert.ok(log.length > 0 && log.length < 10 && !job.done); for (let i = 0; i < 9; i++) ahead.tick(); assert.ok(job.ready && !ahead.busy && more.length === 2); assert.equal(job.take(), 'car');
  const log2 = [], next = ahead.start(counting(10, log2, 'x'), () => counting(2, more)); ahead.tick(); assert.equal(next.take(), 'x'); assert.ok(log2.length === 10 && more.length === 2 && !ahead.busy);
});
test('the streets in pieces are the same streets', () => {
  const shape = (p) => p.group.children.map((o) => [o.name, o.geometry.attributes.position.array.reduce((s, v) => s + v, 0)]), it = streetsInSteps(); let n = 0, s; do { s = it.next(); n++; } while (!s.done);
  assert.ok(n > 80, 'many small pieces'); assert.deepEqual(shape(s.value), shape(streets()));
});
test('the rooftop in pieces is the same rooftop', () => {
  const shape = (p) => p.group.children.map((o) => [o.name, o.geometry.attributes.position.array.reduce((s, v) => s + v, 0)]), it = rooftopInSteps(); let n = 0, s; do { s = it.next(); n++; } while (!s.done);
  assert.ok(n > 40, 'many small pieces'); assert.deepEqual(shape(s.value), shape(rooftop()));
});
test('a place is shown when it is built, not before; called off, it never is', async () => {
  const scene = new THREE.Scene(), party = createParty({ scene }), told = []; const go = () => { party.backdrop('rooftop'); told.push('up'); };
  party.later('beach', () => told.push('beach')); assert.deepEqual(told, ['beach'], 'nothing to wait for');
  party.later('rooftop', go)(); for (let i = 0; i < 300; i++) party.update(0.016); assert.ok(!party.place && !party.ahead.busy, 'called off');
  party.later('rooftop', go); assert.ok(!party.place); for (let i = 0; i < 3000 && !party.place; i++) party.update(0.016); assert.ok(party.place && told.at(-1) === 'up');
  party.later('rooftop', () => told.push('there')); assert.equal(told.at(-1), 'there', 'it stands already');
});
test('the party shows the place that was built ahead, and lets go of one nobody needs', () => {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 1, 2); const party = createParty({ scene }); party.prepare('beach'); assert.ok(!party.ahead.busy, 'a small place needs no time');
  party.prepare('streets'); party.prepare('streets'); assert.ok(party.ahead.busy && !party.place); party.update(0.016); party.backdrop('streets'); assert.ok(party.place && !party.ahead.busy); party.prepare('streets'); assert.ok(!party.ahead.busy, 'it stands already');
  party.backdrop(null); party.prepare('streets'); party.prepare(null); assert.ok(!party.ahead.busy && !party.place); assert.equal(whole(counting(2, [], 7)), 7);
});
