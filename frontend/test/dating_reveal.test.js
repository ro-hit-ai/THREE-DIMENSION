// The face reveal (src/dating/reveal.js, docs/DATING_REVEAL.md): two pages and a stand-in for dating_reveal.py. Nobody learns that the other alone is ready.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FADE, createReveal, fade, oursLeft, soft } from '../src/dating/reveal.js';

const flush = async () => { for (let i = 0; i < 40; i++) await null; };
function two({ photos = [true, true] } = {}) {
  const w = { yes: [null, null], down: false, told: [[], []], pages: [] };
  const state = (i) => { const mine = w.yes[i], other = w.yes[1 - i], both = !!(mine && other); return { mine: !!mine, both, my_photo: photos[i], ...(both && { theirs_how: other }) }; };
  for (const i of [0, 1]) {
    const p = { sent: [], opened: 0, stopped: 0, tick: null, together: true, direct: true, words: [] }; w.pages.push(p);
    p.track = { stop() { p.stopped++; } };
    p.r = createReveal({
      async ask(word, how) {
        p.words.push(word); if (w.down) return null; const had = state(i);
        if (word === 'yes') w.yes[i] = how; if (word === 'no') { w.yes[i] = null; if (had.both) w.yes[1 - i] = null; }
        const s = state(i); w.told[i].push(JSON.stringify(s)); return s;
      },
      camera: async () => { p.opened++; if (p.refuse) throw Object.assign(new Error(), { name: p.refuse }); await p.wait; return { getTracks: () => [p.track], getVideoTracks: () => [p.track] }; },
      send(t) { p.sent.push(t); return !p.noLine; }, together: () => p.together, direct: () => p.direct, setTimer(fn) { p.tick = fn; return 1; }, clearTimer() { p.tick = null; },
    });
    p.next = async () => { const t = p.tick; p.tick = null; t?.(); await flush(); };
    p.ready = async (how) => { await p.r.open(); await p.r.pick(how); await p.r.yes(); await flush(); };
    p.shows = () => p.sent.at(-1) === p.track;
  }
  return Object.assign(w, { a: w.pages[0], b: w.pages[1] });
}

test('the faces come only when both are ready, each in their own way', async () => {
  const { a, b } = two(); await a.ready('camera');
  assert.equal(a.r.state, 'mine'); assert.ok(!a.sent.includes(a.track)); await a.next(); assert.equal(a.r.state, 'mine'); assert.equal(a.r.theirs, null);
  await b.ready('photo'); assert.equal(b.r.state, 'both'); assert.equal(b.r.theirs, 'camera');
  await a.next(); assert.equal(a.r.state, 'both'); assert.equal(a.r.theirs, 'photo'); assert.ok(a.shows()); assert.ok(!b.sent.includes(b.track)); assert.equal(b.opened, 0);
});
test('the other page is told nothing of a yes alone: the same words, the same states', async () => {
  const run = async (first) => { const w = two(); if (first) await w.a.ready('photo'); await w.b.r.open(); await w.b.r.pick('photo'); return [w.told[1], w.b.words, w.b.r.state, w.b.r.why, w.b.r.theirs, w.b.tick]; };
  assert.deepEqual(await run(true), await run(false));
  const w = two(); await w.a.ready('photo'); await w.b.r.open(); w.b.r.stop(); await flush(); assert.equal(w.a.r.state, 'mine'); assert.deepEqual(w.b.words, [undefined], 'Not now before a yes says nothing to anybody');
});
test('back to our avatars, by either, ends it for both and puts the camera off', async () => {
  const { a, b, yes } = two(); await a.ready('camera'); await b.ready('camera'); await a.next(); b.r.stop('You are both avatars again.'); await flush();
  assert.equal(b.stopped, 1); assert.equal(b.sent.at(-1), null); await a.next();
  assert.equal(a.r.state, 'none'); assert.equal(a.stopped, 1); assert.equal(a.sent.at(-1), null); assert.match(a.r.why, /avatars again/); assert.deepEqual(yes, [null, null]);
});
test('one goes, a third comes, or the backend is silent twice: it ends', async () => {
  const w = two(); await w.a.ready('camera'); await w.b.ready('photo'); await w.a.next(); w.a.together = false; w.a.r.check(); assert.equal(w.a.r.state, 'none'); assert.equal(w.a.stopped, 1);
  const v = two(); await v.a.ready('camera'); await v.b.ready('photo'); await v.a.next(); v.down = true; await v.a.next(); assert.equal(v.a.r.state, 'both'); await v.a.next(); assert.equal(v.a.r.state, 'none'); assert.equal(v.a.stopped, 1);
});
test('without a photo there is the camera; without a direct line there is the photo', async () => {
  const { a, b } = two({ photos: [false, true] }); await a.r.open(); await a.r.pick('photo'); assert.equal(a.r.how, null); await a.r.pick('camera'); assert.equal(a.r.how, 'camera');
  b.direct = false; await b.r.open(); await b.r.pick('camera'); assert.equal(b.opened, 0); assert.match(b.r.why, /direct line/); await b.r.pick('photo'); await b.r.yes(); assert.equal(b.r.state, 'mine');
  a.direct = false; a.r.check(); assert.equal(a.r.state, 'none'); assert.equal(a.stopped, 1);
});
test('leaving while the camera opens, or choosing another way, leaves no camera on', async () => {
  const { a } = two(); let open; a.wait = new Promise((r) => { open = r; }); await a.r.open(); const p = a.r.pick('camera'); await flush(); a.r.stop(); open(); await p; assert.equal(a.stopped, 1); assert.equal(a.r.state, 'none'); assert.equal(a.r.stream, null);
  await a.r.open(); await a.r.pick('camera'); await a.r.pick(null); assert.equal(a.stopped, 2); assert.equal(a.r.state, 'choosing');
});
test('no permission is said, and one can choose again', async () => {
  const { a } = two(); a.refuse = 'NotAllowedError'; await a.r.open(); await a.r.pick('camera'); assert.match(a.r.why, /Allow it/); assert.equal(a.r.state, 'choosing'); a.refuse = null; await a.r.pick('camera'); assert.equal(a.r.how, 'camera');
});
test('a no is never overtaken by a keep that was under way', async () => {
  const { a, yes } = two(); await a.ready('photo'); const t = a.tick; a.tick = null; t(); a.r.stop(); await flush(); assert.equal(a.words.at(-1), 'no'); assert.equal(yes[0], null); assert.equal(a.tick, null);
});
test('the fade: only with both pictures there, softly, and back again', () => {
  assert.equal(fade(0, 1, { both: true, ready: false }), 0); let k = 0, t = 0; while (k < 1) { k = fade(k, 0.05, { both: true, ready: true }); t += 0.05; } assert.ok(Math.abs(t - FADE) < 0.11);
  assert.ok(fade(1, 0.1, { both: false }) < 1); assert.equal(fade(0, 0.3, { both: true, ready: true, calm: true }), 1); assert.equal(soft(0), 0); assert.equal(soft(1), 1);
  assert.ok(oursLeft(-0.3, 0.3)); assert.ok(!oursLeft(0.3, -0.3)); assert.ok(oursLeft(null, 0.2));
});
