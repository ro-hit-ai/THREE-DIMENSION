// How far a body reaches at a height, for skirts (avatar/slice.js): the same as rays sent in every direction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { alongRay, reachAround } from '../src/avatar/slice.js';
test('as far as rays go: a round shape, one with a gap in the middle, and nothing beyond the limit', () => {
  const parts = [new THREE.SphereGeometry(0.16, 23, 17), new THREE.TorusKnotGeometry(0.12, 0.05, 90, 11), new THREE.CylinderGeometry(0.1, 0.2, 0.5, 19, 7).translate(0.09, 0, 0.02), new THREE.BoxGeometry(0.7, 0.3, 0.1)], ray = new THREE.Raycaster(); ray.far = 0.27;
  for (const g of parts) g.rotateY(0.0137).rotateX(0.0071); // a ray slips through where it meets a corner exactly
  for (const g of parts) for (const y of [-0.083, 0.0117, 0.0731]) {
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), got = reachAround(g.attributes.position, g.index, y);
    got.forEach((r, i) => { const a = (i / 48) * 2 * Math.PI; ray.set(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))); const want = ray.intersectObject(mesh).at(-1)?.distance ?? 0; assert.ok(Math.abs(want - r) < 1e-5, `${g.type} ${y} ${i}: ${r}, by ray ${want}`); });
  }
});
test('a ray meets the surface where three says it does, nearest and last', () => {
  const g = new THREE.TorusKnotGeometry(0.12, 0.05, 90, 11), mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); let met = 0;
  for (let i = 0; i < 300; i++) {
    const from = new THREE.Vector3(Math.sin(i), Math.cos(i * 1.7), Math.sin(i * 2.3)).multiplyScalar(0.3 * (i % 3)), dir = new THREE.Vector3(Math.cos(i * 0.9), Math.sin(i * 1.3), Math.cos(i * 2.1)).sub(i % 3 ? from.clone().multiplyScalar(4) : new THREE.Vector3()).normalize(), far = 0.4 + (i % 4) * 0.2;
    ray.set(from, dir); ray.far = far; const want = ray.intersectObject(mesh); met += want.length > 0;
    for (const last of [false, true]) { const got = alongRay(g.attributes.position, g.index, from, dir, far, last), w = want.at(last ? -1 : 0)?.distance ?? -1; assert.ok(Math.abs(got - w) < 1e-5, `${i} ${last}: ${got}, three ${w}`); }
  }
  assert.ok(met > 100, `${met}`);
});
