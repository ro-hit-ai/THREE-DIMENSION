// The club's moods for two who dance (places/disco.js), and how party.js hands their light on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParty } from '../src/party.js';
import { MOODS, STEPS, TURN, disco } from '../src/places/disco.js';

const find = (p, name) => p.group.getObjectByName(name), floor = (p) => find(p, 'floor').material.uniforms, run = (p, s) => { for (let i = 0; i < s * 60; i++) p.update(1 / 60); };
const spots = (p) => { const all = []; p.group.traverse((o) => { if (o.name === 'beam') all.push(o.parent); }); return all; }, colours = (p) => spots(p).map((o) => o.children[0].material.uniforms.colour.value.getHexString());

test('slow: warm and dim, everything goes slower, and a soft spot is on the two; then it is as always again', () => {
  const p = disco(), usual = p.light, before = colours(p), things = find(p, 'things').material.color; assert.equal(spots(p).filter((o) => o.visible).length, 5);
  p.mood('slow'); assert.equal(p.light, MOODS.slow.light); p.update(1 / 60); assert.ok(floor(p).slow.value > 0 && floor(p).slow.value < 0.1, 'softly, not at once'); run(p, 6); assert.equal(floor(p).slow.value, 1); assert.equal(spots(p).filter((o) => o.visible).length, 6); assert.ok(things.r > things.b && things.r < 0.5);
  const t = floor(p).time.value; run(p, 1); assert.ok(Math.abs(floor(p).time.value - t - MOODS.slow.pace) < 0.01);
  p.mood(null); run(p, 6); assert.equal(p.light, usual); assert.equal(floor(p).slow.value + floor(p).lively.value, 0); assert.deepEqual(colours(p), before); assert.equal(things.getHex(), 0xffffff); assert.equal(spots(p).filter((o) => o.visible).length, 5); assert.equal(find(p, 'ball').material.color.getHex(), 0xffffff);
});
test('lively: the colours move, but nothing changes more than three times a second', () => {
  const p = disco(); p.mood('lively'); run(p, 5); const a = colours(p); run(p, 2); assert.notDeepEqual(colours(p), a); assert.equal(p.light.turning, true);
  for (const { pace } of Object.values(MOODS)) assert.ok(STEPS * pace < 3 && 48 * TURN * pace < 3);
});
test('with "reduce motion" a mood is there at once and stands still; what is no mood is the club as always', () => {
  const p = disco({ calm: () => true }); p.mood('slow'); assert.equal(floor(p).slow.value, 1); run(p, 1); assert.equal(floor(p).time.value, 0); p.mood('lively'); assert.deepEqual([floor(p).slow.value, floor(p).lively.value], [0, 1]); const a = colours(p); run(p, 2); assert.deepEqual(colours(p), a);
  for (const bad of [undefined, 'constructor', 5]) { p.mood(bad); assert.equal(floor(p).slow.value + floor(p).lively.value, 0); }
});
test('the stage gets the light of the mood; a place without moods stays as it is', () => {
  const scene = new THREE.Scene(), lights = []; scene.add(new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial())); const party = createParty({ scene }, { onPlace: (l) => lights.push(l) });
  party.mood('slow'); party.backdrop('cafe'); party.mood('slow'); assert.equal(lights.length, 1); party.backdrop('disco'); party.mood('slow'); assert.equal(lights.at(-1), MOODS.slow.light); party.mood(null); assert.equal(lights.at(-1), lights[1]);
});
