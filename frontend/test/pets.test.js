// Pets (docs/PETS.md): what is kept and sent, the body made in code, the movements, going with the owner, and the square's messages about them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { ANIMALS, ANIMAL_NAMES, FURRED, LIGHT_COLOURS, NAME_LENGTH, OF_LIGHT, PATTERN_NAMES, REACTIONS, TRICKS, keepPets, keptPets, normalizePet, standardPet, tricksOf } from '../src/pets/pet.js';
import { BONES, LEGS, animalShape } from '../src/pets/shape.js';
import { posesFor, walk } from '../src/pets/moves.js';
import { besides, clearOfButtons, createFollower } from '../src/pets/follow.js';
import { createPet } from '../src/pets/rig.js';
import { createLightPet, loadLight } from '../src/pets/light/stand.js';
import { stroke } from '../src/avatar/stroke.js';
import { createLobby, onGround } from '../src/world/lobby.js';
import { createDrawing } from '../src/avatar/drawing.js';
import { createCompanion } from '../src/pets/companion.js';
import { checkEvent } from '../src/rooms/protocol.js';
import { petSpot, placeAll } from '../src/rooms/group.js';
import { tapAvatar } from '../src/rooms/tap.js';
import { POSES } from '../src/card/shot.js';

const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = String(v); } });
const run = (p, s, fn = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { p.update(1 / 60); fn(t); } };

test('what another page sends about a pet is made safe, and nothing else gets through', () => {
  for (const bad of [null, undefined, 5, 'dog', {}, { animal: 'dragon' }, { animal: 'constructor' }, { animal: '__proto__' }]) assert.equal(normalizePet(bad), null);
  const p = normalizePet({ animal: 'cat', coat: 'url(x)', second: '#ABCDEF', pattern: 'toString', collar: 7, name: `  Mi\u202e\nlo ${'x'.repeat(60)}`, more: 'x' });
  assert.deepEqual(Object.keys(p).sort(), ['animal', 'coat', 'collar', 'name', 'pattern', 'second']);
  assert.deepEqual([p.coat, p.second, p.pattern, p.collar], [ANIMALS.cat.coat, '#abcdef', ANIMALS.cat.pattern, ANIMALS.cat.collar]); assert.ok(p.name.length <= NAME_LENGTH && p.name.startsWith('Milo x'), p.name);
  assert.equal(normalizePet({ animal: 'dog', name: ' \u200b ' }).name, 'Bruno');
});
test('no pet at first; each animal keeps its own name and coat between visits; what cannot be read is left out', () => {
  const s = store(), k = keptPets(s); assert.equal(k.on, false); k.on = true; k.now = 'cat'; k.pets.cat.name = 'Tiger'; keepPets(s, k);
  const again = keptPets(s); assert.deepEqual([again.on, again.now, again.pets.cat.name, again.pets.dog.name], [true, 'cat', 'Tiger', 'Bruno']);
  assert.equal(keptPets(store({ 'avatar-studio-pet': '{oops' })).on, false); assert.equal(keptPets(store({ 'avatar-studio-pet': '{"on":true,"now":"toString"}' })).now, 'dog');
  keepPets({ setItem() { throw new Error('full'); } }, k);
});
test('the page and the server know the same tricks, and every reaction is something a pet can do', () => {
  const py = fs.readFileSync(new URL('../../backend/app/lobby.py', import.meta.url), 'utf8'), can = posesFor({ hips: 0.36, back: 0.3, drop: 0.05, leg: 0.29, paw: 0.03, thick: 0.1 }).tricks;
  assert.deepEqual([...py.match(/^TRICKS = \(([^)]*)\)/m)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]), Object.keys(TRICKS));
  for (const t of [...Object.keys(TRICKS), 'love', ...Object.values(REACTIONS)]) assert.ok(can[t], t);
});
test('every tile has its picture', () => { for (const a of ANIMAL_NAMES) for (const n of [a, ...(FURRED.includes(a) ? PATTERN_NAMES.map((p) => `${a}-${p}`) : [])]) assert.ok(fs.existsSync(new URL(`../public/ui/pet-${n}.webp`, import.meta.url)), n); });

for (const animal of FURRED) {
  test(`${animal}: one closed skin that hangs on its bones`, () => {
    const g = animalShape(animal).geometry, { array: ix } = g.index, edges = new Set(), { skinWeight, skinIndex, position } = g.attributes; let open = 0, volume = 0;
    for (let i = 0; i < ix.length; i += 3) { for (let k = 0; k < 3; k++) edges.add(`${ix[i + k]}_${ix[i + (k + 1) % 3]}`); const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, ix[i + k])); volume += a.dot(b.cross(c)) / 6; }
    for (const e of edges) if (!edges.has(e.split('_').reverse().join('_'))) open++;
    assert.equal(open, 0); assert.ok(volume > 0.005, 'the outside is outside'); assert.ok(ix.length / 3 < 16000, `${ix.length / 3} triangles`);
    for (let i = 0; i < position.count; i++) { const w = [0, 1, 2, 3].map((k) => skinWeight.getComponent(i, k)); assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-4); assert.ok(skinIndex.getX(i) < BONES.length); }
  });
  test(`${animal}: every trick keeps it whole and above the ground, and ends where it began`, async () => {
    const p = createPet(standardPet(animal)), low = new THREE.Vector3();
    for (const name of [...Object.keys(TRICKS), 'love', 'happy']) {
      let done = null; p.do(name).then((v) => { done = v; }); assert.equal(p.trick, name);
      run(p, 9.5, () => { for (const n of BONES) { const b = p.bones[n].getWorldPosition(low); assert.ok(b.toArray().every(Number.isFinite), `${name} ${n}`); assert.ok(b.y > -0.03, `${name}: ${n} at ${b.y.toFixed(3)}`); assert.ok(b.length() < 1.6, `${name} ${n}`); } });
      await null; assert.equal(done, true, name); assert.equal(p.trick, null);
    }
    p.dispose();
  });
  test(`${animal}: its feet do not slide while it walks`, () => {
    const p = createPet(standardPet(animal)), v = 1.4, at = new THREE.Vector3(), was = {}; p.setWalk(v); run(p, 1.5); let slid = 0, n = 0, z = 0;
    run(p, 2, () => { z += v / 60; for (const l of LEGS) { p.bones[`${l}_paw`].getWorldPosition(at); const on = at.y < animalShape(animal).joints[`${l}_paw`][1] + 0.003; if (on && was[l]?.on) { slid += Math.abs(at.z + z - was[l].z); n++; } was[l] = { on, z: at.z + z }; } });
    assert.ok(n > 60, `${n}`); assert.ok(slid / n < 0.006, `${(slid / n * 1000).toFixed(1)} mm a picture`); p.dispose();
  });
}
test('left alone it sits, later it lies down, and it gets up to walk; walking ends a trick', () => {
  const p = createPet(standardPet('dog')); run(p, 5); assert.ok(p.sitting); p.setWalk(1); run(p, 1); assert.ok(!p.sitting); p.setWalk(0); p.do('sleep'); run(p, 1); p.setWalk(1); run(p, 0.1); assert.equal(p.trick, null); p.dispose();
});
test('a pet is drawn in both looks like the avatars', () => {
  const scene = new THREE.Scene(), d = createDrawing(scene), p = createPet(standardPet('cat')); scene.add(p.object3d); d.set('stylized'); d.prepare(); let lines = 0; p.object3d.traverse((o) => { if (o.name === 'cartoon-outline' && o.visible) lines++; }); assert.ok(lines >= 1); d.set('realistic'); d.prepare(); p.object3d.traverse((o) => { if (o.name === 'cartoon-outline') assert.equal(o.visible, false); });
});
test('a walk goes round: the same after one stride', () => { for (const hop of [false, true]) { const a = walk(0.2, 0.6, 1, { hop }), b = walk(0.8, 0.6, 1, { hop }); for (const l of LEGS) a[l].forEach((v, i) => assert.ok(Math.abs(v - b[l][i]) < 1e-9)); } });

const go = (f, owner, s, fn = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { owner.x += Math.sin(owner.yaw) * owner.speed / 60; owner.z += Math.cos(owner.yaw) * owner.speed / 60; fn(f.update(1 / 60, owner)); } };
test('it keeps up with its owner, stops beside them, and comes at once when they are far away', () => {
  const f = createFollower(), o = { x: 0, z: 0, yaw: 0, speed: 0 }; go(f, o, 0.1); assert.ok(f.state.x < -0.5, 'on their right');
  o.speed = 1.7; go(f, o, 4); assert.ok(Math.hypot(f.state.x - o.x, f.state.z - o.z) < 1.3); o.speed = 0; go(f, o, 3); const b = besides(o); assert.ok(Math.hypot(f.state.x - b.x, f.state.z - b.z) < 0.42); assert.equal(f.state.speed, 0);
  o.x = 9; f.update(1 / 60, o); assert.ok(Math.abs(f.state.x - 9) < 1);
});
test('it never walks into the fountain or through its owner', () => {
  const f = createFollower({ ground: onGround }), o = { x: 0, z: 2.6, yaw: 0, speed: 0 }; go(f, o, 0.1); let near = 9, fountain = 9;
  for (const yaw of [Math.PI / 2, Math.PI, -Math.PI / 2, 0.4, 2.6]) { o.yaw = yaw; o.speed = 0; go(f, o, 1.5, (s) => { near = Math.min(near, Math.hypot(s.x - o.x, s.z - o.z)); fountain = Math.min(fountain, Math.hypot(s.x, s.z)); }); }
  assert.ok(near > 0.24, `${near}`); assert.ok(fountain > 1.89, `${fountain}`);
});
test('called, it comes to the hand and goes back afterwards', () => {
  const f = createFollower(), o = { x: 0, z: 0, yaw: 0, speed: 0 }; go(f, o, 0.1); f.call(2); go(f, o, 1.5); assert.ok(f.called && f.state.z > 0.25, `${f.state.z}`); go(f, o, 3); assert.ok(!f.called);
});
test('to stroke it one crouches with the feet on the ground', () => {
  for (const low of [0, 0.5, 1]) { const p = stroke.pose(1.5, {}, { low }), [h, k, a] = [p.rot.hip_l[0], p.rot.knee_l[0], p.rot.ankle_l[0]]; assert.ok(Math.abs(h + k + a) < 1e-9, 'flat soles'); assert.ok(p.rootY < -0.3 && p.rootY > -0.75); assert.ok(Math.abs(0.9 + p.rootY - 0.45 * (Math.cos(h) + Math.cos(h + k))) < 1e-9); }
});

function square() {
  const sent = [], pets = []; let on; const lobby = createLobby({ storage: store(), random: () => '0123456789abcdef-key', describe: () => ({ name: 'Asha', avatar: {} }), onPet: (...a) => pets.push(a), connect(o) { on = o; return { open: false, send: (m) => sent.push(m), close() {} }; } });
  lobby.enter(); on.state('open'); on.message({ type: 'lobby', you: { id: 'p1', x: 0, z: 5, yaw: 0 }, people: [{ id: 'p2', name: 'Ravi', avatar: {}, open: true, x: 1, z: 5, yaw: 0 }] }); return { lobby, sent, pets, say: (m) => on.message({ type: 'lobby-pet', ...m }) };
}
test('on the square: tricks of one’s own pet, stroking anyone’s, and nothing else', () => {
  const w = square(); w.lobby.pet('paw'); assert.deepEqual(w.sent.at(-1), { type: 'lobby-pet', act: 'paw' }); w.lobby.pet('love', 'p2'); assert.deepEqual(w.sent.at(-1), { type: 'lobby-pet', act: 'love', id: 'p2' });
  const n = w.sent.length; w.lobby.pet('sit', 'p2'); w.lobby.pet('fly'); assert.equal(w.sent.length, n); assert.deepEqual(w.pets, [['me', 'paw', 'me'], ['me', 'love', 'p2']]); w.pets.length = 0;
  w.say({ id: 'p2', of: 'p1', act: 'love' }); w.say({ id: 'p2', of: 'p2', act: 'spin' }); assert.deepEqual(w.pets, [['p2', 'love', 'me'], ['p2', 'spin', 'p2']]);
  for (const bad of [{ id: 'p9', of: 'p1', act: 'love' }, { id: 'p2', of: 'p1', act: 'sit' }, { id: 'p2', of: 'p2', act: 'constructor' }, { id: 'p2', of: 'p7', act: 'love' }]) w.say(bad); assert.equal(w.pets.length, 2);
});
test('one turns to a pet to stroke it, until one walks on', () => { const w = square(), me = w.lobby.state.me; w.lobby.face(3, 5); for (let i = 0; i < 90; i++) w.lobby.tick(1 / 60); assert.ok(Math.abs(me.yaw - Math.PI / 2) < 0.02); for (let i = 0; i < 60; i++) w.lobby.tick(1 / 60, [0, 1]); assert.ok(Math.abs(me.yaw) < 0.05); });

// ---- on walks, in hangouts and groups, and on the share card ----
const event = (e) => checkEvent({ k: 'e', type: 'pet', ...e });
test('in a room: tricks of their own pet, stroking anyone’s, and nothing else is taken', () => {
  assert.deepEqual(event({ act: 'paw' }), { type: 'pet', act: 'paw', of: null }); assert.deepEqual(event({ act: 'love', of: 'p2' }), { type: 'pet', act: 'love', of: 'p2' }); assert.deepEqual(event({ act: 'love' }), { type: 'pet', act: 'love', of: null });
  for (const bad of [{}, { act: 'fly' }, { act: 'constructor' }, { act: 'paw', of: 'p2' }, { act: 'love', of: '<b>' }, { act: 'love', of: 7 }, { act: ['paw'] }]) assert.equal(event(bad), null, JSON.stringify(bad));
  const p = checkEvent({ k: 'e', type: 'profile', profile: { kind: 'male', pet: { animal: 'cat', name: 'Mi\u202elo', coat: 'url(x)' } } }).profile; assert.deepEqual([p.pet.animal, p.pet.name, p.pet.coat], ['cat', 'Milo', ANIMALS.cat.coat]);
  assert.equal(checkEvent({ k: 'e', type: 'profile', profile: { kind: 'male', pet: { animal: 'dragon' } } }).profile.pet, null);
});
test('stroking is told with the pet, not a second time as a gesture', () => {
  const a = { play: async () => {}, setMouth() {}, setSpeaking() {} }, told = [], t = tapAvatar(a, (...x) => told.push(x)); a.play('stroke', { low: 1 }); a.play('wave'); assert.deepEqual(told.map((x) => x[1].name), ['wave']); t.untap();
});
test('beside others: every pet has a place of its own, off everyone’s feet', () => {
  for (const tall of [false, true]) for (const n of [2, 3, 4, 5, 6]) {
    const places = placeAll(n), pets = places.map((p, i) => besides(p, petSpot(i, n, tall)));
    pets.forEach((a, i) => { for (const p of places) assert.ok(Math.hypot(a.x - p.x, a.z - p.z) > 0.42, `${n} ${tall} ${i}`); pets.forEach((b, j) => { if (j > i) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.4, `${n} ${tall}: ${i} ${j} ${Math.hypot(a.x - b.x, a.z - b.z)}`); }); });
  }
  const f = createFollower(), o = { x: 0.45, z: 0, yaw: -0.5, speed: 0, spot: petSpot(1, 2) }; go(f, o, 0.1); assert.ok(f.state.x > 0.8, 'outside');
});
test('stroked by someone else, it goes to their hand and comes back to its owner', () => {
  const [a, b] = placeAll(2), c = createCompanion(standardPet('dog'), { ground: undefined }), owner = { ...b, speed: 0, spot: petSpot(1, 2) }, them = { ...a, speed: 0 };
  c.rig.object3d.removeFromParent(); const near = (p) => Math.hypot(c.follow.state.x - p.x, c.follow.state.z - p.z), step = (s) => { for (let t = 0; t < s; t += 1 / 60) c.update(1 / 60, c.follow.called ? them : owner); };
  step(0.5); assert.ok(near(b) < near(a)); c.follow.call(5); step(2.5); assert.ok(near(a) < 0.8, `${near(a)}`); step(6); assert.ok(!c.follow.called && near(b) < near(a));
});
test('on the share card every pose has something for the pet to do', () => { for (const p of POSES) assert.ok(p.pet[0] in TRICKS && p.pet[1] > 0.4, p.id); });

// ---- pets made of light (pets/light/) ----
test('a pet of light: what is sent about it is made safe; it has no coat; and a page that does not know it shows no pet', () => {
  const p = normalizePet({ animal: 'lion', light: 'url(x)', coat: '#ffffff', collar: '#ffffff', name: ' Leo\u202e ' }); assert.deepEqual(p, { animal: 'lion', light: 'gold', name: 'Leo' });
  assert.equal(normalizePet({ animal: 'lion', light: 'toString' }).light, 'gold'); assert.equal(normalizePet({ animal: 'lion', light: 'rose' }).light, 'rose'); assert.equal(normalizePet({ animal: 'tiger of light', light: 'gold', name: 'x' }), null);
  const s = store(), k = keptPets(s); k.on = true; k.now = 'lion'; k.pets.lion.light = 'blue'; keepPets(s, k); const again = keptPets(s); assert.deepEqual([again.now, again.pets.lion.light, again.pets.dog.name], ['lion', 'blue', 'Bruno']);
  for (const a of OF_LIGHT) { assert.ok(LIGHT_COLOURS[ANIMALS[a].light]); for (const [t, label] of tricksOf(a)) assert.ok(t in TRICKS && label, `${a} ${t}`); } // the server lets through what is in TRICKS
});
test('its code is not in the first load: only stand.js is imported, and it asks for the rest', () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'); for (const f of ['pets/companion.js', 'pets/light/stand.js', 'pets/pet.js', 'pets/index.js', 'card/shot.js', 'world/index.js', 'rooms/remote.js']) assert.ok(!/^import .*(story\/holo|light\/body)/m.test(read(f)), f);
  assert.match(read('pets/light/stand.js'), /import\('\.\/body\.js'\)/);
});
for (const animal of OF_LIGHT) {
  const there = async () => { await loadLight(); const p = createLightPet(standardPet(animal)); assert.ok(p.now()); return p; };
  test(`${animal} of light: it is there at once as a place, comes a little in every frame, and gets a lighter skin for far away`, async () => {
    await loadLight(); const p = createLightPet(standardPet(animal)); assert.ok(p.object3d.isObject3D && p.bones.chest && p.high > 0.3 && !p.here); assert.equal(await p.do('jump'), false);
    for (let i = 0; i < 4000 && !p.here; i++) p.update(1 / 60); assert.ok(p.here); let meshes = []; const look = () => { meshes = []; p.object3d.traverse((o) => { if (o.isMesh) meshes.push(o); }); };
    for (let i = 0; i < 4000 && meshes.length < 4; i++) { p.update(1 / 60); look(); } assert.equal(meshes.length, 4); const n = (o) => o.geometry.index.count / 3; assert.ok(n(meshes[0]) < 9000 && n(meshes[2]) < 3300, meshes.map(n).join()); assert.equal(meshes.filter((o) => o.visible).length, 2);
    p.dispose(); p.update(1 / 60); assert.equal(p.object3d.parent, null);
  });
  test(`${animal} of light: every trick keeps it whole and above the ground, and ends where it began`, async () => {
    const p = await there(), at = new THREE.Vector3(); run(p, 1); const rest = p.bones.head.getWorldPosition(new THREE.Vector3());
    for (const name of [...tricksOf(animal).map(([t]) => t), 'love', 'happy']) {
      let done = null; p.do(name).then((v) => { done = v; }); assert.equal(p.trick, name);
      run(p, 9.5, () => { p.object3d.updateMatrixWorld(true); for (const [n, bone] of Object.entries(p.bones)) { bone.getWorldPosition(at); assert.ok(at.toArray().every(Number.isFinite), `${name} ${n}`); assert.ok(at.y > -0.03 && at.length() < 2.2, `${name} ${n} ${at.toArray().map((v) => v.toFixed(2))}`); } });
      await null; assert.equal(done, true, name); assert.equal(p.trick, null);
    }
    assert.equal(await p.do('nothing'), false); p.setWalk(1); run(p, 1); p.setWalk(0); run(p, 1.2); assert.ok(p.bones.head.getWorldPosition(at).distanceTo(rest) < 0.12); p.dispose();
  });
}
test('the small lion’s paws do not slide while he walks', async () => {
  await loadLight(); const p = createLightPet(standardPet('lion')), v = new THREE.Vector3(); p.now(); p.setWalk(1.2); let z = 0, last = null, slid = 0, on = 0; run(p, 1);
  run(p, 3, () => { z += 1.2 / 60; p.object3d.position.z = z; p.object3d.updateMatrixWorld(true); p.bones.fl_paw.getWorldPosition(v); if (last && v.y < 0.026 && last.y < 0.026) { slid += Math.abs(v.z - last.z); on++; } last = v.clone(); }); assert.ok(on > 40 && slid / on < 0.006, `${on} ${slid / on}`); p.dispose();
});
test('left alone he sits, later he lies down, and gets up to walk', async () => {
  await loadLight(); const p = createLightPet(standardPet('lion')); p.now(); const high = () => { p.object3d.updateMatrixWorld(true); return p.bones.hips.getWorldPosition(new THREE.Vector3()).y; }, stood = high(); run(p, 5); assert.ok(p.sitting && high() < stood * 0.65); run(p, 28); assert.ok(!p.sitting && high() < stood * 0.55); p.setWalk(1); run(p, 4); assert.ok(Math.abs(high() - stood) < 0.03); p.dispose();
});

test('on a narrow, upright picture one that floats keeps to the left, clear of the round buttons, and still comes to the hand', () => {
  assert.equal(clearOfButtons(1366 / 768), null); assert.equal(clearOfButtons(768 / 768), null); const f = createFollower(), o = { x: 0, z: 0, yaw: 0, speed: 0, spot: clearOfButtons(412 / 768) };
  go(f, o, 0.1); assert.ok(f.state.x > 0.5, `${f.state.x}`); assert.ok(besides(o).x < 0, 'the others stay on the right');
  f.call(3.6); go(f, o, 2.5); const b = besides(o, { side: -1, gap: 0.46, ahead: 0.45 }); assert.ok(Math.hypot(f.state.x - b.x, f.state.z - b.z) < 0.15); go(f, o, 5); assert.ok(f.state.x > 0.4, 'and back again');
});
