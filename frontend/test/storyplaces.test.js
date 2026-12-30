// The places of the stories (src/story/places/, docs/STORY.md): what they may cost, that they give what the page needs, that calm is calm, and that nothing is left behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tiltOf } from '../src/story/flight.js';
import { circus } from '../src/story/places/circus.js';
import { oldcity } from '../src/story/places/oldcity.js';
import { skyroad } from '../src/story/places/skyroad.js';
import { terrace } from '../src/story/places/terrace.js';

const PLACES = { skyroad: [skyroad, ['crossing', 'flight']], circus: [circus, ['ring', 'news', 'home']], oldcity: [oldcity, ['below', 'noor', 'light', 'answer']], terrace: [terrace, ['call', 'free']] };
const parts = (g) => { const all = []; g.traverse((o) => { if (o.geometry) all.push(o); }); return all; };
const fine = (list) => list.every((v) => Number.isFinite(v));

for (const [name, [build, scenes]] of Object.entries(PLACES)) test(`${name}: light, whole, and gone completely afterwards`, () => {
  const place = build(), all = parts(place.group), triangles = all.reduce((n, o) => n + (o.isPoints || o.isLineSegments ? 0 : ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.geometry.instanceCount < 1e6 ? o.geometry.instanceCount : 1)), 0);
  assert.ok(triangles < 60000, `${triangles} triangles`); assert.ok(all.length <= 18, `${all.length} meshes`); place.group.traverse((o) => assert.ok(!o.isLight));
  for (const o of all) assert.ok(fine([...o.geometry.attributes.position.array]), o.name);
  for (const k of ['eye', 'at', 'me', 'them']) assert.ok(place.spots[k].length === 3 && fine(place.spots[k]), k); assert.ok(place.background && place.light && place.fog.length === 3);
  for (const s of scenes) for (const picks of [{}, { way: 'storm', take: 'lamp' }, { way: 'towers', take: 'whistle' }]) { place.when(s, picks); for (let i = 0; i < 20; i++) place.update(0.1); }
  const things = new Set(all.flatMap((o) => [o.geometry, o.material])), gone = new Set(); for (const x of things) x.addEventListener('dispose', () => gone.add(x));
  const scene = new THREE.Scene(); scene.add(place.group); place.dispose(); assert.equal(gone.size, things.size); assert.equal(scene.children.length, 0);
});

test('the sky road: the car is where the flight has it, and leans as the page leans the two in it', () => {
  const p = skyroad(), car = p.group.getObjectByName('car'); p.when('flight', { way: 'towers' });
  const at = { s: 900, x: 3, y: -2, lean: 0.8, rise: -0.5 }; p.fly(at, [{ k: 0, s: 930, x: 1, y: 1 }]); p.update(1 / 60); assert.deepEqual(car.position.toArray(), [3, -2, 0]);
  const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(...tiltOf(at))), seat = p.spots.seats.me, here = new THREE.Vector3(p.flyer.seats[0].x, p.flyer.floor, p.flyer.seats[0].z).applyQuaternion(car.quaternion), there = new THREE.Vector3(...seat).applyQuaternion(want);
  assert.ok(here.distanceTo(there) < 1e-6, 'the page puts the driver on the driver’s seat'); assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(car.quaternion).z < -0.9, 'it looks ahead'); assert.ok(seat[0] > 0 && p.spots.seats.them[0] < 0); p.dispose();
});

test('the sky road: towers only on the way between them, rain only in the storm, which comes slowly; the lightning swells and never flashes', () => {
  const p = skyroad(), rain = p.group.getObjectByName('rain'), near = p.group.getObjectByName('near towers'), flash = p.group.getObjectByName('clouds').material.uniforms.flash;
  p.when('flight', { way: 'towers' }); p.update(0.5); assert.ok(near.visible && !rain.visible);
  p.when('flight', { way: 'storm' }); p.update(1 / 60); assert.ok(!near.visible && !rain.visible); let was = flash.value, most = 0; for (let i = 0; i < 60 * 25; i++) { p.update(1 / 60); most = Math.max(most, Math.abs(flash.value - was)); was = flash.value; } assert.ok(rain.visible); assert.ok(most < 0.02, `changes by ${most} from one picture to the next`);
  p.when('crossing', {}); p.update(0.1); assert.ok(!rain.visible); p.dispose();
});

test('the sky road, calm: the clouds stand still, the lightning is only a glow', () => {
  const p = skyroad({ calm: () => true }), u = p.group.getObjectByName('clouds').material.uniforms; p.when('flight', { way: 'storm' }); for (let i = 0; i < 300; i++) p.update(0.05); assert.equal(u.time.value, 0); const a = u.flash.value; p.update(1); assert.equal(u.flash.value, a); assert.ok(a < 0.2); p.dispose();
});

test('the circus: what one looks for lies between the two, in sight on a phone; at home first all goes dark, then one light comes on in the middle', () => {
  const p = circus(), { eye, at } = p.spots, camera = new THREE.PerspectiveCamera(40, 412 / 768, 0.05, 60); camera.position.set(...eye.map((v, i) => at[i] + (v - at[i]) * 1.12)); camera.lookAt(...at); camera.updateMatrixWorld();
  const seen = (q) => new THREE.Vector3(...q).project(camera); for (const id of ['paw', 'ticket', 'radio']) { const v = seen(p.spots[id]); assert.ok(Math.abs(v.x) < 0.8 && v.y > -0.42 && v.y < 0.8, `${id} ${v.toArray()}`); }
  for (const [x, , z] of [p.spots.me, p.spots.them].map(([a, b]) => [a, 0, b])) assert.ok(Math.abs(seen([x, 1.6, z]).x) < 0.85);
  const beam = p.group.getObjectByName('beam').material.uniforms.beam, tent = p.group.getObjectByName('tent').material.uniforms.tent; p.when('home', {}); for (let i = 0; i < 25; i++) p.update(0.1); assert.ok(beam.value < 0.1 && tent.value < 0.1); for (let i = 0; i < 30; i++) p.update(0.1); assert.ok(beam.value > 1 && tent.value < 0.1);
  const paw = p.group.getObjectByName('paw').material.color; p.when('ring', {}); for (let i = 0; i < 20; i++) p.update(0.1); const dim = paw.r; p.lit('paw'); for (let i = 0; i < 20; i++) p.update(0.1); assert.ok(paw.r > 2 * dim); p.dispose();
});

test('the old city: the four lamps are in sight on a phone, come on when they are lit and stay so; in `light` the others follow one after another, then a window opens; in `answer` two eyes', () => {
  const p = oldcity(), { eye, at } = p.spots, camera = new THREE.PerspectiveCamera(40, 412 / 768, 0.05, 60); camera.position.set(...eye.map((v, i) => at[i] + (v - at[i]) * 1.12)); camera.lookAt(...at); camera.updateMatrixWorld();
  for (const id of ['l1', 'l2', 'l3', 'l4', 'eyes']) { const v = new THREE.Vector3(...p.spots[id]).project(camera); assert.ok(Math.abs(v.x) < 0.95 && v.y > -0.3 && v.y < 0.8, `${id} ${v.toArray()}`); }
  const lamps = p.group.getObjectByName('road').material.uniforms.lamps.value, on = () => lamps.slice(0, 7).map((l) => (l.w > 0.4 ? 1 : 0)).join(''), run = (s) => { for (let i = 0; i < s * 20; i++) p.update(0.05); }, room = p.group.getObjectByName('room');
  p.when('below', { take: 'lamp' }); run(2); assert.equal(on(), '0000000'); p.lit('l2'); run(2); assert.equal(on(), '0100000'); p.lit('l1'); p.lit('nothing'); run(9); assert.equal(on(), '1100000');
  p.when('noor', {}); run(3); assert.equal(on(), '1111000'); p.when('light', {}); run(3.6); assert.match(on(), /^1111[01]00$/); assert.ok(!room.visible); run(6); assert.equal(on(), '1111111'); assert.ok(room.visible);
  const eyes = p.group.getObjectByName('glow').geometry.attributes.much; p.when('answer', {}); run(2); assert.equal(eyes.getX(9), 0); run(7.3); assert.ok(eyes.getX(9) > 0.5); p.dispose();
});

test('the terrace: the car comes down after a while and waits behind the railing; at the end it is gone and the two look at the city; Noor’s way goes from roof to roof', () => {
  const p = terrace(), car = p.group.getObjectByName('car'), run = (s) => { for (let i = 0; i < s * 10; i++) p.update(0.1); }; p.when('call', {}); run(3); assert.ok(!car.visible); run(13); assert.ok(car.visible && car.position.y > 0.5); run(6); const at = car.position.clone(); assert.ok(at.z < -5 && Math.abs(at.x) < 1); run(1); assert.ok(at.distanceTo(car.position) < 0.15);
  const faces = p.spots.me[2]; p.when('free', {}); assert.ok(!car.visible && Math.cos(p.spots.me[2]) < 0 && Math.cos(faces) > 0); assert.ok(p.spots.run.length > 5); p.spots.run.reduce((a, b) => { assert.ok(b[2] <= a[2] && Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 14); return b; }); p.dispose();
  const still = terrace({ calm: () => true }), c = still.group.getObjectByName('car'); still.when('call', {}); for (let i = 0; i < 140; i++) still.update(0.1); const one = c.position.clone(); still.update(1); assert.ok(c.visible && one.distanceTo(c.position) === 0); still.dispose();
});
