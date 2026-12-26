// Dancing for two (avatar/dance.js): one clock, the hands meet on every body, nothing jumps, and it ends softly.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DANCES, TURN, danceSpots } from '../src/avatar/dance.js';
import { createAvatar, createStyledAvatar } from '../src/avatar/index.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { normalizeSpec } from '../src/avatar/spec.js';

const load = async (kind) => { const b = fs.readFileSync(new URL(`../public/models/${kind}/${kind}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')).scene; };
const MAKE = { man: async (o) => createAvatar(buildMaleRig({ model: await load('male08') }, { spec: normalizeSpec({ sex: 'male', ...o }) })), woman: async (o) => createAvatar(buildFemaleRig({ model: await load('female01') }, { spec: normalizeSpec({ sex: 'female', ...o }) })), drawn: async (o) => createStyledAvatar(normalizeSpec({ ...o })) };
const PAIRS = [[['man', {}], ['woman', {}]], [['woman', { height: 0.88 }], ['man', { height: 1.12 }]], [['man', {}], ['man', {}]], [['woman', {}], ['drawn', {}]]];
async function pair([one, two], name) {
  const all = [await MAKE[one[0]](one[1]), await MAKE[two[0]](two[1])], scene = new THREE.Scene(), w = { t: 0, turn: null }, scales = all.map((a) => a.viewScale); scene.add(...all.map((a) => a.object3d));
  all.forEach((a, role) => a.setDance({ name, role, clock: () => w.t, scales, turn: () => w.turn }));
  const run = (s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { w.t += 1 / 60; danceSpots(name, w.t, { turn: w.turn, scales }).forEach((p, j) => { const o = all[j].object3d; o.position.x = p.x; o.position.z = p.z; o.rotation.y = p.yaw; }); for (const a of all) a.update(1 / 60); scene.updateMatrixWorld(true); each?.(); } };
  return { all, run, w };
}
const palm = (a, s) => { const o = a.object3d, f = o.getObjectByName(`Bip01_${s}_Finger2`), v = new THREE.Vector3(); return f ? f.getWorldPosition(v) : a.joints[`wrist_${s.toLowerCase()}`].localToWorld(v.set(0, -0.07, 0)); };

test('the places come from the clock alone: the same on both screens, never too near, and back to the front after a turn', () => {
  for (const name of DANCES) for (let t = 0; t < 40; t += 0.1) { const [a, b] = danceSpots(name, t, { turn: 10 }), [c] = danceSpots(name, t, { turn: 10 }), d = Math.hypot(a.x - b.x, a.z - b.z); assert.deepEqual(a, c); assert.ok(d > 0.48 && d < 1.3, `${name} ${t}: ${d}`); }
  const at = (t) => danceSpots('slow', t, { turn: 10 })[1].yaw - danceSpots('slow', t)[1].yaw; assert.equal(danceSpots('slow', 12, { turn: 10, scales: [0.9, 1.1] })[1].yaw, danceSpots('slow', 12)[1].yaw, 'the shorter one turns'); assert.equal(at(9.9), 0); assert.ok(Math.abs(at(10 + TURN - 0.1) + 2 * Math.PI) < 1e-9);
});
test('the slow dance: the joined hands stay together, also under the turn, and no hand jumps', async () => {
  for (const who of PAIRS) {
    const { all, run, w } = await pair(who, 'slow'), label = JSON.stringify(who); let far = 0, was = null, jump = 0; run(2);
    const look = () => { const hands = all.flatMap((a) => ['L', 'R'].map((s) => palm(a, s))); far = Math.max(far, hands[0].distanceTo(hands[3])); if (was) jump = Math.max(jump, ...hands.map((h, i) => h.distanceTo(was[i]))); was = hands; };
    run(6, look); assert.ok(far < 0.09, `${label}: ${far.toFixed(3)} apart`); w.turn = w.t; far = 0; run(TURN + 0.5, look); assert.ok(far < 0.16, `${label}, turning: ${far.toFixed(3)} apart`); assert.ok(jump < 0.08, `${label}: ${jump.toFixed(3)}`);
  }
});
test('the lively dance: both in step, palms meet in the clapping, and the two never get into each other', async () => {
  const { all, run, w } = await pair(PAIRS[2], 'lively'); let near = 9, clap = 9, mirror = 0, was = null, jump = 0; run(1.5);
  run(32, () => { const [al, ar, bl, br] = all.flatMap((a) => ['L', 'R'].map((s) => palm(a, s))); near = Math.min(near, al.distanceTo(br)); if (w.t > 9 && w.t < 15) clap = Math.min(clap, al.distanceTo(ar)); mirror = Math.max(mirror, Math.abs(al.y - br.y), Math.abs(ar.y - bl.y)); const now = [al, ar, bl, br]; if (was) jump = Math.max(jump, ...now.map((h, i) => h.distanceTo(was[i]))); was = now; });
  assert.ok(near > 0.12, `${near.toFixed(3)}`); assert.ok(clap < 0.09, `${clap.toFixed(3)}`); assert.ok(mirror < 0.05, `out of step by ${mirror.toFixed(3)}`); assert.ok(jump < 0.08, `${jump.toFixed(3)}`);
});
test('it stops softly, and one can change from one dance to the other', async () => {
  const { all, run, w } = await pair(PAIRS[0], 'slow'), a = all[0]; run(3); assert.ok(a.dancing); a.setDance({ name: 'lively', role: 0, clock: () => w.t }); run(2); a.setDance(null); let was = palm(a, 'L'), jump = 0; run(1.5, () => { const p = palm(a, 'L'); jump = Math.max(jump, p.distanceTo(was)); was = p; }); assert.ok(!a.dancing && jump < 0.06, `${jump}`); assert.ok(a.object3d.position.y < 0.05);
});
