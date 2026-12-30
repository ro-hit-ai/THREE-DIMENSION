// The Memory Jar (docs/MEMORY_JAR.md): who is the person in a photo and how deep they are, the room behind them, what the jar keeps, shaking, and the picture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { CANON } from '../src/tryon/faceCanon.js';
import { MOST, createJar, when } from '../src/wonders/jar/keep.js';
import { reliefShape } from '../src/wonders/jar/moment.js';
import { jarPlace, spot } from '../src/wonders/jar/place.js';
import { DEEP, H, W, behind, cropOf, faceOf, shapeOf, skullOf, spread } from '../src/wonders/jar/shape.js';
import { frameOf } from '../src/wonders/jar/snap.js';
import { createShake, listenShake } from '../src/wonders/jar/shake.js';

/** The tracker's points for a face of this width at x, y: the canonical face, seen from the front. */
const marks = (x, y, w, lean = 0) => { const k = w / 15.2, out = []; for (let i = 0; i < CANON.points.length; i += 3) { const [a, b, c] = CANON.points.slice(i, i + 3), u = a * k, v = -b * k; out.push({ x: x + u * Math.cos(lean) - v * Math.sin(lean), y: y + u * Math.sin(lean) + v * Math.cos(lean), z: -c * k }); } return out; };
/** A photo W x H: a room in one colour, a head with hair and a shirt. */
function photo(x, y, w, { room = [90, 120, 160], hair = [50, 35, 30], skin = [210, 160, 130], shirt = [170, 50, 60] } = {}) {
  const p = new Uint8ClampedArray(4 * W * H), who = new Uint8Array(W * H); let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 8;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { const dx = u - x, dy = v - y; let c = room; if (Math.hypot(dx / (0.62 * w), (dy + 0.2 * w) / (0.85 * w)) < 1) c = hair; if (Math.hypot(dx / (0.5 * w), dy / (0.65 * w)) < 1) c = skin; if (Math.abs(dx) < 0.28 * w && dy > 0 && dy < 1.1 * w) c = skin; if (dy > 0.95 * w && Math.abs(dx) < Math.min(1.25 * w, 0.4 * w + (dy - 0.95 * w) * 1.6)) c = shirt; const i = v * W + u; who[i] = c === room ? 0 : 1; for (let q = 0; q < 3; q++) p[4 * i + q] = c[q] + r(); p[4 * i + 3] = 255; } return { p, who };
}
const same = (mask, who) => { let both = 0, any = 0; for (let i = 0; i < who.length; i++) { const a = mask[i] > 127; if (a && who[i]) both++; if (a || who[i]) any++; } return both / any; };

test('the part of a photo that is kept is 3 to 4, inside the photo, with the face in it, in metres', () => {
  for (const [w, h, x, y, f] of [[1080, 1920, 540, 700, 330], [1280, 720, 640, 330, 170], [1280, 720, 90, 100, 150], [480, 640, 400, 500, 160]]) { const c = cropOf(w, h, marks(x, y, f)); assert.ok(Math.abs(c.w / c.h - 0.75) < 1e-9); assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= w + 1e-6 && c.y + c.h <= h + 1e-6); assert.ok(x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h); assert.ok(c.tall > 0.25 && c.tall < 1.2, String(c.tall)); }
  assert.equal(cropOf(1080, 1920, marks(540, 700, 10)), null, 'too small'); assert.equal(cropOf(1080, 1920, marks(-300, 700, 300)), null, 'outside'); assert.equal(cropOf(1080, 1920, []), null); assert.equal(faceOf([{ x: NaN }]), null);
});

test('the person is told from the room, also in clothes near its colour, with a leaning head, or in a busy room', () => {
  for (const [name, x, y, w, how, lean] of [['plain', 48, 50, 26, {}, 0], ['aside', 34, 44, 22, {}, 0], ['dark room', 48, 50, 26, { room: [30, 34, 50] }, 0.1], ['pale', 50, 50, 28, { room: [215, 210, 200], hair: [120, 90, 60] }, 0], ['near', 48, 50, 26, { room: [90, 120, 160], shirt: [110, 105, 130] }, 0]]) { const { p, who } = photo(x, y, w, how), { mask } = shapeOf(p, marks(x, y, w, lean), 0.55), k = same(mask, who); assert.ok(k > 0.85, `${name}: ${k.toFixed(2)}`); assert.ok(mask[0] < 40 && mask[W - 1] < 40); }
});

/** Somebody with high and wide shoulders, as our own avatar has them: beside the chin already, when near. */
function broad(x, y, w, { room = [216, 214, 208], hair = [40, 32, 30], cloth = [44, 38, 48], high = 0.72, wide = 1.75, long = 0 } = {}) {
  const { p, who } = photo(x, y, w, { room, hair, skin: [205, 155, 125], shirt: room }), kind = new Uint8Array(W * H); let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 9;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { const i = v * W + u, dx = Math.abs(u - x), dy = v - y, face = Math.hypot(dx / (0.5 * w), dy / (0.65 * w)) < 1, neck = dx < 0.28 * w && dy > 0 && dy < 1.05 * w; let c = null;
    if (!face && !neck && dy > high * w && dx < Math.min(wide * w, 0.35 * w + (dy - high * w) * 7)) { c = cloth; kind[i] = 2; } if (!face && long && dy > -0.2 * w && dy < long * w && dx > 0.3 * w && dx < 0.72 * w) { c = hair; kind[i] = 1; } if (c) for (let q = 0; q < 3; q++) p[4 * i + q] = c[q] + r(); else kind[i] = who[i] && p[4 * i] < hair[0] + 12 && !face && !neck ? 1 : face || neck ? 3 : 0; }
  return { p, kind };
}
test('high, wide shoulders and dark hair stay with the person, before a light, a purple and a dark wall, near, and with long hair', () => {
  for (const [name, w, how] of [['light wall', 24, {}], ['near', 30, { high: 0.66, wide: 1.9 }], ['evening', 24, { room: [70, 48, 92] }], ['white shirt, dark room', 24, { room: [48, 50, 60], cloth: [236, 230, 222] }], ['long hair', 24, { long: 1.8 }], ['narrow', 24, { wide: 1.05, high: 0.95 }]]) {
    const { p, kind } = broad(48, 50, w, how), { mask } = shapeOf(p, marks(48, 50, w), 0.6), all = [0, 0, 0, 0], wrong = [0, 0, 0, 0]; for (let i = 0; i < kind.length; i++) { all[kind[i]]++; if (mask[i] > 127 !== kind[i] > 0) wrong[kind[i]]++; }
    const [room, hair, cloth] = wrong.map((x, k) => x / all[k]); assert.ok(hair < 0.05 && cloth < 0.05 && room < 0.05, `${name}: hair ${hair.toFixed(2)}, clothes ${cloth.toFixed(2)}, room ${room.toFixed(2)}`);
  }
});

test('a turned head: the hair behind it, a ponytail and the shoulder on that side are the person too', () => {
  for (const to of [0.55, -0.55]) { const x = 50, y = 48, w = 24, k = w / 15.2, at = []; for (let i = 0; i < CANON.points.length; i += 3) { const [a, b, c] = CANON.points.slice(i, i + 3); at.push({ x: x + k * (a * Math.cos(to) + (c + 2) * Math.sin(to)), y: y - b * k, z: -k * (-a * Math.sin(to) + (c + 2) * Math.cos(to)) }); }
    const s = skullOf(at), back = -Math.sign(to); assert.ok(Math.sign(s.turn) === Math.sign(to) && (s.x - faceOf(at).x) * back > 1, 'the head is behind the face'); const { p, who } = photo(x, y, w), r = [50, 35, 30]; for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { const i = v * W + u; if (who[i]) continue; const a = u - x - back * 0.3 * w, tail = Math.abs(u - x - back * 0.85 * w) < 0.17 * w && v > y - 0.4 * w && v < y + 0.9 * w; if (Math.hypot(a / (0.72 * w), (v - y + 0.25 * w) / (0.8 * w)) < 1 || tail) { who[i] = 1; for (let q = 0; q < 3; q++) p[4 * i + q] = r[q] + (u % 3); } }
    const { mask } = shapeOf(p, at, 0.55), got = same(mask, who); assert.ok(got > 0.88, `${to}: ${got.toFixed(2)}`); let lost = 0, hair = 0; for (let v = Math.round(y - 0.9 * w); v < y + 0.8 * w; v++) for (let u = 0; u < W; u++) { const i = v * W + u; if (who[i] && p[4 * i] < 70) { hair++; if (mask[i] < 100) lost++; } } assert.ok(lost / hair < 0.08, `hair lost: ${(lost / hair).toFixed(2)}`); }
  assert.ok(Math.abs(skullOf(marks(48, 50, 26)).turn) < 0.05, 'from the front there is no turn');
});

test('an avatar with a lifted arm is kept with its hand; one that stands still as before', () => {
  const wide = 3, m = wide / H, look = (...boxes) => { const s = new Uint8Array(W * H); for (const [a, b, c, d] of boxes) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5 - W / 2) * m, v = (H / 2 - y - 0.5) * m; if (u > a && u < b && v > c && v < d) s[y * W + x] = 255; } return s; }, body = [[-0.1, 0.1, -0.15, 0.15], [-0.25, 0.25, -1.4, -0.15]], still = frameOf(look(...body), wide);
  assert.ok(Math.abs(still.tall - 0.98) < 1e-9 && still.x === 0); assert.ok(Math.abs(still.y + 0.17) < 1e-9);
  for (const arm of [[-0.75, -0.25, -0.35, 0.2], [0.25, 0.6, -0.35, 0.5], [-0.35, -0.2, -0.3, 0.55]]) { const f = frameOf(look(...body, arm), wide), half = f.tall * 0.375; assert.ok(f.x - half < Math.min(arm[0], -0.25) && f.x + half > Math.max(arm[1], 0.25) && f.y + f.tall / 2 > arm[3], JSON.stringify([arm, f])); assert.ok(Math.abs(f.y - f.tall / 2 + 0.66) < 1e-9, 'the foot of the picture stays'); } assert.deepEqual(frameOf(new Uint8Array(W * H)).x, 0, 'nothing seen');
});

test('the nose stands out most, the face is rounder than flat, nothing is beyond its measure', () => {
  const { p } = photo(48, 50, 26), m = marks(48, 50, 26), { depth } = shapeOf(p, m, 0.6), at = (i) => (depth[Math.round(m[i].y - 0.5) * W + Math.round(m[i].x - 0.5)] / 255) * DEEP; const nose = at(1); assert.ok(nose > at(50) + 0.015 && nose > at(280) + 0.015 && nose > at(152)); assert.ok(at(50) > at(234) && at(280) > at(454)); assert.ok(nose > 0.05 && nose < 0.3, String(nose)); assert.ok(Math.max(...depth) <= 255);
});

test('the rim keeps its depth outside of the person, for a little way', () => {
  const mask = new Uint8Array(W * H), depth = new Uint8Array(W * H); for (let y = 30; y < 90; y++) for (let x = 30; x < 60; x++) { mask[y * W + x] = 255; depth[y * W + x] = 100; } const d = spread(depth, mask); assert.equal(d[60 * W + 45], 100); assert.equal(d[60 * W + 27], 100); assert.equal(d[60 * W + 5], 0); assert.equal(depth[60 * W + 27], 0, 'the one given is as it was');
});

test('the room without the person has none of their colours, and is as it was elsewhere', () => {
  const { p, who } = photo(48, 50, 26), b = behind(p, who.map((x) => 255 * x)); assert.equal(b.w, W / 2); assert.equal(b.h, H / 2); for (let i = 0; i < b.w * b.h; i++) for (const [q, c] of [[0, 90], [1, 120], [2, 160]]) assert.ok(Math.abs(b.rgba[4 * i + q] - c) < 9, `${i}: ${b.rgba[4 * i + q]}`); const all = behind(p, new Uint8Array(W * H).fill(255)); assert.ok(all.rgba.every(Number.isFinite));
});

const store = () => { const m = new Map(); return { m, all: async () => [...m.values()], get: async (k) => m.get(k), put: async (k, v) => (m.set(k, v), true), remove: async (k) => m.delete(k) }; }, moment = (more = {}) => ({ tall: 0.6, from: 'mirror', picture: { size: 3 }, mask: new Uint8Array(W * H), depth: new Uint8Array(W * H), ...more });
test('the jar keeps moments in their order, lets one go, says when it is full or cannot keep, and leaves out what is broken', async () => {
  let t = 1000; const s = store(), j = createJar({ store: s, now: () => (t += 60000) }), a = await j.add(moment()), b = await j.add(moment()); assert.ok(a.ok && b.ok && a.id !== b.id); assert.deepEqual((await j.all()).map((m) => m.id), [a.id, b.id]); s.m.set('x', { id: 'x' }); s.m.set('y', null); assert.equal((await j.all()).length, 2); s.m.delete('x'); s.m.delete('y'); await j.remove(a.id); assert.deepEqual((await j.all()).map((m) => m.id), [b.id]);
  assert.match((await j.add(moment({ tall: NaN }))).why, /could not/); while ((await j.add(moment())).ok); assert.equal(s.m.size, MOST); assert.match((await j.add(moment())).why, /full/); const no = await createJar({ store: { ...store(), put: async () => false } }).add(moment()); assert.equal(no.ok, false); assert.match(no.why, /private window/);
});
test('a moment says when it was', () => { const now = new Date(2026, 11, 30, 15, 0).getTime(), at = (...d) => when(new Date(...d).getTime(), now, 'en-GB'); assert.equal(at(2026, 11, 30, 14, 20), 'Today, 14:20'); assert.equal(at(2026, 11, 29, 23, 59), 'Yesterday, 23:59'); assert.equal(at(2026, 4, 3, 9, 5), '3 May, 09:05'); assert.equal(at(2025, 4, 3, 9, 5), '3 May 2025, 09:05'); });

test('shaking is a shake; walking, turning the phone or putting it down is not', () => {
  const run = (f, s = 4) => { const k = createShake(); let n = 0; for (let t = 0; t < s; t += 1 / 60) if (k.read(...f(t), t)) n++; return n; }; const TAU = 2 * Math.PI;
  assert.equal(run((t) => [16 * Math.sin(TAU * 4 * t), 9.8, 2]), 3, 'once, and again only after a while'); assert.ok(run((t) => [3, 9.8 + 20 * Math.sin(TAU * 3 * t), 0], 1.4) === 1); assert.equal(run((t) => [1.5 * Math.sin(TAU * t), 9.8 + 4 * Math.sin(TAU * 2 * t), 1]), 0, 'walking'); assert.equal(run((t) => [9.8 * Math.sin(t), 9.8 * Math.cos(t), 0]), 0, 'turning'); assert.equal(run((t) => [0, t > 1 && t < 1.05 ? 40 : 9.8, 0]), 0, 'put down'); const k = createShake(); assert.equal(k.read(null, 1, 2, 0), false);
});
test('the phone is listened to only when it can be, and an iPhone is asked first', async () => {
  const w = (E, more = {}) => { const on = new Set(); return { DeviceMotionEvent: E, isSecureContext: true, navigator: { maxTouchPoints: 5 }, addEventListener: (n) => on.add(n), removeEventListener: (n) => on.delete(n), on, ...more }; }; const plain = w(class {}), l = listenShake(() => {}, plain); assert.equal(l.need, false); assert.equal(await l.start(), true); assert.ok(plain.on.has('devicemotion')); l.stop(); assert.equal(plain.on.size, 0);
  for (const [answer, ok] of [['granted', true], ['denied', false]]) { const E = class { static async requestPermission() { return answer; } }, x = w(E), m = listenShake(() => {}, x); assert.equal(m.need, true); assert.equal(await m.start(), ok); assert.equal(m.on, ok); } assert.equal(await listenShake(() => {}, w(undefined)).start(), false); assert.equal(listenShake(() => {}, w(class {}, { isSecureContext: false })).able, false); assert.equal(listenShake(() => {}, w(class {}, { navigator: { maxTouchPoints: 0 } })).able, false);
});

test('the relief is as deep as measured, and in the right proportion when it is drawn larger', () => {
  const m = { tall: 0.5, depth: new Uint8Array(W * H).fill(255) }; for (const [tall, step] of [[0.5, 1], [2, 4]]) { const g = reliefShape(m, tall, step); g.computeBoundingBox(); assert.ok(Math.abs(g.boundingBox.max.z - DEEP * (tall / 0.5)) < 1e-6); assert.ok(Math.abs(g.boundingBox.max.y - tall / 2) < 1e-6); assert.ok(g.attributes.position.array.every(Number.isFinite)); g.dispose(); }
});
test('every moment has a place inside the glass, and none is before the chosen one', () => { for (let i = 0; i < MOST; i++) { const [x, y, z] = spot(i); assert.ok(Math.hypot(x, z) + 0.066 < 0.235, String(i)); assert.ok(y > 0.08 && y < 0.46); assert.ok(z < 0); } });
test('the room with the jar: nothing is left behind, also when it is empty', () => {
  const p = jarPlace({ calm: () => true }), kept = new Set(); p.group.traverse((o) => { if (o.geometry) { if (!o.isSprite) kept.add(o.geometry); for (const m of [o.material].flat()) kept.add(m); } }); p.fill([]); p.choose(null); p.rattle(); p.dive(1); for (let i = 0; i < 30; i++) p.update(1 / 30); assert.equal(p.where('x'), null); assert.ok(p.group.getObjectByName('jar')); let gone = 0; for (const x of kept) x.addEventListener('dispose', () => gone++); p.dispose(); assert.equal(gone, kept.size);
});

test('a photo gets into the jar only by the button, and nothing of it leaves the device', () => {
  for (const f of fs.readdirSync(new URL('../src/wonders/jar/', import.meta.url))) assert.doesNotMatch(fs.readFileSync(new URL(`../src/wonders/jar/${f}`, import.meta.url), 'utf8'), /fetch\(|XMLHttp|WebSocket|sendBeacon|getUserMedia/, f);
  const app = fs.readFileSync(new URL('../src/tryon/app.js', import.meta.url), 'utf8'); assert.equal(app.match(/putInJar\(/g).length, 1); assert.equal(app.match(/keepInJar\b/g).length >= 2, true); assert.match(app, /\$\('mm-jar'\)\.addEventListener\('click', keepInJar\)/);
});
