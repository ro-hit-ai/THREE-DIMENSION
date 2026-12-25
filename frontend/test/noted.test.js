// What the World and its games tell ABIA (world/noted.js, games/teller.js): only what this person did, and nothing that shows what others did.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAbia } from '../src/abia/index.js';
import { RIDE, STAY, WALK, createNoted, ideas } from '../src/world/noted.js';
import { createQuiz } from '../src/games/quiz.js';
import { ENOUGH as TURNS, createTruthDare } from '../src/games/truthDare.js';
import { ENOUGH as THROWS, createBall, flight } from '../src/games/ball.js';
import { createDrawGuess } from '../src/games/drawGuess.js';
import { createTicTacToe } from '../src/games/tictactoe.js';

const store = (o = {}) => ({ getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = String(v); }, removeItem(k) { delete o[k]; } });
function engine(mode = 'on') { let t = Date.UTC(2026, 0, 1); const e = createAbia({ storage: store(), owner: 'x', now: () => (t += 1000) }); e.setMode(mode); return e; }
const events = (e) => e.history().map(({ at, ...x }) => x).reverse();
/** Several pages with one game. */
function table(make, ids = ['a', 'b', 'c']) {
  let here = ids; const line = [], told = Object.fromEntries(ids.map((id) => [id, []])), pages = {};
  for (const id of ids) pages[id] = make({ send: (d) => line.push([id, JSON.parse(JSON.stringify(d))]), me: () => id, others: () => here.filter((x) => x !== id), able: () => true, random: () => 0, onTell: (what, info) => told[id].push(what + (info.started ? '!' : '')) });
  const run = () => { while (line.length) { const [from, d] = line.shift(); for (const id of here) if (id !== from) pages[id].take(from, d); } };
  return { pages, told, run, gone(id) { here = here.filter((x) => x !== id); }, go(s) { for (let i = 0; i < s * 10; i++) { for (const id of here) pages[id].tick(0.1); run(); } } };
}
test('quiz: whoever answers has joined, whoever only stands there has not; the end is told to those who played', () => {
  const g = table(createQuiz), { a, b } = g.pages; a.start(); g.run(); assert.deepEqual(g.told, { a: ['joined!'], b: [], c: [] }); b.choose(0); g.run(); g.go(1); b.choose(1); g.run(); assert.deepEqual(g.told.b, ['joined']);
  g.go(8 * 30); assert.equal(a.state.step, 'end'); assert.deepEqual(g.told, { a: ['joined!', 'ended'], b: ['joined', 'ended'], c: [] }); a.stop(); g.run(); assert.equal(g.told.a.length, 2, 'putting it away is not a stop');
});
test('a stop is told only where it was pressed, and somebody leaving is told nowhere', () => {
  for (const [how, a] of [['stop', ['joined!', 'stopped']], ['left', ['joined!', 'stopped']], ['gone', ['joined!']]]) {
    const g = table(createQuiz); g.pages.a.start(); g.run(); g.pages.b.choose(0); g.run(); if (how === 'stop') g.pages.a.stop(); if (how === 'left') { g.pages.a.lead.left(); g.pages.a.end(); } if (how !== 'stop') g.gone('a'); g.run(); g.go(20); assert.equal(g.pages.b.state, null); assert.deepEqual(g.told, { a, b: ['joined'], c: [] }, how);
  }
  const g = table(createQuiz, ['a', 'b']); g.pages.a.start(); g.run(); g.gone('b'); g.go(1); g.pages.a.lead.left(); g.pages.a.stop(); assert.deepEqual(g.told.a, ['joined!'], 'the other one had left already');
});
test('begun by the host it is nobody’s idea', () => { const g = table(createQuiz); g.pages.a.start(false); g.run(); assert.deepEqual(g.told.a, []); g.pages.a.choose(0); g.run(); assert.deepEqual(g.told.a, ['joined']); });
test('two begin at once: each joined one game only', () => { const g = table(createQuiz, ['a', 'b']); g.pages.a.start(); g.pages.b.start(); g.run(); g.go(0.5); g.pages.b.choose(0); g.pages.a.choose(1); g.run(); assert.deepEqual(g.told, { a: ['joined!'], b: ['joined!'] }); g.go(300); assert.deepEqual(g.told.b, ['joined!', 'ended']); });
test('truth or dare and beach ball count as played after a few turns of one’s own', () => {
  const g = table(createTruthDare, ['a', 'b']); g.pages.a.start(); g.run(); for (let i = 0; i < 2 * TURNS; i++) { g.go(4); for (const p of Object.values(g.pages)) if (p.mine && p.state.step === 'pick') { p.pick('truth'); g.run(); p.done(); g.run(); break; } } assert.deepEqual(g.told, { a: ['joined!', 'ended'], b: ['joined', 'ended'] }); g.pages.b.stop(); assert.equal(g.told.b.length, 2);
  const h = table(createTruthDare, ['a', 'b']); h.pages.a.start(); h.run(); h.go(200); assert.deepEqual(h.told, { a: ['joined!'], b: [] }, 'letting the time run out is not playing');
  const b = table(createBall, ['a', 'b']); b.pages.a.start(); b.run(); for (let i = 0; i < THROWS; i++) for (const p of ['a', 'b']) { const q = p === 'a' ? 'b' : 'a'; if (!b.pages[p].holds) continue; b.pages[p].throwTo(q); b.run(); b.go(flight(b.pages[q].state.rally) - 0.1); b.pages[q].catchIt(); b.run(); } assert.deepEqual(b.told, { a: ['joined!', 'ended'], b: ['joined', 'ended'] });
});
test('draw and guess: a word chosen by the clock is not joining, a guess is; the end when others are still there', () => {
  const g = table(createDrawGuess); g.pages.b.start(); g.run(); assert.deepEqual(g.told.b, ['joined!']); g.go(17); assert.deepEqual(g.told.a, []); const who = Object.values(g.pages).find((p) => p.guesses); who.guess('cat'); g.run(); g.go(600); assert.ok(Object.values(g.told).flat().includes('ended')); for (const t of Object.values(g.told)) assert.ok(!t.length || t.at(-1) === 'ended');
  const h = table(createDrawGuess, ['a', 'b']); h.pages.a.start(); h.run(); h.gone('b'); h.go(200); assert.deepEqual(h.told.a, ['joined!'], 'it ended because the other one left');
});
test('tic-tac-toe: whoever asked began it, every round has its end, going is not a stop', () => {
  const told = { a: [], b: [] }, line = [], page = (id) => createTicTacToe({ send: (d) => line.push([id, d]), onTell: (w, i) => told[id].push(w + (i.started ? '!' : '')) }), a = page('a'), b = page('b'), run = () => { while (line.length) { const [from, d] = line.shift(); (from === 'a' ? b : a).take(d); } };
  a.ask(); run(); b.answer(true); run(); for (const [p, c] of [[a, 0], [b, 4], [a, 1], [b, 5], [a, 2]]) { p.put(c); run(); } assert.deepEqual(told, { a: ['joined!', 'ended'], b: ['joined', 'ended'] }); a.again(); run(); a.alone(); b.stop(); run(); assert.deepEqual(told, { a: ['joined!', 'ended'], b: ['joined', 'ended'] });
});
test('a walk, a ride and a hangout: the place once together, and done after a while; the same car again is the same ride', () => {
  const e = engine(), n = createNoted(() => e); n.begin({ kind: 'walk', room: 'A', place: 'beach' }); n.tick(999, 1); assert.deepEqual(events(e), [], 'alone nothing counts'); n.tick(1, 2); n.tick(WALK - 2, 2); n.end(); n.tick(999, 2); n.end(); assert.deepEqual(events(e), [{ name: 'place_visited', place: 'beach', chosen: true }], 'cut short: nothing about it');
  n.begin({ kind: 'ride', room: 'B', place: 'streets', chosen: false }); n.tick(RIDE - 1, 2); n.end(); n.begin({ kind: 'ride', room: 'B', place: 'streets', chosen: true }); n.tick(2, 2); n.tick(RIDE * 3, 2); n.end(); n.end(); assert.deepEqual(events(e).slice(1), [{ name: 'place_visited', place: 'streets', chosen: false }, { name: 'ride_completed', chosen: false }]);
  const many = events(e).length; for (const blocked of [true, false]) { n.begin({ kind: 'walk', room: `D${blocked}`, place: null }); n.tick(WALK + 1, 2); n.end({ blocked }); n.end(); } assert.deepEqual(events(e).slice(many), [{ name: 'walk_completed', chosen: true }], 'after a Block nothing, and never a place that tells of a hangout for two');
  n.begin({ kind: 'hangout', room: 'C', place: 'rooftop', started: true }); n.tick(STAY + 1, 12); assert.deepEqual(events(e).at(-1), { name: 'hangout_joined', people: 8, chosen: true, started: true });
});
test('games as they are kept: nobody began what the host brought up', () => {
  const e = engine(), n = createNoted(() => e); n.game('quiz', 'joined', { started: false }, { people: 3 }); n.game('quiz', 'ended', {}, { people: 3 }); n.game('ball', 'joined', { started: true }, { people: 2 }); n.game('ball', 'stopped', {}, { people: 2 });
  assert.deepEqual(events(e), [{ name: 'game_joined', activity: 'quiz', people: 3, chosen: false }, { name: 'game_completed', activity: 'quiz', people: 3, chosen: false }, { name: 'game_joined', activity: 'ball', people: 2, chosen: true, started: true }, { name: 'game_abandoned', activity: 'ball', people: 2 }]);
});
test('without the engine, or when it breaks, the World goes on', () => {
  for (const abia of [() => null, () => { throw new Error('no'); }, () => ({ record() { throw new Error('no'); } })]) { const n = createNoted(abia); n.begin({ kind: 'walk', room: 'A', place: 'beach' }); n.tick(999, 2); n.pet(); n.game('quiz', 'joined', {}, { people: 2 }); n.end(); }
  assert.deepEqual(ideas(null, { people: [{ open: true }], groups: [] }), []); assert.deepEqual(ideas({ history() { throw new Error('no'); } }, { people: [{ open: true }], groups: [] }), []);
});
test('suggestions: two at most, only what can be done now, and one put away stays away', () => {
  const e = engine('off'), at = (o) => ideas(e, { people: [], groups: [], ...o }).map((i) => i.id), free = { open: true }, not = { open: false }, room = { place: 'beach', size: 4, names: ['x', 'y'] };
  assert.deepEqual(at(), []); assert.deepEqual(at({ pet: true }), ['pet']); const all = ideas(e, { people: [free, free, free, free, free, free, free, free, free], groups: [room] }); assert.equal(all.length, 2); for (const i of all) assert.ok(i.title && i.why && i.go);
  assert.ok(!at({ people: [not] }).some((i) => i === 'walk' || i === 'ride')); assert.ok(at({ groups: [room] }).includes('hangout')); assert.ok(!at({ groups: [{ ...room, size: 2 }] }).includes('hangout'));
  const first = all[0].id; assert.ok(!ideas(e, { people: [free, free], groups: [room], hidden: new Set([first]) }).some((i) => i.id === first));
});
test('a new place is one not seen yet', () => {
  const e = engine(), here = { people: [{ open: true }], groups: [], hidden: new Set(['walk', 'ride', 'hangout']) }; assert.equal(ideas(e, here)[0].title, 'Seeing a new place: the beach'); e.record({ name: 'place_visited', place: 'beach' }); assert.deepEqual(ideas(e, here)[0].go, { place: 'mountains' });
  e.record({ name: 'place_visited', place: 'mountains' }); e.record({ name: 'place_visited', place: 'rooftop' }); assert.deepEqual(ideas(e, here), []);
});
