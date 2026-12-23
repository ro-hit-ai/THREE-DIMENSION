import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacer, framesPerSecond, TALKING_FPS, THINKING_FPS } from '../src/framePace.js';

const drawn = (pacer, hz, fps, from = 1000, seconds = 2) => { let n = 0; for (let i = 0; i < hz * seconds; i++) if (pacer.due(from + (i * 1000) / hz, fps)) n++; return n / seconds; };

test('fewer pictures only while a model on this computer writes, and never when something needs them all', () => {
  assert.equal(framesPerSecond(), 0);
  assert.equal(framesPerSecond({ talking: true }), 0);
  assert.equal(framesPerSecond({ writing: true }), THINKING_FPS);
  assert.equal(framesPerSecond({ writing: true, talking: true }), TALKING_FPS);
  assert.equal(framesPerSecond({ writing: true, smooth: true }), 0);
});

test('the rate is kept on screens of any speed', () => {
  for (const hz of [60, 75, 144]) for (const fps of [15, 30]) {
    const rate = drawn(createPacer(), hz, fps);
    assert.ok(Math.abs(rate - fps) <= 1, `${fps} on a ${hz} Hz screen gave ${rate}`);
  }
  assert.equal(drawn(createPacer(), 60, 0), 60, 'every frame');
  assert.equal(drawn(createPacer(), 10, 15), 10, 'a slow computer draws what it can');
});

test('after a pause one picture is drawn, not all the missed ones; full speed comes back at once', () => {
  const p = createPacer();
  drawn(p, 60, 15);
  assert.equal(p.due(60000, 15), true);
  assert.equal(p.due(60016, 15), false);
  assert.equal(p.due(60020, 0), true);
  assert.equal(p.due(60021, 0), true);
});
