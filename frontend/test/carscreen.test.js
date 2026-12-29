// The big screen in the car (src/world/carScreen.js) and the car's screen (src/places/car.js SCREEN): the maths, without a browser.
// tools/render-car.mjs checks the driver's view and the screen in one (.github/workflows/render-car.yml).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SHOWS, W, H, createCarScreen, fitInto, wayAhead } from '../src/world/carScreen.js';
import { CAR, SCREEN } from '../src/places/car.js';

test('a video is shown whole and centred on the 16 by 9 screen, whatever its shape', () => {
  assert.deepEqual(fitInto(3840, 2160), [0, 0, W, H], 'a 4K video fills it');
  const [x, y, w, h] = fitInto(1080, 1920); assert.ok(Math.abs(h - H) < 1e-9 && Math.abs(x - (W - w) / 2) < 1e-9 && y === 0, 'an upright one, with black at the sides');
  const [, y2, w2, h2] = fitInto(2400, 1000); assert.ok(Math.abs(w2 - W) < 1e-9 && Math.abs(y2 - (H - h2) / 2) < 1e-9, 'a wide one, with black above and below');
  assert.deepEqual(fitInto(0, 0), [0, 0, W, H]);
});

test('the map shows the way ahead from the car, its front up', () => {
  const ahead = wayAhead([{ x: 0, z: 10 }, { x: 5, z: 10 }], { x: 0, z: 0, yaw: 0 }); // the car looks down +z
  assert.ok(Math.abs(ahead[0][0]) < 1e-9 && Math.abs(ahead[0][1] - 10) < 1e-9, 'straight on is up');
  const turned = wayAhead([{ x: 10, z: 0 }], { x: 0, z: 0, yaw: Math.PI / 2 }); // looking down +x
  assert.ok(Math.abs(turned[0][1] - 10) < 1e-9 && Math.abs(turned[0][0]) < 1e-9, 'whichever way the car faces');
  const side = wayAhead([{ x: 3, z: 0 }], { x: 0, z: 0, yaw: 0 }); assert.ok(side[0][0] < 0, '+x is the car\'s left, drawn on the left');
});

test('the screen stands on the dashboard between the two, 16 by 9, below the eyes, in front of the steering wheel', () => {
  assert.ok(Math.abs(SCREEN.w / SCREEN.h - 16 / 9) < 0.01);
  assert.ok(Math.abs(SCREEN.y - SCREEN.h / 2 - 0.885) < 0.01, 'its foot on the dashboard\'s top');
  assert.ok(SCREEN.y + SCREEN.h / 2 < 1.15, 'its top under a sitting person\'s eyes, so the road shows over it');
  assert.ok(SCREEN.z > 0.44 && SCREEN.z < CAR.front, 'on the dashboard');
  assert.deepEqual(Object.keys(SHOWS), ['map', 'sea', 'beat', 'video']);
});

test('from a car seat the view is wide enough to see the road and, under it, the wheel and the screen, on a phone held upright too', async () => {
  const { frontFov } = await import('../src/world/rideView.js');
  assert.equal(frontFov(16 / 10), 62);
  const across = (fov, aspect) => (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * aspect) * 180) / Math.PI;
  for (const aspect of [0.46, 0.75, 1, 1.78]) assert.ok(across(frontFov(aspect), aspect) >= 63.9 || frontFov(aspect) === 105, `${aspect}: ${frontFov(aspect)}`);
  assert.ok(frontFov(0.1) <= 105);
});

/** A panel and buttons that only remember what was done to them; the videos made are in .videos. */
function dashboard({ refuses = false } = {}) {
  const videos = [], node = (tag) => {
    const on = {}, names = new Set(), n = { tag, kids: [], dataset: {}, style: {}, hidden: false, textContent: '', paused: true, get children() { return n.kids; }, append(...k) { n.kids.push(...k); }, setAttribute() {}, removeAttribute() {}, replaceChildren(...k) { n.kids = k; },
      classList: { add: (c) => names.add(c), remove: (c) => names.delete(c), contains: (c) => names.has(c), toggle: (c, v = !names.has(c)) => (v ? names.add(c) : names.delete(c), v) }, addEventListener(t, f) { (on[t] ??= []).push(f); }, fire(t) { for (const f of on[t] ?? []) f({}); }, click() { n.fire('click'); },
      getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), querySelector: () => null, load() {}, pause() { n.paused = true; },
      play() { if (refuses && !n.muted) return Promise.reject(new Error('quiet first')); n.paused = false; return Promise.resolve(); } };
    if (tag === 'video') videos.push(n); return n;
  };
  const was = globalThis.document; globalThis.document = { createElement: node, createElementNS: (_, t) => node(t) }; URL.createObjectURL = () => 'blob:v'; URL.revokeObjectURL = () => {};
  const trip = node('div'), button = (words, press, name) => { const b = node('button'); b.textContent = words; b.addEventListener('click', press); if (name) b.classList.add(name); return b; };
  const s = createCarScreen({ button, trip, drawn() {}, screen() {} }); s.draw({ car: true });
  return { s, trip, videos, done() { globalThis.document = was; } };
}
const film = { name: 'holiday.webm' }, later = () => new Promise((r) => setTimeout(r));

test('a video plays in the car only: it stops in a place and goes on when we are back', () => {
  const d = dashboard(); d.s.playFile(film); const [v] = d.videos; assert.equal(v.paused, false); assert.equal(v.muted, false);
  d.s.draw({ car: false }); assert.equal(v.paused, true, 'nothing is heard where no button stops it'); assert.equal(d.s.sounds, false); d.s.draw({ car: false }); assert.equal(v.paused, true);
  d.s.draw({ car: true }); assert.equal(v.paused, false); assert.equal(d.videos.length, 1, 'the same video, where it was'); d.s.end(); d.s.draw({ car: false }); d.s.draw({ car: true }); assert.equal(v.paused, true, 'after the ride it is over'); d.done();
});
test('one sound in the car: what was chosen last', () => {
  const d = dashboard(); d.s.tick(0.1, null, 'jazz'); d.s.playFile(film); const [v] = d.videos; d.s.tick(0.1, null, 'jazz'); assert.equal(v.muted, false); assert.equal(d.s.sounds, true, 'the music waits');
  d.s.tick(0.1, null, 'lofi'); assert.equal(v.muted, true, 'another station, whoever chose it'); assert.equal(v.paused, false, 'the picture goes on'); assert.equal(d.s.sounds, false);
  d.s.pick('video'); assert.equal(v.muted, false); assert.equal(d.s.sounds, true); d.s.giveWay(); assert.equal(v.muted, true, 'the same station pressed again');
  d.s.tick(0.1, null, null); assert.equal(v.muted, false, 'the music is off: the video is heard'); d.s.pick(null); assert.equal(d.s.sounds, false, 'without a video the music is never held back'); d.done();
});
test('a browser that wants it quiet first shows the video without its sound, and the music is heard', async () => {
  const d = dashboard({ refuses: true }); d.s.tick(0.1, null, 'jazz'); d.s.playFile(film); await later(); const [v] = d.videos; assert.equal(v.paused, false); assert.equal(v.muted, true); assert.equal(d.s.sounds, false); d.done();
});
test('while the screen is chosen the other buttons of the car make room, as they do for the music', () => {
  const css = fs.readFileSync(new URL('../src/world/world.css', import.meta.url), 'utf8'), d = dashboard(); assert.ok(d.trip.classList.contains('in-car')); d.s.opener.click(); d.s.draw({ car: true }); assert.ok(d.trip.classList.contains('screening'));
  assert.match(css, /\.screening > \.world-foot > button:not\(\.world-screen-open, \.world-back\) \{ display: none; \}/); d.s.draw({ car: false }); assert.ok(!d.trip.classList.contains('screening') && !d.trip.classList.contains('in-car')); d.done();
});
