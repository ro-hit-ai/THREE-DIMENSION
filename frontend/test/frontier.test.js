// The Dustwater frontier (docs/ZOMBIE_FRONTIER.md): the waves, the town's helpers, the gun, a posse of friends through a room server, what other pages may send, and the picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { frontierPlace } from '../src/wonders/frontier/place.js';
import { checkMessage, createPosse, MOST } from '../src/wonders/frontier/posse.js';
import { BELL, HELPERS, KEPT, LINE, RELOAD, ROUNDS, START, STREET, TOWN, WAVES, createFrontier, createGun, waveOf } from '../src/wonders/frontier/waves.js';

/** Plays: shoots the nearest whenever it is nearer than `reach`, every `every` seconds. */
function hold(f, { reach = -8, every = 0.45, most = 900 } = {}) { let t = 0, wait = 0; f.start(); while (t < most && f.phase !== 'dawn' && f.phase !== 'fallen') { f.tick(0.05); t += 0.05; if (f.phase === 'wave' && (wait -= 0.05) <= 0) { const z = f.nearest(); if (z && z.z > reach) { f.shoot(z.id); wait = every; } } } return t; }

test('five waves to dawn, each larger and quicker; one who keeps the town safe gets the lanterns, then Hattie, then the bell', () => {
  const joined = [], phases = [], f = createFrontier({ seed: 4, on: { joined: (h) => joined.push(h.id), phase: (p) => phases.push(p) } }); assert.equal(f.phase, 'ready'); assert.equal(f.shoot(1), null, 'nothing before the first wave');
  hold(f, { reach: -30, every: 0.25 }); assert.equal(f.phase, 'dawn'); assert.deepEqual(joined, HELPERS.map((h) => h.id)); assert.equal(f.town, TOWN); assert.equal(phases.filter((p) => p === 'wave').length, WAVES);
  for (let n = 1; n < WAVES; n++) { assert.ok(waveOf(n).count > waveOf(n - 1).count); assert.ok(waveOf(n).speed > waveOf(n - 1).speed); }
});

test('the dead walk down the street to the barricade; who gets through costs the town; too many and it falls, and that wave is played again', () => {
  const through = [], f = createFrontier({ seed: 2, on: { through: (z) => through.push(z.id) } }); f.start(); let t = 0;
  while (f.phase !== 'fallen' && t < 400) { f.tick(0.05); t += 0.05; for (const z of f.walking) { assert.ok(Math.abs(z.x) < STREET); assert.ok(z.z <= LINE + 0.1 && z.z >= START - 5); } }
  assert.equal(f.phase, 'fallen'); assert.equal(f.town, 0); assert.equal(through.length, TOWN); assert.equal(f.wave, 1, 'the first wave is too small to take the town'); assert.ok(f.start()); assert.equal(f.town, TOWN); assert.equal(f.phase, 'wave'); assert.equal(f.wave, 1);
});

test('a shot: one is dust, a big one needs two; dust is not shot again; the town that lost too much in a wave gets no new help', () => {
  const f = createFrontier({ seed: 3 }); f.start(); for (let i = 0; i < 200 && f.walking.length < 2; i++) f.tick(0.05); const [a] = f.walking; assert.equal(f.shoot(a.id), 'dust'); assert.equal(f.shoot(a.id), null); assert.equal(f.shoot(99999), null);
  const big = { id: 500, x: 0, z: -10, hp: 2, big: true, speed: 1, sway: 0, dust: 0 }; f.zombies.push(big); assert.equal(f.shoot(500), 'hit'); assert.ok(big.z < -10, 'knocked back'); assert.equal(f.shoot(500), 'dust');
  const g = createFrontier({ seed: 8 }); g.start(); let t = 0; while (g.phase === 'wave' && t < 300) { g.tick(0.05); t += 0.05; } // nobody shoots: the six of the first wave all get through
  assert.ok(g.lost > KEPT); assert.equal(g.phase, 'rest'); assert.deepEqual(g.helpers, [], 'no lanterns for a town that was not kept');
});

test('the lanterns slow them near the barricade, Hattie shoots on her own, the bell stops everything once a wave', () => {
  const f = createFrontier({ seed: 6 }); f.helpers.push('lanterns', 'smith', 'bell'); f.start(); f.zombies.push({ id: 900, x: 0, z: -3, hp: 9, speed: 1, sway: 0, dust: 0 }); const z = f.zombies.at(-1), was = z.z; f.tick(0.5); assert.ok(z.z - was < 0.5 * 0.7, 'slower in the light');
  assert.ok(f.ring()); assert.equal(f.ring(), false, 'once a wave'); const still = z.z; f.tick(BELL - 0.2); assert.equal(z.z, still); f.tick(0.3); f.tick(0.3); assert.ok(z.z > still);
  let smith = 0; const g = createFrontier({ seed: 7, on: { dust: (_, by) => { if (by === 'smith') smith++; } } }); g.helpers.push('smith'); g.start(); for (let t = 0; t < 40; t += 0.05) g.tick(0.05); assert.ok(smith >= 3, `${smith}`);
  const h = createFrontier(); h.start(); assert.equal(h.ring(), false, 'no bell before it has joined');
});

test('the gun: six shots, then a reload; an empty gun reloads by itself', () => {
  const g = createGun(); for (let i = 0; i < ROUNDS; i++) assert.ok(g.fire()); assert.equal(g.fire(), false); assert.ok(g.loading > 0); g.tick(RELOAD + 0.01); assert.equal(g.rounds, ROUNDS); assert.equal(g.reload(), false, 'full');
  g.fire(); assert.ok(g.reload()); assert.equal(g.fire(), false, 'not while reloading');
});

test('what another page sends is checked: shots, places, snapshots; anything else is nothing', () => {
  assert.deepEqual(checkMessage({ k: 'shot', id: 7 }), { k: 'shot', id: 7 }); for (const bad of [null, 'x', [], { k: 'shot', id: -1 }, { k: 'shot', id: 1.5 }, { k: 'eval', code: 'x' }, { k: 's', p: 'lost', w: 0, town: 1, z: [], h: [] }, { k: 's', p: 'wave', w: 0, town: 1, z: [[1, 0, 0]], h: [] }]) assert.equal(checkMessage(bad), null, JSON.stringify(bad));
  const me = checkMessage({ k: 'me', x: 99, name: 'Asha\u202e  K', shirt: 'red;}', aim: 9 }); assert.equal(me.x, 6); assert.equal(me.name, 'Asha K'); assert.equal(me.shirt, '#8a5a3a'); assert.equal(me.aim, Math.PI);
  const f = createFrontier({ seed: 1 }); f.start(); for (let t = 0; t < 5; t += 0.1) f.tick(0.1); const s = checkMessage(JSON.parse(JSON.stringify(f.snapshot()))); assert.equal(s.z.length, f.zombies.length); assert.ok(JSON.stringify(f.snapshot()).length < 3000, 'small');
  assert.deepEqual(checkMessage({ ...f.snapshot(), h: ['bell', 'rocket'] }).h, ['bell']);
});

/** The room server, as rooms.py does it: rooms by code, `relay` to the others or to those named. */
function hub() {
  const rooms = new Map(), socks = new Map(); let n = 0;
  return (on) => {
    const id = `p${++n}`; let room = null; socks.set(id, on); const out = (to, m) => queueMicrotask(() => socks.get(to)?.message(m));
    const leave = () => { if (!room) return; const r = rooms.get(room); r.splice(r.indexOf(id), 1); for (const p of r) out(p, { type: 'peer-left', id }); room = null; };
    return {
      create() { leave(); room = `ABC${n}DE`.slice(0, 6).replace(/[^A-Z2-9]/g, 'Z'); rooms.set(room, [id]); out(id, { type: 'joined', room, you: id, peers: [] }); },
      join(code) { leave(); const r = rooms.get(code); if (!r) { out(id, { type: 'error', code: 'no_room' }); return; } const peers = [...r]; r.push(id); room = code; out(id, { type: 'joined', room, you: id, peers }); for (const p of peers) out(p, { type: 'peer-joined', id }); },
      leave, relay(data, to = null) { for (const p of rooms.get(room) ?? []) if (p !== id && (!to || to.includes(p))) out(p, { type: 'relay', from: id, data: JSON.parse(JSON.stringify(data)) }); }, close() { leave(); socks.delete(id); },
    };
  };
}
const settle = () => new Promise((r) => setTimeout(r, 5));

test('a posse: the host starts and sends what happens, a guest sees it and its shots count; when the host leaves the guest carries on', async () => {
  const connect = hub(), A = createFrontier({ seed: 5 }), B = createFrontier({ seed: 9 }), seen = { shots: [], me: [], left: 0, peers: [] };
  const a = createPosse({ connect, on: { shot: (id, by) => seen.shots.push([id, by, A.shoot(id, by)]), go: () => A.start(), me: (from, info) => seen.me.push(info.name), peers: (p) => seen.peers.push(p.length) } }); a.start(); await settle(); assert.ok(a.on && a.host); const code = a.code;
  const b = createPosse({ connect, on: { snapshot: (s) => B.adopt(s), hostLeft: () => seen.left++ } }); assert.match(b.join('nope'), /six/); assert.equal(b.join(code.toLowerCase()), null); await settle(); assert.ok(b.on); assert.equal(b.host, false); assert.deepEqual(seen.peers.at(-1), 1);
  b.send({ k: 'go' }); await settle(); assert.equal(A.phase, 'wave', 'a guest may ask the host to begin');
  for (let i = 0; i < 40; i++) { A.tick(0.1); a.send(A.snapshot()); b.send({ k: 'me', x: 2, name: 'Bo', shirt: '#123456' }); await settle(); }
  assert.equal(B.phase, 'wave'); assert.equal(B.zombies.length, A.zombies.length); const z = B.walking[0]; b.send({ k: 'shot', id: z.id }); await settle(); assert.deepEqual(seen.shots.at(-1), [z.id, b.you, 'dust']); assert.ok(seen.me.includes('Bo'));
  b.send({ k: 's', p: 'dawn', w: 4, town: 10, z: [], h: [] }); await settle(); assert.notEqual(A.phase, 'dawn', 'a guest cannot end the night for the host');
  a.leave(); await settle(); assert.equal(seen.left, 1); assert.ok(b.host, 'the guest is the host now'); const was = B.zombies.length; B.tick(0.1); assert.ok(B.zombies.length >= was - 1);
  const c = createPosse({ connect, on: {} }); c.join(b.code); await settle(); assert.equal(c.host, false); b.leave(); c.leave(); assert.equal(c.on, false); assert.ok(MOST >= 2);
});

test('the picture: the town is built, the dead come and go as dust, a tap finds one, friends stand beside one, the helpers show, and nothing is left behind', () => {
  const p = frontierPlace(), scene = new THREE.Scene(); scene.add(p.group); let n = 0; p.group.traverse((x) => { if (x.geometry && !x.isSprite) n += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3; }); assert.ok(n < 80000, `${n}`);
  const f = createFrontier({ seed: 2 }); f.start(); for (let t = 0; t < 12; t += 0.1) { f.tick(0.1); p.sync(f.zombies); p.update(0.1); } assert.equal(p.count, f.zombies.length); assert.ok(p.count > 1);
  const z = f.walking[0], at = p.where(z.id), eye = new THREE.Vector3(0, 2.9, 6), id = p.pick(eye, at.clone().sub(eye).normalize()); assert.equal(id, z.id); assert.equal(p.pick(eye, new THREE.Vector3(0, 1, 0)), null, 'nobody in the sky');
  f.shoot(z.id); p.shot(eye, at); for (let t = 0; t < 2; t += 0.1) { f.tick(0.1); p.sync(f.zombies); p.update(0.1); } assert.equal(p.where(z.id), null, 'gone to dust');
  p.friends(new Map([['p2', { x: 2, name: 'Bo', shirt: '#123456', aim: 0 }]])); p.helpers(['lanterns', 'smith']); p.ring(); p.dawn(1); p.update(0.1); assert.ok(p.group.getObjectByName('lanterns').visible); assert.ok(p.group.getObjectByName('smith').visible); p.friends(new Map()); p.friends(new Map([['p3', { x: -2, name: 'Asha', shirt: '#654321', aim: 0 }]]));
  const gone = new Set(), all = new Set(); p.group.traverse((x) => { if (x.geometry && !x.isSprite) { all.add(x.geometry); x.geometry.addEventListener('dispose', () => gone.add(x.geometry)); } }); p.dispose(); assert.equal(gone.size, all.size); assert.equal(scene.children.length, 0);
});
