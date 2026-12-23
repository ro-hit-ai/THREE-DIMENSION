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
  assert.ok(at(5.4, 5.6) > -53, 'still open in the gap');
  const g = new Gate(), out = new Float32Array(128).fill(1);
  g.process([[]], [[out]]); assert.ok(out.every((v) => v === 0));
});
