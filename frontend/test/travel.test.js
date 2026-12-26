// "Where to?" on the square, invitations, the way back into the car, and the clouds in it (world/travel.js, lobby.js, bubbles.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { askedFor } from '../src/world/travel.js';
import { MOST, cloudSpots, createBubbles, stays } from '../src/world/bubbles.js';
import { PATIENCE, createLobby } from '../src/world/lobby.js';

const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = String(v); } }), TAG = 'b'.repeat(32);
function start(storage = store()) {
  const sent = [], went = []; let on;
  const lobby = createLobby({ storage, random: () => '0123456789abcdef-key', describe: () => ({ name: 'Asha', avatar: {} }), onGo: (g) => went.push(g), connect(o) { on = o; return { open: false, send: (m) => sent.push(m), close() {} }; } });
  const say = (type, more = {}) => on.message({ type, ...more }); lobby.enter(); on.state('open');
  say('lobby', { you: { id: 'p1', x: 0, z: 6, yaw: 0 }, people: [{ id: 'p2', name: 'Ravi', avatar: {}, open: true, x: 0, z: -6, yaw: 0, met: true }] });
  return { lobby, sent, went, say, storage, run(s, push) { for (let i = 0; i < s * 60; i++) lobby.tick(1 / 60, push); } };
}
const people = [{ id: 'a', name: 'Ravi' }, { id: 'b', name: 'Asha Rao' }, { id: 'c', name: 'Asha' }, { id: 'd', name: 'Zoë' }, { id: 'e', name: 'राम' }];

test('what one asks for is understood', () => {
  for (const [t, to] of [['take me to the beach!', { place: 'beach' }], ['a car ride with ravi', { who: 'a', place: 'drive' }], ['go to Asha Rao', { who: 'b' }], ['Asha', { who: 'c' }], ['mountains with zoe', { who: 'd', place: 'mountains' }], ['राम', { who: 'e' }],
    ['I want to sit down', { sit: true }], ['the fountain', { fountain: true }], ['group hangouts', { groups: true }], ['rooftop with ravi', { who: 'a' }], ['the ROOFTOP', { place: 'rooftop' }], ['', null], ['hmm', null], ['a bright card', null]]) assert.deepEqual(askedFor(t, people), to, t);
});
test('one walks up to someone round the fountain, also when they walk on, and stops beside them', () => {
  const w = start(), me = w.lobby.state.me; w.lobby.goTo('p2'); w.run(3); w.say('lobby-at', { id: 'p2', x: 5, z: -4, yaw: 0 }); w.run(12);
  const d = Math.hypot(me.x - 5, me.z + 4); assert.ok(d > 0.9 && d < 1.3, String(d)); w.say('lobby-at', { id: 'p2', x: -5, z: -4, yaw: 0 }); w.run(2); assert.ok(Math.hypot(me.x - 5, me.z + 4) < 1.3, 'and does not go on following');
});
test('the keys, or their leaving, end the way to them', () => {
  const w = start(), me = w.lobby.state.me; w.lobby.goTo('p2'); w.run(0.5); w.run(0.2, [0, 1]); const z = me.z; w.run(1); assert.ok(Math.abs(me.z - z) < 1e-6);
  w.lobby.goTo('p2'); w.run(0.3); w.say('lobby-out', { id: 'p2' }); const at = me.z; w.run(1); assert.equal(me.z, at);
});
test('an invitation: asked, answered, and given up when nobody answers', () => {
  const w = start(), s = w.lobby.state; w.lobby.invite('p2', 'drive'); assert.deepEqual(w.sent.at(-1), { type: 'lobby-invite', id: 'p2', place: 'drive' });
  w.say('lobby-invited', { id: 'p2', place: 'drive', date: false, mine: true }); assert.equal(s.ask.step, 'invite'); assert.equal(s.ask.mine, true);
  w.sent.length = 0; w.run(PATIENCE + 3); assert.equal(w.sent.filter((m) => m.type === 'lobby-answer' && m.yes === false).length, 1); w.say('lobby-over', { why: 'no' }); assert.equal(s.ask, null);
  w.say('lobby-invited', { id: 'p2', place: 'beach', mine: false }); w.sent.length = 0; w.run(PATIENCE + 3); assert.ok(!w.sent.some((m) => m.type === 'lobby-answer'), 'whoever is asked is not answered for'); w.lobby.answer(true); assert.deepEqual(w.sent.at(-1), { type: 'lobby-answer', yes: true });
  w.say('lobby-over', { why: 'no' }); w.say('lobby-no'); assert.match(s.note, /just now/);
});
test('the way back into the car, and that it is over', () => {
  const w = start(), s = w.lobby.state; w.lobby.rejoin(); assert.notEqual(w.sent.at(-1).type, 'lobby-rejoin'); w.say('lobby-ride', { room: 'K7P2QX', with: 'Ravi' }); w.lobby.rejoin(); assert.deepEqual(w.sent.at(-1), { type: 'lobby-rejoin', room: 'K7P2QX' });
  w.say('lobby-ride', { room: null, with: '' }); assert.equal(s.ride, null); assert.match(s.note, /Ravi has finished/);
});
test('whom one was away with is remembered here, and forgotten with a block', () => {
  const w = start(); assert.equal(w.lobby.people[0].met, true); w.say('lobby-go', { room: 'K7P2QX', place: 'drive', with: 'Ravi', tag: TAG, driver: true }); assert.deepEqual(JSON.parse(w.storage.o.worldMet), [TAG]);
  const again = start(w.storage); assert.deepEqual(again.sent.find((m) => m.type === 'lobby-enter').met, [TAG]); again.lobby.blockTag(TAG, 'Ravi'); assert.deepEqual(JSON.parse(w.storage.o.worldMet), []);
  for (const bad of ['{', '5', '["x"]']) assert.deepEqual(start(store({ worldMet: bad })).sent[0].met, []);
});
test('clouds stand outside of the two heads, whichever way the car is seen, and inside the picture', () => {
  const s = cloudSpots({ me: [500, 300], them: [560, 300] }, 1000, 600); assert.equal(s.me.side, 'left'); assert.equal(s.them.side, 'right'); assert.ok(s.me.x < 500 && s.them.x > 560);
  assert.equal(cloudSpots({ me: [560, 300], them: [500, 300] }, 1000, 600).me.side, 'right'); const n = cloudSpots({ me: [5, -40], them: [355, 2000] }, 360, 700); assert.ok(n.me.x >= 100 && n.me.y > 0 && n.them.x <= 260 && n.them.y < 700);
  const edge = cloudSpots({ me: [70, 300, 240], them: [290, 300, 240] }, 390, 700); assert.equal(edge.me.y, 240, 'no room beside the head: above it'); assert.equal(edge.them.y, 240); assert.equal(cloudSpots({ me: [180, 300, 240], them: [215, 300, 240] }, 390, 700).me.y, 300);
});
test('a cloud goes by itself, and there are never more than a few', () => {
  const made = () => { const kids = []; return { style: { setProperty() {} }, dataset: {}, classList: { add() {} }, setAttribute() {}, append: (k) => kids.push(k), remove() { this.gone = true; }, clientWidth: 800, clientHeight: 600, kids }; };
  const root = made(), b = createBubbles({ root, heads: () => ({ me: [400, 200] }), doc: { createElement: made } }); b.say('me', '  '); assert.equal(b.count, 0); for (let i = 0; i < 5; i++) b.say('me', `line ${i}`); assert.equal(b.count, MOST);
  for (let i = 0; i < 20; i++) b.tick(0.5); assert.equal(b.count, 0); assert.equal(root.kids[0].gone, true); assert.ok(stays('x'.repeat(300)) <= 14 && stays('hi') >= 5);
});
test('who of those here is a friend is taken from the server, and only when it is a profile', () => {
  const w = start(), id = 'c'.repeat(32), person = { id: 'p3', name: 'Mia', avatar: {}, open: true, x: 1, z: 1, yaw: 0 }; w.say('lobby-in', { person: { ...person, friend: id } }); assert.equal(w.lobby.people.find((p) => p.id === 'p3').friend, id);
  w.say('lobby-in', { person }); assert.equal(w.lobby.people.find((p) => p.id === 'p3').friend, null); w.say('lobby-in', { person: { ...person, id: 'p4', friend: '<b>' } }); assert.equal(w.lobby.people.find((p) => p.id === 'p4').friend, null);
});
