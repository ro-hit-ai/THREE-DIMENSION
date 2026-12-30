// The Second Shadow (docs/SECOND_SHADOW.md): one's outline before a camera, the order of the tale, the film of the last seconds, and the picture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { outlineFilm } from '../src/wonders/shadow/film.js';
import { H, W, createOutline, overlap } from '../src/wonders/shadow/outline.js';
import { shadowPlace } from '../src/wonders/shadow/place.js';
import { NEED, ROUNDS, SPOTS, THINGS, TRICKS, createTale } from '../src/wonders/shadow/tale.js';

const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** A picture: a patterned room, with somebody in it (x: 0..1) or nobody; bright: how the camera has set itself; by: how far it was moved. */
function picture({ x = null, bright = 1, by = 0, r = dice(5) } = {}) {
  const p = new Uint8ClampedArray(4 * W * H); for (let i = 0; i < W * H; i++) { const u = i % W, v = Math.floor(i / W), at = u + by; let c = [120 + 40 * Math.sin(at / 5), 130 + 30 * Math.sin(v / 7), 110 + 25 * Math.cos(at / 9)];
    if (x !== null) { const cx = x * W; if (((u - cx) / 8) ** 2 + ((v - 30) / 11) ** 2 < 1) c = [205, 150, 120]; else if (v > 38 && Math.abs(u - cx) < 15) c = [40, 50, 110]; } for (let k = 0; k < 3; k++) p[4 * i + k] = c[k] * bright + 4 * (r() - 0.5); p[4 * i + 3] = 255; } return p;
}
const learnt = () => { const o = createOutline(); for (let i = 0; i < 20 && o.learn(picture({ r: dice(i + 2) })) !== 'ready'; i++); assert.ok(o.ready); return o; };
const look = (o, how) => { let r; for (let i = 0; i < 8; i++) r = o.read(picture(how)); return r; };

test('the empty room has no shadow; who steps into it has one, at their place, also when the camera sets itself brighter or darker', () => {
  const o = learnt(); let r = look(o); assert.equal(r.head, null); assert.ok(r.much < 0.01 && !r.moved);
  for (const how of [{ x: 0.5 }, { x: 0.35 }, { x: 0.6, bright: 0.85 }, { x: 0.5, bright: 1.12 }]) { r = look(o, how); assert.ok(Math.abs(r.head[0] - how.x) < 0.05, JSON.stringify([how, r.head])); assert.ok(Math.abs(r.head[1] - 0.29) < 0.08, String(r.head[1])); assert.ok(r.much > 0.17 && r.much < 0.36, String(r.much)); assert.ok(r.mask[60 * W + Math.round(how.x * W)] > 200); assert.ok(r.mask[60 * W + 1] < 60); assert.equal(r.moved, false); }
});

test('a camera that is moved is noticed, while the room is learnt and afterwards; one can begin anew', () => {
  const o = createOutline(); assert.equal(o.learn(picture()), 'more'); assert.equal(o.learn(picture({ x: 0.4 })), 'moved'); assert.equal(o.ready, false); const l = learnt(); assert.equal(look(l, { by: 9 }).moved, true); l.forget(); assert.equal(l.ready, false);
});

test('two outlines cover each other wholly, partly or not at all', () => {
  const o = learnt(), a = Uint8Array.from(look(o, { x: 0.5 }).mask), b = Uint8Array.from(look(o, { x: 0.6 }).mask); assert.equal(overlap(a, a), 1); assert.ok(overlap(a, b) < 0.75); assert.ok(overlap(b, a, 0.1) > 0.9, 'moved by as much as it stands aside'); assert.equal(overlap(new Uint8Array(W * H), new Uint8Array(W * H)), 0);
});

test('it copies, comes loose, points, runs and is caught, three times, and each time at another thing', () => {
  for (let seed = 1; seed < 30; seed++) {
    const heard = [], on = Object.fromEntries(['loose', 'points', 'found', 'runs', 'slips', 'caught', 'copies', 'end'].map((k) => [k, (a) => heard.push([k, a?.id ?? a])])), t = createTale({ on, random: dice(seed) }), go = (s) => { for (let i = 0; i < s * 20; i++) t.tick(1 / 20); };
    for (let r = 0; r < ROUNDS; r++) {
      assert.equal(t.phase, 'copy'); assert.equal(t.pick('clock'), null); t.did(); t.did(); go(1); assert.equal(t.phase, 'copy', 'not at once'); go(2.6); assert.equal(t.phase, 'loose'); assert.equal(t.points, false); assert.equal(t.pick(t.thing), null, 'not before it points'); go(5); assert.ok(t.points);
      const other = THINGS.find((x) => x.id !== t.thing && !t.found.includes(x.id)).id; assert.equal(t.pick(other), 'no'); assert.ok(t.points); assert.equal(t.pick('nothing'), null); assert.equal(t.pick(t.thing), 'found'); go(3.6); assert.equal(t.phase, 'run');
      for (let n = 1; n <= NEED[r]; n++) { while (t.rests) t.tick(1 / 20); assert.equal(t.grab(), 'missed'); while (!t.rests) t.tick(1 / 20); assert.equal(t.grab(), n < NEED[r] ? 'slips' : 'caught'); } assert.equal(t.grab(), null); go(2.6);
    }
    assert.equal(t.phase, 'end'); assert.equal(new Set(t.found).size, ROUNDS); assert.deepEqual(heard.filter(([k]) => k === 'loose').map(([, a]) => a), TRICKS); assert.equal(heard.filter(([k]) => k === 'points').length, ROUNDS); assert.equal(heard.at(-1)[0], 'end'); t.tick(1); assert.equal(t.phase, 'end');
  }
});

test('who does nothing still sees it come loose; it hides in another place each time', () => {
  const t = createTale({ random: dice(3) }), go = (s) => { for (let i = 0; i < s * 20; i++) t.tick(1 / 20); }; go(14.2); assert.equal(t.phase, 'loose'); go(5); t.pick(t.thing); go(3.6); while (!t.rests) t.tick(1 / 20); let was = t.spot; for (let i = 0; i < 40; i++) { while (t.rests) t.tick(1 / 20); assert.notEqual(t.spot, was); was = t.spot; while (!t.rests) t.tick(1 / 20); }
});

test('before a camera it needs somebody in the picture, and is caught by standing as it stands, for a moment', () => {
  const t = createTale({ random: dice(7) }), go = (s, how) => { for (let i = 0; i < s * 20; i++) t.tick(1 / 20, how); }; go(40, { seen: false }); assert.equal(t.phase, 'copy'); go(6.2, { seen: true }); assert.equal(t.phase, 'loose'); go(5, { seen: true }); t.pick(t.thing); go(3.6, { seen: true }); assert.equal(t.phase, 'run'); while (!t.rests) t.tick(1 / 20, { seen: true });
  go(0.3, { seen: true, like: 0.9 }); assert.equal(t.phase, 'run'); go(0.1, { seen: true, like: 0.2 }); go(0.3, { seen: true, like: 0.9 }); assert.equal(t.phase, 'run'); go(0.3, { seen: true, like: 0.9 }); assert.equal(t.phase, 'caught');
});

test('the film keeps the last four seconds and no more, the right way up, and lets go of all of it', () => {
  const f = outlineFilm(), m = new Uint8Array(W * H); assert.equal(f.film.before(0), null); for (let n = 1; n <= 100; n++) { m.fill(n); m[0] = 255; f.put(m, [0.5, 0.25], 0.1, true); } assert.equal(f.film.all.length, 48); const px = (x) => x.tex.image.data[0]; assert.equal(px(f.film.before(0)), 100); assert.equal(px(f.film.before(1)), 88); assert.equal(px(f.film.before(99)), 53);
  assert.equal(f.live.tex.image.data[(H - 1) * W], 255, 'the top row is the last'); assert.deepEqual(f.live.head, [0.5, 0.75]); f.put(m, null, 0.1, false); assert.equal(px(f.film.before(0)), 100); let gone = 0; for (const x of [f.live, ...f.film.all]) x.tex.addEventListener('dispose', () => gone++); f.dispose(); assert.equal(gone, 49); f.film.clear(); assert.equal(f.film.before(0), null);
});

test('the attic: every thing is on the wall, it can point at each, all numbers stay numbers, and nothing is left behind', () => {
  let calm = false; const p = shadowPlace({ calm: () => calm }); let calls = 0; const kept = new Set(); p.group.traverse((o) => { if (o.geometry) { if (o.visible) calls++; if (!o.isSprite) kept.add(o.geometry); /* sprites share one of three.js */ for (const m of [o.material].flat()) kept.add(m); } }); assert.ok(calls < 60, String(calls)); for (const t of THINGS) assert.ok(p.group.getObjectByName(t.id), t.id);
  const shade = p.group.getObjectByName('shadow that lives'), u = shade.material.uniforms; for (const t of THINGS) { p.point(t.at); for (let i = 0; i < 90; i++) p.update(1 / 30); assert.ok(Math.hypot(u.armTo.value.x - t.at[0], u.armTo.value.y - t.at[1]) < 0.35, t.id); assert.ok(u.arm.value > 0.95); } p.point(null);
  for (const [x, y, k] of SPOTS) { calm = !calm; Object.assign(p.want, { x, y, w: k, h: k }); p.lit('bell'); p.shake('key'); for (let i = 0; i < 90; i++) p.update(1 / 30); assert.ok(Math.abs(p.middle[0] - x) < 0.02); } p.shake('nothing'); p.dim(); for (const v of Object.values(u)) for (const n of [v.value].flat()) if (typeof n === 'number') assert.ok(Number.isFinite(n));
  let gone = 0; for (const x of kept) x.addEventListener('dispose', () => gone++); p.dispose(); assert.equal(gone, kept.size); assert.ok(p.group instanceof THREE.Group);
});

test('the camera\'s picture is not kept or sent', () => {
  for (const f of fs.readdirSync(new URL('../src/wonders/shadow/', import.meta.url))) { const s = fs.readFileSync(new URL(`../src/wonders/shadow/${f}`, import.meta.url), 'utf8'); assert.doesNotMatch(s, /fetch\(|XMLHttp|WebSocket|localStorage|sessionStorage|indexedDB|toBlob|toDataURL|MediaRecorder|audio: true/, f); }
});
