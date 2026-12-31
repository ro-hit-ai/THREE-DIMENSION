// The Lantern Academy (docs/SPELL_ACADEMY.md): which shape a drawn line is, the pen of a hand before the camera, the rooms and what opens them, and the picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createPen } from '../src/wonders/spells/pen.js';
import { academyPlace } from '../src/wonders/spells/place.js';
import { LESSON, MISSES, OPENS, ROOMS, TRIES, createSchool, orderOf } from '../src/wonders/spells/school.js';
import { NAMES, SPELLS, corners, normalize, readSpell, resample, shapeOf } from '../src/wonders/spells/shapes.js';
import { seeded } from '../src/places/kit.js';

/** A line as a person draws it: any size and place, a little crooked, shaky, from either end, a closed one from anywhere along it. */
function drawn(name, r) {
  const s = SPELLS[name], back = r() < 0.5, tilt = (r() - 0.5) * 0.3, size = 0.2 + 0.5 * r(), squash = s.path?.length === 2 ? 1 : 0.8 + 0.4 * r(), x0 = r() * 2, y0 = r() * 2;
  let p; if (s.round) { const a = r() * 6.28; p = Array.from({ length: 48 }, (_, i) => { const t = a + ((back ? -1 : 1) * i * 6.28 * 1.04) / 47, w = 1 + 0.06 * Math.sin(t * 3 + a); return [Math.sin(t) * w, Math.cos(t) * w]; }); }
  else if (s.wave) { const k = 2.7 + 0.6 * r(); p = Array.from({ length: 48 }, (_, i) => [-1 + i / 23.5, 0.45 * Math.sin((i / 47) * Math.PI * k)]); }
  else { p = []; for (let i = 0; i + 1 < s.path.length; i++) for (let k = 0; k < 12; k++) p.push(s.path[i].map((v, j) => v + ((s.path[i + 1][j] - v) * k) / 12)); p.push(s.path.at(-1)); if (s.closed) { const n = p.length - 1, k = Math.floor(r() * n); p = [...p.slice(k, n), ...p.slice(0, k + 1)]; } if (back && name !== 'rise') p.reverse(); }
  const c = Math.cos(tilt), sn = Math.sin(tilt); return p.map(([x, y]) => [x0 + size * (x * c - y * sn) + 0.008 * (r() - 0.5), y0 + size * squash * (x * sn + y * c) + 0.008 * (r() - 0.5)]);
}

test('a drawn spell is read as itself, whatever its size and place, a little crooked, from either end; a scribble and a dot are no spell', () => {
  const r = seeded(77); for (const name of NAMES) { let right = 0, wrong = 0; for (let i = 0; i < 150; i++) { const got = readSpell(drawn(name, r)).spell; if (got === name) right++; else if (got) wrong++; } assert.ok(right >= 140, `${name}: ${right} of 150`); assert.ok(wrong <= 4, `${name}: ${wrong} read as another`); }
  for (let i = 0; i < 100; i++) assert.equal(readSpell(Array.from({ length: 30 }, () => [r(), r()])).spell, null, 'a scribble'); assert.equal(readSpell([[0.5, 0.5], [0.52, 0.51]]).how, 'short'); assert.equal(readSpell([]).how, 'short'); assert.equal(readSpell([[0, 0], [0, NaN]]).how, 'short');
  assert.equal(readSpell([[0, 0], [0, 0.6]]).spell, 'rise'); assert.notEqual(readSpell([[0, 0], [0.6, 0]]).spell, 'rise', 'only up is Rise'); assert.equal(readSpell([[0, 0], [0, 0.6]], 10).how, 'short', 'long enough for what it was drawn on');
});

test('the six shapes are told apart, and the book\'s shapes are what is read', () => {
  for (const a of NAMES) { assert.equal(readSpell(shapeOf(a)).spell, a, a); assert.ok(SPELLS[a].name && SPELLS[a].does && SPELLS[a].looks); } assert.equal(new Set(NAMES.map((n) => SPELLS[n].name)).size, 6);
  const p = normalize(resample([[0, 0], [2, 0], [2, 1]])); assert.ok(Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0])) <= 1 + 1e-9); assert.equal(resample([[1, 1]]), null);
  assert.equal(corners(shapeOf('bloom')), 0); assert.equal(corners(shapeOf('glimmer')), 2); assert.equal(corners(shapeOf('hush')), 1);
});

test('the pen: down while thumb and finger touch, up when they open, and nothing is drawn without a hand', () => {
  const hand = (apart, x = 0.5, y = 0.5) => { const world = Array.from({ length: 21 }, () => [0, 0, 0]); world[5] = [0, 0, 0]; world[17] = [1, 0, 0]; world[4] = [0, 0, 0]; world[8] = [apart, 0, 0]; const image = Array.from({ length: 21 }, () => [x, y]); return { world, image }; };
  const pen = createPen(); assert.equal(pen.read(hand(0.8)).down, false); const a = pen.read(hand(0.2, 0.4, 0.4)); assert.equal(a.down, true); assert.ok(a.at[0] > 0 && a.at[1] > 0, 'as in a mirror, y up'); assert.equal(pen.read(hand(0.45)).down, true, 'it stays down a little past where it began');
  assert.equal(pen.read(hand(0.7)).down, false); pen.read(hand(0.2)); for (let i = 0; i < 4; i++) assert.equal(pen.read(null).down, true, 'a moment lost'); assert.equal(pen.read(null).down, false); assert.equal(pen.read(null).seen, false);
});

test('the school: the lesson, then each room opens to its one spell; others do something else; the bird helps after two misses; then the end', () => {
  const said = [], hints = [], school = createSchool({ order: orderOf(3), on: { line: (w) => said.push(w), hint: (w) => hints.push(w) } }); assert.equal(school.order[0].id, 'frost'); assert.equal(new Set(school.order.map((x) => x.id)).size, ROOMS.length);
  assert.equal(school.cast('ember'), false, 'nothing during the lesson'); while (school.phase === 'lesson') school.next(); assert.equal(said.length, LESSON.length - 1); assert.equal(school.phase, 'room');
  for (const room of school.order) {
    const wrong = NAMES.filter((n) => n !== room.needs); for (let i = 0; i < MISSES; i++) assert.equal(school.cast(wrong[i]), false); assert.equal(hints.length > 0, true); assert.equal(school.cast('sing'), false); assert.equal(school.phase, 'room');
    assert.equal(school.cast(room.needs), true); assert.equal(school.phase, 'opening'); assert.equal(school.cast(room.needs), false, 'once'); school.tick(OPENS + 0.01);
  }
  assert.equal(school.phase, 'end'); assert.equal(school.all, ROOMS.length * (MISSES + 1)); for (const n of NAMES) assert.ok(TRIES[n]); assert.equal(new Set(ROOMS.map((x) => x.needs)).size, ROOMS.length, 'each spell opens one room');
  assert.notDeepEqual(orderOf(1).map((x) => x.id), orderOf(2).map((x) => x.id)); assert.deepEqual(orderOf(9).map((x) => x.id), orderOf(9).map((x) => x.id));
});

test('the picture: every room is built, the right spell opens its door, the dark library lights up, and nothing is left behind', () => {
  const p = academyPlace(), scene = new THREE.Scene(); scene.add(p.group); let n = 0; p.group.traverse((x) => { if (x.geometry) n += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3; }); assert.ok(n < 60000, `${n}`);
  const things = p.group.getObjectByName('things');
  for (const room of ROOMS) { p.build(room.id); assert.ok(p.group.getObjectByName(`blocker ${room.id}`)); assert.equal(p.group.children.filter((c) => c.name.startsWith('blocker')).length, 1, 'one at a time'); p.cast('bloom', false); for (let t = 0; t < 2; t += 0.05) p.update(0.05); assert.ok(p.open < 0.01); if (room.id === 'dark') assert.ok(things.material.color.r < 0.5, 'dark'); p.cast(room.needs, true); for (let t = 0; t < 4; t += 0.05) p.update(0.05); assert.ok(p.open > 0.95, room.id); if (room.id === 'dark') assert.ok(things.material.color.r > 0.9, 'light'); }
  p.perch(true); for (let t = 0; t < 3; t += 0.05) p.update(0.05); assert.ok(p.group.getObjectByName('bird').position.distanceTo(new THREE.Vector3(-0.26, 1.62, 1.15)) < 0.05);
  const gone = new Set(), all = new Set(); p.group.traverse((x) => { if (x.geometry) { all.add(x.geometry); x.geometry.addEventListener('dispose', () => gone.add(x.geometry)); } }); p.dispose(); assert.equal(gone.size, all.size); assert.equal(scene.children.length, 0);
});
