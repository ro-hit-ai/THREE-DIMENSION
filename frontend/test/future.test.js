// The Future Gate (docs/FUTURE_GATE.md): the three missions, what is said and kept, who one meets, and the three places.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COLS, GARDEN_ROUNDS, LIGHT_ROUNDS, MISSIONS, PLANTS, ROWS, SINGERS, SONG_ROUNDS, beam, createGarden, createLight, createSong, flipsTo } from '../src/wonders/future/missions.js';
import { PROMISE_MOST, WORLDS, answerTo, createMemory, farewell, hello, landing } from '../src/wonders/future/tale.js';
import { meetOlder, olderOf, silver } from '../src/wonders/future/older.js';
import { futurePlace } from '../src/wonders/future/place.js';
import { HIGH, LOW } from '../src/wonders/future/gate.js';

const chance = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }, run = (m, s) => { for (let t = 0; t < s; t += 1 / 30) m.tick(1 / 30); };

test('light turns at a mirror, and a mirror flipped twice is as it was', () => {
  assert.equal(beam(0, []).out, `${COLS},0`); assert.equal(beam(0, [{ c: 1, y: 0, way: 1 }]).out, `1,${ROWS}`); assert.equal(beam(2, [{ c: 1, y: 2, way: -1 }]).out, '1,-1'); assert.equal(flipsTo(0, [{ c: 1, y: 0, way: 1 }], '1,-1'), 1); assert.equal(flipsTo(0, [], '9,9'), Infinity);
});
test('every puzzle of mirrors starts unsolved, can be solved by following the hints, and the second is longer', () => {
  for (let s = 1; s <= 60; s++) {
    const heard = [], m = createLight({ r: chance(s * 7919), on: { good: (n) => heard.push(n), done: () => heard.push('done') } }); for (let round = 0; round < LIGHT_ROUNDS.length; round++) { assert.equal(m.round, round); assert.equal(m.solved, false); assert.ok(m.spots >= LIGHT_ROUNDS[round]); assert.equal(m.puzzle.mirrors.length, LIGHT_ROUNDS[round] + 1, 'made, not the spare one'); let n = 0; while (!m.solved) { m.tap(m.hint()); assert.ok(++n <= 7); } assert.ok(n >= Math.min(3, LIGHT_ROUNDS[round] - 1)); assert.equal(m.tap(0), null, 'it rests a moment'); run(m, 2); } assert.ok(m.done); assert.deepEqual(heard, [1, 2, 'done']);
  }
});
test('the song is heard, then repeated; a wrong note brings it back, slower, and never ends the game', () => {
  const heard = []; let wrong = 0; const m = createSong({ r: chance(5), on: { note: (i, mine) => { if (!mine) heard.push(i); }, wrong: () => wrong++ } }); assert.equal(m.tap(m.song[0]), null, 'listen first'); run(m, 5); assert.deepEqual(heard, m.song); assert.equal(m.plays, false);
  assert.equal(m.tap((m.song[0] + 1) % SINGERS), 'wrong'); assert.equal(m.plays, true); run(m, 7); assert.equal(wrong, 1); assert.equal(heard.length, 2 * m.song.length);
  for (const n of SONG_ROUNDS) { assert.equal(m.song.length, n); for (let i = 1; i < n; i++) assert.notEqual(m.song[i], m.song[i - 1]); run(m, 8); while (m.nth < n) { assert.equal(m.tap(m.hint()), 'right'); } run(m, 1.6); } assert.ok(m.done);
});
test('the garden: water what is thirsty; what is too late costs one, and whoever is slow gets more time', () => {
  let lost = 0; const slow = createGarden({ r: chance(3), on: { lost: () => lost++ } }); run(slow, 30); assert.ok(lost > 3); assert.equal(slow.saved, 0); assert.equal(slow.done, false);
  const m = createGarden({ r: chance(4) }); assert.equal(m.tap(0), 'well'); assert.equal(m.tap(PLANTS), null); let t = 0; while (!m.done && t < 90) { run(m, 0.7); t += 0.7; const i = m.hint(); if (i !== null) { assert.ok(m.thirst(i) >= 0 && m.thirst(i) <= 1); assert.equal(m.tap(i), 'saved'); } } assert.ok(m.done, `${t}`); assert.equal(m.round, GARDEN_ROUNDS.length); assert.ok(t < 50);
});
test('one lands somewhere else than the last time, and each place has its mission and its words', () => {
  for (const w of WORLDS) { assert.ok(MISSIONS[w.mission]); for (let i = 0; i < 10; i++) assert.notEqual(landing(w.id, () => i / 10).id, w.id); for (const l of [...hello(w), ...hello(w, { text: 'x' }), ...farewell(w)]) assert.ok(l.length > 8 && l.length < 160, l); } assert.equal(new Set(WORLDS.map((w) => w.mission)).size, WORLDS.length); assert.ok(landing(null, () => 1));
});
test('a promise is kept in this browser, tidied, said again the next time, and can be forgotten', () => {
  const kept = {}, box = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, m = createMemory(box); assert.equal(m.promise, null); assert.equal(m.last, null); m.been('sea'); assert.equal(m.keep('  Learn\n to   swim '), 'Learn to swim'); assert.equal(createMemory(box).promise.text, 'Learn to swim'); assert.equal(m.last, 'sea');
  assert.ok(hello(WORLDS[0], m.promise).some((l) => l.includes('Learn to swim'))); assert.ok(answerTo('a').includes('a')); assert.equal([...m.keep('é'.repeat(300))].length, PROMISE_MOST); assert.equal(m.keep(''), ''); assert.equal(m.promise, null); assert.equal(m.last, 'sea'); kept['future-gate'] = '{broken'; assert.equal(m.promise, null); kept['future-gate'] = 'null'; assert.equal(m.last, null);
  const none = createMemory({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }); assert.equal(none.keep('a'), 'a'); assert.equal(none.promise, null);
});
test('the older one has our body and face, silver hair and other clothes, and our photo as it is', async () => {
  const me = { kind: 'female', spec: { hair_color: '#2b1f1a', skin_tone: '#8d5a3c', hair_style: 'long', ready_face: '' }, look: { hat: 'cap', topColor: '#ff0000' } }, o = olderOf(me); assert.equal(o.kind, 'female'); assert.equal(o.spec.skin_tone, '#8d5a3c'); assert.equal(o.spec.hair_style, 'long'); assert.equal(o.look.hat, 'none'); assert.notEqual(o.look.topColor, '#ff0000'); assert.ok(parseInt(silver('#000000').slice(1, 3), 16) > 160); assert.equal(olderOf({ kind: 'head3d' }).kind, 'male');
  const texture = {}, did = {}, a = await meetOlder({ ...me, photo: { texture, options: { landmarks: 1 } } }, null, async (kind, spec) => ({ canWear: true, applySpec: (s) => { did.spec = s; }, wear: (l) => { did.look = l; }, setPhotoFace: (p) => { did.photo = p; } })); assert.ok(a); assert.equal(did.photo.texture, texture); assert.equal(did.photo.landmarks, 1); assert.equal(did.look.layer, 'overcoat');
});
test('each place is light enough, the gate goes up dark and comes down open, the mission hangs in it, and nothing is left behind', () => {
  for (const w of WORLDS) {
    const p = futurePlace({ world: w.id, calm: () => false }), scene = new THREE.Scene(); scene.add(p.group); let n = 0; p.group.traverse((o) => { if (o.geometry) n += ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.count ?? 1); }); assert.ok(n < 130000, `${w.id} ${n}`);
    const go = (s) => { for (let t = 0; t < s; t += 0.05) p.update(0.05); }, m = MISSIONS[w.mission]({ r: chance(8) }); p.gate.set(1, false); assert.equal(p.gate.group.position.y, LOW); p.gate.to(0, true); go(6); assert.equal(p.gate.open, 0); assert.ok(Math.abs(p.gate.group.position.y - HIGH) < 0.02 && p.gate.settled); p.gate.hang(m); assert.equal(p.gate.spots().length, m.spots); go(1); p.gate.ring(0); p.gate.lost(0); go(1); for (const s of p.gate.spots()) assert.ok(p.gate.at(s).y > 2); p.gate.hang(null); assert.equal(p.gate.spots().length, 0); p.gate.to(1, false); go(5); assert.equal(p.gate.open, 1);
    const gone = new Set(), all = new Set(); p.group.traverse((o) => { if (o.geometry && !/^holo|^whale/.test(o.name) && !o.isSkinnedMesh && !o.isSprite) { all.add(o.geometry); o.geometry.addEventListener('dispose', () => gone.add(o.geometry)); } }); p.dispose(); assert.equal(gone.size, all.size, w.id); assert.equal(scene.children.length, 0);
  }
});
