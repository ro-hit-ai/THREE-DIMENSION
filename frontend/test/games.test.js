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

// ---- truth or dare ----
import { DO, PICK, SPIN, createTruthDare } from '../src/games/truthDare.js';
import { DARES, TRUTHS } from '../src/games/truths.js';
import { GESTURE_NAMES } from '../src/avatar/gestures.js';
import { turned } from '../src/games/bottle.js';
/** Several pages of a game made with lead.js. make (id, line of the page) -> the game */
function table(ids, make) {
  const line = [], all = new Map(), muted = new Set(); let here = [...ids];
  const add = (id) => all.set(id, make({ send: (d) => { if (!muted.has(id)) for (const o of here) if (o !== id) line.push([id, o, JSON.stringify(d)]); }, me: () => id, others: () => here.filter((x) => x !== id), able: (x) => !muted.has(x) }));
  here.forEach(add); const run = () => { let n = 0; while (line.length) { assert.ok(++n < 5000); const [from, to, d] = line.shift(); if (here.includes(to)) all.get(to).take(from, JSON.parse(d)); } };
  return { g: (id) => all.get(id), run, muted, get here() { return here; }, wait(s) { for (let t = 0; t < s; t += 0.1) { for (const id of here) all.get(id).tick(0.1); run(); } }, leave(id) { here = here.filter((x) => x !== id); }, come(id) { here.push(id); add(id); } };
}
test('truth or dare: everyone gets a turn, chooses, swaps once and may pass', () => {
  const r = table(['p1', 'p2', 'p3'], (o) => createTruthDare(o)), S = (id = 'p3') => r.g(id).state; r.g('p2').start(); r.run(); same(r, (g) => [g.state.by, g.state.step]); assert.equal(S().step, 'spin'); const seen = [];
  for (let k = 0; k < 6; k++) {
    const by = S().by, other = r.here.find((x) => x !== by); seen.push(by); r.g(by).pick('dare'); r.run(); assert.equal(S().step, 'spin', 'not while the bottle turns'); r.wait(SPIN + 0.2); assert.equal(S().step, 'pick'); r.g(other).pick('dare'); r.run(); assert.equal(S().step, 'pick', 'not for someone else');
    r.g(by).pick(k % 2 ? 'dare' : 'truth'); r.run(); same(r, (g) => g.card); const was = S().n; assert.ok(r.g(by).mine); r.g(by).swap(); r.run(); assert.notEqual(S().n, was); const now = S().n; r.g(by).swap(); r.run(); assert.equal(S().n, now, 'once'); r.g(by).done(); r.run(); assert.equal(S().step, 'spin'); assert.notEqual(S().by, by);
  }
  assert.deepEqual([...new Set(seen.slice(0, 3))].length, 3); r.wait(SPIN + PICK + 1); assert.equal(S().step, 'spin', 'whoever does not choose is passed over'); r.g('p1').stop(); r.run(); assert.ok(S(), 'in a group the leader stops it'); r.g('p2').stop(); r.run(); assert.equal(S(), null); assert.equal(S('p2'), null);
});
test('truth or dare: leaving, coming late, muted, two at once, and rubbish', () => {
  const r = table(['p1', 'p2', 'p3'], (o) => createTruthDare(o)); r.g('p3').start(); r.g('p1').start(); r.run(); same(r, (g) => [g.state.by, g.state.game]); assert.equal(r.g('p1').lead.leads, true); assert.equal(r.g('p3').lead.leads, false); r.come('p4'); r.g('p4').hello(); r.run(); assert.equal(r.g('p4').state.by, r.g('p1').state.by);
  const was = JSON.stringify(r.g('p2').state); for (const m of [null, 1, [], { state: null }, { state: { step: 'do', by: 'p2', kind: 'toString', n: 0, turn: 1, game: 1 } }, { state: { step: 'do', by: 'p2', kind: 'truth', n: 999, turn: 1, game: 1 } }, { state: { step: 'x' } }]) for (const id of ['p1', 'p3']) r.g('p2').take(id, { tod: m }); assert.equal(JSON.stringify(r.g('p2').state), was);
  r.muted.add('p2'); for (let k = 0; k < 40; k++) { r.wait(1); const by = r.g('p1').state.by; if (r.g('p1').state.step === 'pick') { r.g(by).done(); r.run(); } } assert.notEqual(r.g('p1').state.by, 'p2');
  const gone = ['p3', 'p4'].find((x) => x !== r.g('p1').state.by); r.leave(gone); r.wait(DO + PICK); assert.notEqual(r.g('p1').state.by, gone); r.leave('p1'); r.wait(0.3); assert.match(r.g(r.here.at(-1)).note, /has left/);
  const two = table(['p1', 'p2'], (o) => createTruthDare(o)); two.g('p1').start(); two.run(); two.g('p2').stop(); two.run(); assert.equal(two.g('p1').state, null, 'with two either may stop it');
});
test('truths, dares and the bottle', () => {
  assert.ok(TRUTHS.length >= 30 && DARES.length >= 25); assert.equal(new Set(TRUTHS).size, TRUTHS.length); for (const t of TRUTHS) assert.ok(t.endsWith('?') && t.length < 100); for (const [t, act] of DARES) { assert.match(t, /\.$/); if (act) assert.ok(GESTURE_NAMES.includes(act), act); }
  for (const t of [...TRUTHS, ...DARES.map((d) => d[0])]) assert.doesNotMatch(t, /\b(date|dating|kiss|crush|drink|naked|ex)\b/i, t); assert.equal(turned(0, 3), 0); assert.equal(turned(9, 3), 1);
});

// ---- beach ball ----
import { AFTER, EARLY, FALL, HOLD, createBall, flight } from '../src/games/ball.js';
import { flightAt, onBow } from '../src/games/ballView.js';
test('beach ball: a rally, a drop, too early, and whoever keeps it too long', () => {
  const r = table(['p1', 'p2', 'p3'], (o) => createBall(o)), S = () => r.g('p1').state; r.g('p2').start(); r.run(); assert.equal(S().step, 'hold');
  for (let k = 1; k <= 5; k++) { const by = S().by, to = r.here.find((x) => x !== by), no = r.here.find((x) => x !== by && x !== to); r.g(no).throwTo(to); r.run(); assert.equal(S().step, 'hold'); r.g(by).throwTo(to); r.run(); same(r, (g) => [g.state.step, g.state.to]); assert.equal(S().step, 'fly'); assert.equal(r.g(no).comes, false); r.wait(flight(k - 1) - 0.15); assert.ok(r.g(to).now); r.g(to).catchIt(); r.run(); assert.equal(S().step, 'hold'); assert.equal(S().by, to); assert.equal(S().rally, k); }
  let to = r.here.find((x) => x !== S().by); r.g(S().by).throwTo(to); r.run(); r.wait(0.3); assert.equal(r.g(to).now, false); r.g(to).catchIt(); r.run(); assert.equal(r.g(to).tried, 'early'); r.wait(flight(5) - 0.5); r.g(to).catchIt(); r.run(); assert.equal(S().step, 'fly', 'one try'); r.wait(0.5); assert.equal(S().step, 'fall'); r.wait(FALL + 0.2); same(r, (g) => g.state.rally); assert.deepEqual([S().step, S().by, S().rally, S().best], ['hold', to, 0, 5]);
  r.wait(HOLD + 0.2); assert.equal(S().step, 'fly', 'held too long'); r.wait(flight(0) + AFTER + 0.3); assert.equal(S().step, 'fall', 'nobody pressed'); assert.ok(EARLY < flight(999));
});
test('beach ball: leaving with the ball, two only, and rubbish', () => {
  const r = table(['p1', 'p2', 'p3'], (o) => createBall(o)); r.g('p1').start(); r.run(); const S = () => r.g('p1').state; if (S().by !== 'p3') { r.g(S().by).throwTo('p3'); r.run(); r.wait(flight(0) - 0.1); r.g('p3').catchIt(); r.run(); } assert.equal(S().by, 'p3');
  const was = JSON.stringify(S()); for (const m of [null, { caught: 1, n: S().turn }, { to: 'p1' }, { to: 'nobody' }, { to: 3 }, { missed: 1 }]) r.g('p1').take('p2', { ball: m }); for (const m of [{ to: 'p3' }, { to: 'nobody' }, { caught: 1, n: 0 }]) r.g('p1').take('p3', { ball: m }); r.g('p2').take('p1', { ball: { state: { step: 'hold', by: 'p1', to: 7, turn: 1, game: 1, rally: 0, best: 0 } } }); assert.equal(JSON.stringify(S()), was);
  r.leave('p3'); r.wait(0.3); assert.notEqual(S().by, 'p3'); r.leave('p2'); r.wait(0.3); assert.equal(S(), null); assert.match(r.g('p1').note, /left/);
});
test('beach ball: where they stand, and the way through the air', () => {
  for (let n = 2; n <= 6; n++) { const p = Array.from({ length: n }, (_, i) => onBow(i, n)); for (let i = 1; i < n; i++) assert.ok(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) > 0.7, `${n}: ${i}`); assert.ok(p[0].yaw > 0 && p.at(-1).yaw < 0); }
  assert.deepEqual(flightAt([0, 1, 0], [2, 1, 0], 0), [0, 1, 0]); assert.deepEqual(flightAt([0, 1, 0], [2, 1, 0], 1), [2, 1, 0]); assert.ok(flightAt([0, 1, 0], [2, 1, 0], 0.5)[1] > 1.6);
});

// ---- quiz ----
import { ASK, ROUNDS, SHOW as LOOK, createQuiz, line as sentence } from '../src/games/quiz.js';
import { QUIZ } from '../src/games/questions.js';
test('quiz: eight questions, points for speed, the host, and the end', async () => {
  const asked = [], r = table(['p1', 'p2', 'p3'], (o) => createQuiz({ ...o, comment: o.me() === 'p2' ? async (q) => { asked.push(q); return `So  it is\n${q.answer}!`; } : null })), S = () => r.g('p1').state; r.g('p2').start(); r.run(); await null; await null; const seen = new Set();
  for (let k = 1; k <= ROUNDS; k++) {
    same(r, (g) => [g.state.step, g.state.q, g.state.mix, g.question]); assert.equal(S().step, 'ask'); assert.equal(r.g('p1').question.right, null); seen.add(S().q); for (let i = 0; i < 6; i++) await null; const right = S().mix.indexOf(0), wrong = (right + 1) % 4;
    r.g('p1').choose(right); r.run(); r.g('p1').choose(wrong); r.run(); assert.equal(S().step, 'ask'); assert.deepEqual(r.g('p3').state.told, { p1: 1 }); r.wait(ASK / 2); r.g('p2').choose(right); r.run(); r.g('p3').choose(wrong); r.run(); assert.equal(S().step, 'show'); assert.equal(r.g('p3').question.right, right); assert.equal(S().host, `So it is ${QUIZ[S().q][1]}!`); r.wait(LOOK + 2.3);
  }
  assert.equal(S().step, 'end'); same(r, (g) => g.state.score); assert.deepEqual(S().score, { p1: 5 * ROUNDS, p2: 4 * ROUNDS }); assert.equal(seen.size, ROUNDS); assert.equal(asked.length, ROUNDS); r.wait(30); assert.equal(S().step, 'end'); r.g('p3').start(); r.run(); assert.equal(S().step, 'ask'); assert.deepEqual(S().score, {});
});
test('quiz: a slow host is asked ahead, and never for a question that is being asked', async () => {
  let give = null; const asked = [], r = table(['p1', 'p2'], (o) => createQuiz({ ...o, comment: o.me() === 'p1' ? (q) => { asked.push(q.question); return new Promise((ok) => { give = () => ok(`${q.answer}, friends!`); }); } : null })), S = () => r.g('p2').state, rest = async () => { for (let i = 0; i < 8; i++) await null; }; r.g('p1').start(); r.run();
  assert.equal(asked[0], QUIZ[S().q][0]); r.wait(ASK + LOOK + 1); assert.equal(S().turn, 2); give(); await rest(); assert.equal(asked.length, 2); r.wait(ASK + LOOK); assert.equal(S().turn, 3); assert.notEqual(asked[1], QUIZ[S().q][0]); give(); await rest(); r.wait(ASK + LOOK); assert.equal(S().turn, 4); assert.equal(asked[1], QUIZ[S().q][0], 'as far ahead as it is slow'); r.wait(ASK + 0.5); assert.match(S().host, /, friends!$/); r.g('p1').stop(); r.run(); give(); await rest(); assert.equal(asked.length, 3, 'and not after the game');
});
test('quiz: nobody answers, rubbish, and the questions themselves', () => {
  const r = table(['p1', 'p2'], (o) => createQuiz({ ...o, comment: o.me() === 'p1' ? () => Promise.reject(new Error('off')) : null })); r.g('p1').start(); r.run(); const was = JSON.stringify(r.g('p1').state);
  for (const m of [{ a: 4, n: 1 }, { a: 1, n: 7 }, { a: 'x', n: 1 }, null]) r.g('p1').take('p2', { quiz: m }); r.g('p1').take('p9', { quiz: { a: 1, n: 1 } }); assert.equal(JSON.stringify(r.g('p1').state), was); for (const v of [{ mix: [0, 0, 1, 2] }, { q: 9999 }, { step: 'x' }]) r.g('p2').take('p1', { quiz: { state: { ...JSON.parse(was), turn: 1, ...v } } }); assert.equal(r.g('p2').state.q, r.g('p1').state.q);
  r.wait(ASK + 0.2); assert.equal(r.g('p2').state.step, 'show'); assert.ok(r.g('p2').state.host.length > 3); assert.equal(sentence({}), ''); assert.equal(sentence('a'.repeat(500)).length, 180);
  assert.ok(QUIZ.length >= 50); assert.equal(new Set(QUIZ.map((q) => q[0])).size, QUIZ.length); for (const q of QUIZ) { assert.equal(q.length, 5); assert.equal(new Set(q).size, 5, q[0]); assert.ok(q[0].endsWith('?') && q[0].length < 80, q[0]); for (const a of q.slice(1)) assert.ok(a.length < 28, a); }
});

test('every page, also the one that starts, is told of each step, so the stage is set up', () => {
  for (const make of [createBall, createQuiz, createTruthDare]) { const told = {}, r = table(['p1', 'p2'], (o) => { told[o.me()] = []; return make({ ...o, onStep: (s) => told[o.me()].push(s.step) }); }); r.g('p2').start(); r.run(); assert.equal(told.p2.length, 1, make.name); assert.deepEqual(told.p1, told.p2, make.name); }
});
