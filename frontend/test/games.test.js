// The games of the avatar world (docs/GAMES.md): two pages play against each other through a line that can also bring rubbish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTicTacToe, lineOf } from '../src/games/tictactoe.js';
import { fieldAt, reachTo } from '../src/games/table.js';
import { reachPose } from '../src/avatar/reach.js';

function pair() {
  const line = [], moves = { a: [], b: [] }, ends = { a: [], b: [] };
  const a = createTicTacToe({ send: (d) => line.push([1, d]), first: () => true, onMove: (...m) => moves.a.push(m), onEnd: (w) => ends.a.push(w) }), b = createTicTacToe({ send: (d) => line.push([0, d]), first: () => false, onMove: (...m) => moves.b.push(m), onEnd: (w) => ends.b.push(w) });
  const run = () => { while (line.length) { const [to, d] = line.shift(); [a, b][to].take(JSON.parse(JSON.stringify(d))); } };
  return { a, b, run, line, moves, ends, play(list) { for (const [p, c] of list) { assert.equal(p.put(c), true); run(); } } };
}
const flip = (board) => board.map((v) => (v === 'me' ? 'them' : v === 'them' ? 'me' : null));

test('tic-tac-toe: asking, moves in turn, a win, and the other one begins the next round', () => {
  const g = pair(), { a, b, run } = g; a.ask(); run(); assert.equal(a.stage, 'asked'); assert.equal(b.stage, 'asks'); b.answer(true); run();
  assert.equal(a.stage, 'on'); assert.equal(b.stage, 'on'); assert.equal(a.cross, true); assert.equal(b.cross, false); assert.equal(a.turn, 'me'); assert.equal(b.turn, 'them'); assert.equal(b.put(0), false);
  g.play([[a, 0], [b, 4], [a, 1], [b, 5]]); assert.equal(a.put(4), false, 'a field that is taken'); g.play([[a, 2]]);
  assert.deepEqual(a.board, flip(b.board)); assert.deepEqual(a.result, { who: 'me', line: [0, 1, 2] }); assert.equal(b.result.who, 'them'); assert.deepEqual(g.ends, { a: ['me'], b: ['them'] }); assert.equal(b.put(8), false);
  a.again(); b.again(); run(); assert.equal(a.round, 1); assert.equal(b.round, 1); assert.equal(a.turn, 'them'); assert.equal(b.turn, 'me'); assert.equal(a.cross, true, 'the signs stay'); assert.deepEqual(a.score, { me: 1, them: 0, draw: 0 });
  a.stop(); run(); assert.equal(b.stage, 'none');
});
test('tic-tac-toe: a draw, no, and both asking at once', () => {
  const g = pair(), { a, b, run } = g; a.ask(); b.ask(); run(); assert.equal(a.stage, 'on'); assert.notEqual(a.cross, b.cross); assert.equal(a.turn, 'me'); assert.equal(b.turn, 'them');
  g.play([[a, 0], [b, 1], [a, 2], [b, 4], [a, 3], [b, 5], [a, 7], [b, 6], [a, 8]]); assert.deepEqual(a.result, { who: 'draw', line: null }); assert.deepEqual(b.score, { me: 0, them: 0, draw: 1 });
  const h = pair(); h.a.ask(); h.run(); h.b.answer(false); h.run(); assert.equal(h.a.stage, 'none'); h.a.ask(); h.run(); h.a.stop(); h.run(); assert.equal(h.b.stage, 'none'); h.b.answer(true); assert.equal(h.b.stage, 'none');
  assert.equal(lineOf([null, null, null, null, null, null, null, null, null]), null);
});
test('tic-tac-toe: what is not a move in turn does nothing', () => {
  const g = pair(), { a, b, run } = g; a.ask(); run(); b.answer(true); run();
  for (const d of [null, {}, { ttt: 3 }, { ttt: { cell: 1, n: 0, round: 0 } }, { ttt: { cell: 9, n: 1, round: 0 } }, { ttt: { again: 1 } }, { ttt: { cell: 'x', n: 0, round: 0 } }]) a.take(d);
  assert.deepEqual(a.board, Array(9).fill(null)); g.play([[a, 4]]); for (const cell of [-1, 9, 4, 1.5, '3', null]) a.take({ ttt: { cell, n: 1, round: 0 } }); a.take({ ttt: { cell: 3, n: 0, round: 0 } }); a.take({ ttt: { cell: 3, n: 1, round: 2 } });
  assert.equal(a.board.filter(Boolean).length, 1);
});
test('the hand reaches every field from both chairs', () => {
  for (const seat of [0, 1]) for (let cell = 0; cell < 9; cell++) {
    const at = reachTo(cell, seat), p = reachPose(at); assert.ok(at.ahead > 0.35 && at.ahead < 0.78, `${at.ahead}`); for (const j of Object.values(p)) for (const v of j) assert.ok(Number.isFinite(v));
    // the arm of reach.js put together again: the hand is over the field
    const lean = p.spine[0], out = p.shoulder_r[2], up = -p.shoulder_r[0] - lean, bend = -p.elbow_r[0], z = 0.42 * Math.sin(lean) + (0.28 * Math.sin(up) + 0.27 * Math.sin(up + bend)) + 0.11, y = 0.57 + 0.49 - 0.42 * (1 - Math.cos(lean)) - (0.28 * Math.cos(up) + 0.27 * Math.cos(up + bend));
    assert.ok(Math.abs(z - at.ahead) < 0.14, `field ${cell} from ${seat}: ${z} for ${at.ahead}`); assert.ok(Math.abs(y - at.high - 0.05) < 0.14, `field ${cell} from ${seat}: ${y} high`); assert.ok(Math.abs(out) < 1);
  }
  assert.deepEqual(fieldAt(4), [0, 0]);
});

// ---- draw and guess ----
import { CHOOSE, DRAW, HIGH, SHOW, createDrawGuess, readInk } from '../src/games/drawGuess.js';
import { WORDS, judge, pickThree } from '../src/games/words.js';
function group(ids) {
  const line = [], all = new Map(), muted = new Set(), lines = {}, boards = {}; let here = [...ids];
  const make = (id) => { lines[id] = []; boards[id] = []; all.set(id, createDrawGuess({ send: (d) => { if (!muted.has(id)) for (const o of here) if (o !== id) line.push([id, o, JSON.stringify(d)]); }, me: () => id, others: () => here.filter((x) => x !== id), able: (x) => !muted.has(x), random: () => 0.4, onInk: (l) => boards[id].push(...l), onWipe: () => { boards[id] = []; }, onLine: (l) => lines[id].push(l) })); };
  here.forEach(make);
  const run = () => { let n = 0; while (line.length) { assert.ok(++n < 5000, 'they never stop talking'); const [from, to, d] = line.shift(); assert.ok(d.length < 3900, `a message of ${d.length}`); if (here.includes(to)) all.get(to).take(from, JSON.parse(d)); } };
  return { g: (id) => all.get(id), run, muted, lines, boards, line, wait(s) { for (let t = 0; t < s; t += 0.1) { for (const id of here) all.get(id).tick(0.1); run(); } }, leave(id) { here = here.filter((x) => x !== id); }, come(id) { here.push(id); make(id); }, get here() { return here; } };
}
const same = (r, f) => { const [a, ...rest] = r.here.map((id) => JSON.stringify(f(r.g(id)))); for (const b of rest) assert.equal(b, a); };

test('draw and guess: a whole game of three, the same on every page', () => {
  const r = group(['p1', 'p2', 'p3']); r.g('p2').start(); r.run(); same(r, (g) => [g.state.by, g.state.step, g.state.turns]); assert.equal(r.g('p1').state.by, 'p2'); assert.equal(r.g('p1').words, null); assert.equal(r.g('p2').words.length, 3);
  const word = r.g('p2').words[1]; r.g('p2').choose(1); r.run(); assert.equal(r.g('p3').state.step, 'draw'); assert.deepEqual(r.g('p3').state.letters, word.split(' ').map((w) => w.length)); assert.ok(!JSON.stringify(r.g('p3').state).includes(word)); assert.equal(r.g('p3').word, null);
  r.g('p2').pen(100, 100, { colour: 1, width: 1 }); for (let i = 0; i < 900; i++) r.g('p2').pen(i, (i * 7) % HIGH); r.g('p3').pen(5, 5, { colour: 1, width: 1 }); r.wait(3); assert.deepEqual(r.boards.p1, r.g('p2').ink); assert.deepEqual(r.boards.p3, r.boards.p1); assert.ok(r.boards.p1.length > 1500);
  assert.equal(r.g('p2').guess('x'), false, 'whoever draws does not guess'); assert.equal(r.g('p1').guess('teapots and spoons'), true); r.run(); assert.equal(r.lines.p3.at(-1).text, 'teapots and spoons'); assert.equal(r.lines.p1.at(-1).id, 'me');
  r.g('p1').guess(` the ${word.toUpperCase()}! `); r.run(); assert.deepEqual(r.lines.p3.at(-1), { id: 'p1', right: true }); assert.ok(!r.lines.p3.some((l) => l.text?.toLowerCase().includes(word))); assert.equal(r.g('p1').guesses, false);
  assert.equal(r.g('p2').state.step, 'draw'); r.g('p3').guess(word); r.run(); same(r, (g) => [g.state.step, g.state.score, g.state.word]); assert.equal(r.g('p3').state.step, 'show'); assert.equal(r.g('p3').state.word, word); assert.deepEqual(r.g('p3').state.score, { p1: 5, p2: 4, p3: 4 });
  r.wait(SHOW + 0.5); same(r, (g) => [g.state.by, g.state.turn]); assert.equal(r.g('p1').state.turn, 2); assert.equal(r.boards.p3.length, 0);
  r.wait(3 * (CHOOSE + DRAW + SHOW + 4)); same(r, (g) => [g.state.step, g.state.score]); assert.equal(r.g('p1').state.step, 'end'); r.g('p1').start(); r.run(); assert.equal(r.g('p3').state.step, 'choose'); assert.deepEqual(r.g('p3').state.score, {});
});
test('draw and guess: people come late, leave, and are muted', () => {
  const r = group(['p1', 'p2', 'p3']); r.g('p1').start(); r.run(); r.g('p1').choose(0); r.run(); r.g('p1').pen(10, 20, { colour: 2, width: 0 }); r.g('p1').pen(30, 40); r.wait(1);
  r.come('p4'); r.g('p4').hello(); r.run(); assert.equal(r.g('p4').state.by, 'p1'); r.wait(2); assert.deepEqual(r.boards.p4, [-1, 2, 0, 10, 20, 30, 40]); assert.deepEqual(r.boards.p2, r.boards.p4);
  r.g('p1').undo(); r.run(); assert.equal(r.boards.p2.length, 0);
  r.muted.add('p2'); for (const id of ['p3', 'p4']) r.g(id).guess(r.g('p1').word); r.run(); assert.equal(r.g('p3').state.step, 'show', 'nobody waits for someone muted'); r.wait(SHOW + 0.5); assert.equal(r.g('p1').state.by, 'p3', 'and they do not draw');
  r.leave('p3'); r.wait(1); assert.equal(r.g('p4').state.step, 'end'); r.g('p4').start(); r.run(); assert.equal(r.g('p1').state.by, 'p4'); r.leave('p4'); r.wait(0.5); assert.equal(r.g('p1').state, null); assert.match(r.g('p1').note, /has left/);
});
test('draw and guess: two start at once; and only the leader and the drawer are believed', () => {
  const r = group(['p1', 'p2', 'p3']); r.g('p2').start(); r.g('p1').start(); r.run(); same(r, (g) => [g.state.by, g.state.turns]); assert.equal(r.g('p2').state.by, 'p1'); assert.equal(r.g('p1').leads, true); assert.equal(r.g('p2').leads, false);
  r.g('p1').choose(0); r.run(); const was = JSON.stringify(r.g('p2').state);
  for (const d of [null, { dg: 1 }, { dg: [] }, { dg: { state: 4 } }, { dg: { state: { step: 'end', turn: 1, turns: 1, game: 1, by: null } } }, { dg: { ink: [-1, 1, 1, 5, 5] } }, { dg: { wipe: 1 } }, { dg: { stop: 1 } }, { dg: { word: 'cat' } }, { dg: { heard: { id: 'p2', n: 1, is: 'right' } } }, { dg: { chosen: [3] } }]) r.g('p2').take('p3', d);
  assert.equal(JSON.stringify(r.g('p2').state), was); for (const ink of [[-1, 99, 0], [1.5, 2], [5000, 2], 'x', [-1, 1, 1, 3], Array(2000).fill(1)]) assert.equal(readInk(ink), null); assert.deepEqual(readInk([-1, 1, 1, 3, 4]), [-1, 1, 1, 3, 4]);
  r.g('p1').stop(); r.run(); assert.equal(r.g('p2').state, null);
});
test('guesses: small words, more than one and a slip of the finger', () => {
  assert.equal(judge('A Dog!', 'dog'), 'right'); assert.equal(judge('is it a dog', 'dog'), 'right'); assert.equal(judge('icecream', 'ice cream'), 'right'); assert.equal(judge('apples', 'apple'), 'right'); assert.equal(judge('grape', 'grapes'), 'right'); assert.equal(judge('elephnt', 'elephant'), 'close'); assert.equal(judge('cat', 'car'), 'no'); assert.equal(judge('', 'car'), 'no'); assert.equal(judge('!!', 'car'), 'no');
  assert.ok(WORDS.length > 120); assert.equal(new Set(WORDS).size, WORDS.length); for (const w of WORDS) { assert.match(w, /^[a-z ]{2,24}$/); assert.equal(judge(w, w), 'right'); } assert.equal(new Set(pickThree()).size, 3);
  for (const a of WORDS) for (const b of WORDS) if (a !== b) assert.notEqual(judge(a, b), 'right', `${a} ${b}`);
});
