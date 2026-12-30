// The Gravity Ring (docs/GRAVITY_RING.md): what falls where, and that every puzzle can be solved, but not by one pull.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY, R, createFall, onRing } from '../src/wonders/gravity/fall.js';
import { LETGO, createKeys } from '../src/wonders/gravity/keys.js';
import { ROOMS } from '../src/wonders/gravity/rooms.js';
import * as THREE from 'three';
import { middleOf, teach } from '../src/wonders/gravity/hairFall.js';
import { createPinch, gap } from '../src/wonders/gravity/pinch.js';
import { piecesOf, ringPlace } from '../src/wonders/gravity/place.js';
import { createRingHand } from '../src/wonders/gravity/ringHand.js';

const run = (f, s, dt = 1 / 60) => { for (let t = 0; t < s; t += dt) f.tick(dt); }, EMPTY = { sparks: [270], lamps: [{ at: 90, caged: true }], fins: [] };
const point = (f, deg) => f.point(...onRing(deg, 1));

test('things fall to where one points, stay in the ring, and never lie in the one who stands there', () => {
  for (let deg = 0; deg < 360; deg += 30) {
    if (deg === 90) continue; const f = createFall(EMPTY), [t] = f.things; point(f, deg); for (let i = 0; i < 480; i++) { f.tick(1 / 60); assert.ok(Math.hypot(t.x, t.y) + t.r < R + 0.02); const y = Math.max(BODY.low, Math.min(BODY.high, t.y)); assert.ok(Math.hypot(t.x, t.y - y) > BODY.wide + t.r - 0.02, `in the body, ${deg}`); }
    const [x, y] = onRing(deg, R - t.r); assert.ok(Math.hypot(t.x - x, t.y - y) < 0.12, `${deg}: ${t.x.toFixed(2)} ${t.y.toFixed(2)}`);
  }
});

test('a lamp takes a spark once; what falls out of a hole comes back', () => {
  const lit = [], f = createFall({ sparks: [270, 240], lamps: [{ at: 0 }] }, { lamp: (i) => lit.push(i) }); point(f, 0); run(f, 6); assert.deepEqual(lit, [0]); assert.ok(f.done); assert.equal(f.things.filter((t) => t.lit === 0).length, 1);
  let lost = 0; const h = createFall({ sparks: [270], lamps: [{ at: 90 }], gaps: [[0, 12]] }, { lost: () => lost++ }); point(h, 0); run(h, 3.2); assert.ok(lost >= 1); point(h, 270); run(h, 3); assert.ok(Math.hypot(h.things[0].x, h.things[0].y + R) < 0.3, 'at its place again');
});

test('bars keep a spark out until the car stands on the plate', () => {
  const room = { sparks: [270], car: 300, plate: 0, lamps: [{ at: 180, caged: true }] }, f = createFall(room); point(f, 180); run(f, 6); assert.equal(f.done, false); point(f, 270); run(f, 2); point(f, 0); run(f, 4); assert.ok(f.plate.down); point(f, 270); run(f, 3); point(f, 180); run(f, 6); assert.ok(f.done);
});

test('nonsense does no harm, and without weight things only float', () => {
  const f = createFall(ROOMS[2]); for (const v of [[0, 0], [NaN, 1], [Infinity, 0], [undefined, 1]]) f.point(...v); f.tick(NaN); f.tick(-1); f.tick(1e9); assert.deepEqual(f.down, [0, -1]); f.pull(0); run(f, 2); for (const t of f.things) assert.ok(Number.isFinite(t.x) && Math.hypot(t.x, t.y) < R);
});

/** Tries pulls by chance: how many until all lamps are lit, or null. */
function solve(room, seed, most = 40) { let a = seed; const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296), f = createFall(room); for (let n = 1; n <= most; n++) { point(f, Math.floor(r() * 8) * 45); run(f, 0.5 + 1.5 * r()); if (f.done) return n; } return null; }
test('every puzzle can be solved, also by the eight plain directions, and the later ones not with one pull', () => {
  ROOMS.forEach((room, i) => {
    const tries = Array.from({ length: 24 }, (_, s) => solve(room, 11 + 97 * s)).filter(Boolean); assert.ok(tries.length >= 6, `${room.id}: ${tries}`);
    let straight = 0; for (let deg = 0; deg < 360; deg += 5) { const f = createFall(room); point(f, deg); run(f, 6); if (f.done) straight++; } if (i) assert.equal(straight, 0, room.id); else assert.ok(straight > 3);
    for (const s of [room.says, room.help]) assert.ok(s.length <= 100, s);
  });
});

/** A hand of the tracker with its thumb and first finger so far apart (palm widths), held at x, y of the picture. */
const hand = (apart, x = 0.5, y = 0.5) => { const world = Array.from({ length: 21 }, () => [0, 0, 0]), image = world.map(() => [x, y, 0]); world[17] = [0.08, 0, 0]; world[8] = [0.08 * apart, 0.05, 0]; world[4] = [0, 0.05, 0]; return { world, image }; };
test('a pinch takes hold, and down goes where the hand goes, as in a mirror; an open hand changes nothing', () => {
  assert.ok(Math.abs(gap(hand(0.7)) - 0.7) < 1e-9); assert.equal(gap(null), Infinity); assert.equal(gap({ world: [] }), Infinity);
  const p = createPinch(); for (let i = 0; i < 10; i++) assert.equal(p.read(hand(0.9, 0.5 - i * 0.04)).to, null); assert.deepEqual(p.read(hand(0.1)), { seen: true, pinched: true, to: null });
  let r; for (let i = 0; i < 12; i++) r = p.read(hand(0.1, 0.3, 0.5)); assert.ok(r.to[0] > 0.99, 'to the left in the camera\'s picture is to one\'s right'); for (let i = 0; i < 20; i++) r = p.read(hand(0.42, 0.3, 0.1)); assert.ok(r.pinched && r.to[1] > 0.8, 'up, and a little open does not let go');
  assert.deepEqual(p.read(hand(0.8, 0.3, 0.1)), { seen: true, pinched: false, to: null }); p.read(hand(0.1)); assert.equal(p.read(null).pinched, true, 'one picture without the hand is nothing'); for (let i = 0; i < 6; i++) p.read(null); assert.equal(p.read(null).pinched, false);
});

test('the hair falls from its roots, whatever its shader is, and learns it only once', () => {
  const own = { hairDown: { value: 1 }, hairHead: { value: 2 } }, m = new THREE.MeshStandardMaterial({ name: 'hair' }); let before = 0; m.onBeforeCompile = (s) => { before++; s.vertexShader = `attribute vec3 along, card;\n${s.vertexShader}`; }; m.customProgramCacheKey = () => 'mine';
  teach(m, own); teach(m, own); const s = { uniforms: {}, vertexShader: 'void main() {\n#include <project_vertex>\n}' }; m.onBeforeCompile(s); assert.equal(before, 1); assert.equal(s.vertexShader.split('uniform vec4 hairDown').length, 2); assert.match(s.vertexShader, /hairLong = card\.y/); assert.equal(s.uniforms.hairDown, own.hairDown); assert.equal(m.customProgramCacheKey(), 'falls mine');
  const n = new THREE.MeshStandardMaterial({ name: 'hair' }); teach(n, own); const t = { uniforms: {}, vertexShader: '#include <project_vertex>' }; n.onBeforeCompile(t); assert.match(t.vertexShader, /hairLong = smoothstep/);
  const bone = Object.assign(new THREE.Bone(), { name: 'Bip01_Head' }), body = new THREE.Group(), mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), n); bone.position.y = 1.6; body.add(bone, mesh); body.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton([bone])); bone.position.x = 0.3; body.updateMatrixWorld(true); const at = middleOf({ object3d: body }); assert.ok(at.distanceTo(new THREE.Vector3(0.3, 1.7, 0)) < 1e-6, 'it goes along with the bone');
});

test('the picture shows what the rules say, stays light, and leaves nothing behind', () => {
  assert.deepEqual(piecesOf(), [[0, 360]]); assert.deepEqual(piecesOf([[90, 10]]), [[100, 440]]); assert.deepEqual(piecesOf([[270, 5], [90, 10]]), [[100, 265], [275, 440]]);
  const p = ringPlace({ calm: () => true }), geometries = new Set(), gone = new Set(); let most = 0;
  for (const room of ROOMS) { const f = createFall(room); p.build(room, f); for (const t of f.things) assert.ok(Number.isFinite(t.x)); run(f, 1); p.update(0.5); let n = 0; p.group.traverse((o) => { if (o.geometry && !o.isSprite) { geometries.add(o.geometry); n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } }); most = Math.max(most, n); f.plate && (f.plate.down = true); for (let i = 0; i < 60; i++) p.update(0.1); }
  assert.ok(most < 60000, `${most}`); for (const g of geometries) g.addEventListener('dispose', () => gone.add(g)); const scene = new THREE.Scene(); scene.add(p.group); p.dispose(); assert.equal(scene.children.length, 0);
});

test('the arm points where down is, on both sides, and lets go afterwards', () => {
  let carry = null; const h = createRingHand({ setCarry(c) { carry = c; } }), arms = { shoulder: () => new THREE.Vector3(-0.2, 1.4, 0), length: () => 0.5 };
  for (const [x, y] of [[-1, 0], [0, -1], [0, 1], [1, 0], [-0.7, 0.7]]) { h.to(x, y); for (let i = 0; i < 90; i++) h.update(0.05); const w = carry.where(arms), d = w.point.clone().sub(arms.shoulder()); assert.ok(d.x * x + d.y * y > 0.25, `${x} ${y}`); assert.ok(d.z > 0, 'before the body'); assert.ok(w.faces.length() > 0.99); }
  h.dispose(); assert.equal(carry, null);
});

test('the door loads a wonder once, says why one cannot go in, and knows whether one is inside', async () => {
  const doc = globalThis.document; globalThis.document = { addEventListener() {} }; const { createWonders } = await import('../src/wonders/door.js'); let why = null, made = 0, fails = true; const told = [], page = { on: false, enter() { page.on = true; }, leave() { page.on = false; }, tick() {}, late() {} };
  const d = createWonders({ allowed: () => why, tell: (w) => told.push(w) }, { ring: async () => { if (fails) throw new Error('no net'); return () => { made++; return page; }; } }); const warn = console.warn; console.warn = () => {}; assert.match(await d.open('ring'), /could not be loaded/); console.warn = warn; fails = false;
  why = 'Finish the video first.'; assert.equal(await d.open('ring'), why); assert.equal(d.on, false); why = null; assert.equal(await d.open('ring'), null); assert.equal(d.on, true); await d.open('ring'); assert.equal(made, 1); d.leave(); assert.equal(d.on, false); await d.open('constructor'); await d.open('nothing'); assert.equal(d.on, false); assert.equal(told.length, 2); globalThis.document = doc;
});

test('two keys are a slant, and it stays when they are let go one shortly after the other', () => {
  for (const apart of [0, 5, 15, 40, 80, LETGO - 1]) for (const [first, then] of [['ArrowLeft', 'ArrowUp'], ['ArrowUp', 'ArrowLeft']]) {
    const k = createKeys(); let down = null; const look = (t) => { down = k.way(t) ?? down; }; k.press('ArrowLeft'); k.press('ArrowUp'); look(0); assert.deepEqual(down, [-1, 1]);
    k.release(first, 100); for (let t = 100; t < 100 + apart; t += 4) look(t); k.release(then, 100 + apart); for (let t = 100 + apart; t < 900; t += 16) look(t); assert.deepEqual(down, [-1, 1], `${first} ${apart} ms before ${then}`);
  }
});
test('one key counts alone when the other stays up; a new key, and going out, count at once', () => {
  const k = createKeys(); k.press('KeyA'); k.press('KeyW'); k.release('KeyW', 100); assert.equal(k.way(100 + LETGO - 1), null); assert.deepEqual(k.way(100 + LETGO), [-1, 0]); k.press('KeyA'); k.press('KeyS'); assert.deepEqual(k.way(300), [-1, -1]);
  k.release('KeyA', 400); k.press('KeyD'); assert.deepEqual(k.way(401), [1, -1]); k.press('KeyA'); k.release('KeyS', 500); assert.equal(k.way(900), null, 'left and right at once say nothing'); k.press('Space'); k.clear(); assert.equal(k.way(901), null);
});
