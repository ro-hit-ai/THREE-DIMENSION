// The music in the car: both hear the same station from the same moment, either may change it, how loud is one's own; the stations themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEATS, STATIONS, createCarMusic, notesOf } from '../src/world/carMusic.js';
import { KINDS, createPlayer } from '../src/world/tones.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
/** Two pages; what is sent comes after `late` frames. */
function two(late = 1) {
  const mail = []; let t = 0; const post = (to) => (d) => mail.push([t + late, to, JSON.parse(JSON.stringify(d))]), page = {};
  page.a = createCarMusic({ send: post('b'), first: () => true, storage: store() }); page.b = createCarMusic({ send: post('a'), first: () => false, storage: store() });
  return { ...page, go(seconds, here = true) { for (let i = 0; i < seconds * 10; i++) { t++; page.a.tick(0.1, here); page.b.tick(0.1, here); while (mail[0]?.[0] <= t) { const [, to, d] = mail.shift(); page[to].take(d); } } } };
}
const IN = { car: true };
test('it starts off; both hear the same station from the same moment, and either one may change it', () => {
  const { a, b, go } = two(); go(6); assert.deepEqual([a.heard(IN)[0], b.heard(IN)[0]], [null, null]);
  a.choose('jazz'); go(3); assert.equal(b.state.station, 'jazz'); assert.ok(Math.abs(a.state.clock - b.state.clock) < 0.21, `${a.state.clock} ${b.state.clock}`); assert.deepEqual([a.state.by, b.state.by], ['me', 'them']);
  b.choose('desi'); go(1); assert.equal(a.state.station, 'desi'); b.choose(null); go(1); assert.deepEqual([a.state.station, b.state.station], [null, null]); go(9); assert.equal(a.state.station, null, 'off stays off');
});
test('both choose at the same moment: the same one counts on both pages', () => { const { a, b, go } = two(3); a.choose('lofi'); b.choose('evening'); go(5); assert.deepEqual([a.state.station, b.state.station], ['lofi', 'lofi']); });
test('who hops in later hears what is playing, where it is by now', () => {
  const { a, b, go } = two(); a.choose('evening'); go(20, false); assert.equal(b.state.station, 'evening'); b.end(); go(30, false); go(2); assert.equal(b.state.station, 'evening'); assert.ok(b.state.clock > 49 && Math.abs(a.state.clock - b.state.clock) < 0.3);
});
test('not for me and the volume are one’s own; quieter while somebody talks, silent out of the car and in a voice message', () => {
  const { a, b, go } = two(); a.choose('jazz'); go(1); b.mute(); go(6); assert.equal(b.heard(IN)[0], null); assert.equal(a.heard(IN)[0], 'jazz'); b.mute(); assert.equal(b.heard(IN)[0], 'jazz');
  const [, loud] = a.heard(IN); assert.ok(a.heard({ car: true, talking: true })[1] < loud / 3 + 1e-9); assert.equal(a.heard({ car: false })[0], null); assert.equal(a.heard({ car: true, recording: true })[0], null);
  a.loud(0.2); go(5); assert.equal(b.state.volume, 0.5); a.loud(7); assert.equal(a.state.volume, 1); a.loud(NaN); assert.equal(a.state.volume, 1); a.loud(0); assert.equal(a.heard(IN)[0], null); a.end(); assert.equal(a.state.station, null);
  const kept = store(); createCarMusic({ send() {}, storage: kept }).loud(0.25); assert.equal(createCarMusic({ send() {}, storage: kept }).state.volume, 0.25);
});
test('what makes no sense is ignored', () => {
  const { a } = two(); for (const m of [null, 5, {}, { on: 'rock', at: 0, n: 1 }, { on: 'toString', at: 0, n: 1 }, { on: 'jazz', at: -1, n: 1 }, { on: 'jazz', at: Infinity, n: 1 }, { on: 'jazz', at: '0', n: 1 }, { on: 'jazz', at: 0, n: 0 }, { on: 'jazz', at: 0, n: 1.5 }, { on: 'jazz', at: 0, n: 1e9 }, { at: 0, n: 1 }]) a.take({ music: m });
  a.take(null); assert.equal(a.state.station, null); a.choose('rock'); assert.equal(a.state.station, null); a.choose('jazz'); a.choose('lofi'); a.take({ music: { on: 'desi', at: 0, n: 1 } }); assert.equal(a.state.station, 'lofi', 'an older choice comes too late');
});
test('every station has something on every bar, only sounds there are, and its tune is not the same all the time', () => {
  assert.deepEqual(Object.keys(BEATS), Object.keys(STATIONS));
  for (const s of Object.keys(STATIONS)) {
    const bars = Array.from({ length: 32 }, (_, i) => [0, 1, 2, 3].flatMap((b) => notesOf(s, i * 4 + b))); assert.ok(bars.every((b) => b.length > 5), s); assert.ok(new Set(bars.map((b) => JSON.stringify(b))).size >= 8, s);
    for (const x of bars.flat()) { assert.ok(KINDS[x.kind], x.kind); assert.ok(x.long > 0 && x.at >= 0 && x.at < 1); assert.ok(!KINDS[x.kind].wave || (x.notes.length && x.notes.every((n) => n >= 33 && n < 93)), `${s} ${JSON.stringify(x)}`); }
  }
});
test('the loudspeaker: quieter is told once, and off is off', () => {
  const said = []; let now = 0; const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime(v) { if (this.main) said.push(v); }, exponentialRampToValueAtTime() {} }); let starts = 0;
  const node = () => ({ gain: param(), frequency: param(), connect(to) { if (to === out) this.gain.main = true; }, disconnect() {}, start() { starts++; }, stop() {} }), out = {}, ctx = { state: 'running', sampleRate: 8000, get currentTime() { return now; }, destination: out, createBuffer: () => ({ getChannelData: () => new Float32Array(8) }), createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node };
  const p = createPlayer({ beats: BEATS, notesOf, volume: 1, make: () => ctx }), run = (what, loud) => { for (let i = 0; i < 20; i++) { p.tick(what, now, loud); now += 0.1; } };
  run('lofi', 0.5); assert.ok(starts > 5); assert.deepEqual(said, []); run('lofi', 0.15); assert.deepEqual(said, [0.15]); run(null, 0); assert.equal(p.playing, null); const n = starts; run(null, 0); assert.equal(starts, n);
});
test('no emoji on the radio', () => { assert.doesNotMatch(readFileSync(new URL('../src/world/radio.js', import.meta.url), 'utf8'), /\p{Extended_Pictographic}/u); });
