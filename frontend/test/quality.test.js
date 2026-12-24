// How sharp the stage is drawn (src/quality.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { LOWEST, createQuality } from '../src/quality.js';

/** Runs `seconds` with fps(sharpness) pictures a second. -> how often it changed */
function run(q, clock, seconds, fps) {
  let changes = 0, was = q.value;
  for (const end = clock.now + seconds * 1000; clock.now < end;) { clock.now += 1000 / fps(q.value); q.picture(clock.now); if (q.value !== was) { changes += 1; was = q.value; } }
  return changes;
}
const pixels = (free, cost) => (r) => Math.min(60, 1000 / (free + cost * r * r)); // ms that stay, and ms for the pixels

test('a fast device keeps all its pixels', () => {
  const q = createQuality(2), clock = { now: 0 };
  assert.equal(run(q, clock, 60, () => 60), 0); assert.equal(q.value, 2);
});

test('too many pixels: fewer, within seconds, until it is fast enough, and it stays there', () => {
  const q = createQuality(1.33), clock = { now: 0 }, fps = pixels(8, 18);
  run(q, clock, 12, fps); assert.ok(q.value < 1.33 && fps(q.value) >= 42, `${q.value} ${fps(q.value)}`);
  assert.ok(run(q, clock, 300, fps) <= 8, 'no going up and down all the time');
});

test('when something else is slow the picture stays sharp', () => {
  const q = createQuality(1.33), clock = { now: 0 };
  run(q, clock, 20, () => 20); assert.equal(q.value, 1.33);
});

test('it is sharp again when the device has time again', () => {
  const q = createQuality(2), clock = { now: 0 };
  run(q, clock, 15, pixels(4, 9)); const low = q.value; assert.ok(low < 2);
  run(q, clock, 60, () => 60); assert.equal(q.value, 2);
});

test('never blurred, and another screen starts anew', () => {
  const q = createQuality(1), clock = { now: 0 };
  run(q, clock, 60, pixels(0, 60)); assert.ok(q.value >= LOWEST && q.value < 1);
  q.screen(2); assert.equal(q.value, 2);
});

test('a pause says nothing about the speed', () => {
  const q = createQuality(1), clock = { now: 0 };
  for (let i = 0; i < 20; i++) { q.pause(); clock.now += 5000; q.picture(clock.now); clock.now += 100; q.picture(clock.now); }
  assert.equal(q.value, 1);
});
