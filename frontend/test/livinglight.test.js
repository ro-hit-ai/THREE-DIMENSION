// The light that follows the mood (src/living/light.js) and opening the drawer at a part (src/ui/open.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LIGHTS, createMoodLight, lightFor } from '../src/living/light.js';
import { addStudioLights } from '../src/studio.js';
import { MOOD_NAMES } from '../src/avatar/moods.js';
import { PLACES, createOpener } from '../src/ui/open.js';

function make(reduced = false) {
  const scene = new THREE.Scene(), backdrop = scene.background = new THREE.Texture();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial({ color: 0x8a92a8 }));
  const stage = { scene, lights: { ...addStudioLights(scene), ground, backdrop } };
  const light = createMoodLight({ stage, reducedMotion: () => reduced });
  const run = (s) => { for (let t = 0; t < s; t += 1 / 60) light.update(1 / 60); };
  const state = () => JSON.stringify([stage.lights.key, ...stage.lights.rims].map((l) => [+l.intensity.toFixed(4), l.color.getHexString()]).concat([ground.material.color.getHexString(), +scene.backgroundIntensity.toFixed(4)]));
  return { stage, light, run, state, ground, scene };
}

test('every mood of the avatar has its light; an unknown one is the plain studio', () => {
  for (const m of [...MOOD_NAMES, 'stage']) assert.notEqual(lightFor(m), LIGHTS.neutral, m);
  for (const m of [null, undefined, 'sad', 'toString']) assert.equal(lightFor(m), LIGHTS.neutral);
});

test('it eases to the mood, stands still there, and comes back exactly', () => {
  const { light, run, state, stage } = make(), before = state();
  light.update(1 / 60); assert.equal(state(), before, 'nothing changes without a mood');
  light.setMood('happy'); light.update(1 / 60);
  const first = stage.lights.rims[0].intensity;
  assert.ok(first > 1 && first < 1.2, `a small first step: ${first}`);
  run(4); assert.equal(light.moving, false); assert.ok(Math.abs(stage.lights.rims[0].intensity - LIGHTS.happy.rim) < 1e-9);
  const c = stage.lights.rims[0].color; assert.ok(c.r > c.b, 'warm');
  light.setMood('happy'); assert.equal(light.moving, false, 'the same name again costs nothing');
  light.setMood('thinking'); run(4); assert.ok(stage.lights.rims[0].color.b > stage.lights.rims[0].color.r, 'cool');
  light.setMood(null); run(4); assert.equal(state(), before);
});

test('the lamp on the face changes little, so skin keeps its colour', () => {
  for (const m of Object.keys(LIGHTS)) {
    const { light, run, stage } = make(), plain = stage.lights.key.color.clone();
    light.setMood(m); run(5);
    const { intensity, color } = stage.lights.key;
    assert.ok(intensity > 1.7 && intensity < 2.2, `${m} ${intensity}`);
    assert.ok(Math.max(...['r', 'g', 'b'].map((k) => Math.abs(color[k] - plain[k]))) < 0.25, `${m} ${color.getHexString()}`);
  }
});

test('stage lamps go round slowly and never jump; with reduced motion they stand still', () => {
  const { light, stage } = make(), lamp = stage.lights.rims[0];
  light.setMood('stage'); for (let i = 0; i < 300; i++) light.update(1 / 60);
  assert.equal(light.moving, true);
  let biggest = 0; const first = lamp.color.clone();
  for (let i = 0; i < 1100; i++) { const was = lamp.color.clone(); light.update(1 / 60); biggest = Math.max(biggest, ...['r', 'g', 'b'].map((k) => Math.abs(lamp.color[k] - was[k]))); if (i === 300) assert.notEqual(lamp.color.getHexString(), first.getHexString()); }
  assert.ok(biggest < 0.02, `per picture: ${biggest}`);
  const other = make(), names = ['happy', 'stage', 'angry', 'stage', null, 'thinking'], all = [other.stage.lights.key, ...other.stage.lights.rims];
  let jump = 0;
  for (const n of names) { other.light.setMood(n); for (let i = 0; i < 90; i++) { const was = all.map((l) => l.color.clone().multiplyScalar(l.intensity)); other.light.update(1 / 60); all.forEach((l, j) => { const c = l.color.clone().multiplyScalar(l.intensity); jump = Math.max(jump, ...['r', 'g', 'b'].map((k) => Math.abs(c[k] - was[j][k]))); }); } }
  assert.ok(jump < 0.2, `from any mood to any other: ${jump}`);
  const calm = make(true); calm.light.setMood('stage'); calm.light.update(1 / 60);
  assert.equal(calm.light.moving, false); const s = calm.state(); calm.run(2); assert.equal(calm.state(), s);
});

test('a Dress up backdrop keeps its own floor and brightness, and the mood returns with the studio', () => {
  const { light, run, scene, ground, stage } = make();
  light.setMood('angry'); run(4); const floor = ground.material.color.getHexString();
  scene.background = new THREE.Texture(); ground.material.color.set('#f3dfb4'); run(0.1);
  assert.equal(scene.backgroundIntensity, 1); assert.equal(ground.material.color.getHexString(), 'f3dfb4');
  scene.background = stage.lights.backdrop; ground.material.color.set(0x8a92a8); run(0.1);
  assert.equal(ground.material.color.getHexString(), floor); assert.equal(scene.backgroundIntensity, LIGHTS.angry.room);
});

test('opening the drawer at a part: Dress up where it fits, else the row in Character, else nothing', () => {
  const said = [], rows = ['Skin', 'Hair style', 'T-shirt', 'Trousers'].map((n) => ({ hidden: false, querySelector: () => ({ textContent: n }) }));
  const panel = { hidden: true }, doc = { querySelectorAll: () => rows, getElementById: (id) => (id === 'spec-panel' ? panel : { click() { panel.hidden = false; said.push('open'); } }) };
  const dressing = { available: true, show: (...a) => said.push(a.join(':')) }, o = createOpener({ dressing, doc, showPart: (row) => said.push(row.querySelector().textContent) });
  for (const p of Object.keys(PLACES)) assert.equal(o.openAt(p), true, p);
  assert.deepEqual(said.splice(0), ['hair:', 'open', 'Skin', 'clothes:Shirt', 'clothes:Bottom', 'clothes:Shoes']);
  dressing.available = false;
  assert.equal(o.openAt('hair'), true); assert.deepEqual(said.splice(0), ['Hair style']);
  assert.equal(o.canOpen('shoes'), false); assert.equal(o.openAt('shoes'), false); assert.equal(o.openAt('nose'), false);
  assert.deepEqual(said, []);
});
