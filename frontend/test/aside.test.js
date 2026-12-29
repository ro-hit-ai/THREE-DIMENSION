// The face and the hand in two workers (src/mirror/aside.js): the mirror goes on while the hand's is loading.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HAND_PICTURE, handSize, readAside } from '../src/mirror/aside.js';

const later = () => new Promise((ok) => setTimeout(ok));
/** Workers that answer when they are told to; the face's at once. */
function workers({ hand = 'hand' } = {}) {
  const made = [];
  return { made, open() { const w = { asked: [], ended: false, end() { w.ended = true; }, ask(m) { w.asked.push(m); if (m.load) return Promise.resolve({ ready: 'GPU' }); if (m.keep) return Promise.resolve({ frame: { matrix: [1] }, picture: m.picture }); return new Promise((ok, no) => { w.answer = ok; w.fail = no; }); } }; made.push(w); return w; }, hand };
}
const aside = (w) => readAside({ open: w.open, here: () => 'on the page', copy: async (p) => `copy of ${p}`, soon: async () => { await later(); return null; } });

test('nothing of the hand is loaded until it is wanted, and the face is read while it loads', async () => {
  const w = workers(), t = await aside(w); assert.deepEqual(await t.read('p0', 0), { frame: { matrix: [1] }, picture: 'p0' }); assert.equal(w.made.length, 1);
  for (let i = 1; i < 4; i++) assert.deepEqual(await t.read(`p${i}`, i, { hands: true }), { frame: { matrix: [1], hand: null }, picture: `p${i}` }); assert.equal(w.made.length, 2, 'one worker for the hand, asked once'); assert.equal(w.made[1].asked.length, 1);
  w.made[1].answer({ ready: 'hand' }); await later();
  assert.equal((await t.read('p4', 4, { hands: true })).frame.hand, null, 'its first reading is slow: not waited for'); assert.equal(w.made[1].asked.at(-1).picture, 'copy of p4');
  await t.read('p5', 5, { hands: true }); assert.equal(w.made[1].asked.length, 2, 'not asked again before it has answered');
  w.made[1].answer({ hand: 'first' }); await later();
  const next = t.read('p6', 6, { hands: true }); await later(); await later(); w.made[1].answer({ hand: 'the hand in p6' }); assert.deepEqual(await next, { frame: { matrix: [1], hand: 'the hand in p6' }, picture: 'p6' }, 'from then on it belongs to the same picture');
  t.close(); assert.ok(w.made.every((x) => x.ended));
});
test('a hand tracker that cannot start or breaks does not harm the face', async () => {
  const was = console.error; console.error = () => {};
  try {
    const w = workers(), t = await aside(w); await t.read('p', 0, { hands: true }); w.made[1].answer({ failed: 'no' }); await later(); assert.equal(w.made[1].ended, true); assert.deepEqual((await t.read('p', 1, { hands: true })).frame, { matrix: [1], hand: null });
    const b = workers(), u = await aside(b); await u.read('p', 0, { hands: true }); b.made[1].answer({ ready: 'hand' }); await later(); const r = u.read('p', 1, { hands: true }); await r; b.made[1].fail(new Error('stopped')); await later(); assert.deepEqual((await u.read('p', 2, { hands: true })).frame, { matrix: [1], hand: null }); assert.equal(b.made.length, 2);
  } finally { console.error = was; }
});
test('without workers the page reads by itself', async () => { const was = console.warn; console.warn = () => {}; try { assert.equal(await readAside({ open() { throw new Error('none'); }, here: () => 'on the page' }), 'on the page'); } finally { console.warn = was; } });
test('the hand gets a small picture of the same shape, never a larger one', () => {
  assert.deepEqual([handSize(1280, 720), handSize(720, 1280), handSize(640, 480), handSize(320, 240)], [[640, 360], [360, 640], [640, 480], [320, 240]]); assert.equal(Math.max(...handSize(1920, 1080)), HAND_PICTURE);
});
