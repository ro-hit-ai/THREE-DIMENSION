// Live rooms (src/rooms/, docs/ROOMS.md): the messages, the timing, where a group stands and who it looks at, and simulated pages meeting in
// a room (two, and groups of up to six), with a stand-in room server (the same rules as backend/app/rooms.py, which has its own tests over
// real sockets) and a stand-in WebRTC that links the pages, each to each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_ALPHABET, PART, checkEvent, createAssembler, decodeFrame, encodeFrame, normalizeCode, photoParts, roomServerUrl, showCode, validCode, cleanMirror } from '../src/rooms/protocol.js';
import { createClockSync, createEventQueue, createFrameBuffer, createMicListener, inboundAudio, lagFromStats, levelToMouth, playoutDelay, rmsOf } from '../src/rooms/timeline.js';
import { createNear } from '../src/rooms/near.js';
import { createRoomVoice } from '../src/rooms/voice.js';
import { tapAvatar } from '../src/rooms/tap.js';
import { ME, createMeet } from '../src/rooms/meet.js';
import { PAIR, byArrival, cleanName, createFocus, frameFor, labelFor, looksFor, panFor, placeAll } from '../src/rooms/group.js';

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
  assert.deepEqual(checkEvent({ k: 'e', type: 'feel', t: 1, name: 'glad', seconds: 900 }), { type: 'feel', t: 1, name: 'glad', seconds: 10 });
  assert.equal(checkEvent({ k: 'e', type: 'feel', name: 'a b' }), null);
  assert.equal(checkEvent({ k: 'e', type: 'profile', profile: { kind: 'dragon' } }), null);
  const p = checkEvent({ k: 'e', type: 'profile', profile: { kind: 'female', spec: [1], photo: { id: '../x', options: {} } } });
  assert.deepEqual(p.profile, { kind: 'female', name: '', spec: {}, look: {}, hair: null, photo: null, pet: null });
  assert.equal(checkEvent({ k: 'e', type: 'profile', profile: { kind: 'male', name: '  Ana\u202e\n  María   de la Luz Fernández ' } }).profile.name, 'Ana María de la Luz Fern', 'one plain line, 24 characters at most');
  assert.equal(checkEvent({ k: 'e', type: 'photo-part', id: 'a', i: 0, n: 1, data: '<script>' }), null);
});

test('the face of one sentence (glad, sorry) is passed on too, and an avatar without it is left alone', () => {
  const felt = [], seen = [], a = { play: () => Promise.resolve(), feel: (...x) => felt.push(x) }, own = a.feel;
  const t = tapAvatar(a, (kind, d) => seen.push([kind, d]));
  a.feel('glad', 1.5); a.feel(null);
  assert.deepEqual(felt, [['glad', 1.5], [null, 2]]);
  assert.deepEqual(seen, [['feel', { name: 'glad', seconds: 1.5 }], ['feel', { name: null, seconds: 2 }]]);
  t.untap(); assert.equal(a.feel, own);
  const plain = { play: () => Promise.resolve() };
  tapAvatar(plain, () => {}); assert.equal(plain.feel, undefined);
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

/** Feeds levels (dB, seconds) to a listener at 60 frames a second; returns what it said, frame by frame. */
function listen(l, parts, others = 0) {
  const out = [];
  for (const [db, seconds] of parts) for (let i = 0; i < Math.round(seconds * 60); i++) out.push(l.update(10 ** ((db + (i % 3) - 1) / 20), 1 / 60, others));
  return out;
}
const starts = (said) => said.filter((s, i) => s.talking && !said[i - 1]?.talking).length;

test('microphone: room noise, even loud, does not move the lips once it is known; speech over it does', () => {
  const l = createMicListener();
  listen(l, [[-42, 6]]); // a fan, or a sensitive microphone: over the old fixed level of -50 dB
  const noise = listen(l, [[-42, 3]]);
  assert.ok(noise.every((s) => s.open === 0 && !s.talking));
  const hi = listen(l, [[-22, 0.3], [-42, 1]]);
  assert.ok(Math.max(...hi.map((s) => s.open)) > 0.5);
  assert.equal(starts(hi), 1);
  assert.ok(!hi.at(-1).talking && hi.at(-1).open === 0);
});

test('microphone: the complete silence it starts with, or a dropped moment, is not taken for a quiet room', () => {
  // as Chrome gave it: silence first, then steady noise at -41 dB, one "hi", and dropped moments
  const l = createMicListener(), silence = [-Infinity, 0.3];
  const said = listen(l, [silence, [-41, 5], silence, [-41, 2], [-16, 0.4], [-41, 2], [-50, 0.05], [-41, 3]]);
  assert.equal(starts(said), 1, 'only the hi');
  const slow = createMicListener(); let n = 0, was = false; // the same at 13 frames a second, as on a busy laptop
  for (let i = 0; i < 130; i++) { const s = slow.update(i === 0 ? 0 : 10 ** ((i > 80 && i < 86 ? -16 : -41) / 20), 1 / 13); if (s.talking && !was) n++; was = s.talking; }
  assert.equal(n, 1);
});

test('microphone: a simple "hi" is one stretch of talking, right after turning it on too; gaps in a sentence do not flicker', () => {
  assert.equal(starts(listen(createMicListener(), [[-65, 0.2], [-24, 0.12], [-46, 0.08], [-26, 0.15], [-65, 1]])), 1);
  const said = listen(createMicListener(), [[-24, 0.3], [-65, 1]]);
  assert.ok(said[1].talking, 'heard from the first word');
  const l = createMicListener(), words = [];
  for (let i = 0; i < 30; i++) words.push([-25, 0.35], [-62, 0.2]);
  const long = listen(l, words);
  assert.equal(starts(long), 1);
  assert.ok(long.slice(-60).some((s) => s.open > 0.5), 'speech is not taken for noise after 16 seconds of it');
});

test('microphone: what is left of the others from the loudspeakers does not count as talking; talking over them does', () => {
  assert.equal(starts(listen(createMicListener(), [[-65, 0.5], [-38, 1]], 0.1)), 0);
  assert.equal(starts(listen(createMicListener(), [[-65, 0.5], [-38, 1]], 0)), 1);
  assert.equal(starts(listen(createMicListener(), [[-65, 0.5], [-22, 1]], 0.1)), 1);
});

/** Stand-in BroadcastChannel: messages reach every other open one, at once. */
function fakeChannels() {
  const all = new Set();
  return class { constructor() { all.add(this); } postMessage(data) { for (const c of all) if (c !== this) c.onmessage?.({ data }); } close() { all.delete(this); } };
}

test('windows on one computer find each other in the same room only, and one microphone turns the others off', () => {
  const Channel = fakeChannels(), near = [[], [], []], off = [0, 0, 0];
  const [a, b, c] = [0, 1, 2].map((i) => createNear({ near: (ids) => { near[i] = ids; }, micElsewhere: () => { off[i]++; } }, { Channel }));
  a.set('K7P2QX', 'p1'); c.set('ABCDEF', 'p3'); b.set('K7P2QX', 'p2'); b.set('K7P2QX', 'p2');
  assert.deepEqual(near, [['p2'], ['p1'], []]);
  b.micOn();
  assert.deepEqual(off, [1, 0, 0]);
  b.set(null, null);
  assert.deepEqual(near, [[], [], []]);
  b.set('K7P2QX', 'p4'); b.close();
  assert.deepEqual(near[0], []);
  createNear({}, { Channel: null }).set('K7P2QX', 'p1'); // a browser without it: nothing breaks
});

/** Enough of a browser's sound for createRoomVoice. */
function fakeSound(t) {
  const els = [], made = { tracks: [], waiting: [] };
  const node = () => ({ outs: new Set(), connect(x) { this.outs.add(x); }, disconnect() { this.outs.clear(); } });
  const panners = [];
  class AudioContext {
    state = 'running'; destination = {}; currentTime = 0;
    createAnalyser() { return { ...node(), getFloatTimeDomainData(b) { b.fill(0); } }; }
    createMediaStreamSource() { return node(); }
    createStereoPanner() { const p = { ...node(), pan: { value: 0, setTargetAtTime() {} } }; panners.push(p); return p; }
    resume() { return Promise.resolve(); } close() {}
  }
  const track = () => { const k = { readyState: 'live', stop() { this.readyState = 'ended'; } }; made.tracks.push(k); return k; };
  const getUserMedia = () => new Promise((r) => { const k = track(); made.waiting.push(() => r({ getTracks: () => [k], getAudioTracks: () => [k] })); });
  const document = { body: { appendChild() {} }, createElement: () => { const e = { dataset: {}, muted: false, play: () => Promise.resolve(), remove() {} }; els.push(e); return e; } };
  const was = {};
  for (const [k, v] of Object.entries({ AudioContext, document, navigator: { mediaDevices: { getUserMedia } } })) {
    was[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  }
  t.after(() => { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
  return { els, panners, made };
}

test('voices: placed by the panner, plain while the microphone is on, silent from a window on this computer', async (t) => {
  const { els, panners, made } = fakeSound(t), v = createRoomVoice();
  const heardFrom = (i) => (panners[i].outs.size ? 'panner' : els[i].muted ? 'nothing' : 'element');
  v.playRemote('p2', {}); v.playRemote('p3', {});
  assert.deepEqual([heardFrom(0), heardFrom(1)], ['panner', 'panner']);
  const on = v.setMic(true); made.waiting.shift()(); await on;
  assert.deepEqual([heardFrom(0), heardFrom(1)], ['element', 'element']);
  v.setNear(['p2']);
  assert.deepEqual([heardFrom(0), heardFrom(1)], ['nothing', 'element']);
  await v.setMic(false);
  assert.deepEqual([heardFrom(0), heardFrom(1)], ['nothing', 'panner']);
  v.close();
});

test('microphone: pressed twice while the browser asks, or turned off meanwhile: none is left open', async (t) => {
  const { made } = fakeSound(t), v = createRoomVoice();
  const both = [v.setMic(true), v.setMic(true)];
  for (const go of made.waiting.splice(0)) go();
  await Promise.all(both);
  assert.deepEqual(made.tracks.map((k) => k.readyState), ['ended', 'live']);
  await v.setMic(false);
  const late = v.setMic(true); await v.setMic(false); made.waiting.shift()(); await late;
  assert.ok(made.tracks.every((k) => k.readyState === 'ended') && !v.micOn);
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
function fakeServer({ capacity = 6 } = {}) {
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
      if (m.length >= capacity) return deliver(id, { type: 'error', code: 'room_full', message: 'full' });
      leave(id); const peers = [...m]; m.push(id); where.set(id, code);
      deliver(id, { type: 'joined', room: code, you: id, peers }); for (const p of peers) deliver(p, { type: 'peer-joined', id });
    } else if (msg.type === 'leave') { leave(id); deliver(id, { type: 'left' }); }
    else if (msg.type === 'relay') {
      relays.push({ from: id, to: msg.to ?? null, data: msg.data });
      const code = where.get(id), to = typeof msg.to === 'string' ? [msg.to] : msg.to;
      for (const p of rooms.get(code) ?? []) if (p !== id && (!to || to.includes(p))) deliver(p, { type: 'relay', from: id, data: msg.data });
    }
    else if (msg.type === 'ping') deliver(id, { type: 'pong' });
  }
  class WS {
    constructor(url) { this.url = url; this.id = `p${++n}`; this.readyState = 0; socks.set(this.id, this); setImmediate(() => { this.readyState = 1; this.onopen?.(); }); }
    send(text) { relayed.count++; handle(this.id, JSON.parse(text)); }
    close() { this.readyState = 3; leave(this.id); socks.delete(this.id); setImmediate(() => this.onclose?.()); }
  }
  const relayed = { count: 0 }, relays = [];
  return { WS, relayed, relays, rooms };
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
      if (d.type === 'offer') for (const k of ['audio', 'video']) this.addTransceiver(k).direction = 'recvonly';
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
      setImmediate(() => { this.ontrack?.({ streams: [{ id: `from ${other.id}` }], track: { kind: 'audio' } }); other.ontrack?.({ streams: [stream], track: { kind: 'audio' } });
        for (const pc of [this, other]) pc.ontrack?.({ streams: [{ id: 'remote-video' }], track: { kind: 'video' } }); });
      this.connectionState = other.connectionState = 'connected';
    }
    async getStats() { return new Map([['in', { type: 'inbound-rtp', kind: 'audio', jitterBufferDelay: 0.08 * 48000, jitterBufferEmittedCount: 48000 }]]); }
    close() { this.connectionState = 'closed'; for (const c of this.channels) c.close(); }
  }
  return { PC, all };
}

function page({ server, rtc, clock, look = { kind: 'male' }, share = false, photo = null, avatar = fakeAvatar(), noRtc = false, name = '', pet = null }) {
  const RTC = noRtc ? null : rtc?.PC;
  const shown = [], speaks = [];
  const made = new Map(); // id -> our copy of their avatar (kept after they leave, for the checks)
  let photoAsked = 0;
  const remote = {
    avatars: new Map(), hidden: 0, hiddenIds: [], updates: 0, focus: null,
    async show(id, p, ph, label) {
      shown.push({ id, profile: p, photo: ph, label });
      if (!made.has(id)) made.set(id, fakeAvatar({ setMood(n, o) { this.calls.push(['mood', n, o]); }, setMirror(m) { this.calls.push(['mirror', m]); }, setLookAt(l) { this.look = l; } }));
      remote.avatars.set(id, made.get(id));
    },
    petted: [], pet(...a) { remote.petted.push(a); },
    avatarOf: (id) => remote.avatars.get(id) ?? null,
    hide(id) { if (remote.avatars.delete(id)) { remote.hidden++; remote.hiddenIds.push(id); } },
    hideAll() { for (const id of [...remote.avatars.keys()]) remote.hide(id); },
    update(dt, ours, focus) { remote.updates++; remote.focus = focus; },
    panOf: (id) => { const ids = [ME, ...[...remote.avatars.keys()].sort(byArrival)], i = ids.indexOf(id); return i < 0 ? 0 : panFor(placeAll(ids.length)[i].x, ids.length); },
  };
  const voice = {
    track: null, onTrack: null, remoteStreams: [], streams: new Map(), pans: new Map(), mic: null,
    current() { return voice.track; }, setOnTrack(fn) { voice.onTrack = fn; }, lipDelay: () => 0.02, outputDelay: () => 0.02,
    micMouth() { return voice.mic; },
    playRemote(id, s) { voice.remoteStreams.push(s); if (s) voice.streams.set(id, s); else voice.streams.delete(id); },
    place(id, pan) { voice.pans.set(id, pan); },
    speak(text, gender) { speaks.push({ text, gender }); let n = 0; return { tick: () => (n++ < 3 ? { open: 0.5, widthFactor: 1, shape: 1, active: true } : null), stop() {} }; },
  };
  const views = [];
  const meet = createMeet({
    url: 'ws://test/rooms', getAvatar: () => avatar, describe: () => ({ ...look, spec: { skin_tone: '#aa8866' }, look: {}, hair: null, photo: photo && { id: 'tex-1', options: { landmarks: { nose: [1, 2] } } } }),
    photoData: async () => { photoAsked++; return photo; }, sharePhoto: () => share, remote, voice, onChange: (v) => views.push(v),
    now: () => clock.t, WebSocketImpl: server.WS, RTCPeerConnectionImpl: RTC, name: () => name, pet: () => pet,
  });
  return {
    meet, avatar, remote, shown, speaks, voice, views, made,
    /** Our copy of the first other person's avatar (a room of two: the other one). */
    get remoteAvatar() { return made.values().next().value ?? fakeAvatar(); },
    get photoAsked() { return photoAsked; },
  };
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
  assert.deepEqual(b.voice.streams.get(a.meet.view.me), b.voice.remoteStreams.at(-1), 'as the voice of that person');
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

test('turning the microphone off mid-word shuts the mouth, here and on the other page', async () => {
  const { a, b, clock } = await meetUp();
  await run([a, b], clock, 1.2);
  a.voice.mic = 0.8;
  await run([a, b], clock, 0.6);
  assert.ok(b.remoteAvatar.calls.filter((c) => c[0] === 'mouth').at(-1)[1].open > 0.7);
  a.voice.mic = null;
  await run([a, b], clock, 0.6);
  for (const who of [a.avatar, b.remoteAvatar]) {
    assert.equal(who.calls.filter((c) => c[0] === 'mouth').at(-1)[1].open, 0);
    assert.equal(who.calls.filter((c) => c[0] === 'speaking').at(-1)[1], false);
  }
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

  const back = await meetUp({ b: { look: { kind: 'female' }, share: true, photo } }); // the one who joins shares theirs
  await run([back.a, back.b], back.clock, 1.5);
  assert.equal(back.a.shown.at(-1).photo, photo, 'the one who was there first gets it too');
  back.a.meet.close(); back.b.meet.close();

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

test('the other person leaving takes their avatar off, and someone new can come in', async () => {
  const { a, b, clock, server, rtc, code } = await meetUp();
  await run([a, b], clock, 1.2);
  const c = page({ server, rtc, clock });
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

// ---------- a group: where everyone stands, who they look at ----------

test('places: two as before, a group on an even arc that opens toward the camera', () => {
  assert.deepEqual(placeAll(2), [{ x: -PAIR.gap, z: 0, yaw: PAIR.turn }, { x: PAIR.gap, z: 0, yaw: -PAIR.turn }]);
  for (const n of [3, 4, 5, 6, 8]) {
    const p = placeAll(n);
    assert.equal(p.length, n);
    for (let i = 0; i < n; i++) { // mirrored left to right, ours (slot 0) on the left, each turned toward the middle
      close(p[i].x, -p[n - 1 - i].x); close(p[i].z, p[n - 1 - i].z); close(p[i].yaw, -p[n - 1 - i].yaw);
      if (i) assert.ok(p[i].x > p[i - 1].x, 'left to right in order');
      if (p[i].x < -1e-9) assert.ok(p[i].yaw > 0, 'the left ones turn right');
    }
    for (let i = 1; i < n; i++) { const d = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); assert.ok(d > 0.7 && d < 0.85, `neighbours ${d.toFixed(2)} m apart`); }
    close(p.reduce((s, q) => s + q.z, 0) / n, 0); // the middle of the group where one avatar stands alone
    assert.ok(Math.abs(p[0].yaw) < 1.2, 'the end ones still show their faces');
  }
  assert.ok(frameFor(6).position[2] > frameFor(3).position[2] && frameFor(3).position[2] >= frameFor(2).position[2], 'the camera steps back for a bigger group');
  assert.ok(panFor(placeAll(4)[0].x, 4) < -0.5 && panFor(placeAll(4)[3].x, 4) > 0.5 && Math.abs(panFor(0, 3)) < 1e-9);
  assert.ok(Math.abs(panFor(placeAll(6)[5].x, 6)) <= 0.8, 'never fully in one ear');
});

test('who is talking: through the gaps between words, the newest voice, and held a moment after', () => {
  const f = createFocus({ release: 0.6, hold: 2 });
  const at = (t, on) => f.update(new Map([[ME, false], ['p2', false], ['p3', false], ...on.map((id) => [id, true])]), t);
  assert.deepEqual(at(0, []), { speaker: null, previous: null });
  assert.equal(at(1, ['p2']).speaker, 'p2');
  assert.equal(at(1.4, []).speaker, 'p2', 'a pause between words');
  assert.equal(at(1.5, ['p2']).speaker, 'p2');
  assert.deepEqual(at(2, ['p2', 'p3']), { speaker: 'p3', previous: 'p2' }, 'everyone turns to the new voice');
  assert.equal(at(3, ['p2']).speaker, 'p2', 'p3 stopped: back to the one still talking');
  assert.equal(at(4, []).speaker, 'p2', 'held after everyone is quiet');
  assert.equal(at(6.5, []).speaker, null, '... for a moment only');
  assert.equal(at(7, [ME]).speaker, ME);
  assert.equal(f.update(new Map([[ME, true]]), 7.1).previous, null, 'someone who left is nobody to look at');
});

test('where each one looks: at the speaker; the speaker at whoever talked before; two always at each other', () => {
  const ids = [ME, 'p2', 'p3', 'p4'];
  assert.deepEqual([...looksFor(ids, { speaker: 'p3', previous: ME })], [[ME, 'p3'], ['p2', 'p3'], ['p3', ME], ['p4', 'p3']]);
  assert.equal(looksFor(ids, { speaker: 'p3', previous: null }).get('p3'), null);
  assert.deepEqual([...looksFor(ids, {}).values()], [null, null, null, null], 'nobody talking: toward the middle');
  assert.deepEqual([...looksFor([ME, 'p2'], { speaker: 'p2' })], [[ME, 'p2'], ['p2', ME]]);
});

test('names: plain and short, or Guest and the same number on every page; arrival order from the ids', () => {
  assert.equal(cleanName('  <b>Ravi</b>\t '), '<b>Ravi</b>', 'shown as text, never as HTML');
  assert.equal(cleanName(42), '');
  assert.equal(labelFor('p7', ''), 'Guest 7');
  assert.equal(labelFor('p7', 'Meera'), 'Meera');
  assert.deepEqual(['p10', 'p2', 'p9'].sort(byArrival), ['p2', 'p9', 'p10']);
});

// ---------- a group: simulated pages ----------

/** n pages in one room: the first starts it, the others join one after the other. */
async function groupUp(n, opts = []) {
  const server = fakeServer(), rtc = fakeRtc(), clock = { t: 100 };
  const pages = Array.from({ length: n }, (_, i) => page({ server, rtc, clock, name: `Person ${i + 1}`, ...opts[i] }));
  pages[0].meet.create(); await flush();
  const code = pages[0].meet.view.room;
  for (const p of pages.slice(1)) { p.meet.join(code); await flush(14); }
  return { server, rtc, clock, pages, code };
}
const idOf = (p) => p.meet.view.me;

test('four pages: each holds a direct line to each of the three others and shows their avatars', async () => {
  const { pages, clock, server } = await groupUp(4);
  await run(pages, clock, 1.5);
  for (const p of pages) {
    const others = pages.filter((q) => q !== p).map(idOf).sort(byArrival);
    assert.deepEqual(p.meet.view.peers.map((x) => x.id), others);
    assert.ok(p.meet.view.peers.every((x) => x.link === 'direct'), `${idOf(p)}: ${JSON.stringify(p.meet.view.peers)}`);
    assert.equal(p.meet.view.link, 'direct');
    assert.deepEqual([...p.remote.avatars.keys()].sort(byArrival), others, 'one avatar each');
    for (const q of pages) if (q !== p) assert.equal(p.voice.streams.has(idOf(q)), true, "and each one's voice");
  }
  const labels = pages[0].meet.view.peers.map((x) => x.label);
  assert.deepEqual(labels, ['Person 2', 'Person 3', 'Person 4'], 'their names, as they typed them');
  const rtcRelays = server.relays.filter((r) => r.data.rtc);
  assert.ok(rtcRelays.length >= 12 && rtcRelays.every((r) => Array.isArray(r.to) && r.to.length === 1 && r.data.rtc.for === r.to[0]), 'every handshake message to one person only');
  const offers = rtcRelays.filter((r) => r.data.rtc.sdp?.type === 'offer');
  assert.equal(offers.length, 6, 'one offer per pair (4 people: 6 pairs), always from the one who was there first');
  for (const o of offers) assert.ok(byArrival(o.from, o.to[0]) < 0);
  for (const p of pages) p.meet.close();
});

test("in a group, one person's gesture, lips and chat reach everyone, once each", async () => {
  const { pages, clock } = await groupUp(4);
  await run(pages, clock, 1.5);
  const [a, ...rest] = pages, aId = idOf(a);
  a.avatar.play('wave');
  a.avatar.setMouth({ open: 0.7, widthFactor: 1.2, shape: 1, exact: true });
  a.avatar.setSpeaking(true);
  a.meet.chat('hello everyone');
  await run(pages, clock, 0.8);
  for (const p of rest) {
    const copy = p.made.get(aId);
    assert.equal(copy.calls.filter((c) => c[0] === 'play' && c[1] === 'wave').length, 1, `${idOf(p)} saw the wave once`);
    assert.ok(Math.max(...copy.calls.filter((c) => c[0] === 'mouth').map((c) => c[1].open)) > 0.69);
    for (const q of rest) if (q !== p) assert.ok(!p.made.get(idOf(q)).calls.some((c) => c[0] === 'play' && c[1] === 'wave'), "nobody else's avatar waved");
    const line = p.meet.view.log.find((l) => l.who === 'them');
    assert.deepEqual([line.text, line.from, line.name], ['hello everyone', aId, 'Person 1']);
  }
  for (const p of pages) p.meet.close();
});

test('the listeners turn to whoever talks, and each voice comes from where that avatar stands', async () => {
  const { pages, clock } = await groupUp(3);
  await run(pages, clock, 1.5);
  const [a, b, c] = pages;
  b.avatar.setMouth({ open: 0.6 }); b.avatar.setSpeaking(true);
  await run(pages, clock, 0.5);
  assert.equal(a.meet.speaker, idOf(b), 'A sees B talking');
  assert.equal(c.meet.speaker, idOf(b), 'and so does C');
  assert.equal(b.meet.speaker, ME, 'B is the speaker on their own page too');
  assert.deepEqual(a.remote.focus, { speaker: idOf(b), previous: null }, 'handed to the stage, which turns the heads');
  b.avatar.setSpeaking(false); b.avatar.setMouth({ open: 0 });
  c.avatar.setSpeaking(true);
  await run(pages, clock, 0.5);
  assert.deepEqual(a.remote.focus, { speaker: idOf(c), previous: idOf(b) }, 'now C, who looks back at B');
  // on A's stage: A (ours) on the left, then B, then C. B's voice in the middle, C's from the right
  close(a.voice.pans.get(idOf(b)), 0);
  assert.ok(a.voice.pans.get(idOf(c)) > 0.5);
  assert.ok(Math.abs(c.voice.pans.get(idOf(a))) < 1e-9 && c.voice.pans.get(idOf(b)) > 0.5, "on C's stage C is on the left: A in the middle, then B");
  for (const p of pages) p.meet.close();
});

test('a group where one page has no WebRTC: the others reach it through the room server, everyone else directly', async () => {
  const { pages, clock, server } = await groupUp(3, [{}, {}, { noRtc: true }]);
  await run(pages, clock, 1.5);
  const [a, b, c] = pages;
  assert.deepEqual(a.meet.view.peers.map((p) => p.link), ['direct', 'relay']);
  assert.equal(a.meet.view.link, 'mixed');
  assert.deepEqual(c.meet.view.peers.map((p) => p.link), ['relay', 'relay']);
  assert.equal(c.shown.filter((s) => s.id === idOf(a)).at(-1).profile.name, 'Person 1', 'C sees A through the room server');
  const before = server.relays.length;
  a.avatar.play('nod');
  a.meet.spoke('Hi both', 'male');
  await run(pages, clock, 0.6);
  assert.equal(b.made.get(idOf(a)).calls.filter((c2) => c2[0] === 'play' && c2[1] === 'nod').length, 1, 'B: directly, once');
  assert.equal(c.made.get(idOf(a)).calls.filter((c2) => c2[0] === 'play' && c2[1] === 'nod').length, 1, 'C: through the server, once');
  assert.deepEqual(c.speaks, [{ text: 'Hi both', gender: 'male' }], 'C says it with its own voices (no voice line)');
  assert.deepEqual(b.speaks, [], 'B hears it on the line');
  const fromA = server.relays.slice(before).filter((r) => r.from === idOf(a));
  assert.ok(fromA.length > 0 && fromA.every((r) => JSON.stringify(r.to) === JSON.stringify([idOf(c)])), 'what A sends through the server goes to C only');
  for (const p of pages) p.meet.close();
});

test('six fill a room, a seventh is turned away; one leaving takes only their avatar off', async () => {
  const { pages, clock, server, rtc, code } = await groupUp(6);
  await run(pages, clock, 1.2);
  for (const p of pages) assert.equal(p.meet.view.peers.filter((x) => x.link === 'direct').length, 5);
  const late = page({ server, rtc, clock });
  late.meet.join(code); await flush(8);
  assert.match(late.meet.view.error, /full/);
  const gone = pages[2], goneId = idOf(gone);
  gone.meet.close(); await flush(10);
  for (const p of pages) {
    if (p === gone) continue;
    assert.deepEqual(p.remote.hiddenIds, [goneId]);
    assert.equal(p.remote.avatars.size, 4);
    assert.equal(p.voice.streams.has(goneId), false, 'their voice stops');
    assert.match(p.meet.view.log.at(-1).text, /Person 3 left/);
  }
  late.meet.join(code); await flush(16);
  await run([...pages.filter((p) => p !== gone), late], clock, 1.2);
  assert.equal(late.meet.view.peers.length, 5);
  assert.ok(late.meet.view.peers.every((x) => x.link === 'direct'), 'the newcomer gets a line to each');
  for (const p of [...pages.filter((q) => q !== gone), late]) p.meet.close();
});

test('the video line is there and empty until a track is given, goes to that one person, and does not touch the voice', async () => {
  const { rtc, a, b } = await meetUp();
  await flush(12);
  const id = a.meet.view.peer, lines = () => [...rtc.all.values()].map((pc) => pc.transceivers.find((t) => t.kind === 'video').sender.track);
  assert.deepEqual(lines(), [null, null]);
  assert.equal(a.meet.videoOf(id).id, 'remote-video');
  const voices = [...rtc.all.values()].map((pc) => pc.transceivers.find((t) => t.kind === 'audio').sender.track);
  assert.equal(a.meet.video(id, 'camera'), true); await flush();
  assert.equal(lines().filter((t) => t === 'camera').length, 1);
  a.meet.video(id, null); await flush();
  assert.deepEqual(lines(), [null, null]);
  assert.deepEqual([...rtc.all.values()].map((pc) => pc.transceivers.find((t) => t.kind === 'audio').sender.track), voices);
  assert.equal(a.meet.video('nobody', 'camera'), false);
  b.meet.leave(); await flush(12);
  assert.equal(a.meet.videoOf(id), null);
  a.meet.close(); b.meet.close();
});

test('pets: how one looks goes with its owner, and what is done with it reaches the others, not too often', async () => {
  const { a, b, clock } = await meetUp({ a: { pet: { animal: 'dog', name: 'Bruno' } } });
  await run([a, b], clock, 1.3);
  assert.equal(b.shown.at(-1).profile.pet.name, 'Bruno'); assert.equal(a.shown.at(-1).profile.pet, null);
  a.meet.pet('paw'); await run([a, b], clock, 0.4); b.meet.pet('love', idOf(a)); await run([a, b], clock, 0.4);
  assert.deepEqual(b.remote.petted, [[idOf(a), 'paw', idOf(a)], ['me', 'love', idOf(a)]]); assert.deepEqual(a.remote.petted, [['me', 'paw', 'me'], [idOf(b), 'love', 'me']]);
  for (let i = 0; i < 5; i++) a.meet.pet('spin'); b.meet.pet('love', 'p99'); await run([a, b], clock, 0.2); assert.equal(b.remote.petted.length, 3);
  b.meet.hush(idOf(a), true); await run([a, b], clock, 0.4); a.meet.pet('sit'); await run([a, b], clock, 0.2); assert.equal(b.remote.petted.length, 3, 'whom we muted');
  a.meet.close(); b.meet.close();
});
