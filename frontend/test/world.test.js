import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMING_IN, EDGE, FOUNTAIN, WALK, createLobby, onGround, whoIsHere } from '../src/world/lobby.js';
import { SEATS } from '../src/world/seats.js';

const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = String(v); } });
function start({ storage = store() } = {}) {
  const sent = [], went = [], signs = []; let on;
  const lobby = createLobby({ storage, random: () => '0123456789abcdef-key', describe: () => ({ name: ' Asha ', avatar: { kind: 'female' } }), onGo: (g) => went.push(g), onSign: (...a) => signs.push(a), connect(o) { on = o; return { open: false, send: (m) => sent.push(m), close() {} }; } });
  const say = (type, more = {}) => on.message({ type, ...more });
  lobby.enter(); on.state('open');
  say('lobby', { you: { id: 'p1', x: 0, z: 5, yaw: 0 }, people: [{ id: 'p2', name: 'Ravi', avatar: {}, open: true, x: 1, z: 5, yaw: 0 }] });
  return { lobby, sent, went, signs, say, get on() { return on; }, storage, run(s, push) { for (let i = 0; i < s * 60; i++) lobby.tick(1 / 60, push); } };
}
const last = (w) => w.sent.at(-1);

test('one walks with the keys at walking speed, and the server hears it ten times a second', () => {
  const w = start(); w.sent.length = 0; w.run(1, [1, 0]);
  const me = w.lobby.state.me;
  assert.ok(Math.abs(me.x - WALK) < 0.05 && Math.abs(me.z - 5) < 1e-9); assert.ok(Math.abs(me.yaw - Math.PI / 2) < 0.02);
  assert.ok(w.sent.length >= 9 && w.sent.length <= 11); w.run(0.5); assert.equal(me.speed, 0); w.sent.length = 0; w.run(1); assert.equal(w.sent.length, 0);
});
test('one walks to a spot, round the fountain, and never into it or out of the square', () => {
  const w = start(), me = w.lobby.state.me; w.lobby.go(0, -5); let near = 9;
  for (let i = 0; i < 60 * 12; i++) { w.lobby.tick(1 / 60); near = Math.min(near, Math.hypot(me.x, me.z)); }
  assert.ok(near >= FOUNTAIN - 1e-6, String(near)); assert.ok(Math.hypot(me.x, me.z + 5) < 0.1, `${me.x} ${me.z}`);
  w.run(12, [0, -1]); assert.ok(Math.hypot(me.x, me.z) <= EDGE + 1e-6);
  assert.deepEqual(onGround(0, 0), [0, FOUNTAIN]);
});
test('others walk to where they are said to be, and stop there', () => {
  const w = start(), p = w.lobby.people[0]; w.say('lobby-at', { id: 'p2', x: 2, z: 5, yaw: 1 }); w.run(0.3); assert.ok(p.speed > 0.4 && p.x > 1 && p.x < 2); w.run(2); assert.ok(Math.abs(p.x - 2) < 0.02 && p.speed === 0);
  w.say('lobby-at', { id: 'p2', x: 'far', z: 1e9, yaw: null }); assert.deepEqual(p.to, { x: 0, z: 20, yaw: 0 });
});
test('two meet: one suggests a place, the other says yes or suggests another, and they go', () => {
  const w = start(), s = w.lobby.state; w.say('lobby-near', { id: 'p2' }); assert.deepEqual(s.ask, { step: 'near', id: 'p2', name: 'Ravi', date: false });
  const x = s.me.x; w.run(0.5, [1, 0]); assert.notEqual(s.me.x, x, 'one can simply walk on');
  w.lobby.invite('p2', 'beach'); assert.deepEqual(last(w), { type: 'lobby-invite', id: 'p2', place: 'beach' }); w.say('lobby-invited', { id: 'p2', place: 'beach', mine: true });
  const n = w.sent.length; w.lobby.invite('p2', 'drive'); assert.equal(w.sent.length, n, 'it is their turn');
  w.say('lobby-invited', { id: 'p2', place: 'mountains', mine: false }); assert.equal(s.ask.mine, false); w.lobby.invite('p2', 'drive'); assert.equal(last(w).place, 'drive', 'something else instead'); w.lobby.answer(true); assert.deepEqual(last(w), { type: 'lobby-answer', yes: true });
  const tag = 'b'.repeat(32); w.say('lobby-go', { room: 'K7P2QX', place: 'mountains', with: 'Ravi', tag }); assert.deepEqual(w.went, [{ chosen: false, room: 'K7P2QX', place: 'mountains', with: 'Ravi', tag, date: null }]); assert.equal(s.on, false);
  w.lobby.blockTag('nonsense', 'x'); w.lobby.blockTag(tag, 'Ravi'); assert.deepEqual(w.lobby.blocked, [{ tag, name: 'Ravi' }]);
});
test('one press: off in a car, into someone’s, or to where the others are', () => {
  const w = start(), s = w.lobby.state; w.lobby.hangout(); assert.deepEqual([last(w), s.starting], [{ type: 'lobby-hangout', place: null }, true]);
  w.say('lobby-groups', { groups: [{ room: 'AAAAAA', label: 'Hangout', place: 'rooftop', size: 6, names: ['Mia'] }] }); w.lobby.hangout('rooftop'); assert.equal(s.starting, false);
  w.say('lobby-cars', { cars: [{ room: 'BBBBBB', name: 'Leo' }, { room: 5 }, null] }); assert.deepEqual(s.cars, [{ room: 'BBBBBB', name: 'Leo' }]); w.lobby.hop('BBBBBB'); assert.deepEqual(last(w), { type: 'lobby-hop', room: 'BBBBBB' });
  w.say('lobby-no', { why: 'car' }); assert.match(s.note, /got in first/); w.lobby.drive(); assert.equal(last(w).type, 'lobby-drive');
  w.say('lobby-go', { room: 'CCCCCC', ticket: 't', place: 'drive', open: true, driver: true, with: '', tag: '' }); assert.deepEqual(w.went, [{ chosen: true, room: 'CCCCCC', place: 'drive', with: '', tag: '', date: null, open: true, ticket: 't', driver: true, profile: null }]);
});
test('a no is told kindly, without saying whose it was', () => {
  const w = start(); w.say('lobby-near', { id: 'p2' }); w.say('lobby-over', { why: 'no' }); assert.equal(w.lobby.state.ask, null); assert.ok(!/Ravi|said no/i.test(w.lobby.state.note)); assert.ok(w.lobby.state.note);
});
test('blocks, the key and "don’t approach me" are kept in this browser and said again next time', () => {
  const storage = store(), w = start({ storage }), tag = 'a'.repeat(32); w.lobby.block('p2'); w.say('lobby-out', { id: 'p2' }); w.say('lobby-blocked', { tag, name: 'Ravi' }); w.lobby.setOpen(false); assert.equal(w.lobby.people.length, 0);
  const enter = start({ storage }).sent.find((m) => m.type === 'lobby-enter'); assert.deepEqual([enter.blocked, enter.open, enter.key, enter.name], [[tag], false, '0123456789abcdef-key', 'Asha']);
  w.lobby.unblock(tag); assert.deepEqual(JSON.parse(storage.o.worldBlocked), []);
});
test('after a dropped connection one comes in again', () => {
  const w = start(); w.on.state('lost', 'The connection dropped.'); assert.equal(w.lobby.people.length, 0); assert.equal(w.lobby.state.error, 'The connection dropped.'); w.sent.length = 0; w.run(1, [1, 0]); assert.equal(w.sent.length, 0); w.on.state('open'); assert.equal(w.sent[0].type, 'lobby-enter');
});
test('what is not right does nothing', () => {
  const w = start(); for (const m of [{ type: 'lobby-near', id: 'p9' }, { type: 'lobby-go', room: 5, place: 'moon' }, { type: 'lobby-sign', id: 'p2', sign: '<b>' }, { type: 'lobby-in' }, { type: 'x' }]) w.on.message(m); assert.deepEqual([w.lobby.state.ask, w.went, w.signs], [null, [], []]);
});

test('a date: the places the server allows, the profile of the other one, and a block that Dating knows', () => {
  const w = start(), s = w.lobby.state, id = 'c'.repeat(32), tag = 'd'.repeat(32);
  w.say('lobby-near', { id: 'p2', date: true }); assert.equal(s.ask.date, true); w.say('lobby-invited', { id: 'p2', place: 'candle', date: true, mine: true }); assert.deepEqual([s.ask.place, s.ask.date], ['candle', true]);
  w.say('lobby-blocked', { tag, name: 'Ravi', id }); assert.deepEqual(w.lobby.blocked, [{ tag, name: 'Ravi', id }]); w.lobby.unblock(tag); assert.deepEqual(last(w), { type: 'lobby-unblock', tag, id });
  w.say('lobby-go', { room: 'K7P2QX', place: 'candle', with: 'Ravi', tag, date: id }); assert.equal(w.went[0].date, id);
});
test('a report goes on a line of its own and says whether it is saved', async () => {
  const w = start(); w.sent.length = 0; const r = w.lobby.report({ id: 'p2' }, { reason: 'rude', note: '', lines: [] });
  assert.equal(w.sent.length, 0, 'nothing is sent before the line is open'); w.on.state('open');
  assert.equal(last(w).type, 'lobby-report'); assert.equal(last(w).key, '0123456789abcdef-key'); w.say('lobby-reported', { ok: true }); assert.equal(await r, true);
});

test('the menu on the square: it leaves for everything but Friends; away with somebody it waits', async () => {
  const { leavesSquare } = await import('../src/world/lobby.js');
  for (const id of ['nav-home', 'nav-avatar', 'nav-talk', 'nav-present']) { assert.equal(leavesSquare(id, true), true); assert.equal(leavesSquare(id, false), false); }
  for (const id of ['nav-dating', 'nav-world']) assert.equal(leavesSquare(id, true), false);
  const css = (await import('node:fs')).readFileSync(new URL('../src/world/world.css', import.meta.url), 'utf8');
  assert.match(css, /body\.in-world:not\(\.on-square\) #rail/);
});
test('putting the report form away takes only the form: the other windows of the square look like it and stay', () => {
  const at = (f) => readFileSync(new URL(`../src/world/${f}.js`, import.meta.url), 'utf8'), page = at('index'); assert.doesNotMatch(page, /querySelector\('\.world-report'\)/); assert.match(page, /className: 'world-report world-report-form'/);
  for (const f of ['groups', 'travel']) assert.doesNotMatch(at(f), /world-report-form/);
});
test('nothing lies over the buttons of "You met", and "Throw away" is dark on its white paper', () => {
  const css = readFileSync(new URL('../src/world/world.css', import.meta.url), 'utf8');
  assert.match(css, /\.world-card:not\(\[hidden\]\)\) > \.world-chat:not\(\.open\) > :is\(\.world-starters, \.world-said\) \{ display: none; \}/); assert.match(css, /#world \.world-photo button \{[^}]*color: #2b2118;/);
});
test('the square says who is here by name', () => {
  assert.equal(whoIsHere(['Leo']), 'Leo is here'); assert.equal(whoIsHere(['Leo', 'Asha']), 'Leo and Asha are here'); assert.equal(whoIsHere(['Leo', 'Asha', 'Ravi', 'Mia']), 'Leo, Asha and 2 more are here');
});

test('while the room server has not answered, or is off, one stands by the fountain and not in it; then where the server says', () => {
  let on; const lobby = createLobby({ storage: store(), random: () => '0123456789abcdef-key', describe: () => ({ name: 'Asha', avatar: {} }), connect(o) { on = o; return { open: false, send() {}, close() {} }; } });
  assert.equal(lobby.where, null, 'off the square: nowhere');
  lobby.enter(); assert.equal(lobby.state.me, null);
  const w = lobby.where; assert.equal(w, COMING_IN);
  assert.deepEqual(onGround(w.x, w.z), [w.x, w.z], 'on the ground one may stand on');
  assert.ok(Math.hypot(w.x, w.z) > FOUNTAIN + 2, 'well clear of the fountain');
  assert.ok(SEATS.every((st) => Math.hypot(st.x - w.x, st.z - w.z) > 1.5), 'not on a bench or couch');
  assert.ok(Math.abs(Math.atan2(Math.sin(w.yaw), Math.cos(w.yaw)) - Math.atan2(-w.x, -w.z)) < 1e-9 || Math.abs(Math.abs(w.yaw) - Math.PI) < 1e-9, 'looking at the fountain');
  on.state('lost', 'no server'); assert.equal(lobby.where, COMING_IN, 'still there when it cannot be reached');
  on.message({ type: 'lobby', you: { id: 'p1', x: 3, z: 4, yaw: 1 }, people: [] }); assert.deepEqual([lobby.where.x, lobby.where.z], [3, 4], 'the server\'s spot once it answers');
  lobby.leave(); assert.equal(lobby.where, null);
  const page = readFileSync(new URL('../src/world/index.js', import.meta.url), 'utf8');
  assert.match(page, /if \(!me && g && lobby\.where\)/, 'the square is drawn round that spot until the server answers');
});
