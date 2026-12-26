// Writing on the square: what is sent, what is heard, and which lines are seen (world/lobby.js, world/squareChat.js, world/bubbles.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOG_MOST, SAY_BURST, SAY_MOST, createLobby } from '../src/world/lobby.js';
import { FADES, SHOWN, seenLines } from '../src/world/squareChat.js';
import { createBubbles, hiddenBehind, overHeads } from '../src/world/bubbles.js';

function square() {
  const kept = new Map(), sent = [], said = []; let on, t = 100;
  const lobby = createLobby({ storage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }, random: () => '0123456789abcdef-key', now: () => t, describe: () => ({ name: 'Asha', avatar: {} }), onSaid: (...a) => said.push(a), connect(o) { on = o; return { open: true, send: (m) => sent.push(m), close() {} }; } });
  lobby.enter(); on.message({ type: 'lobby', you: { id: 'me1', x: 0, z: 4 }, people: [{ id: 'p2', name: 'Ravi', x: 1, z: 4 }] });
  return { lobby, sent, said, hear: (m) => on.message(m), pass: (s) => { t += s; } };
}
test('what we write is sent once and shown; empty lines and floods are not', () => {
  const w = square(); assert.equal(w.lobby.say('  Hi   all '), true); assert.deepEqual(w.sent.at(-1), { type: 'lobby-say', text: 'Hi all' }); assert.deepEqual(w.said, [['me', 'Hi all']]);
  assert.equal(w.lobby.say('   '), false); let went = 1; for (let i = 0; i < 20; i++) went += w.lobby.say('again'); assert.ok(went <= SAY_BURST, 'never more than the server passes on'); w.pass(5); assert.equal(w.lobby.say('x'.repeat(900)), true); assert.equal(w.sent.at(-1).text.length, SAY_MOST);
});
test('what others write is heard, not from somebody muted or unknown; it is forgotten when we leave', () => {
  const w = square(), hi = (id, text = 'Hello') => w.hear({ type: 'lobby-said', id, text }); hi('p2'); hi('p9'); hi('p2', 7); hi('p2', '  '); assert.deepEqual(w.said, [['p2', 'Hello']]); assert.equal(w.lobby.state.log[0].name, 'Ravi');
  w.lobby.say('Hi Ravi'); assert.deepEqual(w.lobby.linesWith('p2'), [{ mine: false, text: 'Hello' }, { mine: true, text: 'Hi Ravi' }]); w.lobby.mute('p2', true); hi('p2'); assert.equal(w.said.length, 2); w.lobby.mute('p2', false);
  for (let i = 0; i < 99; i++) hi('p2'); assert.equal(w.lobby.state.log.length, LOG_MOST); w.lobby.leave(); assert.equal(w.lobby.state.log.length, 0);
});
test('small, only the last fresh lines are seen; open, all of them', () => {
  const log = [0, 5, 10, 11, 12].map((at, n) => ({ n, at, text: 'x' })); assert.deepEqual(seenLines(log, false, 13).map((l) => l.n), [2, 3, 4]); assert.equal(seenLines(log, false, 13).length, SHOWN); assert.equal(seenLines(log, false, 12 + FADES).length, 0); assert.equal(seenLines(log, true, 999).length, 5);
});
test('a cloud stays within the picture, over its head', () => { const s = overHeads({ a: [5, 10], b: [380, 300] }, 390); assert.equal(s.a.x, 100); assert.deepEqual(s.b, { side: 'over', x: 290, y: 300, top: 48 }); assert.equal(overHeads({ a: [200, 10] }, 390, 156).a.top, 162);
  const made = () => ({ style: { setProperty() {} }, dataset: {}, classList: { add() {} }, setAttribute() {}, append(k) { this.last = k; }, remove() {}, clientWidth: 390, clientHeight: 600, offsetHeight: 60 }), root = made();
  const b = createBubbles({ root, spots: (h, w) => overHeads(h, w, 156), heads: () => ({ me: [200, 20] }), doc: { createElement: made } }); b.say('me', 'A long line'); b.tick(0.1); assert.match(root.last.style.transform, /200\.0px, 222\.0px/, 'its whole height is below the panel'); });
test('a page that stood still for a while does not swallow a cloud', () => {
  const made = () => ({ style: { setProperty() {} }, dataset: {}, classList: { add() {} }, setAttribute() {}, append() {}, remove() {}, clientWidth: 390, clientHeight: 600 });
  const b = createBubbles({ root: made(), spots: overHeads, heads: () => ({ me: [200, 200] }), doc: { createElement: made } }); b.say('me', 'Hi'); b.tick(20); assert.equal(b.count, 1); for (let i = 0; i < 12; i++) b.tick(0.5); assert.equal(b.count, 0);
});
test('of clouds that would lie on each other only the newest is seen', () => {
  const at = (id, n, x, y) => ({ id, n, left: x - 80, right: x + 80, top: y - 40, bottom: y });
  assert.deepEqual(hiddenBehind([at('a', 1, 200, 210), at('b', 2, 230, 200), at('c', 3, 500, 200)]), ['a']); assert.deepEqual(hiddenBehind([at('a', 5, 200, 210), at('b', 2, 200, 300)]), []);
});
