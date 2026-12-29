// The big screen in the car (src/world/carScreen.js) and the car's screen (src/places/car.js SCREEN): the maths, without a browser.
// tools/render-car.mjs checks the driver's view and the screen in one (.github/workflows/render-car.yml).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs';
import { SHOWS, STREETS, W, H, createCarScreen, fitInto, wayAhead } from '../src/world/carScreen.js';
import { createRide } from '../src/world/ride.js';
import { START, onRoad } from '../src/world/roads.js';
import { CAR, SCREEN } from '../src/places/car.js';

test('a video is shown whole and centred on the 16 by 9 screen, whatever its shape', () => {
  assert.deepEqual(fitInto(3840, 2160), [0, 0, W, H], 'a 4K video fills it');
  const [x, y, w, h] = fitInto(1080, 1920); assert.ok(Math.abs(h - H) < 1e-9 && Math.abs(x - (W - w) / 2) < 1e-9 && y === 0, 'an upright one, with black at the sides');
  const [, y2, w2, h2] = fitInto(2400, 1000); assert.ok(Math.abs(w2 - W) < 1e-9 && Math.abs(y2 - (H - h2) / 2) < 1e-9, 'a wide one, with black above and below');
  assert.deepEqual(fitInto(0, 0), [0, 0, W, H]);
});

test('the map shows the way ahead from the car, its front up', () => {
  const ahead = wayAhead([[0, 10], [5, 10]], { x: 0, z: 0, yaw: 0 }); // the car looks down +z
  assert.ok(Math.abs(ahead[0][0]) < 1e-9 && Math.abs(ahead[0][1] - 10) < 1e-9, 'straight on is up');
  const turned = wayAhead([[10, 0]], { x: 0, z: 0, yaw: Math.PI / 2 }); // looking down +x
  assert.ok(Math.abs(turned[0][1] - 10) < 1e-9 && Math.abs(turned[0][0]) < 1e-9, 'whichever way the car faces');
  const side = wayAhead([[3, 0]], { x: 0, z: 0, yaw: 0 }); assert.ok(side[0][0] < 0, '+x is the car\'s left, drawn on the left');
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
  for (const aspect of [0.46, 0.75, 1, 1.78]) assert.ok(across(frontFov(aspect), aspect) >= 68.9 || frontFov(aspect) === 114, `${aspect}: ${frontFov(aspect)}`);
  assert.ok(frontFov(0.1) <= 114);
});

test('the map understands the way of a real ride: a distance and a route, from the start and after driving', () => {
  const ride = createRide({ first: true, start: START, onRoad, send() {} });
  const seen = () => { const w = ride.way(), pts = wayAhead(w.points, ride.car); assert.ok(pts.length > 1 && pts.flat().every(Number.isFinite), JSON.stringify(pts)); const far = pts.reduce((n, p, i) => n + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0); assert.ok(far > 1 && Math.abs(far - w.far) < 1e-6, `${far} m on the map, ${w.far} m on the road`); return far; };
  const first = seen(); for (let i = 0; i < 120; i++) ride.tick(1 / 60, [0, -1]); assert.ok(seen() < first, 'nearer after driving');
});

test('all of the big screen is in the picture from either front seat, upright phones included; a wide window looks straight ahead', async () => {
  const { frontFov, frontTurn } = await import('../src/world/rideView.js'), z = 0.5 - 0.65;
  for (const x of [-0.36, 0.36]) for (const y of [1.04, 1.1, 1.18]) for (const aspect of [0.42, 0.46, 0.5, 0.56, 0.75, 1, 1.6, 2.2]) {
    const turn = frontTurn(aspect, { x, y, z }), camera = new THREE.PerspectiveCamera(frontFov(aspect), aspect, 0.01, 50), eye = new THREE.Vector3(x, y, z), way = -Math.sign(x) * turn;
    camera.position.copy(eye); camera.lookAt(eye.clone().add(new THREE.Vector3(6 * Math.sin(way), -1.25, 6 * Math.cos(way)))); camera.updateMatrixWorld();
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = new THREE.Vector3((a * SCREEN.w) / 2, SCREEN.y + (b * SCREEN.h) / 2, SCREEN.z).project(camera); assert.ok(Math.abs(p.x) <= 0.96 && Math.abs(p.y) <= 0.96, `${aspect} from ${x}, ${y}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`); }
    if (aspect >= 1.6) assert.ok(turn < 0.01, `${aspect}: ${turn}`); else assert.ok(turn < 0.2, `${aspect}: ${turn}`);
  }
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
  const on = { texture: null }, s = createCarScreen({ button, trip, drawn() {}, screen(t) { on.texture = t; } }); s.draw({ car: true });
  return { s, trip, videos, on, done() { globalThis.document = was; } };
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

test('the map goes to the graphics chip only when there is something new on it; the sea moves on', () => {
  const d = dashboard(), car = { x: 0, z: 0, yaw: 0 }, ride = { car, way: () => ({ points: [[0, 0], [0, 40]] }) }, sent = (s, each) => { const was = d.on.texture.version; for (let i = 0; i < s * 60; i++) { each?.(); d.s.tick(1 / 60, ride); } return d.on.texture.version - was; };
  d.s.pick('map'); assert.ok(sent(1) >= 1); assert.ok(sent(5) <= 1, 'the car stands: nothing, or a new minute'); const n = sent(2, () => { car.z += 8 / 60; }); assert.ok(n >= 15 && n <= 21, `it drives: ${n}`);
  car.yaw += 0.1; assert.equal(sent(0.5), 1, 'it turned'); d.s.pick('sea'); assert.ok(sent(2) > 25); assert.ok(d.s.canvas.width / d.s.canvas.height === W / H && d.s.canvas.width === 960); d.done();
});
test('on a laptop the panel stands on the other side in the driver’s seat, clear of the big screen, unless the round pad is there', () => {
  const css = fs.readFileSync(new URL('../src/world/world.css', import.meta.url), 'utf8'), page = fs.readFileSync(new URL('../src/world/index.js', import.meta.url), 'utf8');
  assert.match(css, /@media \(min-width: 900px\) and \(orientation: landscape\) \{[^\n]*\.world-trip\.driving\.beside:has\(~ \.world-pad\[hidden\]\) \{ left: auto; right: 16px; \}/); assert.match(page, /toggle\('beside', !!\(car && drive\.front && drive\.ride\?\.driving\)\)/);
});
test('the streets on the car’s map are the ones one drives on', async () => {
  const { onRoad } = await import('../src/world/roads.js'); assert.equal(STREETS.length, 3);
  for (const s of STREETS) s.forEach(([x, z], i) => { assert.deepEqual(onRoad(x, z).map((v) => +v.toFixed(6)), [x, z].map((v) => +v.toFixed(6))); if (i && s.length > 2) { const [a, b] = s[i - 1], m = [(a + x) / 2, (b + z) / 2]; assert.deepEqual(onRoad(...m), m, 'and between two points'); } });
});
