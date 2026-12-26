// The paint of the car: the driver's choice, seen by both, kept for the next ride.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CARS, FIRST, FIRST_CAR, KEY, PAINTS, carOf, paintOf, saveCar, savePaint, savedCar, savedPaint } from '../src/world/paints.js';
import { createRide } from '../src/world/ride.js';
import { START, onRoad } from '../src/world/roads.js';
import { createCar } from '../src/places/car.js';
import { SHAPES } from '../src/places/carModels.js';

test('the driver paints, the other one sees it, and it stays when the wheel changes hands', () => {
  let a, b; const wire = (to) => (d) => to().take(JSON.parse(JSON.stringify(d)));
  a = createRide({ first: true, start: START, onRoad, paint: 'navy', send: wire(() => b) }); b = createRide({ first: false, start: START, onRoad, send: wire(() => a) });
  const go = (s) => { for (let i = 0; i < s * 60; i++) { a.tick(1 / 60); b.tick(1 / 60); } };
  go(0.5); assert.equal(b.paint, 'navy'); b.colour('sun'); go(0.5); assert.equal(a.paint, 'navy', 'only whoever drives');
  b.choose('luxury'); assert.equal(b.model, FIRST_CAR); a.choose('sport'); go(0.5); assert.equal(b.model, 'sport'); a.choose('tank'); assert.equal(a.model, 'sport');
  a.colour('plum'); go(0.5); assert.equal(b.paint, 'plum'); b.want(); a.answer(true); go(1); assert.ok(b.driving); assert.deepEqual([a.paint, b.paint, a.model, b.model], ['plum', 'plum', 'sport', 'sport']);
  b.colour('silver'); go(0.5); assert.equal(a.paint, 'silver');
  a.take({ ride: { trip: { to: null, auto: false, in: null, paint: 'constructor' } } }); a.take({ ride: { trip: { to: null, auto: false, in: null } } }); assert.equal(a.paint, 'silver', 'nonsense, or an older page');
});
test('the choice is remembered, also when the browser keeps nothing', () => {
  const kept = new Map(), storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }, none = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(savedPaint(storage), FIRST); savePaint(storage, 'forest'); assert.equal(savedPaint(storage), 'forest'); kept.set(KEY, 'toString'); assert.equal(savedPaint(storage), FIRST); saveCar(storage, 'offroad'); assert.equal(savedCar(storage), 'offroad'); assert.equal(savedCar(none), FIRST_CAR); assert.equal(carOf('toString'), null); assert.deepEqual(Object.keys(CARS), Object.keys(SHAPES)); savePaint(none, 'sun'); assert.equal(savedPaint(none), FIRST);
  assert.equal(paintOf('__proto__'), null); for (const [name, c] of Object.values(PAINTS)) { assert.ok(name); assert.match(c, /^#[0-9a-f]{6}$/); }
});
test('painted anew it looks as if made in that colour, also after many changes, and the chrome stays', () => {
  const of = (car) => { let g; car.group.traverse((o) => { if (o.name === 'paint') g = o.geometry.attributes; }); return g; }, car = createCar(), like = createCar({ colour: PAINTS.navy[1] }), chrome = [...of(car).gloss.array].findIndex((v) => v > 0.9), before = of(car).color.getX(chrome);
  for (const [, c] of Object.values(PAINTS)) car.paint(c); car.paint(PAINTS.navy[1]);
  const one = of(car).color.array, two = of(like).color.array; let worst = 0; for (let i = 0; i < one.length; i++) worst = Math.max(worst, Math.abs(one[i] - two[i])); assert.ok(worst < 1e-3, `${worst}`); assert.equal(of(car).color.getX(chrome), before);
  assert.ok(new THREE.Color(PAINTS.navy[1]).b > new THREE.Color(PAINTS.navy[1]).r); car.dispose(); like.dispose();
});
