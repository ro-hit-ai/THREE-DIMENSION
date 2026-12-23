// Live rooms (src/rooms/, docs/ROOMS.md): the messages, the timing, and two simulated pages meeting in a room, with a stand-in room server
// (the same rules as backend/app/rooms.py, which has its own tests over real sockets) and a stand-in WebRTC that links the two pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_ALPHABET, PART, checkEvent, createAssembler, decodeFrame, encodeFrame, normalizeCode, photoParts, roomServerUrl, showCode, validCode, cleanMirror } from '../src/rooms/protocol.js';
import { createClockSync, createEventQueue, createFrameBuffer, inboundAudio, lagFromStats, levelToMouth, playoutDelay, rmsOf } from '../src/rooms/timeline.js';
import { tapAvatar } from '../src/rooms/tap.js';
import { createMeet } from '../src/rooms/meet.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

// ---------- messages ----------

test('room codes: typed in any case with spaces or dashes, never with look-alike characters', () => {
  assert.equal(normalizeCode(' k7p-2qx '), 'K7P2QX');
  assert.ok(validCode('K7P2QX'));
  assert.ok(!validCode('K7P2Q0') && !validCode('K7P2QI') && !validCode('K7P2'));
  assert.ok(!/[ILO01]/.test(CODE_ALPHABET));
  assert.equal(showCode('K7P2QX'), 'K7P 2QX');
});

test('room server addresses: own app, an address with or without port, a full address; nothing else', () => {
  const loc = { protocol: 'http:', host: 'localhost:5173' };
  assert.equal(roomServerUrl('', loc), 'ws://localhost:5173/rooms');
  assert.equal(roomServerUrl('', { protocol: 'https:', host: 'x.test' }), 'wss://x.test/rooms');
  assert.equal(roomServerUrl('192.168.1.20', loc), 'ws://192.168.1.20:8001/rooms');
  assert.equal(roomServerUrl('192.168.1.20:9000', loc), 'ws://192.168.1.20:9000/rooms');
  assert.equal(roomServerUrl('ws://box.local:8001/rooms', loc), 'ws://box.local:8001/rooms');
  assert.equal(roomServerUrl('ws://u:p@box.local', loc), null);
  assert.equal(roomServerUrl('http://box.local', loc), null);
  assert.equal(roomServerUrl('::::', loc), null);
});

test('frames round trip, and anything odd in a frame is clamped', () => {
  const f = decodeFrame(encodeFrame({ t: 12.3456, open: 0.61234, widthFactor: 1.1, shape: 2, exact: true, speaking: true, lipDelay: 0.05 }));
  assert.deepEqual(f, { t: 12.346, open: 0.612, widthFactor: 1.1, shape: 2, exact: true, speaking: true, lipDelay: 0.05, mirror: null });
  const odd = decodeFrame({ k: 'f', t: 1, m: [9, -3, 99, 'x'], s: 'yes', d: 7 });
  assert.deepEqual(odd, { t: 1, open: 1, widthFactor: 0.5, shape: 3, exact: false, speaking: false, lipDelay: 0.5, mirror: null });
  assert.equal(decodeFrame({ k: 'f', t: NaN, m: [] }), null);
  assert.equal(decodeFrame({ k: 'e' }), null);
});

test("mirror mode's state passes as plain numbers only", () => {
  const m = cleanMirror({ strength: 2, head: { yaw: 0.3, pitch: 'x', roll: 9 }, gaze: [0.1, -5], open: 0.4, face: { eyeBlinkLeft: 0.9, 'bad key!': 1, jawOpen: 7 }, extra: { a: 1 } });
  assert.deepEqual(m, { strength: 1, head: { yaw: 0.3, pitch: 0, roll: 1.5 }, gaze: [0.1, -1], open: 0.4, face: { eyeBlinkLeft: 0.9, jawOpen: 1 } });
});

test('events from the other page are checked: unknown kinds, bad names and long texts', () => {
  assert.deepEqual(checkEvent({ k: 'e', type: 'gesture', t: 2, name: 'wave' }), { type: 'gesture', t: 2, name: 'wave', strength: 1, quiet: false });
  assert.equal(checkEvent({ k: 'e', type: 'gesture', name: 'Wave()' }), null);
  assert.equal(checkEvent({ k: 'e', type: 'gesture', name: '__proto__x'.repeat(5) }), null);
  assert.equal(checkEvent({ k: 'e', type: 'eval', code: '1' }), null);
  assert.equal(checkEvent({ k: 'e', type: 'chat', text: '   ' }), null);
  assert.equal(checkEvent({ k: 'e', type: 'chat', text: 'x'.repeat(900) }).text.length, 500);
  assert.equal(checkEvent({ k: 'e', type: 'speech', text: 'hi', gender: 'robot' }).gender, 'male');
  assert.deepEqual(checkEvent({ k: 'e', type: 'mood', name: null }), { type: 'mood', t: null, name: null, gesture: true });
  assert.equal(checkEvent({ k: 'e', type: 'profile', profile: { kind: 'dragon' } }), null);
  const p = checkEvent({ k: 'e', type: 'profile', profile: { kind: 'female', spec: [1], photo: { id: '../x', options: {} } } });
  assert.deepEqual(p.profile, { kind: 'female', spec: {}, look: {}, hair: null, photo: null });
  assert.equal(checkEvent({ k: 'e', type: 'photo-part', id: 'a', i: 0, n: 1, data: '<script>' }), null);
});

test('a photo is cut into parts and put back together in any order', () => {
  const b64 = 'QUJD'.repeat(Math.ceil((2.5 * PART) / 4));
  const parts = photoParts('tex-1', b64);
  assert.equal(parts.length, 3);
  for (const p of parts) assert.ok(checkEvent(p), 'every part passes the checks');
  const a = createAssembler();
  assert.equal(a.push(parts[2]), null);
  assert.equal(a.push(parts[0]), null);
  assert.equal(a.push(parts[0]), null); // twice: counted once
  assert.equal(a.push(parts[1]), b64);
});

// ---------- timing ----------

test('clock sync: the quickest arrival stands for their clock', () => {
  const c = createClockSync();
  assert.equal(c.offset, null);
  c.observe(10, 105.08); c.observe(10.05, 105.1); c.observe(10.1, 105.2);
  close(c.offset, 95.05);
});

test('frame buffer: eased between frames, held briefly, then the mouth shuts', () => {
  const b = createFrameBuffer({ gap: 0.5 });
  b.push({ t: 1, open: 0, widthFactor: 1, shape: 0, speaking: true });
  b.push({ t: 1.05, open: 0.8, widthFactor: 1.2, shape: 1, speaking: true });
  b.push({ t: 1.04, open: 0.3, widthFactor: 1, shape: 0, speaking: true }); // late: dropped
  assert.equal(b.sample(0.9), null);
  close(b.sample(1.025).open, 0.4);
  close(b.sample(1.025).widthFactor, 1.1);
  assert.equal(b.sample(1.2).open, 0.8);
  const shut = b.sample(1.7);
  assert.equal(shut.open, 0); assert.equal(shut.speaking, false);
});

test('events wait for their time and come in order', () => {
  const q = createEventQueue();
  q.push({ t: 3, name: 'b' }); q.push({ t: 1, name: 'a' });
  assert.deepEqual(q.due(0.5), []);
  assert.deepEqual(q.due(3).map((e) => e.name), ['a', 'b']);
});

test("voice delay from WebRTC's numbers, and how late the moves are played", () => {
  assert.equal(lagFromStats(null, null), null);
  close(lagFromStats(null, { jitterBufferDelay: 9600, jitterBufferEmittedCount: 96000 }, 0.02), 0.12);
  close(lagFromStats({ jitterBufferDelay: 9600, jitterBufferEmittedCount: 96000 }, { jitterBufferDelay: 9600 + 4800 * 0.2, jitterBufferEmittedCount: 96000 + 4800 }, 0), 0.2);
  close(lagFromStats(null, { jitterBufferDelay: 99999, jitterBufferEmittedCount: 1 }), 0.6); // never more than MAX_LAG
  const report = new Map([['a', { type: 'outbound-rtp', kind: 'audio' }], ['b', { type: 'inbound-rtp', kind: 'audio', jitterBufferDelay: 1 }]]);
  assert.equal(inboundAudio(report).jitterBufferDelay, 1);
  close(playoutDelay(0.15, 0.05), 0.1); // their lips were already 50 ms behind the sound they sent
  close(playoutDelay(null), 0.1);
  close(playoutDelay(0.01, 0.2), 0.04);
});

test('microphone loudness to mouth: shut in room noise, open when speaking, eased', () => {
  assert.equal(levelToMouth(0.001, 0, 1), 0); // -60 dB
  let m = 0;
  for (let i = 0; i < 30; i++) m = levelToMouth(0.2, m, 1 / 60);
  assert.ok(m > 0.95, `open ${m}`);
  const after = levelToMouth(0, m, 1 / 60);
  assert.ok(after < m && after > 0.5, 'closes a little slower than it opens');
  close(rmsOf(new Float32Array([0.5, -0.5, 0.5, -0.5])), 0.5);
});

// ---------- listening in on our avatar ----------

function fakeAvatar(extra = {}) {
  const calls = [];
  const a = {
    calls, kind: 'male',
    play(name, opts = {}) { calls.push(['play', name, opts]); return Promise.resolve(); },
    setMouth(m) { calls.push(['mouth', m]); },
    setSpeaking(on) { calls.push(['speaking', on]); },
    update() {},
    ...extra,
  };
  return a;
}

test('tap: calls still reach the avatar, are reported, and untap puts things back', () => {
  const a = fakeAvatar({ setMood(n) { this.calls.push(['mood', n]); } });
  const ownPlay = a.play, seen = [];
  const t = tapAvatar(a, (kind, d) => seen.push([kind, d]));
  a.play('wave'); a.setMouth({ open: 0.5, widthFactor: 1.1 }); a.setSpeaking(true); a.setMood('happy');
  assert.deepEqual(a.calls.map((c) => c[0]), ['play', 'mouth', 'speaking', 'mood']);
  assert.deepEqual(seen, [['gesture', { name: 'wave', strength: 1, quiet: false }], ['mood', { name: 'happy', gesture: true }]]);
  assert.equal(t.state.mouth.open, 0.5); assert.equal(t.state.speaking, true);
  assert.equal(a.setMirror, undefined, 'no mirror mode on this avatar: nothing added');
  t.untap();
  assert.equal(a.play, ownPlay);
});

// ---------- two simulated pages ----------

/** The room server's rules (backend/app/rooms.py Hub), in memory, behind stand-in WebSockets. */
function fakeServer() {
  const rooms = new Map(), where = new Map(), socks = new Map();
  let n = 0, codeN = 0;
  const deliver = (id, msg) => { const s = socks.get(id); if (s) setImmediate(() => s.onmessage?.({ data: JSON.stringify(msg) })); };
  const leave = (id) => {
    const code = where.get(id); if (!code) return;
    where.delete(id);
    const m = rooms.get(code).filter((x) => x !== id);
    if (m.length) rooms.set(code, m); else rooms.delete(code);
    for (const p of m) deliver(p, { type: 'peer-left', id });
  };
  function handle(id, msg) {
    if (msg.type === 'create') { leave(id); const code = ['K7P2QX', 'ABCDEF', 'GHJKMN'][codeN++]; rooms.set(code, [id]); where.set(id, code); deliver(id, { type: 'joined', room: code, you: id, peers: [] }); }
    else if (msg.type === 'join') {
      const code = normalizeCode(msg.room), m = rooms.get(code);
      if (!m) return deliver(id, { type: 'error', code: 'no_room', message: 'no room' });
      if (m.length >= 2) return deliver(id, { type: 'error', code: 'room_full', message: 'full' });
      leave(id); const peers = [...m]; m.push(id); where.set(id, code);
      deliver(id, { type: 'joined', room: code, you: id, peers }); for (const p of peers) deliver(p, { type: 'peer-joined', id });
    } else if (msg.type === 'leave') { leave(id); deliver(id, { type: 'left' }); }
    else if (msg.type === 'relay') { const code = where.get(id); for (const p of rooms.get(code) ?? []) if (p !== id) deliver(p, { type: 'relay', from: id, data: msg.data }); }
    else if (msg.type === 'ping') deliver(id, { type: 'pong' });
  }
  class WS {
    constructor(url) { this.url = url; this.id = `p${++n}`; this.readyState = 0; socks.set(this.id, this); setImmediate(() => { this.readyState = 1; this.onopen?.(); }); }
    send(text) { relayed.count++; handle(this.id, JSON.parse(text)); }
    close() { this.readyState = 3; leave(this.id); socks.delete(this.id); setImmediate(() => this.onclose?.()); }
  }
  const relayed = { count: 0 };
  return { WS, relayed, rooms };
}

/** Stand-in WebRTC: two of these find each other through the offer and answer (the offer carries the offerer's id), then their channels carry messages. */
function fakeRtc() {
  const all = new Map();
  let n = 0;
  class Channel {
    constructor(label, pc) { this.label = label; this.pc = pc; this.readyState = 'connecting'; this.bufferedAmount = 0; this.sent = 0; }
    send(text) { if (this.readyState !== 'open') throw new Error('not open'); this.sent++; const other = this.partner; setImmediate(() => other.onmessage?.({ data: text })); }
    close() { if (this.readyState === 'closed') return; this.readyState = 'closed'; this.onclose?.(); this.partner?.close(); }
  }
  class PC {
    constructor(cfg) { this.cfg = cfg; this.id = `rtc${++n}`; all.set(this.id, this); this.channels = []; this.transceivers = []; this.remoteDescription = null; this.connectionState = 'new'; }
    createDataChannel(label) { const c = new Channel(label, this); this.channels.push(c); return c; }
    addTransceiver(kind) { const t = { kind, direction: 'sendrecv', sender: { track: null, replaceTrack: async (tr) => { t.sender.track = tr; } }, receiver: { track: { kind } } }; this.transceivers.push(t); return t; }
    getTransceivers() { return this.transceivers; }
    async createOffer() { return { type: 'offer', sdp: `fake ${this.id}` }; }
    async createAnswer() { return { type: 'answer', sdp: `fake ${this.id}` }; }
    async setLocalDescription(d) { this.localDescription = d; setImmediate(() => this.onicecandidate?.({ candidate: { candidate: `host ${this.id}` } })); }
    async setRemoteDescription(d) {
      this.remoteDescription = d;
      this.partner = all.get(d.sdp.split(' ')[1]);
      if (d.type === 'offer') this.addTransceiver('audio').direction = 'recvonly';
      if (d.type === 'answer') this.connect();
    }
    async addIceCandidate(c) { (this.candidates ??= []).push(c); }
    connect() { // both sides have both descriptions: the offerer's channels open, the answerer gets them
      const other = this.partner;
      for (const c of this.channels) {
        const twin = new Channel(c.label, other); c.partner = twin; twin.partner = c;
        setImmediate(() => { other.ondatachannel?.({ channel: twin }); c.readyState = twin.readyState = 'open'; c.onopen?.(); twin.onopen?.(); });
      }
      const stream = { id: 'remote-audio' };
      setImmediate(() => { this.ontrack?.({ streams: [{ id: `from ${other.id}` }], track: { kind: 'audio' } }); other.ontrack?.({ streams: [stream], track: { kind: 'audio' } }); });
      this.connectionState = other.connectionState = 'connected';
    }
    async getStats() { return new Map([['in', { type: 'inbound-rtp', kind: 'audio', jitterBufferDelay: 0.08 * 48000, jitterBufferEmittedCount: 48000 }]]); }
    close() { this.connectionState = 'closed'; for (const c of this.channels) c.close(); }
  }
  return { PC, all };
}

function page({ server, rtc, clock, look = { kind: 'male' }, share = false, photo = null, avatar = fakeAvatar(), noRtc = false }) {
  const RTC = noRtc ? null : rtc?.PC;
  const shown = [], speaks = [], remoteAvatar = fakeAvatar({ setMood(n, o) { this.calls.push(['mood', n, o]); }, setMirror(m) { this.calls.push(['mirror', m]); } });
  let photoAsked = 0;
  const remote = {
    avatar: null, hidden: 0, updates: 0,
    async show(p, ph) { shown.push({ profile: p, photo: ph }); remote.avatar = remoteAvatar; },
    hide() { remote.avatar = null; remote.hidden++; },
    update() { remote.updates++; },
  };
  const voice = {
    track: null, onTrack: null, remoteStreams: [], mic: null,
    current() { return voice.track; }, setOnTrack(fn) { voice.onTrack = fn; }, lipDelay: () => 0.02, outputDelay: () => 0.02,
    micMouth() { return voice.mic; }, playRemote(s) { voice.remoteStreams.push(s); },
    speak(text, gender) { speaks.push({ text, gender }); let n = 0; return { tick: () => (n++ < 3 ? { open: 0.5, widthFactor: 1, shape: 1, active: true } : null), stop() {} }; },
  };
  const views = [];
  const meet = createMeet({
    url: 'ws://test/rooms', getAvatar: () => avatar, describe: () => ({ ...look, spec: { skin_tone: '#aa8866' }, look: {}, hair: null, photo: photo && { id: 'tex-1', options: { landmarks: { nose: [1, 2] } } } }),
    photoData: async () => { photoAsked++; return photo; }, sharePhoto: () => share, remote, voice, onChange: (v) => views.push(v),
    now: () => clock.t, WebSocketImpl: server.WS, RTCPeerConnectionImpl: RTC,
  });
  return { meet, avatar, remote, remoteAvatar, shown, speaks, voice, views, get photoAsked() { return photoAsked; } };
}

/** Moves both pages' time on, frame by frame. */
async function run(pages, clock, seconds, dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) {
    clock.t += dt;
    for (const p of pages) p.meet.tick(dt);
    await flush(2);
  }
}

async function meetUp(opts = {}) {
  const server = fakeServer(), rtc = fakeRtc(), clock = { t: 100 };
  const a = page({ server, rtc, clock, ...opts.a }), b = page({ server, rtc, clock, ...opts.b });
  a.meet.create(); await flush();
  const code = a.meet.view.room;
  b.meet.join(code.toLowerCase()); await flush(12);
  return { server, rtc, clock, a, b, code };
}

test('two pages meet in a room and connect directly', async () => {
  const { a, b, code, clock } = await meetUp();
  assert.equal(code, 'K7P2QX');
  assert.equal(b.meet.view.room, 'K7P2QX');
  assert.equal(a.meet.view.link, 'direct');
  assert.equal(b.meet.view.link, 'direct');
  await run([a, b], clock, 1.2);
  assert.equal(a.shown.at(-1).profile.kind, 'male');
  assert.equal(b.shown.at(-1).profile.kind, 'male');
  assert.equal(b.voice.remoteStreams.at(-1).id, 'remote-audio', "the other's voice is played");
  a.meet.close(); b.meet.close();
});

test("their gesture, mouth and talking play on our copy of their avatar, as late as their voice", async () => {
  const { a, b, clock } = await meetUp();
  await run([a, b], clock, 1.2);
  a.avatar.play('wave');
  a.avatar.setMouth({ open: 0.7, widthFactor: 1.2, shape: 1, exact: true });
  a.avatar.setSpeaking(true);
  const at = clock.t;
  await run([a, b], clock, 0.05);
  assert.ok(!b.remoteAvatar.calls.some((c) => c[0] === 'play' && c[1] === 'wave'), 'not yet: held back for the voice');
  await run([a, b], clock, 0.6);
  const play = b.remoteAvatar.calls.find((c) => c[0] === 'play' && c[1] === 'wave');
  assert.ok(play, 'the wave arrived');
  const mouths = b.remoteAvatar.calls.filter((c) => c[0] === 'mouth').map((c) => c[1].open);
  assert.ok(Math.max(...mouths) > 0.69, `mouth followed: ${Math.max(...mouths)}`);
  assert.ok(b.remoteAvatar.calls.some((c) => c[0] === 'speaking' && c[1] === true));
  assert.ok(b.meet.lag > 0.09 && b.meet.lag < 0.11, `voice buffer read from the stats: ${b.meet.lag}`);
  assert.ok(clock.t - at > 0.06);
  a.meet.close(); b.meet.close();
});

test('the photo face goes only when allowed, in parts, and comes out whole', async () => {
  const photo = 'QUJD'.repeat(9000); // 36000 characters: 3 parts
  const { a, b, clock } = await meetUp({ a: { look: { kind: 'female' }, share: true, photo } });
  await run([a, b], clock, 1.5);
  const last = b.shown.at(-1);
  assert.equal(last.profile.kind, 'female');
  assert.equal(last.profile.photo.id, 'tex-1');
  assert.deepEqual(last.profile.photo.options, { landmarks: { nose: [1, 2] } });
  assert.equal(last.photo, photo);
  assert.equal(a.photoAsked, 1, 'sent once, not every second');
  a.meet.close(); b.meet.close();

  const off = await meetUp({ a: { share: false, photo } });
  await run([off.a, off.b], off.clock, 1.5);
  assert.equal(off.b.shown.at(-1).profile.photo, null);
  assert.equal(off.a.photoAsked, 0, 'not even read');
  off.a.meet.close(); off.b.meet.close();
});

test('chat both ways, and moods and mirror mode when the avatar has them', async () => {
  const mirrorOf = (avatar) => avatar;
  const mood = fakeAvatar({ setMood(n) { this.calls.push(['mood', n]); }, setMirror(m) { this.calls.push(['mirror', m]); } });
  const { a, b, clock } = await meetUp({ a: { avatar: mirrorOf(mood) } });
  await run([a, b], clock, 1.2);
  a.meet.chat('hi there'); b.meet.chat('hello!');
  a.avatar.setMood('happy');
  a.avatar.setMirror({ strength: 1, head: { yaw: 0.3, pitch: 0, roll: 0 }, face: { eyeBlinkLeft: 1 } });
  await run([a, b], clock, 0.6);
  const said = (p) => p.meet.view.log.filter((l) => l.who !== 'note').map((l) => `${l.who}: ${l.text}`).sort();
  assert.deepEqual(said(b), ['me: hello!', 'them: hi there']);
  assert.deepEqual(said(a), ['me: hi there', 'them: hello!']);
  assert.ok(b.remoteAvatar.calls.some((c) => c[0] === 'mood' && c[1] === 'happy'));
  const mirror = b.remoteAvatar.calls.filter((c) => c[0] === 'mirror').at(-1)[1];
  assert.equal(mirror.head.yaw, 0.3);
  a.avatar.setMirror(null);
  await run([a, b], clock, 0.8);
  assert.equal(b.remoteAvatar.calls.filter((c) => c[0] === 'mirror').at(-1)[1], null, 'mirror mode off again on their side too');
  a.meet.close(); b.meet.close();
});

test('without a direct connection: moves and chat go through the room server, and their speech is said here', async () => {
  const { a, b, clock, server } = await meetUp({ a: { noRtc: true }, b: { noRtc: true } });
  assert.equal(a.meet.view.link, 'relay');
  await run([a, b], clock, 1.2);
  assert.equal(b.shown.at(-1).profile.kind, 'male');
  const before = server.relayed.count;
  a.avatar.play('nod');
  a.meet.spoke('Hello over there', 'female');
  a.meet.chat('can you see me?');
  await run([a, b], clock, 0.5);
  assert.ok(b.remoteAvatar.calls.some((c) => c[0] === 'play' && c[1] === 'nod'));
  assert.deepEqual(b.speaks, [{ text: 'Hello over there', gender: 'female' }], 'said with our own voices');
  assert.ok(b.remoteAvatar.calls.some((c) => c[0] === 'mouth' && c[1].open === 0.5), 'with our lip sync');
  assert.equal(b.meet.view.log.at(-1).text, 'can you see me?');
  const perSecond = (server.relayed.count - before) / 0.5;
  assert.ok(perSecond < 30, `the room server is not flooded: ${perSecond} messages a second`);
  a.meet.close(); b.meet.close();
});

test('with the direct line, their speech comes as sound, not said again here', async () => {
  const { a, b, clock } = await meetUp();
  await run([a, b], clock, 1.2);
  a.meet.spoke('Hello', 'male');
  await run([a, b], clock, 0.3);
  assert.deepEqual(b.speaks, []);
  assert.equal(b.meet.view.log.at(-1).who, 'them-said', 'the words still show');
  a.meet.close(); b.meet.close();
});

test('our own voice goes out on the line the moment there is one', async () => {
  const { a, b, clock, rtc } = await meetUp();
  await run([a, b], clock, 0.2);
  const track = { kind: 'audio', id: 'speech' };
  a.voice.track = track; a.voice.onTrack(track);
  await flush();
  const offerer = [...rtc.all.values()].find((pc) => pc.localDescription?.type === 'offer');
  assert.equal(offerer.transceivers[0].sender.track, track);
  a.meet.close(); b.meet.close();
});

test('the other person leaving takes their avatar off; a third person cannot join', async () => {
  const { a, b, clock, server, rtc, code } = await meetUp();
  await run([a, b], clock, 1.2);
  const c = page({ server, rtc, clock });
  c.meet.join(code); await flush(8);
  assert.match(c.meet.view.error, /full/);
  b.meet.close(); await flush(8);
  assert.equal(a.meet.view.peer, null);
  assert.equal(a.remote.hidden, 1);
  assert.equal(a.meet.view.room, code, 'the room stays open');
  c.meet.join(code); await flush(12);
  assert.equal(a.meet.view.link, 'direct', 'someone new can come in');
  a.meet.close(); c.meet.close();
});

test("talking into the microphone moves our own avatar's lips (unless the Speak button speaks)", async () => {
  const server = fakeServer(), clock = { t: 0 };
  const p = page({ server, clock });
  p.voice.mic = 0.6;
  p.meet.tick(1 / 60);
  assert.deepEqual(p.avatar.calls.slice(-2), [['mouth', { open: 0.6 }], ['speaking', true]]);
  p.meet.close();
});
