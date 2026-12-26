// What one sees of something done for two (places/doingView.js), and the sun going down at the beach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CUPS, createDoingView } from '../src/places/doingView.js';
import { THINGS } from '../src/world/doing.js';

const state = (phase, mine = null, theirs = null, me = 1, them = 1) => ({ phase, mine, theirs, full: { me, them }, up: { me: false, them: false }, k: 0 });
const shown = (g) => { const all = []; g.traverseVisible((o) => { if (o.isMesh) all.push(o); }); return all; };
const drinkOf = (cup) => { let d; cup.traverse((o) => { if (o.name === 'drink') d = o; }); return d; };
const tall = (o) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.max.y; };

test('there is a cup for every choice, and any two of them with the table are light enough', () => {
  assert.deepEqual(Object.keys(CUPS).sort(), Object.keys(THINGS.cafe.choices).sort());
  for (const a of Object.keys(CUPS)) for (const b of Object.keys(CUPS)) {
    const v = createDoingView({ scene: 'cafe' }); v.set(state('on', a, b)); v.tick(0.1);
    const n = shown(v.group).reduce((s, o) => s + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0); assert.ok(n < 25000, `${a}, ${b}: ${n} triangles`);
    v.group.traverse((o) => { const p = o.geometry?.attributes.position.array; if (p) assert.ok(p.every(Number.isFinite), `${a}, ${b}: ${o.name}`); }); v.dispose();
  }
});
test('the table comes when both have said yes, the cups when both have chosen, and all of it goes again', () => {
  const v = createDoingView({ scene: 'cafe' }), n = (s) => { v.set(s); return [shown(v.group).length > 0, v.cups.filter((c) => c.visible).length]; };
  for (const p of ['none', 'asked', 'asks']) assert.deepEqual(n(state(p)), [false, 0], p);
  assert.deepEqual(n(state('choose', 'chai')), [true, 0]); assert.deepEqual(n(state('on', 'chai', 'iced')), [true, 2]); assert.deepEqual(n(state('none')), [false, 0]);
});
test("one's own cup stands before one's own seat, whichever that is", () => {
  const v = createDoingView({ scene: 'cafe' }), names = () => v.cups.map((c) => c.children[0].name);
  v.set(state('on', 'chai', 'iced'), true); assert.deepEqual(names(), ['chai', 'iced']); v.set(state('on', 'chai', 'iced'), false); assert.deepEqual(names(), ['iced', 'chai']);
  v.rest.forEach((r, i) => { assert.ok(r.distanceTo(v.cups[i].position) < 1e-9); assert.ok(Math.hypot(r.x - v.seats[i].x, r.z - v.seats[i].z) < 0.6, 'within reach'); assert.ok(Math.sign(v.cups[i].localToWorld(new THREE.Vector3(0.05, 0, 0)).x) === Math.sign(v.seats[i].x)); });
});
test('it gets emptier with every sip, and a cup that is carried stays where the hand holds it', () => {
  const v = createDoingView({ scene: 'cafe' }); v.set(state('on', 'chai', 'chai')); const [mine, theirs] = v.cups.map(drinkOf), before = tall(mine);
  v.cups[0].position.set(0.1, 1.2, 0); v.set(state('on', 'chai', 'chai', 0.5, 1)); for (let i = 0; i < 200; i++) v.tick(1 / 60);
  assert.ok(Math.abs(tall(mine) / before - 0.5) < 0.02); assert.ok(Math.abs(tall(theirs) / before - 1) < 0.001); assert.equal(v.cups[0].position.y, 1.2);
  v.set(state('on', 'chai', 'chai', 0, 1)); for (let i = 0; i < 300; i++) v.tick(1 / 60); assert.equal(mine.visible, false); assert.equal(theirs.visible, true);
});
test('steam rises from what is hot; none from ice, from an empty cup or with "reduce motion"', () => {
  const steams = (calm, a, b, me = 1) => { const v = createDoingView({ scene: 'cafe', calm: () => calm }); v.set(state('on', a, b, me)); for (let i = 0; i < 300; i++) v.tick(1 / 60); return shown(v.group).filter((o) => o.name === 'steam').length; };
  assert.equal(steams(false, 'chai', 'espresso'), 2); assert.equal(steams(false, 'chai', 'iced'), 1); assert.equal(steams(false, 'chai', 'iced', 0), 0); assert.equal(steams(true, 'chai', 'espresso'), 0);
});
test('nothing is left behind, also of a cup that was given back', () => {
  const v = createDoingView({ scene: 'cafe' }), scene = new THREE.Scene(), things = new Set(), gone = new Set(); scene.add(v.group);
  const note = () => v.group.traverse((o) => { for (const x of [o.geometry, o.material, o.material?.map]) if (x && !things.has(x)) { things.add(x); x.addEventListener('dispose', () => gone.add(x)); } });
  note(); v.set(state('on', 'cappuccino', 'iced')); note(); v.set(state('none')); v.set(state('on', 'chocolate', 'espresso')); note(); v.dispose(); assert.equal(gone.size, things.size); assert.equal(scene.children.length, 0);
});
test('at the beach there is nothing new to sit on: the two loungers, and nothing to drink', () => {
  const v = createDoingView({ scene: 'beach' }); v.set(state('on')); v.tick(1); assert.equal(v.seats.length, 2); assert.equal(v.middle.length, 2); assert.equal(v.cups.length + v.rest.length + v.group.children.length, 0); v.dispose();
});
