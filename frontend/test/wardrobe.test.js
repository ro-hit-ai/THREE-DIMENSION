// Dress-up: the catalogue, the looks, the new hair, and that clothes and jewellery really sit on the shipped body.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DEFAULT_LOOK, LOOKS, LOOK_GROUPS, PRINT_LENGTH, WARDROBE, fromMirror, normalizeLook, surpriseLook } from '../src/avatar/wardrobe.js';
import { LAYERS, planShades } from '../src/avatar/outfit.js';
import { buildGlasses } from '../src/avatar/glasses.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { MALE_HAIR_STYLES, HAIR_STYLES } from '../src/avatar/spec.js';
import { buildHair } from '../src/avatar/hairStyles.js';
import { BACKDROPS } from '../src/party.js';
import { HAIR_COLOURS, keepHair, kept, keptHair } from '../src/dressUp.js';

globalThis.self ??= globalThis;
const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
const rig = async () => buildMaleRig({ model: (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene });
const worn = (r) => { const l = []; r.root.traverse((o) => { if (o.name === 'wardrobe') l.push(o); }); return l; };
const seeded = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
const names = (k) => WARDROBE[k].map(([v]) => v);

test('looks: what is stored in the browser may be anything; it comes back as a look that can be worn', () => {
  for (const odd of [null, 7, 'x', [], { hat: 'fridge', topColor: 'red', print: 5, layer: null }]) assert.deepEqual(normalizeLook(odd), DEFAULT_LOOK);
  assert.deepEqual(normalizeLook({ hat: 'crown', topColor: '#ABCDEF', topPattern: 'dots', extra: 1 }), { ...DEFAULT_LOOK, hat: 'crown', topColor: '#abcdef', topPattern: 'dots' });
  assert.equal([...normalizeLook({ print: '🔥'.repeat(40) }).print].length, PRINT_LENGTH);
  assert.equal(kept({ getItem: () => '{broken' }, 'k', 3), 3);
});

test('looks: every ready-made and every random look uses only things that exist', () => {
  for (const l of LOOKS) {
    assert.deepEqual(normalizeLook(l.look), { ...DEFAULT_LOOK, ...l.look }, l.name);
    if (l.hair) assert.ok(MALE_HAIR_STYLES.includes(l.hair.hair_style), l.name);
  }
  for (let i = 1; i < 200; i++) { const l = surpriseLook(seeded(i)); assert.deepEqual(normalizeLook(l), l); }
  // 'home' is the wall the first screen puts behind one's own avatar (main.js, showPlace): drawn, but nothing to choose
  assert.deepEqual([...names('backdrop').filter((n) => n !== 'studio'), 'home'].sort(), Object.keys(BACKDROPS).sort());
  assert.deepEqual(names('layer').filter((n) => !['none', 'cape'].includes(n)).sort(), Object.keys(LAYERS).sort());
  for (const c of HAIR_COLOURS) assert.match(c, /^#[0-9a-f]{6}$/);
});

test('wardrobe: every single thing can be put on and taken off again, with whole shapes', async () => {
  const r = await rig();
  for (const [key, list] of Object.entries(WARDROBE)) {
    if (['pattern', 'metal', 'hairFx', 'backdrop', 'eyewear', 'legs'].includes(key)) continue;
    for (const [v] of list.slice(1)) {
      r.wear({ [key]: v });
      const things = worn(r); assert.ok(things.length > 0, `${key} ${v} shows nothing`);
      for (const t of things) t.traverse((m) => { if (m.isMesh) { const p = m.geometry.attributes.position; assert.ok(p.count > 2 && p.array.every(Number.isFinite), `${key} ${v}`); if (m.isInstancedMesh) assert.ok(m.instanceMatrix.array.every(Number.isFinite), `${key} ${v}`); } });
    }
  }
  r.wear({}); assert.equal(worn(r).length, 0);
});

test('wardrobe: garments stay round the body and jewellery touches it', async () => {
  const r = await rig(), box = (o) => new THREE.Box3().setFromObject(o);
  r.root.updateMatrixWorld(true);
  const near = (look, centre, reach) => { r.wear(look); r.root.updateMatrixWorld(true); return worn(r).some((t) => { const b = box(t), c = b.getCenter(new THREE.Vector3()); return c.distanceTo(new THREE.Vector3(...centre)) < reach; }); };
  const hand = r.bones.wrist_l.getWorldPosition(new THREE.Vector3());
  r.wear({ wrist: 'watch' }); r.root.updateMatrixWorld(true);
  assert.ok(box(worn(r)[0]).getCenter(new THREE.Vector3()).distanceTo(hand) < 0.06, 'the watch is at the wrist');
  assert.ok(near({ necklace: 'pendant' }, [0, 1.42, 0.03], 0.09), 'the necklace is on the chest');
  assert.ok(near({ hat: 'cap' }, [0, 1.8, 0.05], 0.07), 'the cap is on the head');
  r.wear({ layer: 'kurta' });
  const [shell, skirt] = worn(r), p = skirt.geometry.attributes.position, w = skirt.geometry.attributes.skinWeight;
  assert.equal(shell.geometry.attributes.skinIndex, r.parts.body.geometry.attributes.skinIndex);
  let low = 9; for (let i = 0; i < p.count; i++) { low = Math.min(low, p.getY(i)); assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-5); }
  assert.ok(low > 0.45 && low < 0.55, 'to the knee');
});

test('under a skirt the legs are slim, and the shipped body comes back exactly', async () => {
  const r = await rig(), at = r.parts.body.geometry.attributes.position, before = Float32Array.from(at.array);
  const calf = () => { let w = 0; for (let i = 0; i < at.count; i++) if (at.getY(i) > 0.25 && at.getY(i) < 0.45) w = Math.max(w, Math.abs(at.getX(i))); return w; };
  const wide = calf();
  for (const legs of ['bare', 'leggings']) { r.wear({ bottom: 'skirt', legs }); assert.ok(calf() < wide - 0.005, legs); assert.ok(at.array.every(Number.isFinite)); }
  let above = 0; for (let i = 0; i < at.count; i++) if (before[3 * i + 1] > 0.85) above = Math.max(above, Math.abs(at.getX(i) - before[3 * i])); assert.equal(above, 0);
  const hem = () => { const p = worn(r)[0].geometry.attributes.position; return Array.from(p.array); }, first = hem();
  r.wear({ bottom: 'skirt', legs: 'trousers' }); assert.deepEqual(at.array, before); assert.deepEqual(hem(), first); // the skirt does not depend on the legs
  r.wear({ bottom: 'skirt' }); r.wear({}); assert.deepEqual(at.array, before);
});

test('chosen hair is kept for the next visit, the hair of a photo is not', () => {
  const m = {}, storage = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } };
  assert.deepEqual(keptHair(storage), {});
  keepHair(storage, { hair_style: 'afro', hair_color: '#d6303a', skin_tone: '#000000' });
  keepHair(storage, { hair_style: 'photo', hair_color: '#111111' });
  assert.deepEqual(keptHair(storage), { hair_style: 'afro', hair_color: '#d6303a' });
  for (const k of Object.keys(m)) m[k] = '{"hair_style":"beehive","hair_color":"red"}';
  assert.deepEqual(keptHair(storage), {});
});

test('fashion glasses fit the face and have whole rims', () => {
  for (const kind of names('eyewear').slice(2).filter((k) => !fromMirror(k))) { // Magic Mirror's own glasses: mirrorwear.test.js
    const plan = planShades(kind, '#112233'), made = buildGlasses(plan, { sideAt: () => 0.075, noseZ: 0.14, ear: { y: 1.689, z: 0.012 } });
    assert.ok(plan.rim.every(([x, y]) => x > 0.003 && x < 0.075 && Math.abs(y - 1.6845) < 0.04), kind);
    assert.ok(made.frame.position.every(Number.isFinite) && made.lenses.index.length > 0, kind);
  }
});

test('dress-up hair: a bob leaves the eyes free, and the tail hangs behind the head', () => {
  for (const s of ['afro', 'curly', 'spiky', 'mohawk', 'bob', 'ponytail', 'topknot']) assert.ok(HAIR_STYLES.includes(s));
  const { positions: b } = buildHair('bob'); let over = 0, all = 0;
  for (let i = 0; i < b.length; i += 3) { all++; if (b[i + 2] > 0.08 && Math.abs(b[i]) < 0.05 && b[i + 1] < 1.705 && b[i + 1] > 1.6) over++; }
  assert.ok(over / all < 0.002, `${over} of ${all} points before the eyes`);
  const { positions: t } = buildHair('ponytail'); let low = 9, z = 0;
  for (let i = 0; i < t.length; i += 3) if (t[i + 1] < low) { low = t[i + 1]; z = t[i + 2]; }
  assert.ok(low < 1.6 && z < -0.1);
});

test('looks: grown-up clothes first, every one in a group and with its pictures; a suggested outfit is one to go out in', () => {
  const order = LOOKS.map((l) => LOOK_GROUPS.indexOf(l.group)); assert.ok(!order.includes(-1)); assert.deepEqual(order, [...order].sort((a, b) => a - b), 'the groups follow each other');
  for (const g of LOOK_GROUPS) assert.ok(LOOKS.some((l) => l.group === g), g);
  assert.equal(new Set(LOOKS.map((l) => l.name)).size, LOOKS.length);
  for (const l of LOOKS) for (const k of ['male', 'female']) assert.ok(fs.existsSync(new URL(`../public/ui/outfit-${k}-${l.name.toLowerCase().replace(/[^a-z]+/g, '')}.webp`, import.meta.url)), `${k} ${l.name}`);
  for (let i = 1; i < 300; i++) { const l = surpriseLook(seeded(i)); assert.deepEqual([l.hat, l.print, l.hairFx, l.backdrop, l.bottom], ['none', '', 'none', 'studio', 'trousers']); assert.ok(!['cape', 'sherwani', 'anarkali'].includes(l.layer) && !['heart', 'star'].includes(l.eyewear)); }
});

test('a skirt goes with the legs, so that it lies over them when someone sits, and a plain one has no white hem', async () => {
  const r = await rig(), bones = r.parts.body.skeleton.bones.map((b) => b.name);
  for (const bottom of ['skirt', 'longskirt']) {
    r.wear({ bottom, bottomColor: '#6a1f2c' });
    const m = worn(r).at(-1), g = m.geometry.attributes, moves = (i, part) => { let w = 0; for (let k = 0; k < 4; k++) if (bones[g.skinIndex.getComponent(i, k)].endsWith(part)) w += g.skinWeight.getComponent(i, k); return w; };
    assert.ok(g.outward, 'kept off the legs');
    for (let i = 0; i < g.position.count; i++) {
      const y = g.position.getY(i), w = g.skinWeight; assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-5);
      if (y < 0.7) assert.ok(moves(i, 'Thigh') + moves(i, 'Calf') > 0.99, `${bottom} at ${y}`);
      if (y < 0.35) assert.ok(moves(i, 'Calf') > 0.7, 'below the knee with the shins');
    }
    const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.material.onBeforeCompile(s); assert.notEqual(s.uniforms.clothB.value.getHexString(), 'ffffff');
  }
});
