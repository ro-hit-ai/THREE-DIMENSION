import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { TAILORED } from '../src/avatar/outfit.js';
import { FABRICS, MADE_OF, closeHood, insideOf, readGarment, sewTailored, shorten } from '../src/avatar/tailored.js';
import { WARDROBE } from '../src/avatar/wardrobe.js';

const folder = new URL('../public/models/clothes/', import.meta.url), load = (name) => { const f = readFileSync(new URL(`${name}.bin`, folder)); return readGarment(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); };
const all = TAILORED.flatMap((n) => [`${n}-him`, `${n}-her`]);

test('every garment made as cloth is there for him and for her, light and whole', () => {
  for (const name of all) {
    const { head, position, weight, index, bones } = load(name);
    let bytes = 0; for (const end of ['.bin', '-normal.webp', '-cloth.webp']) { const f = new URL(name + end, folder); assert.ok(existsSync(f), name + end); bytes += readFileSync(f).length; }
    assert.ok(bytes < 1.3e6, `${name}: ${bytes} bytes`); assert.ok(head.indices / 3 < 20000, `${name}: ${head.indices / 3} triangles`);
    assert.equal(Math.max(...index), head.vertices - 1, name); assert.ok(position.every(Number.isFinite), name); assert.ok(Math.max(...bones) < head.bones.length, name);
    for (let i = 0; i < head.vertices; i++) assert.equal(weight[4 * i] + weight[4 * i + 1] + weight[4 * i + 2] + weight[4 * i + 3], 255);
    assert.ok(Math.abs(head.min[1] - head.hem) < 0.08 && head.max[1] > 1.48 && head.max[1] < 1.68, `${name} from ${head.min[1]} to ${head.max[1]}`);
    assert.ok(Math.max(-head.min[0], head.max[0]) < 0.75, `${name} is no wider than his arms`);
  }
});

test('each of them can be chosen', () => { for (const n of TAILORED) assert.ok(WARDROBE.layer.some(([v]) => v === n), n); });

test('it is sewn on the bones of the body by name, in the colours asked for', () => {
  const data = load('sherwani-him'), list = [...data.head.bones].reverse().map((name) => Object.assign(new THREE.Bone(), { name })), body = new THREE.SkinnedMesh(new THREE.BufferGeometry()); body.bind(new THREE.Skeleton(list), new THREE.Matrix4());
  const [coat, buttons] = sewTailored({ data, folds: new THREE.Texture(), cloth: new THREE.Texture() }, body, { a: '#5c1626', b: '#c09a52', metal: '#d4af37' });
  assert.equal(list[coat.geometry.attributes.skinIndex.array[0]].name, data.head.bones[data.bones[0]]);
  assert.equal(`#${coat.material.color.getHexString()}`, '#5c1626'); assert.ok(buttons.geometry.attributes.position.count > 0);
  body.skeleton.bones.pop(); assert.throws(() => sewTailored({ data }, body, { a: '#fff', b: '#fff', metal: '#fff' }), /other bones/);
});

test('every one of them can be put on by him and by her, and taken off again without a trace', async () => {
  globalThis.self ??= globalThis; const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { buildMaleRig } = await import('../src/avatar/maleRig.js'), { buildFemaleRig } = await import('../src/avatar/femaleRig.js');
  const model = async (which) => { const file = readFileSync(new URL(`../public/models/${which}/${which}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene; };
  const was = [globalThis.fetch, THREE.TextureLoader.prototype.loadAsync, console.warn], said = [];
  globalThis.fetch = async (at) => new Response(readFileSync(new URL(at.split('/').pop(), folder))); THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture(); console.warn = (...a) => said.push(a.join(' '));
  try {
    for (const r of [{ who: 'him', build: () => model('male08').then((m) => buildMaleRig({ model: m })) }, { who: 'her', build: () => model('female01').then((m) => buildFemaleRig({ model: m })) }]) {
      const rig = await r.build(), body = rig.parts.body.geometry, before = Float32Array.from(body.attributes.position.array), drawn = body.index.count, cloth = () => { let n = 0; rig.root.traverse((o) => { if (o.name === 'wardrobe' && o.material.normalMap) n++; }); return n; };
      for (const layer of TAILORED) {
        rig.wear({ layer }); await new Promise((f) => setTimeout(f, 30));
        assert.equal(cloth(), 1, `${r.who} ${layer}`); assert.ok(body.index.count < drawn, `${r.who} ${layer}: the shirt under it is left out`); assert.ok(body.attributes.position.array.every(Number.isFinite), `${r.who} ${layer}`);
      }
      rig.wear({ layer: 'none' }); assert.equal(cloth(), 0); assert.equal(body.index.count, drawn); const now = body.attributes.position.array; let off = 0, most = 0; for (let i = 0; i < before.length; i++) if (now[i] !== before[i]) { off++; most = Math.max(most, Math.abs(now[i] - before[i])); } assert.ok(now.length === before.length && off === 0, `${r.who}: ${off} of ${before.length} numbers differ, by ${most} at most`); // counted, not deepEqual: writing out the difference of two such long lists takes all the memory there is
    }
    assert.deepEqual(said, []);
  } finally { [globalThis.fetch, THREE.TextureLoader.prototype.loadAsync, console.warn] = was; }
});

test('what is worn under a garment is told how much room there is, all round and down to its hem', () => {
  for (const name of all) {
    const data = load(name), hem = data.head.hem; assert.equal(insideOf(data, hem - 0.05), null, name);
    for (const y of [hem + 0.01, 0.9, 0.97]) { const inside = insideOf(data, y); assert.equal(inside.length, 48, name); for (const v of inside) assert.ok(v.r > 0.05 && v.r < 0.32 && v.l >= 0 && v.t >= 0 && v.l + v.t <= 1.01, `${name} at ${y}: ${JSON.stringify(v)}`); }
    for (let i = 0; i < data.head.vertices; i++) { const x = data.position[3 * i], z = data.position[3 * i + 2]; if (Math.abs(data.position[3 * i + 1] - 0.9) > 0.01 || Math.abs(x) > 0.3) continue; const k = Math.round(((Math.atan2(x, z) / (2 * Math.PI)) * 48 + 48) % 48) % 48; assert.ok(insideOf(data, 0.9)[k].r <= Math.hypot(x, z) + 1e-9, name); }
  }
  assert.ok(insideOf(load('jacket-her'), 0.9).some((v) => v.open), 'the jacket stands open'); assert.ok(insideOf(load('hoodie-her'), 0.9).every((v) => !v.open), 'the hoodie does not');
});

test('every garment is made of a cloth the shader knows, and the hood closes at the throat', () => {
  for (const n of TAILORED) assert.ok(FABRICS.includes(MADE_OF[n]), n);
  for (const w of ['him', 'her']) {
    const { position } = load(`hoodie-${w}`), before = position.slice(); closeHood(position);
    for (let i = 0; i < position.length; i += 3) {
      assert.equal(position[i + 1], before[i + 1]); assert.ok(Math.abs(position[i] - before[i]) < 0.012);
      if (before[i + 1] < 1.42 || before[i + 2] < 0.02) assert.equal(position[i], before[i], 'only at the throat');
    }
  }
});

test('his suit jacket ends at the hip and keeps its sleeves', () => {
  const data = load('blazer-him'), was = data.position.slice(), { hem, buttons } = data.head; shorten(data);
  assert.ok(data.head.hem > hem + 0.04 && data.head.hem < 0.92, `hem ${hem} -> ${data.head.hem}`); assert.equal(data.head.buttons.length, buttons.length);
  let low = 9; for (let i = 0; i < was.length; i += 3) { const x = Math.abs(was[i]); if (x > 0.21) { for (let k = 0; k < 3; k++) assert.equal(data.position[i + k], was[i + k]); } else { low = Math.min(low, data.position[i + 1]); assert.ok(Math.abs(data.position[i]) <= x + 1e-6); } }
  assert.ok(low > 0.8, `lowest ${low}`);
});
