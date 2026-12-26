// What one sees of something done for two (places/doingView.js), and the sun going down at the beach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParty } from '../src/party.js';
import { beach } from '../src/places/beach.js';
import { eveningAt } from '../src/places/dusk.js';
import { DISHES } from '../src/places/dinner.js';
import { CUPS, GLASSES, createDoingView } from '../src/places/doingView.js';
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
  v.rest.forEach((r, i) => { assert.ok(r.distanceTo(v.cups[i].position) < 1e-9); const s = v.seats[i], x = r.x - s.x, z = r.z - s.z, ahead = x * Math.sin(s.yaw) + z * Math.cos(s.yaw), right = -x * Math.cos(s.yaw) + z * Math.sin(s.yaw); assert.ok(Math.abs(ahead - 0.41) < 1e-6 && Math.abs(right - 0.1) < 1e-6, 'before the right hand');
    const body = v.cups[i].localToWorld(new THREE.Vector3(v.rims[i].x, 0, 0)).sub(r); assert.ok(-body.x * Math.cos(s.yaw) + body.z * Math.sin(s.yaw) < -0.02, 'its handle to the right'); assert.ok(Math.hypot(r.x + body.x - v.meet.x, r.z + body.z - v.meet.z) < 0.3, 'on the table'); });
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
test('the sun goes down: one comes late in the day with the sun over the sea, then light, sky and haze change, and the people stay well lit', () => {
  const p = beach(), sky = () => p.group.getObjectByName('evening'), day = { light: p.light, background: p.background, fog: p.fog }; p.sunset(0); assert.ok(sky().visible, 'golden from the start'); assert.deepEqual(p.light, day.light); assert.ok(sky().material.uniforms.high.value > 0.05, 'the sun still stands over the sea');
  let was = 1; for (let k = 0.05; k <= 1.001; k += 0.05) { p.sunset(k); const e = eveningAt(k); assert.ok(k < 0.8 ? e.high < was : e.high <= was, 'lower and lower'); was = e.high; assert.equal(p.fog[0], p.background); assert.ok(sky().visible && p.light.key >= 0.9 && p.light.rim >= 1.9, `${k}`); }
  assert.ok(eveningAt(0.4).high > 0 && eveningAt(0.8).high < -0.055, 'gone before the stars'); const sand = p.group.getObjectByName('sand').material.color, first = beach(), late = first.group.getObjectByName('sand').material.color.getHex(); first.dispose(); assert.ok(sand.r < 0.3 && sand.b > sand.r);
  p.sunset(0); assert.equal(sand.getHex(), late); assert.equal(p.background, day.background); assert.deepEqual([p.light.key, p.light.keyTint, p.light.rim, p.light.rimTint], [day.light.key, day.light.keyTint, day.light.rim, day.light.rimTint]);
  for (const bad of [NaN, undefined, -3, 9]) p.sunset(bad); const m = sky().material, clouds = m.uniforms.clouds.value, gone = new Set(); for (const x of [m, clouds]) x.addEventListener('dispose', () => gone.add(x)); p.dispose(); assert.equal(gone.size, 2);
});
test('the stage gets the evening: its sky, haze and lamps; elsewhere nothing happens', () => {
  const scene = new THREE.Scene(), lights = []; scene.background = new THREE.Color(0x111111); scene.fog = new THREE.Fog(0x363b49, 8, 20); scene.add(new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial()));
  const party = createParty({ scene }, { onPlace: (l) => lights.push(l) }); party.sunset(1); party.backdrop('cafe'); party.sunset(1); assert.equal(lights.length, 1); party.backdrop('beach'); const day = scene.fog.color.getHex();
  party.sunset(0.6); assert.notEqual(scene.fog.color.getHex(), day); assert.equal(scene.background.getHex(), scene.fog.color.getHex()); assert.equal(lights.length, 3); party.backdrop('studio'); assert.equal(scene.fog.color.getHex(), 0x363b49); party.backdrop('beach'); assert.equal(scene.fog.color.getHex(), day, 'the next visit begins as the first');
});
test('dinner on the rooftop: five dishes, each with its drink, light enough, and eaten bit by bit', () => {
  assert.deepEqual(Object.keys(DISHES).sort(), ['biryani', 'dosa', 'pasta', 'salad', 'sushi']); const food = (v) => shown(v.group).filter((o) => o.name === 'food');
  for (const [i, a] of Object.keys(DISHES).entries()) {
    assert.ok(GLASSES[DISHES[a].drink]); const b = Object.keys(DISHES)[(i + 1) % 5], v = createDoingView({ scene: 'rooftop' }), run = () => { for (let k = 0; k < 300; k++) v.tick(1 / 60); };
    v.set(state('choose', a)); assert.equal(food(v).length, 0); v.set(state('on', a, b)); run(); assert.deepEqual(v.cups.map((c) => c.children[0].name), [DISHES[a].drink, DISHES[b].drink]); assert.ok(v.rims.every((q) => q.r > 0) && v.meet && v.cups[0].userData.shape.rim);
    const n = shown(v.group).reduce((s, o) => s + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0); assert.ok(n < 25000, `${a}, ${b}: ${n} triangles`); v.group.traverse((o) => { const p = o.geometry?.attributes.position.array; if (p) assert.ok(p.every(Number.isFinite), `${a}: ${o.name}`); });
    const [mine, theirs] = food(v), all = mine.geometry.index.count; let was = Infinity; assert.equal(mine.geometry.drawRange.count, all);
    for (const f of [5, 4, 3, 2, 1]) { v.set(state('on', a, b, f / 6, 1)); run(); assert.ok(mine.geometry.drawRange.count < was && mine.geometry.drawRange.count > 0, a); was = mine.geometry.drawRange.count; } assert.ok(was < 0.55 * all, `${a}: ${was} of ${all} left at the end`);
    v.set(state('on', a, b, 0, 1)); run(); assert.equal(mine.visible, false); assert.ok(theirs.visible && theirs.geometry.drawRange.count === theirs.geometry.index.count); v.dispose();
  }
});
test('dinner: the plates are on the table and not in the glasses, one\'s own before one\'s own seat, and nothing is left behind', () => {
  const v = createDoingView({ scene: 'rooftop' }), scene = new THREE.Scene(), things = new Set(), gone = new Set(), plates = () => v.group.children.filter((o) => DISHES[o.name]); scene.add(v.group);
  const note = () => v.group.traverse((o) => { for (const x of [o.geometry, o.material, o.material?.map]) if (x && !things.has(x)) { things.add(x); x.addEventListener('dispose', () => gone.add(x)); } });
  v.set(state('on', 'sushi', 'salad'), false); note(); assert.deepEqual(plates().map((o) => o.name), ['salad', 'sushi']);
  plates().forEach((p, i) => { assert.ok(Math.hypot(p.position.x - v.meet.x, p.position.z - v.meet.z) + 0.104 < 0.345, 'on the table'); assert.ok(Math.hypot(p.position.x - v.seats[i].x, p.position.z - v.seats[i].z) < 0.5); v.rest.forEach((q, k) => { const g = v.cups[k].localToWorld(new THREE.Vector3(v.rims[k].x, 0, 0)); assert.ok(Math.hypot(g.x - p.position.x, g.z - p.position.z) > 0.104 + 0.034, 'beside the glass'); }); });
  assert.ok(plates()[0].position.distanceTo(plates()[1].position) > 0.21); v.set(state('on', 'dosa', 'biryani'), false); note(); v.dispose(); assert.equal(gone.size, things.size); assert.equal(scene.children.length, 0);
});
