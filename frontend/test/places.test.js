// The 3D places (src/places/): what they may cost, that avatars have room to stand, and that nothing is left behind when one goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { REAL_PLACES } from '../src/places/index.js';
import { createParty } from '../src/party.js';
import { createMoodLight } from '../src/living/light.js';
import { addStudioLights } from '../src/studio.js';
import { understand } from '../src/living/understand.js';
import { DEFAULT_SPEC } from '../src/avatar/spec.js';
import { DEFAULT_LOOK } from '../src/avatar/wardrobe.js';

const meshes = (g) => { const all = []; g.traverse((o) => { if (o.geometry) all.push(o); }); return all; };

for (const [name, build] of Object.entries(REAL_PLACES)) test(`${name}: light enough for an ordinary laptop, with room for two avatars, and gone completely afterwards`, () => {
  const place = build(), all = meshes(place.group), triangles = all.reduce((n, o) => n + (o.isPoints ? 0 : (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.count ?? 1), 0);
  assert.ok(triangles < 140000, `${triangles} triangles`); assert.ok(all.length <= 18, `${all.length} meshes`);
  let lamps = 0; place.group.traverse((o) => { lamps += o.isLight ? 1 : 0; }); assert.equal(lamps, 0, 'its light is worked out while building');
  const at = place.group.children.find((o) => o.name === 'things').geometry.attributes, p = new THREE.Vector3();
  for (let i = 0; i < at.position.count; i++) {
    p.fromBufferAttribute(at.position, i); assert.ok(Number.isFinite(p.x + p.y + p.z + at.color.getX(i) + at.color.getY(i) + at.color.getZ(i)));
    assert.ok(Math.hypot(p.x, p.z) > 1.9 || p.y < 0.1 || p.y > 2.4, `something stands where the avatars are: ${p.toArray().map((v) => v.toFixed(2))}`);
  }
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.3, 3.25); camera.updateMatrixWorld(); for (let i = 0; i < 5; i++) place.update(0.1, camera);
  const things = new Set(all.flatMap((o) => [o.geometry, o.material, o.material.map].filter(Boolean))), gone = new Set(); for (const x of things) x.addEventListener('dispose', () => gone.add(x));
  const scene = new THREE.Scene(); scene.add(place.group); place.dispose(); assert.equal(gone.size, things.size); assert.equal(scene.children.length, 0);
});

test('with "reduce motion" on a place stands still', () => {
  for (const name of ['beach', 'stage', 'disco', 'festival', 'mountains']) { const p = REAL_PLACES[name]({ calm: () => true }), m = meshes(p.group).find((o) => o.material.uniforms?.time); p.update(1); assert.equal(m.material.uniforms.time.value, 0, name); }
});

test('going to a place and back: background, fog and floor of the studio are as before, and the place brings its light', () => {
  const scene = new THREE.Scene(), ground = new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial({ color: 0x8a92a8, transparent: true })); scene.background = new THREE.Color(0x111111); scene.fog = new THREE.Fog(0x363b49, 8, 20); scene.add(ground);
  const state = () => JSON.stringify([scene.background.getHex(), scene.fog.color.getHex(), scene.fog.near, scene.fog.far, ground.visible, ground.material.transparent, scene.children.length]), lights = [], party = createParty({ scene }, { onPlace: (l) => lights.push(l) }), before = state();
  party.backdrop('beach'); assert.equal(ground.visible, false); assert.ok(party.place && lights.at(-1).key > 1); const first = party.place;
  party.backdrop('beach'); assert.equal(party.place, first, 'not built again'); party.backdrop('candle'); assert.notEqual(party.place, first); assert.equal(scene.children.filter((o) => o.name === 'place').length, 1);
  party.backdrop('studio'); assert.equal(state(), before); assert.equal(party.place, null); assert.equal(lights.at(-1), null);
});

test('the light of a place is there while no mood is set; a mood has its own, and the studio comes back exactly', () => {
  const scene = new THREE.Scene(), backdrop = scene.background = new THREE.Texture(), ground = new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial()), stage = { scene, lights: { ...addStudioLights(scene), ground, backdrop } };
  const light = createMoodLight({ stage }), run = () => { for (let i = 0; i < 480; i++) light.update(1 / 60); }, rim = () => stage.lights.rims[0].intensity, plain = [rim(), stage.lights.key.intensity];
  light.setPlace({ key: 0.8, keyTint: 0xffc48a, rim: 2, rimTint: 0xff9a4c, room: 1 }); run(); assert.ok(Math.abs(rim() / plain[0] - 2) < 0.01 && Math.abs(stage.lights.key.intensity / plain[1] - 0.8) < 0.01);
  light.setMood('happy'); run(); assert.ok(Math.abs(rim() / plain[0] - 1.9) < 0.01); light.setMood(null); run(); assert.ok(Math.abs(rim() / plain[0] - 2) < 0.01);
  light.setPlace(null); run(); assert.deepEqual([+rim().toFixed(4), +stage.lights.key.intensity.toFixed(4)], plain.map((v) => +v.toFixed(4)));
});

test('in a place the front lamp and the two behind go round with whoever looks on, in a mood too; the main lamp stays, and the studio has them back', () => {
  const scene = new THREE.Scene(), ground = new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial()), camera = new THREE.PerspectiveCamera(), controls = { target: new THREE.Vector3(0, 1, 0) };
  const stage = { scene, camera, controls, lights: { ...addStudioLights(scene), ground, backdrop: null } }, { key, front, rims } = stage.lights, all = [key, front, ...rims], at = () => all.map((l) => l.position.toArray().map((v) => +v.toFixed(6))), before = at(), power = front.intensity;
  const light = createMoodLight({ stage }), run = () => { for (let i = 0; i < 480; i++) light.update(1 / 60); }, seen = (l) => l.position.clone().setY(0).normalize().dot(camera.position.clone().setY(0).normalize());
  light.setPlace({ key: 1, keyTint: null, front: 4, frontTint: 0xffd6ae, rim: 2, rimTint: [0x9fbcff, 0xffb070], room: 1 });
  const strong = [];
  for (const mood of [null, 'happy']) for (const a of [0.96, 2.5, 4.1, 5.6]) {
    light.setMood(mood); camera.position.set(3 * Math.sin(a), 1.5, 3 * Math.cos(a)); run(); strong.push(front.intensity);
    assert.ok(seen(front) > 0.5, `in front, ${mood} ${a}`); for (const r of rims) assert.ok(seen(r) < -0.5, `behind, ${mood} ${a}`); assert.deepEqual(at()[0], before[0]);
  }
  assert.ok(strong[2] > 1.8 * strong[0], 'stronger where the main lamp is behind'); assert.ok(Math.abs(strong[0] / power - 4) < 0.05);
  light.setMood(null); light.setPlace(null); run(); assert.deepEqual(at(), before); assert.equal(+front.intensity.toFixed(4), +power.toFixed(4));
});

test('one can ask for them', () => {
  const now = { kind: 'male', canWear: true, hairStyles: [['short', 'Short']], spec: DEFAULT_SPEC, look: DEFAULT_LOOK };
  for (const [words, place] of [['take me to the café', 'cafe'], ['take me to a cafe', 'cafe'], ['coffee shop', 'cafe'], ['go to the beach', 'beach'], ['put me on stage', 'stage'], ['on a stage and dance', 'stage'], ['take me to a rooftop', 'rooftop'], ['take me to the disco', 'disco'], ['dance at a disco', 'disco'], ['take me to a festival', 'festival']]) assert.equal(understand(words, now).look.backdrop, place, words);
  for (const words of ['disco', 'disco dance', 'do the disco dance']) { const r = understand(words, now); assert.deepEqual(r.plays, ['disco'], words); assert.equal(r.look.backdrop, undefined, words); }
});

test('the café: from outside the door nothing of its front stands before the two inside', () => {
  const p = REAL_PLACES.cafe({ calm: () => true }), near = p.group.getObjectByName('near'), camera = new THREE.PerspectiveCamera(), drawn = (z) => { camera.position.set(0, 1.5, z); camera.updateMatrixWorld(); near.onBeforeRender(null, null, camera); return near.geometry.drawRange.count; };
  p.group.updateMatrixWorld(); assert.equal(drawn(6), 0); assert.equal(drawn(3), Infinity); assert.equal(drawn(8), 0); p.dispose();
});
