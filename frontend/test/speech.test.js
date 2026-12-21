import test from 'node:test';
import assert from 'node:assert/strict';
import { BeatTracker, SHAPE_WIDTH, audioElementClock, estimateOutputDelay, createLipSync, pickBeatGesture, sampleEnvelope, shapeAt } from '../src/speech/sync.js';
import { createBlinker, faceKey, talkingHead } from '../src/avatar/faceAnim.js';

const near = (a, b, tol = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b}`);
// 1 s of audio, 25 ms frames: closed for 0.4 s, open (1.0) for 0.4 s, closed again
const track = {
  frame_ms: 25,
  envelope: Array.from({ length: 40 }, (_, i) => (i >= 16 && i < 32 ? 1 : 0)),
  shapes: Array.from({ length: 40 }, (_, i) => (i >= 16 && i < 32 ? 2 : 0)),
  beats: [{ t: 0.5, kind: 'sentence', strength: 0.8 }, { t: 0.9, kind: 'sentence', strength: 0.8 }],
};
// a fake audio clock we move by hand
const makeClock = (t = 0, p = true) => { const c = { t, p }; return { set: (o) => Object.assign(c, o), time: () => c.t, playing: () => c.p }; };

test('envelope lookup follows the audio time and interpolates', () => {
  assert.equal(sampleEnvelope(track, 0.1), 0);
  assert.equal(sampleEnvelope(track, 0.5), 1);
  near(sampleEnvelope(track, 0.4), 0.5, 0.01, 'halfway through the opening frame'); // frame 16 is centred at 0.4125
  assert.equal(sampleEnvelope(track, -1), 0);
  assert.equal(sampleEnvelope(track, 5), 0);
  assert.equal(shapeAt(track, 0.5), 2);
  assert.equal(shapeAt(track, 0.1), 0);
});

test('the mouth follows the audio clock, not wall time: jumps and restarts are followed immediately', () => {
  const c = makeClock(0.5, true);
  const lip = createLipSync(track, c);
  let f = lip.update(0.016);
  assert.ok(f.open > 0.9, 'open at 0.5 s');
  c.set({ t: 0.1 });                       // audio restarted / sought back: closed region
  for (let i = 0; i < 20; i++) f = lip.update(0.016);
  assert.ok(f.open < 0.05, 'closed again at 0.1 s');
  c.set({ t: 0.6 });
  f = lip.update(0.016);
  assert.ok(f.open > 0.9, 'follows a forward jump');
});

test('audio that starts late keeps the mouth closed until it actually plays', () => {
  const c = makeClock(0, false); // not started yet (still loading)
  const lip = createLipSync(track, c);
  for (let i = 0; i < 100; i++) assert.equal(lip.update(0.016).open, 0); // 1.6 s of wall time pass: nothing moves
  c.set({ p: true, t: 0.45 }); // it begins, already 0.45 s in (the clock is the truth)
  assert.ok(lip.update(0.016).open > 0.9);
});

test('a stalled or ended audio closes the mouth gently instead of freezing it open', () => {
  const c = makeClock(0.5, true);
  const lip = createLipSync(track, c);
  lip.update(0.016);
  c.set({ p: false });
  const a = lip.update(0.016).open;
  assert.ok(a > 0.5 && a < 1, 'starts closing');
  let f; for (let i = 0; i < 60; i++) f = lip.update(0.016);
  assert.equal(f.open, 0);
  assert.equal(f.active, false);
});

test('width factor rounds for "oo" and relaxes back', () => {
  const c = makeClock(0.5, true);
  const lip = createLipSync(track, c);
  let f; for (let i = 0; i < 30; i++) f = lip.update(0.016);
  near(f.widthFactor, SHAPE_WIDTH[2], 0.02);
  c.set({ t: 0.1 });
  for (let i = 0; i < 60; i++) f = lip.update(0.016);
  near(f.widthFactor, 1, 0.02);
});

test('beats fire once, early by the lead time, and re-arm after a restart', () => {
  const c = makeClock(0, true);
  const lip = createLipSync(track, c);
  const fired = [];
  for (let t = 0; t <= 1.0; t += 0.016) { c.set({ t }); fired.push(...lip.update(0.016).beats.map((b) => [b.t, t])); }
  assert.equal(fired.length, 2);
  near(fired[0][1], 0.3, 0.02, 'first beat fires 0.2 s before 0.5');
  c.set({ t: 0.0 }); // restart: they are armed again
  let again = 0;
  for (let t = 0; t <= 1.0; t += 0.016) { c.set({ t }); again += lip.update(0.016).beats.length; }
  assert.equal(again, 2);
});

test('a late poll skips stale beats instead of replaying them', () => {
  const bt = new BeatTracker([{ t: 0.5, kind: 'sentence', strength: 1 }, { t: 2.0, kind: 'sentence', strength: 1 }]);
  bt.reset(0);
  assert.equal(bt.poll(1.5).length, 0, 'the 0.5 s beat is over a second old');
  assert.equal(bt.poll(1.85).length, 1, 'the 2.0 s beat is due');
  assert.equal(bt.poll(1.9).length, 0, 'and fires only once');
  bt.poll(0.1); // seek back
  assert.equal(bt.poll(0.35).length, 1);
});

test('audioElementClock reads the element and is "playing" only when really playing', () => {
  const el = { currentTime: 1.25, paused: false, ended: false, readyState: 4 };
  const c = audioElementClock(el);
  assert.equal(c.time(), 1.25);
  assert.equal(c.playing(), true);
  el.readyState = 2; assert.equal(c.playing(), false, 'buffering');
  el.readyState = 4; el.paused = true; assert.equal(c.playing(), false);
  el.paused = false; el.ended = true; assert.equal(c.playing(), false);
});

test('beat gestures: sentences alternate hands, emphasis and "!" use both', () => {
  assert.equal(pickBeatGesture({ kind: 'sentence', strength: 0.8 }, 0).name, 'beat_r');
  assert.equal(pickBeatGesture({ kind: 'sentence', strength: 0.8 }, 1).name, 'beat_l');
  assert.equal(pickBeatGesture({ kind: 'sentence', strength: 1 }, 0).name, 'beat_both');
  assert.equal(pickBeatGesture({ kind: 'emphasis', strength: 0.9 }, 1).name, 'beat_both');
});

// ---------- blinking ----------
const seeded = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

test('blinks happen every 3-6 seconds, are brief, and go 0 -> 1 -> 0', () => {
  const b = createBlinker({ rng: seeded(7), doubleChance: 0, partialChance: 0 });
  const starts = [];
  let prev = 0, peak = 0, dur = 0, durs = [];
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 120; i++) {
    const v = b.update(dt);
    assert.ok(v >= 0 && v <= 1);
    if (prev === 0 && v > 0) { starts.push(i * dt); peak = 0; dur = 0; }
    if (v > 0) { dur += dt; peak = Math.max(peak, v); }
    if (prev > 0 && v === 0) { durs.push([dur, peak]); }
    prev = v;
  }
  assert.ok(starts.length >= 20 && starts.length <= 40, `${starts.length} blinks in 2 minutes`);
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i] - starts[i - 1];
    assert.ok(gap >= 3 && gap <= 6.4, `gap ${gap}`); // 3..6 s of waiting plus the blink itself
  }
  for (const [d, p] of durs) { assert.ok(d > 0.15 && d < 0.3, `blink lasts ${d}`); assert.ok(p > 0.9, 'fully closes'); }
});

test('a blink closes faster than it opens and rests shut for a moment', () => {
  const b = createBlinker({ rng: () => 0, min: 0.01, max: 0.01, doubleChance: 0, partialChance: 0 });
  const dt = 1 / 1000, v = [];
  for (let i = 0; i < 400; i++) v.push(b.update(dt));
  const first = v.findIndex((x) => x > 0), shut = v.findIndex((x) => x >= 1), opening = v.findIndex((x, i) => i > shut && x < 1), end = v.findIndex((x, i) => i > first && x === 0);
  assert.ok(shut - first < end - opening, `closing ${shut - first} ms, opening ${end - opening} ms`);
  assert.ok(opening - shut >= 15, `shut for ${opening - shut} ms`);
  assert.ok(v[first + 35] < 0.5, 'the lid speeds up while closing (half the time, less than half way)');
});

test('some blinks stop short of closing', () => {
  const b = createBlinker({ rng: seeded(5), doubleChance: 0, partialChance: 0.5 });
  const peaks = [];
  let peak = 0;
  for (let i = 0; i < 60 * 120; i++) {
    const v = b.update(1 / 60);
    if (v > 0) peak = Math.max(peak, v); else if (peak > 0) { peaks.push(peak); peak = 0; }
  }
  assert.ok(peaks.some((p) => p > 0.95) && peaks.some((p) => p > 0.5 && p < 0.85), peaks.map((p) => p.toFixed(2)).join(' '));
});

test('a blink can be started at once, but not during one or straight after one', () => {
  const b = createBlinker({ rng: () => 0.99, min: 100, max: 100, doubleChance: 0, partialChance: 0 });
  b.update(1 / 60);
  assert.equal(b.trigger(), true);
  assert.equal(b.trigger(), false, 'already blinking');
  let peak = 0;
  for (let i = 0; i < 30; i++) peak = Math.max(peak, b.update(1 / 60));
  assert.ok(peak > 0.95 && !b.blinking);
  assert.equal(b.trigger(), false, 'too soon after the last one');
  for (let i = 0; i < 70; i++) b.update(1 / 60);
  assert.equal(b.trigger(), true);
});

test('double blinks happen sometimes and the blink amount stays in range', () => {
  const b = createBlinker({ rng: seeded(3), doubleChance: 1 });
  let closes = 0, prev = 0;
  for (let i = 0; i < 60 * 8; i++) {
    const v = b.update(1 / 60);
    if (prev < 0.5 && v >= 0.5) closes++;
    prev = v;
  }
  assert.ok(closes >= 2, `closes ${closes}`);
});

test('blinker timing does not depend on the frame rate', () => {
  const run = (dt) => { const b = createBlinker({ rng: seeded(11), doubleChance: 0 }); let n = 0, prev = 0; for (let t = 0; t < 60; t += dt) { const v = b.update(dt); if (prev === 0 && v > 0) n++; prev = v; } return n; };
  assert.ok(Math.abs(run(1 / 30) - run(1 / 144)) <= 1);
});

test('faceKey only changes when something visible changes', () => {
  assert.equal(faceKey({ blink: 0, open: 0 }), faceKey({ blink: 0.01, open: 0.01 }));
  assert.notEqual(faceKey({ blink: 0 }), faceKey({ blink: 0.5 }));
  assert.notEqual(faceKey({ open: 0.2 }), faceKey({ open: 0.5 }));
  assert.equal(faceKey({ open: 0, widthFactor: 1.18 }), faceKey({ open: 0, widthFactor: 0.7 }), 'width is irrelevant while closed');
  assert.notEqual(faceKey({ open: 0.5, widthFactor: 1.18 }), faceKey({ open: 0.5, widthFactor: 0.7 }));
});

test('talking head movement: none when not talking, small when talking, almost none with reduced motion', () => {
  assert.equal(talkingHead(1, 0, 1, false), null);
  const mag = (r) => Math.max(...Object.values(r).flat().map(Math.abs));
  let full = 0, red = 0;
  for (let t = 0; t < 10; t += 0.05) { full = Math.max(full, mag(talkingHead(t, 1, 1, false))); red = Math.max(red, mag(talkingHead(t, 1, 1, true))); }
  assert.ok(full > 0.03 && full < 0.15, `full ${full}`);
  assert.ok(red < full * 0.5 && red < 0.03, `reduced ${red}`);
});

test('the clock can take off the delay between currentTime and what is heard', () => {
  const el = { currentTime: 1.0, paused: false, ended: false, readyState: 4 };
  assert.equal(audioElementClock(el).time(), 1.0);
  assert.ok(Math.abs(audioElementClock(el, () => 0.12).time() - 0.88) < 1e-9);
});

test('estimateOutputDelay uses the browser latency, stays in range and is null when unknown', () => {
  assert.equal(estimateOutputDelay(null), null);
  assert.ok(Math.abs(estimateOutputDelay(class { constructor() { this.outputLatency = 0.09; this.baseLatency = 0.01; } close() {} }) - 0.1) < 1e-9);
  assert.equal(estimateOutputDelay(class { constructor() { this.outputLatency = 2; } close() {} }), 0.4);
  assert.equal(estimateOutputDelay(class { constructor() { this.outputLatency = 0; this.baseLatency = 0; } close() {} }), null);
  assert.equal(estimateOutputDelay(class { constructor() { throw new Error('no'); } }), null);
});

test('mouth shapes reported by the voice are followed exactly: shut on time, no slow closing, the reported width', () => {
  let t = 0;
  const lip = createLipSync({ frame_ms: 25, envelope: [1, 1, 1, 1], shapes: [1, 1, 1, 1], beats: [], mouth_open: [0.8, 0.8, 0, 0.8], mouth_width: [1, 0.7, 0.7, 1.1] }, { time: () => t, playing: () => true });
  const at = (x) => { t = x; return lip.update(1 / 60); };
  assert.ok(Math.abs(at(0.0375).open - 0.8) < 1e-9);
  const shut = at(0.0625);
  assert.equal(shut.open, 0); assert.ok(shut.exact && Math.abs(shut.widthFactor - 0.7) < 1e-9);
  assert.ok(Math.abs(at(0.0875).widthFactor - 1.1) < 1e-9);
});
