// What one sees of something done for two (places/doingView.js), and the sun going down at the beach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParty } from '../src/party.js';
import { beach } from '../src/places/beach.js';
import { eveningAt } from '../src/places/dusk.js';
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
test('the sun goes down: by day the beach is as always, then its light, sky and haze change, and the people stay well lit', () => {
  const p = beach(), sky = () => p.group.getObjectByName('evening'), day = { light: p.light, background: p.background, fog: p.fog }; p.sunset(0); assert.equal(sky(), undefined); assert.equal(p.light, day.light);
  let was = 1; for (let k = 0.05; k <= 1.001; k += 0.05) { p.sunset(k); const e = eveningAt(k); assert.ok(k < 0.8 ? e.high < was : e.high <= was, 'lower and lower'); was = e.high; assert.equal(p.fog[0], p.background); assert.ok(sky().visible && p.light.key >= 0.9 && p.light.rim >= day.light.rim, `${k}`); }
  assert.ok(eveningAt(0.4).high > 0 && eveningAt(0.8).high < -0.055, 'gone before the stars'); const sand = p.group.getObjectByName('sand').material.color; assert.ok(sand.r < 0.3 && sand.b > sand.r);
  p.sunset(0); assert.equal(sky().visible, false); assert.equal(sand.getHex(), 0xffffff); assert.equal(p.background, day.background); assert.deepEqual([p.light.key, p.light.keyTint, p.light.rim, p.light.rimTint], [day.light.key, day.light.keyTint, day.light.rim, day.light.rimTint]);
  for (const bad of [NaN, undefined, -3, 9]) p.sunset(bad); const m = sky().material, clouds = m.uniforms.clouds.value, gone = new Set(); for (const x of [m, clouds]) x.addEventListener('dispose', () => gone.add(x)); p.dispose(); assert.equal(gone.size, 2);
});
test('the stage gets the evening: its sky, haze and lamps; elsewhere nothing happens', () => {
  const scene = new THREE.Scene(), lights = []; scene.background = new THREE.Color(0x111111); scene.fog = new THREE.Fog(0x363b49, 8, 20); scene.add(new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial()));
  const party = createParty({ scene }, { onPlace: (l) => lights.push(l) }); party.sunset(1); party.backdrop('cafe'); party.sunset(1); assert.equal(lights.length, 1); party.backdrop('beach'); const day = scene.fog.color.getHex();
  party.sunset(0.6); assert.notEqual(scene.fog.color.getHex(), day); assert.equal(scene.background.getHex(), scene.fog.color.getHex()); assert.equal(lights.length, 3); party.backdrop('studio'); assert.equal(scene.fog.color.getHex(), 0x363b49); party.backdrop('beach'); assert.equal(scene.fog.color.getHex(), day, 'the next visit begins by day');
});
