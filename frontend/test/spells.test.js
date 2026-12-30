// Moonquill Academy (docs/SPELL_ACADEMY.md): a drawn line is told to be a sign, the rooms and their spells, the hand that writes, and the halls.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPELLS, even, lengthOf, read, spellOf } from '../src/wonders/spells/shapes.js';
import { HELLO, MUCH, ROOMS, WRONG, createVisit, rankOf } from '../src/wonders/spells/rooms.js';
import { createPen, onWindow } from '../src/wonders/spells/quill.js';
import { DOOR, spellHall } from '../src/wonders/spells/hall.js';
import { createWick } from '../src/wonders/spells/wick.js';

const chance = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
/** A sign as a hand draws it: another beginning, the other way round, not closed, leaning, too wide, shaky. */
function byHand(s, r) {
  let l = s.line; if (s.closed) { const o = Math.floor(r() * l.length); l = [...l.slice(o), ...l.slice(1, o + 1)]; l = l.slice(0, l.length - Math.floor(l.length * 0.07 * r())); } if (r() < 0.5) l = [...l].reverse(); const wide = 0.8 + 0.45 * r(), t = (r() - 0.5) * 0.45, size = 60 + 200 * r(), a = 6 * r(), b = 6 * r();
  return l.map(([x, y], i) => { const u = i / l.length; x = x * wide + 0.08 * Math.sin(u * 9 + a) + (r() - 0.5) * 0.05; y += 0.08 * Math.sin(u * 8 + b) + (r() - 0.5) * 0.05; return [300 + size * (x * Math.cos(t) - y * Math.sin(t)), 200 + size * (x * Math.sin(t) + y * Math.cos(t))]; });
}
test('a sign drawn by hand is read, and never as another one', () => {
  const r = chance(11); let good = 0, n = 0; for (const s of SPELLS) for (let i = 0; i < 40; i++) { const got = read(byHand(s, r)).spell; n++; if (got === s.id) good++; else assert.equal(got, null, `${s.id} read as ${got}`); } assert.ok(good / n > 0.96, `${good} of ${n}`);
});
test('a dot, a straight line, something small and most scribbles are no sign', () => {
  assert.equal(read(null).spell, null); assert.equal(read(Array(20).fill([5, 5])).spell, null); assert.equal(read(Array.from({ length: 30 }, (_, i) => [i, 2 * i])).spell, null); assert.equal(read(spellOf('mend').line, 100).spell, null); const r = chance(3); let none = 0;
  for (let k = 0; k < 100; k++) { let x = 0, y = 0, a = 0, b = 0; const l = Array.from({ length: 60 }, () => { a = 0.9 * (a + (r() - 0.5) / 2); b = 0.9 * (b + (r() - 0.5) / 2); return [(x += a), (y += b)]; }); if (!read(l).spell) none++; } assert.ok(none > 70, `${none}`);
});
test('a line made even keeps its ends and its length', () => { const l = even([[0, 0], [10, 0], [10, 5]], 16); assert.equal(l.length, 16); assert.deepEqual(l[0], [0, 0]); assert.ok(Math.hypot(l[15][0] - 10, l[15][1] - 5) < 1e-6); assert.ok(Math.abs(lengthOf(l) - 15) < 0.6); assert.equal(even([[1, 1], [1, 1]], 4).length, 4); });
test('each room has one spell of its own, a hint that does not name it, and an answer to every wrong one', () => {
  assert.equal(new Set(ROOMS.map((x) => x.spell)).size, ROOMS.length); assert.equal(ROOMS.length, SPELLS.length); for (const x of ROOMS) { const s = spellOf(x.spell); assert.ok(s); for (const words of [x.says, x.hint]) { assert.ok(!words.toLowerCase().includes(s.name.toLowerCase()), words); assert.ok(!words.includes(s.shape)); } } for (const s of SPELLS) assert.ok(WRONG[s.id]); for (const l of [...HELLO, ...ROOMS.flatMap((x) => [x.says, x.hint, x.did])]) assert.ok(l.length < 170, l);
});
test('a visit: other rooms each time, only the right spell opens, and one cannot go on before', () => {
  const heard = []; const v = createVisit({ r: chance(9), on: { wrong: (s, n) => heard.push(n), opened: () => heard.push('open'), end: () => heard.push('end') } }); assert.equal(v.rooms.length, MUCH); assert.equal(new Set(v.rooms.map((x) => x.id)).size, MUCH); assert.equal(v.go(), false);
  for (let i = 0; i < MUCH; i++) { const other = SPELLS.find((s) => s.id !== v.room.spell).id; if (i === 0) { assert.equal(v.cast(other), 'wrong'); assert.equal(v.cast(other), 'wrong'); assert.equal(v.wrong, 2); } assert.equal(v.cast(v.room.spell), 'open'); assert.equal(v.cast(v.rooms[i].spell), null); assert.equal(v.go(), true); assert.equal(v.wrong, 0); }
  assert.ok(v.done); assert.equal(v.room, null); assert.equal(v.cast('mend'), null); assert.equal(v.mistakes, 2); assert.deepEqual(heard, [1, 2, 'open', 'open', 'open', 'open', 'end']); assert.notEqual(rankOf(0), rankOf(2)); const first = new Set(); for (let s = 1; s < 40; s++) first.add(createVisit({ r: chance(s * 977) }).rooms[0].id); assert.equal(first.size, ROOMS.length);
});
test('the hand writes while it pinches, and a circle stays a circle in any window', () => {
  const hand = (gap, x, y) => ({ image: Array.from({ length: 21 }, () => [x, y]), world: Array.from({ length: 21 }, (_, i) => (i === 5 ? [0, 0, 0] : i === 17 ? [1, 0, 0] : i === 4 ? [0, 0, 0] : i === 8 ? [gap, 0, 0] : [0, 0, 0])) }), p = createPen(); assert.equal(p.read(null).seen, false); assert.equal(p.read(hand(0.9, 0.2, 0.5)).down, false); const a = p.read(hand(0.1, 0.2, 0.5), 1.5); assert.ok(a.down && a.seen); assert.ok(Math.abs(a.at[0] - 0.8) < 1e-9, 'as in a mirror'); assert.equal(a.aspect, 1.5); assert.equal(p.read(hand(0.45, 0.2, 0.5)).down, true, 'it does not flicker'); assert.equal(p.read(hand(0.6, 0.2, 0.5)).down, false); p.read(hand(0.1, 0.2, 0.5)); for (let i = 0; i < 7; i++) p.read(null); assert.equal(p.read(null).down, false);
  for (const [w, h] of [[390, 780], [844, 390], [1280, 720]]) for (const aspect of [0.75, 4 / 3, 16 / 9]) { const c = onWindow([0.5, 0.45], aspect, w, h), x = onWindow([0.5 + 0.1 / aspect, 0.45], aspect, w, h), y = onWindow([0.5, 0.55], aspect, w, h); assert.ok(Math.abs(x[0] - c[0] - (y[1] - c[1])) < 1e-6); assert.ok(onWindow([0.93, 0.5], aspect, w, h)[0] <= w); assert.ok(onWindow([5, 5], aspect, w, h)[1] <= h); }
});
test('each hall is light enough, is solved, opens its door, and leaves nothing behind; Professor Wick too', () => {
  for (const x of ROOMS) {
    const p = spellHall({ room: x.id }), scene = new THREE.Scene(); scene.add(p.group); let n = 0; p.group.traverse((o) => { if (o.geometry && !o.isSprite) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); assert.ok(n < 110000, `${x.id} ${n}`); const go = (s) => { for (let t = 0; t < s; t += 0.05) p.update(0.05); }; go(1); assert.equal(p.solved, 0); assert.equal(p.wide, 0); p.solve(); go(3); assert.equal(p.solved, 1); p.door(1); go(2); assert.equal(p.wide, 1);
    const gone = new Set(), all = new Set(); p.group.traverse((o) => { if (o.geometry && !o.isSprite) { all.add(o.geometry); o.geometry.addEventListener('dispose', () => gone.add(o.geometry)); } }); p.dispose(); assert.equal(gone.size, all.size, x.id); assert.equal(scene.children.length, 0);
  } assert.ok(DOOR < -5); const w = createWick(), scene = new THREE.Scene(); scene.add(w.object3d); w.at(1, 2, 0, true); w.talk(1); w.glad(1); for (let i = 0; i < 60; i++) w.update(0.05, { position: new THREE.Vector3(0, 1, 4) }); assert.ok(Math.abs(w.object3d.position.x - 1) < 0.01); w.dispose(); assert.equal(scene.children.length, 0);
});
