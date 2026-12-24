// The microphone's gate (public/audio/voice-gate.js), run with made-up sound: background stays out, words come through whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const RATE = 48000;
let Gate;
globalThis.sampleRate = RATE;
globalThis.AudioWorkletProcessor = class {};
globalThis.registerProcessor = (name, c) => { assert.equal(name, 'voice-gate'); Gate = c; };
await import('../public/audio/voice-gate.js');

let seed = 1;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const db = (x) => 10 * Math.log10(x.reduce((s, v) => s + v * v, 0) / x.length + 1e-20);
const amp = (d) => 10 ** (d / 20) * Math.SQRT2;
/** Sound: noise at `noise` dB, and tones [from, to, dB] (seconds) on it. */
function sound(seconds, noise, tones = []) {
  const x = new Float32Array(seconds * RATE);
  for (let i = 0; i < x.length; i++) x[i] = random() * 10 ** (noise / 20) * Math.sqrt(3);
  for (const [from, to, d] of tones) for (let i = Math.round(from * RATE); i < to * RATE; i++) x[i] += Math.sin((2 * Math.PI * 220 * i) / RATE) * amp(d);
  return x;
}
function run(x) {
  const g = new Gate(), out = new Float32Array(x.length);
  for (let i = 0; i + 128 <= x.length; i += 128) assert.equal(g.process([[x.subarray(i, i + 128)]], [[out.subarray(i, i + 128)]]), true);
  return (from, to) => db(out.subarray(from * RATE, to * RATE));
}

for (const noise of [-70, -55, -42]) test(`background at ${noise} dB stays out, a word comes through from its beginning, and it shuts again`, () => {
  const at = run(sound(9, noise, [[5, 5.5, -22]]));
  assert.ok(at(3.5, 5) < noise - 30, `background: ${at(3.5, 5).toFixed(1)} dB`);
  assert.ok(at(5.06, 5.09) > -25, `the first 30 ms of the word: ${at(5.06, 5.09).toFixed(1)} dB`); // sent 60 ms late
  assert.ok(at(5.1, 5.55) > -23.5, `the word: ${at(5.1, 5.55).toFixed(1)} dB`);
  assert.ok(at(7, 9) < noise - 30, 'shut again');
});

test('a click is too short to open it', () => {
  const at = run(sound(8, -60, [[5, 5.012, -15]]));
  assert.ok(at(5, 5.3) < -50, `${at(5, 5.3).toFixed(1)} dB`);
});

test('the gap between two words is not chopped, and no input is silence', () => {
  const at = run(sound(8, -50, [[5, 5.3, -22], [5.6, 6, -22]]));
  assert.ok(at(5.4, 5.6) > -75, `still open in the gap, with the background turned down: ${at(5.4, 5.6).toFixed(1)} dB`);
  const g = new Gate(), out = new Float32Array(128).fill(1);
  g.process([[]], [[out]]); assert.ok(out.every((v) => v === 0));
});

/** Something like a vowel: a pitch with its overtones that goes up and down, loud and soft four times a second. */
function talk(x, from, to, d, pitch = 130) {
  let turn = 0;
  for (let i = Math.round(from * RATE); i < to * RATE; i++) {
    const t = i / RATE - from; turn += (2 * Math.PI * pitch * (1 + 0.15 * Math.sin(5 * t))) / RATE;
    let v = 0; for (let k = 1; k <= 12; k++) v += Math.sin(turn * k) / k;
    x[i] += v * amp(d) * 0.8 * Math.abs(Math.sin(4 * Math.PI * t));
  }
  return x;
}

test('while someone speaks the background is turned down too, and the voice is not', () => {
  const noise = sound(12, -40), both = Float32Array.from(noise), voice = talk(new Float32Array(noise.length), 5, 11, -18);
  voice.forEach((v, i) => { both[i] += v; });
  const g = new Gate(), out = new Float32Array(both.length);
  for (let i = 0; i + 128 <= both.length; i += 128) g.process([[both.subarray(i, i + 128)]], [[out.subarray(i, i + 128)]]);
  const late = Math.round(0.06 * RATE), a = 6 * RATE, b = 11 * RATE; let ov = 0, vv = 0;
  for (let i = a; i < b; i++) { ov += out[i + late] * voice[i]; vv += voice[i] * voice[i]; }
  const kept = ov / vv, highs = (x, i) => x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4]; // the overtones end at 1.8 kHz: above is only noise
  let left = 0, was = 0;
  for (let i = a; i < b; i++) { left += highs(out, i + late) ** 2; was += highs(noise, i) ** 2; }
  assert.ok(20 * Math.log10(kept) > -2.5, `the voice: ${(20 * Math.log10(kept)).toFixed(1)} dB`);
  assert.ok(10 * Math.log10(left / was) < -10, `the background: ${(10 * Math.log10(left / was)).toFixed(1)} dB`);
});

test('once your own voice was heard, a much quieter one farther away stays out, and typing does not hold it open', () => {
  const far = run(talk(talk(sound(14, -75), 2, 6, -20), 8, 14, -42, 210));
  assert.ok(far(2.5, 6) > -30, 'your own'); assert.ok(far(9, 14) < -65, `the other: ${far(9, 14).toFixed(1)} dB`);
  const x = talk(sound(12, -60), 3, 6, -20);
  for (let t = 6.2; t < 11.9; t += 0.17) for (let i = 0; i < 0.02 * RATE; i++) x[Math.round(t * RATE) + i] += random() * 0.3 * Math.exp(-i / (0.004 * RATE));
  assert.ok(run(x)(8, 12) < -65, 'typing');
});

test('the person moved away: after a while their softer voice is let through again', () => {
  const at = run(talk(talk(sound(60, -75), 2, 5, -20), 8, 60, -43));
  assert.ok(at(55, 60) > -55, `${at(55, 60).toFixed(1)} dB`);
});

test('cars that pass swell like words, but have no pitch: they hardly ever get through', () => {
  const x = talk(sound(48, -70), 2, 5, -20); let a = 0, heard = 0, n = 0;
  for (let i = 6 * RATE; i < x.length; i++) { a += 0.1 * (random() - a); x[i] += a * 0.25 * Math.abs(Math.sin((2 * Math.PI * i) / RATE / 2)); }
  const at = run(x);
  for (let t = 8; t < 47.5; t += 0.25) { n++; if (at(t, t + 0.25) > -45) heard++; } // the first one still fools it
  assert.ok(heard / n < 0.1, `heard ${((100 * heard) / n).toFixed(0)} % of the time`);
});
