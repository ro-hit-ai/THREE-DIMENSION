import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { TAILORED } from '../src/avatar/outfit.js';
import { readGarment, sewTailored } from '../src/avatar/tailored.js';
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
