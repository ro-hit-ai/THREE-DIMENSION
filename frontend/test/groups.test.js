// Group hangouts of the avatar world: what the page keeps of the list, the ticket, and who stands on the stage. The rules themselves: backend/tests/test_groups.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUP_PLACES, createLobby } from '../src/world/lobby.js';
import { createSignal } from '../src/rooms/signal.js';
import { createMeet } from '../src/rooms/meet.js';
import { pickFront } from '../src/rooms/group.js';

const store = (o = {}) => ({ getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = String(v); } });
function square() {
  const sent = [], went = []; let on, closed = 0;
  const lobby = createLobby({ storage: store(), random: () => '0123456789abcdef-key', describe: () => ({ name: 'Asha', avatar: {} }), onGroup: (g) => went.push(g), connect(o) { on = o; return { open: false, send: (m) => sent.push(m), close() { closed++; } }; } });
  const say = (type, more = {}) => on.message({ type, ...more });
  lobby.enter(); on.state('open'); say('lobby', { you: { id: 'p1', x: 0, z: 5, yaw: 0 }, people: [] });
  return { lobby, sent, went, say, get closed() { return closed; } };
}

test('the list on the square: only what is right in it, with names made plain', () => {
  const w = square(), good = { room: 'AAAAAA', label: 'Music', place: 'beach', size: 5, names: ['Ra\u202evi', ''] };
  w.say('lobby-groups', { groups: [good, null, { ...good, place: 'moon' }, { ...good, names: 'x' }, { ...good, room: 5 }] });
  assert.deepEqual(w.lobby.state.groups, [{ room: 'AAAAAA', label: 'Music', place: 'beach', size: 5, names: ['Ravi', 'Guest'] }]);
  w.say('lobby-groups', { groups: 'x' }); assert.deepEqual(w.lobby.state.groups, []);
});

test('starting, joining, a no with its reason, and going', () => {
  const w = square();
  w.lobby.startGroup('music', 'beach', 5); assert.deepEqual(w.sent.at(-1), { type: 'lobby-start', interest: 'music', place: 'beach', size: 5 });
  w.lobby.joinGroup('AAAAAA'); assert.deepEqual(w.sent.at(-1), { type: 'lobby-join', room: 'AAAAAA' });
  w.say('lobby-refused', { message: 'That hangout is full.' }); assert.equal(w.lobby.state.refused, 'That hangout is full.');
  w.say('lobby-group', { room: 'AAAAAA', place: 'beach', label: 'Music' }); assert.equal(w.went.length, 0, 'no ticket');
  w.say('lobby-group', { room: 'AAAAAA', ticket: 't1', place: 'beach', label: 'Music' });
  assert.deepEqual(w.went, [{ started: false, room: 'AAAAAA', ticket: 't1', place: 'beach', label: 'Music' }]); assert.equal(w.lobby.state.on, false); assert.equal(w.closed, 1);
});

test('its places have a name and a sign', () => { for (const [sign, name] of Object.values(GROUP_PLACES)) assert.ok(sign && name.startsWith('the ')); });

function line() {
  const socks = [], sent = [];
  class WS { constructor() { this.readyState = 0; socks.push(this); } send(t) { sent.push(JSON.parse(t)); } close() { this.readyState = 3; this.onclose?.(); } open() { this.readyState = 1; this.onopen(); } say(m) { this.onmessage({ data: JSON.stringify(m) }); } }
  return { WS, socks, sent };
}
test('the ticket is shown again after a dropped connection, and never for another room', () => {
  const l = line(), s = createSignal('ws://x', { message() {} }, { WebSocketImpl: l.WS, setTimer: (f) => { l.retry = f; } });
  l.socks[0].open(); s.join('AAAAAA', 't1'); assert.deepEqual(l.sent.at(-1), { type: 'join', room: 'AAAAAA', ticket: 't1' });
  l.socks[0].say({ type: 'joined', room: 'AAAAAA' }); l.socks[0].close(); l.retry(); l.socks[1].open();
  assert.deepEqual(l.sent.at(-1), { type: 'join', room: 'AAAAAA', ticket: 't1' });
  s.join('BBBBBB'); assert.deepEqual(l.sent.at(-1), { type: 'join', room: 'BBBBBB' }); s.close();
});

function inGroup() {
  const l = line(), told = [], silent = [], dates = [];
  const remote = { avatars: new Map(), show: async () => {}, hide() {}, hideAll() {}, avatarOf: () => null, update() {} };
  const voice = { current: () => null, setOnTrack() {}, lipDelay: () => 0, outputDelay: () => 0, micMouth: () => null, playRemote() {}, setSilent(ids) { silent.push(ids); }, speak: () => ({ tick: () => null, stop() {} }) };
  const meet = createMeet({ url: 'ws://x', getAvatar: () => null, describe: () => null, remote, voice, now: () => 1, WebSocketImpl: l.WS, RTCPeerConnectionImpl: null, onGroup: (...a) => told.push(a), onDate: (...a) => dates.push(a) });
  meet.join('AAAAAA', 't1'); l.socks[0].open(); const say = l.socks[0].say.bind(l.socks[0]);
  const group = (more = {}) => say({ type: 'group', label: 'Music', place: 'beach', size: 5, host: 'p1', names: { p1: 'Asha', p2: 'Ravi', p3: 'Meera' }, muted: [], ...more });
  group(); say({ type: 'joined', room: 'AAAAAA', you: 'p3', peers: ['p1', 'p2'] });
  const from = (id, e) => say({ type: 'relay', from: id, data: { k: 'e', t: 1, ...e } });
  return { meet, say, group, from, told, silent, dates, sent: l.sent, words: () => meet.view.log.filter((x) => x.who.startsWith('them')).map((x) => `${x.name}: ${x.text}`) };
}
test('in a group people are called what the server calls them, whatever their page says', () => {
  const g = inGroup();
  g.from('p2', { type: 'profile', profile: { kind: 'male', name: 'Asha', spec: {}, look: {}, hair: null, photo: null } });
  assert.deepEqual(g.meet.view.peers.map((p) => p.label), ['Asha', 'Ravi']); g.meet.close();
});
test('someone muted is not read and not heard, by the one who runs it or by us', () => {
  const g = inGroup();
  g.from('p2', { type: 'chat', text: 'one' }); g.group({ muted: ['p2'] }); assert.deepEqual(g.silent.at(-1), ['p2']);
  g.from('p2', { type: 'chat', text: 'two' }); g.from('p2', { type: 'speech', text: 'two', gender: 'male' }); g.from('p2', { type: 'date', data: { together: { sticker: '😂' } } });
  g.group(); g.meet.hush('p1', true); assert.deepEqual(g.silent.at(-1), ['p1']);
  g.from('p1', { type: 'chat', text: 'three' }); g.meet.hush('p1', false); g.from('p1', { type: 'chat', text: 'four' });
  assert.deepEqual(g.words(), ['Ravi: one', 'Asha: four']); assert.equal(g.dates.length, 0); g.meet.close();
});
test('put out of a group: the room is left, and the page is told why', () => {
  const g = inGroup();
  g.meet.group('remove', { id: 'p2' }); assert.deepEqual(g.sent.at(-1), { type: 'group-remove', id: 'p2' });
  g.say({ type: 'group-out', why: 'removed' });
  assert.equal(g.meet.view.room, null); assert.equal(g.meet.view.group, null); assert.equal(g.told[0][1].why, 'removed'); g.meet.close();
});

test('of many, a few stand on the stage, and whoever talks comes up for the one quiet longest', () => {
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5'], spoke = new Map([['p1', 3], ['p2', 1], ['p3', 2]]);
  assert.deepEqual(pickFront(ids, [], { most: 5 }), ids);
  const up = pickFront(ids, [], { most: 3 }); assert.deepEqual(up, ['p1', 'p2', 'p3']);
  const next = pickFront(ids, up, { most: 3, speaker: 'p5', spoke }); assert.deepEqual(next, ['p1', 'p3', 'p5']);
  assert.deepEqual(pickFront(ids, next, { most: 3, speaker: 'me', spoke }), next, 'nobody moves while someone already there, or we, talk');
  assert.deepEqual(pickFront(['p1', 'p2', 'p4', 'p5'], next, { most: 3, spoke }), ['p1', 'p2', 'p5'], 'a free place is filled');
});
