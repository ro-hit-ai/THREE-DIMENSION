// Video on a date (src/dating/video.js, docs/DATING_VIDEO.md): our picture goes out only while both said yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideo } from '../src/dating/video.js';

const flush = async () => { for (let i = 0; i < 8; i++) await null; };
function setup({ ready = true, alone = true } = {}) {
  const w = { ready, alone, mine: false, other: false, down: false, words: [], sent: [], tick: null, opened: 0, stopped: 0 };
  const track = { stop() { w.stopped++; } }, stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  w.track = track;
  w.video = createVideo({
    async ask(word) {
      w.words.push(word); if (w.down) return null;
      if (word === 'yes') w.mine = true; if (word === 'no') w.mine = w.other = false;
      return { ready: w.ready, mine: w.mine, both: w.mine && w.other };
    },
    camera: async () => { w.opened++; if (w.noCamera) throw Object.assign(new Error(), { name: 'NotAllowedError' }); return stream; },
    send(t) { w.sent.push(t); return true; }, alone: () => w.alone, setTimer(fn) { w.tick = fn; return 1; }, clearTimer() { w.tick = null; },
  });
  w.sees = () => w.sent.at(-1) === track; // whether the other gets our picture now
  w.next = async () => { const t = w.tick; w.tick = null; t(); await flush(); };
  return w;
}
async function on(w) { w.other = true; await w.video.preview(); await w.video.yes(); await flush(); assert.equal(w.video.state, 'on'); }

test('nothing goes out before both said yes', async () => {
  const w = setup();
  await w.video.preview(); assert.equal(w.video.state, 'preview'); assert.ok(!w.sent.includes(w.track));
  await w.video.yes(); assert.equal(w.video.state, 'waiting'); await w.next(); assert.ok(!w.sent.includes(w.track));
  w.other = true; await w.next(); assert.equal(w.video.state, 'on'); assert.ok(w.sees());
});
test('before the photo step the camera is not even opened', async () => {
  const w = setup({ ready: false });
  await w.video.preview(); assert.equal(w.opened, 0); assert.match(w.video.why, /after your photos/); assert.equal(w.video.state, 'off');
});
test('off stops the camera and says so; when the other ends it, ours ends too', async () => {
  const a = setup(); await on(a); a.video.stop();
  assert.ok(!a.sees()); assert.equal(a.stopped, 1); assert.equal(a.words.at(-1), 'no'); assert.equal(a.tick, null);
  const b = setup(); await on(b); b.other = false; await b.next();
  assert.equal(b.video.state, 'off'); assert.ok(!b.sees()); assert.equal(b.stopped, 1); assert.match(b.video.why, /both say yes again/);
});
test('it ends when the photos are hidden, a third comes in, or the backend is silent twice', async () => {
  const a = setup(); await on(a); a.ready = false; await a.next(); assert.equal(a.video.state, 'off'); assert.ok(!a.sees());
  const b = setup(); await on(b); b.alone = false; b.video.check(); assert.equal(b.video.state, 'off'); assert.ok(!b.sees());
  const c = setup(); await on(c); c.down = true; await c.next(); assert.equal(c.video.state, 'on'); await c.next(); assert.equal(c.video.state, 'off'); assert.equal(c.stopped, 1);
});
test('leaving while the camera opens, or while an answer is on its way, leaves nothing running', async () => {
  const a = setup(); const p = a.video.preview(); await null; await null; a.video.stop(); await p; assert.equal(a.video.state, 'off'); assert.equal(a.opened, a.stopped);
  const b = setup(); await on(b); const t = b.tick; t(); b.video.stop(); await flush(); assert.equal(b.video.state, 'off'); assert.equal(b.tick, null); assert.ok(!b.sees());
});
test('no permission: said, and it can be tried again', async () => {
  const w = setup(); w.noCamera = true; await w.video.preview(); assert.match(w.video.why, /Allow it/);
  w.noCamera = false; await w.video.preview(); assert.equal(w.video.state, 'preview');
});
