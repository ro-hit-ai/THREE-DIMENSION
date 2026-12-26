import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { readGarment, sewTailored } from '../src/avatar/tailored.js';

const file = readFileSync(new URL('../public/models/clothes/sherwani.bin', import.meta.url)), buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), data = readGarment(buffer);

test('the sherwani is light and whole', () => {
  const { head, position, weight, index, bones } = data;
  assert.ok(head.indices / 3 < 13000, `${head.indices / 3} triangles`); assert.ok(file.length < 300000);
  assert.equal(Math.max(...index), head.vertices - 1);
  assert.ok(position.every(Number.isFinite)); assert.ok(Math.max(...bones) < head.bones.length);
  for (let i = 0; i < head.vertices; i++) assert.equal(weight[4 * i] + weight[4 * i + 1] + weight[4 * i + 2] + weight[4 * i + 3], 255);
  assert.ok(head.min[1] > 0.4 && head.min[1] < 0.5 && head.max[1] > 1.55 && head.max[1] < 1.65, 'from the knee to the neck');
});

test('it is sewn on the bones of the body by name, in the colours asked for', () => {
  const list = [...data.head.bones].reverse().map((name) => Object.assign(new THREE.Bone(), { name })), body = new THREE.SkinnedMesh(new THREE.BufferGeometry()); body.bind(new THREE.Skeleton(list), new THREE.Matrix4());
  const [coat, buttons] = sewTailored({ data, folds: new THREE.Texture(), cloth: new THREE.Texture() }, body, { a: '#5c1626', b: '#c09a52', metal: '#d4af37' });
  assert.equal(list[coat.geometry.attributes.skinIndex.array[0]].name, data.head.bones[data.bones[0]]);
  assert.equal(`#${coat.material.color.getHexString()}`, '#5c1626'); assert.ok(buttons.geometry.attributes.position.count > 0);
  body.skeleton.bones.pop(); assert.throws(() => sewTailored({ data }, body, { a: '#fff', b: '#fff', metal: '#fff' }), /other bones/);
});
