// How the arms are held while one stands (avatar/posing.js): on both bodies, in every pose, and out of the way of everything else.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { POSES, measureTrunk } from '../src/avatar/posing.js';
import { normalizeSpec } from '../src/avatar/spec.js';

const load = async (kind) => { const b = fs.readFileSync(new URL(`../public/models/${kind}/${kind}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')).scene; };
const man = async (o) => createAvatar(buildMaleRig({ model: await load('male08') }, { spec: normalizeSpec({ ...o }) })), woman = async (o) => createAvatar(buildFemaleRig({ model: await load('female01') }, { spec: normalizeSpec({ ...o }) }));
const at = (a, n) => a.object3d.worldToLocal(a.object3d.getObjectByName(n).getWorldPosition(new THREE.Vector3()));
const run = (a, s, each) => { for (let i = 0; i < s * 30; i++) { a.update(1 / 30); each?.(); } };
const until = (a, name) => { for (let i = 0; i < 9000 && a.standing !== name; i++) a.update(1 / 30); assert.equal(a.standing, name); run(a, 0.5); };

for (const [kind, make] of [['male', man], ['female', woman]]) test(`${kind}: every pose comes in turn, both hands stay outside the body and above the knees, and nothing jumps`, async () => {
  for (const o of [{}, { height: 1.15, build: 1.1 }, { body_shape: 'slim', height: 0.85 }]) {
    const a = await make(o), size = a.object3d.scale.y; let last = null, most = 0; const seen = new Set();
    run(a, 1); assert.equal(a.standing, POSES[kind][0].name, 'the best one first');
    const step = () => { a.object3d.updateMatrixWorld(true); const now = ['L', 'R'].map((s) => at(a, `Bip01_${s}_Hand`)); if (last) most = Math.max(most, ...now.map((p, i) => p.distanceTo(last[i]))); last = now; };
    for (const p of POSES[kind]) {
      until(a, p.name); a.object3d.updateMatrixWorld(true); seen.add(p.name);
      const hips = at(a, 'Bip01_Pelvis'), hands = ['L', 'R'].map((s) => at(a, `Bip01_${s}_Hand`));
      for (const h of hands) assert.ok(h.y > hips.y - 0.2 && h.y < hips.y + 0.35, `${p.name}: hand at ${h.y.toFixed(2)}, hips at ${hips.y.toFixed(2)}`);
      if (p.name !== 'easy') assert.ok(hands[0].distanceTo(new THREE.Vector3(-hands[1].x, hands[1].y, hands[1].z)) > 0.02, `${p.name}: the two arms are not alike`);
    }
    last = null; run(a, 45, step); assert.ok(most < 0.05, `most ${most.toFixed(3)} m in a frame at size ${size}`);
  }
});

test('a wave, walking and sitting have the arms; reduced motion keeps the first pose', async () => {
  const a = await woman(); run(a, 1); a.object3d.updateMatrixWorld(true); const elbow = at(a, 'Bip01_L_Forearm');
  a.setWalk(1.2); run(a, 1.5); a.object3d.updateMatrixWorld(true); assert.ok(at(a, 'Bip01_L_Forearm').x < elbow.x - 0.08, 'walking, the hand has left the hip'); a.setWalk(0); run(a, 1.5);
  const b = await woman(); run(b, 1); b.play('wave'); run(b, 1.2); b.object3d.updateMatrixWorld(true); assert.ok(at(b, 'Bip01_R_Hand').y > 1.2, 'the wave is up'); assert.ok(at(b, 'Bip01_L_Forearm').x > elbow.x - 0.04, 'the other hand stays on the hip');
  const c = await man(); c.setReducedMotion(true); run(c, 60); assert.equal(c.standing, 'pocket');
  c.standAs(2); run(c, 0.2); assert.equal(c.standing, 'pockets', 'another one to begin with'); c.setSit(0.46, null, true); run(c, 1); c.object3d.updateMatrixWorld(true); assert.ok(at(c, 'Bip01_L_Hand').z > 0.1, 'the hands lie on the legs');
});

test('somebody who is still hidden is measured as well, so the hands do not move when they are shown', async () => {
  const a = await man({ build: 1.1 }), b = await man({ build: 1.1 }); b.object3d.visible = false; run(a, 1); run(b, 1);
  for (const o of [a, b]) o.object3d.updateMatrixWorld(true);
  assert.ok(at(a, 'Bip01_L_Hand').distanceTo(at(b, 'Bip01_L_Hand')) < 0.004);
});

test('the trunk is as wide as it is, without the arms', async () => {
  const a = await man(); run(a, 0.1); a.object3d.updateMatrixWorld(true); const t = measureTrunk(a.object3d);
  for (const y of [0.95, 1.05, 1.15]) { assert.ok(t.side(y, true) > 0.09 && t.side(y, true) < 0.24, `${y}: ${t.side(y, true)}`); assert.ok(t.front(0, y) > 0.05 && t.front(0, y) < 0.26); }
});
