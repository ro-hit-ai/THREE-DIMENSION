// A date (src/dating/date.js, docs/DATING_DATE.md): two pages played against each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, PAIRS, PLACES, QUESTIONS, cleanShared, createDate, shuffled, createMeter } from '../src/dating/date.js';
import { BACKDROPS, DATE_PLACES } from '../src/party.js';
import { checkEvent } from '../src/rooms/protocol.js';

/** Two dates joined by a line that can be held back. Everything goes through JSON and the room's check, as on the network. */
function two() {
  const line = [], agreed = [];
  const make = (me, them, seed) => createDate({ me: () => me, them: () => them, seed, onAgree: () => agreed.push(me), send: (d) => line.push([them, JSON.stringify({ k: 'e', type: 'date', data: d })]) });
  const a = make('p1', 'p2', 11), b = make('p2', 'p1', 99);
  const flush = () => { while (line.length) { const [to, m] = line.shift(); (to === 'p1' ? a : b).take(checkEvent(JSON.parse(m)).data); } };
  a.greet(); b.greet(); flush();
  return { a, b, flush, agreed };
}
const same = (a, b) => assert.deepEqual([a.place, a.game, a.round.n, a.round.text ?? a.round.pair], [b.place, b.game, b.round.n, b.round.text ?? b.round.pair]);

test('both see the same place, card and game from the start, and have turns one after the other', () => {
  const { a, b, flush } = two();
  same(a, b);
  for (let i = 0; i < 3; i++) { assert.notEqual(a.round.mine, b.round.mine); const was = a.round.mine; (i % 2 ? a : b).next(); flush(); same(a, b); assert.equal(a.round.mine, !was); }
  a.go('beach'); flush(); assert.equal(b.place, 'beach');
  b.play('pair'); flush(); assert.equal(a.game, 'pair'); same(a, b);
});

test('two changes at the same moment end the same on both pages', () => {
  const { a, b, flush } = two();
  a.go('beach'); b.go('disco'); flush();
  assert.equal(a.place, b.place);
  a.next(); b.next(); flush(); same(a, b); assert.equal(a.round.n, 1, 'two presses on the same card turn one card');
});

test('this or that: the other choice shows only when both have picked, and a pick stays', () => {
  const { a, b, flush, agreed } = two();
  a.play('pair'); flush();
  a.pick(0); flush();
  assert.equal(a.round.waiting, true); assert.equal(b.round.theyPicked, true); assert.equal(b.round.their, null, 'not shown yet');
  a.pick(1); flush(); assert.equal(a.round.my, 0);
  b.pick(0); flush();
  assert.equal(a.round.their, 0); assert.equal(b.round.done, true); assert.deepEqual(agreed.sort(), ['p1', 'p2']);
  a.next(); flush(); a.pick(0); b.pick(1); flush();
  assert.deepEqual(a.score, { of: 2, same: 1 }); assert.deepEqual(b.score, a.score); assert.equal(agreed.length, 2);
  a.play('guess'); flush(); assert.equal(a.round.my, null, 'its own rounds'); assert.deepEqual(a.score, { of: 0, same: 0 });
});

test('someone who comes back gets everything again', () => {
  const { a, b, flush } = two();
  a.play('pair'); a.pick(1); a.go('rooftop'); flush();
  const sent = []; const back = createDate({ me: () => 'p3', them: () => 'p1', seed: 5, send: (d) => sent.push(d) });
  const line = []; const again = { greet: 0 };
  a.greet(); flush(); // to p2, who already has it: nothing changes
  same(a, b);
  const c = createDate({ me: () => 'p1', them: () => 'p3', seed: 1, send: (d) => line.push(d) });
  c.go('beach'); c.greet(); for (const d of line) back.take(JSON.parse(JSON.stringify(d)));
  assert.equal(back.place, 'beach'); assert.equal(again.greet, 0);
});

test('nonsense from the other page changes nothing', () => {
  const { a } = two(), before = JSON.stringify([a.place, a.game, a.round]);
  const ok = { rev: 9, seed: 1, place: 'beach', game: 'cards', turn: { cards: 0, pair: 0, guess: 0 } };
  assert.ok(cleanShared(ok));
  for (const s of [null, 1, {}, { ...ok, place: '__proto__' }, { ...ok, game: 'x' }, { ...ok, rev: 1.5 }, { ...ok, rev: -1 }, { ...ok, turn: { cards: 'a' } }, { ...ok, turn: null }]) { a.take({ shared: s, by: 'z' }); a.take(s); }
  a.take({ pick: '__proto__', a: 1 }); a.take({ pick: '1:pair:0', a: 7 }); a.take({ picks: [1, 2] });
  assert.equal(JSON.stringify([a.place, a.game, a.round]), before);
  assert.equal(checkEvent({ k: 'e', type: 'date', data: { x: 'y'.repeat(5000) } }), null);
  assert.equal(checkEvent({ k: 'e', type: 'date', data: [1] }), null);
});

test('the lists: every place can be drawn, no card twice, the same order for the same seed', () => {
  for (const [p] of PLACES) assert.ok(BACKDROPS[p] ?? DATE_PLACES[p], p);
  assert.equal(new Set(QUESTIONS).size, QUESTIONS.length); assert.ok(QUESTIONS.length >= 30); assert.equal(new Set(PAIRS.map(String)).size, PAIRS.length); assert.equal(GAMES.length, 3);
  assert.deepEqual(shuffled(36, 7), shuffled(36, 7)); assert.notDeepEqual(shuffled(36, 7), shuffled(36, 8));
  assert.deepEqual([...shuffled(36, 7)].sort((x, y) => x - y), Array.from({ length: 36 }, (_, i) => i));
});

test('the meter: time together and who talked, nothing while alone, and a page that slept hardly counts', () => {
  const m = createMeter();
  m.tick(5, false, 'me');
  for (let i = 0; i < 40; i++) m.tick(0.25, true, i < 20 ? 'me' : i < 32 ? 'abc' : null);
  assert.deepEqual(m.total, { seconds: 10, mine: 5, theirs: 3 });
  m.tick(3600, true, null); m.tick(-1, true, 'me'); m.tick(NaN, true, 'me');
  assert.deepEqual(m.total, { seconds: 12, mine: 5, theirs: 3 });
});
