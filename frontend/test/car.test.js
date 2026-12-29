// The car for two (src/places/car.js): its size, room for two people, wheels that turn the right way, what it costs, and that nothing is left behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAR, createCar } from '../src/places/car.js';

const parts = (g) => { const all = []; g.traverse((o) => { if (o.geometry) all.push(o); }); return all; };
const named = (car, name) => parts(car.group).filter((o) => o.name === name);
/** Every corner of the parts, where it stands in the car. */
function corners(car, names) { car.group.updateMatrixWorld(true); const out = []; for (const n of names) for (const o of named(car, n)) for (let i = 0, a = o.geometry.attributes.position; i < a.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); return out; }
const SOLID = ['paint', 'things', 'rear wheels', 'front wheel', 'steering wheel', 'glass', 'windscreen'];

test('it stands on the ground, in the middle, and is as large as it says', () => {
  const car = createCar(), box = new THREE.Box3().setFromPoints(corners(car, SOLID)), size = box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(box.min.y) < 0.003, `lowest ${box.min.y}`); assert.ok(Math.abs(box.max.y - CAR.height) < 0.03, `highest ${box.max.y}`);
  assert.ok(Math.abs(box.min.x + box.max.x) < 0.01 && Math.abs(box.min.z + box.max.z) < 0.1); assert.ok(Math.abs(size.z - CAR.length) < 0.06, `long ${size.z}`);
  assert.ok(Math.max(...corners(car, ['things']).map((p) => p.x)) <= CAR.width / 2 + 0.01);
  for (const o of parts(car.group)) for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
});

test('two seats, the driver behind the wheel, and nothing where the people are', () => {
  const car = createCar(), [driver, other] = car.seats; assert.equal(car.seats.length, 2); assert.equal(driver.x, -other.x); assert.ok(Math.abs(driver.x) * 2 > 0.6, 'shoulder to shoulder, not into each other');
  for (const s of car.seats) assert.ok(s.y >= 0.35 && s.y <= 0.5); assert.equal(car.wheelAt.x, driver.x); const reach = Math.hypot(car.wheelAt.z - driver.z, car.wheelAt.y - 1.08); assert.ok(reach > 0.3 && reach < 0.55, `arms ${reach}`);
  for (const p of corners(car, SOLID)) for (const s of car.seats) { const x = Math.abs(p.x - s.x), z = p.z - s.z;
    assert.ok(!(x < 0.2 && z > -0.1 && z < 0.12 && p.y > s.y + 0.01), `in the body: ${p.toArray()}`); assert.ok(!(x < 0.2 && z > -0.35 && z < 0.3 && p.y > 1.12), `in the head: ${p.toArray()}`);
    assert.ok(!(x < 0.17 && z > 0.3 && z < 0.6 && p.y > CAR.floor + 0.03 && p.y < 0.68), `in the legs: ${p.toArray()}`); }
});

test('steering to the left turns the wheels to +x and the steering wheel with them; there is an end to it', () => {
  const car = createCar(), [a, b] = named(car, 'front wheel'), hand = named(car, 'steering wheel')[0], way = (o) => new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion);
  car.steer(0.3); for (const o of [a, b]) assert.ok(way(o).x > 0.29); assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(hand.quaternion).x > 0.5, 'its top goes to the left too');
  car.steer(9); assert.equal(a.rotation.y, CAR.most); car.steer(-9); assert.equal(b.rotation.y, -CAR.most); car.steer(NaN); assert.equal(a.rotation.y, 0);
});

test('the wheels roll as far as the car goes, forwards and back, also while they are steered', () => {
  const car = createCar(), wheels = [...named(car, 'front wheel'), ...named(car, 'rear wheels')], quarter = (Math.PI / 2) * CAR.wheel, top = (o) => new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
  car.roll(quarter); for (const o of wheels) assert.ok(top(o).z > 0.999, 'the top goes forward'); car.roll(-quarter); for (const o of wheels) assert.ok(top(o).y > 0.999);
  car.steer(0.4); car.roll(quarter); assert.ok(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(wheels[0].quaternion).y) < 1e-9, 'its axle stays level'); car.roll(NaN); assert.ok(Number.isFinite(wheels[0].rotation.x)); for (let i = 0; i < 50; i++) car.roll(100); assert.ok(Math.abs(wheels[0].rotation.x) < 7);
});

test('light enough for an ordinary laptop, painted as asked, and gone completely afterwards (ten meshes at most: the big screen\'s picture is one of its own, so a video can go on it)', () => {
  const car = createCar({ colour: '#2f6fd0' }), all = parts(car.group), triangles = all.reduce((n, o) => n + o.geometry.index.count / 3, 0);
  assert.ok(triangles < 40000, `${triangles} triangles`); assert.ok(all.length <= 10, `${all.length} meshes`); car.group.traverse((o) => assert.ok(!o.isLight));
  const c = named(car, 'paint')[0].geometry.attributes.color; assert.ok(c.getZ(5) > c.getX(5), 'blue');
  const things = new Set(all.flatMap((o) => [o.geometry, o.material, o.material.map].filter(Boolean))), gone = new Set(); for (const x of things) x.addEventListener('dispose', () => gone.add(x));
  const scene = new THREE.Scene(); scene.add(car.group); car.dispose(); assert.equal(gone.size, things.size); assert.equal(scene.children.length, 0);
});

test('its skin faces outwards: the bonnet up, the sides away', () => {
  const g = named(createCar(), 'paint')[0].geometry, p = g.attributes.position, n = g.attributes.normal, s = g.attributes.gloss; let up = 0, out = 0;
  for (let i = 0; i < p.count; i++) { if (Math.abs(s.getX(i) - 0.4) > 0.01 || Math.abs(n.getZ(i)) > 0.99) continue; if (Math.abs(p.getX(i)) < 0.3 && p.getZ(i) > 0.7 && p.getZ(i) < 1.5 && p.getY(i) > 0.78) { up++; assert.ok(n.getY(i) > 0.5); } if (Math.abs(p.getX(i)) > 0.83) { out++; assert.ok(n.getX(i) * p.getX(i) > 0); } }
  assert.ok(up > 20 && out > 20);
});

test('for a photo the windscreen goes, frame and all, and comes back', () => {
  const car = createCar(), all = [...named(car, 'windscreen'), ...named(car, 'glass')]; assert.equal(all.length, 2);
  car.windscreen(false); assert.ok(all.every((o) => !o.visible)); car.windscreen(true); assert.ok(all.every((o) => o.visible));
});

test('every car: on the ground, room for the two, the hands and the wheel where they were, light enough, and gone afterwards', () => {
  const classic = createCar();
  for (const model of ['sport', 'luxury', 'offroad']) {
    const car = createCar({ model }), lift = car.floor - CAR.floor, box = new THREE.Box3().setFromPoints(corners(car, SOLID)), size = box.getSize(new THREE.Vector3());
    assert.equal(car.model, model); assert.ok(Math.abs(box.min.y) < 0.012, `${model} lowest ${box.min.y}`); assert.ok(size.x < 2.12 && size.z < 4.75, `${model} ${size.toArray()}`);
    car.seats.forEach((s, i) => { assert.equal(s.x, classic.seats[i].x); assert.equal(s.z, classic.seats[i].z); assert.ok(Math.abs(s.y - lift - classic.seats[i].y) < 1e-9); }); assert.ok(Math.abs(car.wheelAt.y - lift - classic.wheelAt.y) < 1e-9);
    for (const p of corners(car, SOLID)) for (const s of car.seats) { const x = Math.abs(p.x - s.x), z = p.z - s.z, y = p.y - lift;
      assert.ok(!(x < 0.2 && z > -0.1 && z < 0.12 && p.y > s.y + 0.01), `${model} in the body: ${p.toArray()}`); assert.ok(!(x < 0.2 && z > -0.35 && z < 0.3 && y > 1.12), `${model} in the head: ${p.toArray()}`); assert.ok(!(x < 0.17 && z > 0.3 && z < 0.6 && y > CAR.floor + 0.03 && y < 0.68), `${model} in the legs: ${p.toArray()}`); }
    const all = parts(car.group); assert.ok(all.reduce((n, o) => n + o.geometry.index.count / 3, 0) < 40000); assert.ok(all.length <= 10); for (const o of all) for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    const scene = new THREE.Scene(); scene.add(car.group); car.dispose(); assert.equal(scene.children.length, 0);
  }
  assert.equal(createCar({ model: 'nonsense' }).group.name, 'car');
});
