// Realistic or stylized (src/avatar/drawing.js): one avatar, two ways of drawing it. What the pictures look like is checked in a browser, not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar, createStyledAvatar } from '../src/avatar/index.js';
import { clothMaterial } from '../src/avatar/cloth.js';
import { DRAWINGS, createDrawing, hasOutline, inkWidth, keepDrawing, keptDrawing } from '../src/avatar/drawing.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { addEyes, buildMaleRig, eyeUniforms, strandMaterial } from '../src/avatar/maleRig.js';
import { buildFuzz } from '../src/avatar/hairFuzz.js';
import { DEFAULT_SPEC } from '../src/avatar/spec.js';
import { createMoodLight } from '../src/living/light.js';
import { LOOK_LAMPS, addStudioLights } from '../src/studio.js';

const load = async (name) => { const f = fs.readFileSync(new URL(`../public/models/${name}/${name}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '')).scene; };
const draw = (scene) => scene.onBeforeRender({ compile() {} }, scene, new THREE.PerspectiveCamera()); // what three.js calls before each picture
const meshes = (root) => { const all = []; root.traverse((o) => { if (o.isMesh && o.name !== 'cartoon-outline') all.push(o); }); return all; };
const outlines = (root) => { const all = []; root.traverse((o) => { if (o.name === 'cartoon-outline') all.push(o); }); return all; };
/** The shader as it goes to the graphics chip, before three.js fills in its includes. */
const compiled = (m, lib = 'physical') => { const s = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader }; m.onBeforeCompile(s, null); return s; };
const onStage = (avatar, name) => { const scene = new THREE.Scene(); scene.add(avatar.object3d); return { scene, drawing: createDrawing(scene, { name }) }; };

test('the choice is kept between visits; anything odd is realistic', () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  assert.equal(keptDrawing(storage), 'realistic');
  for (const d of DRAWINGS) { keepDrawing(storage, d); assert.equal(keptDrawing(storage), d); }
  storage.setItem([...box.keys()][0], 'oil paint'); assert.equal(keptDrawing(storage), 'realistic');
  const shut = { getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } };
  assert.equal(keptDrawing(shut), 'realistic'); assert.doesNotThrow(() => keepDrawing(shut, 'stylized'));
});

for (const [name, build] of [['male08', buildMaleRig], ['female01', buildFemaleRig]]) {
  test(`${name}: changing the look keeps the same body, shape and materials, and compiles nothing again`, async () => {
    const avatar = createAvatar(build({ model: await load(name) })), { scene, drawing } = onStage(avatar);
    draw(scene);
    const before = meshes(avatar.object3d).map((m) => ({ m, material: m.material, version: m.material.version, geometry: m.geometry, points: Float32Array.from(m.geometry.attributes.position.array) }));
    assert.ok(outlines(avatar.object3d).every((o) => !o.visible), 'no outline in the realistic look');
    drawing.set('stylized'); draw(scene);
    assert.equal(drawing.name, 'stylized');
    assert.ok(outlines(avatar.object3d).some((o) => o.visible));
    const after = meshes(avatar.object3d);
    assert.equal(after.length, before.length);
    before.forEach(({ m, material, version, geometry, points }, i) => {
      assert.equal(after[i], m); assert.equal(m.material, material); assert.equal(material.version, version, 'no new shader'); assert.equal(m.geometry, geometry);
      assert.deepEqual(m.geometry.attributes.position.array, points);
    });
    drawing.set('realistic'); draw(scene);
    assert.ok(outlines(avatar.object3d).every((o) => !o.visible));
  });

  test(`${name}: outlines share bones and face shapes, so gestures, moods and speech move them too`, async () => {
    const avatar = createAvatar(build({ model: await load(name) })), { scene } = onStage(avatar, 'stylized');
    draw(scene);
    const head = avatar.object3d.getObjectByName('head'), line = head.children.find((o) => o.name === 'cartoon-outline');
    assert.equal(line.geometry, head.geometry); assert.equal(line.skeleton, head.skeleton);
    avatar.setMood('happy'); avatar.play('wave'); avatar.setSpeaking(true); avatar.setMouth({ open: 0.8 });
    for (let i = 0; i < 40; i++) avatar.update(0.025);
    draw(scene);
    assert.equal(line.morphTargetInfluences, head.morphTargetInfluences); assert.ok(line.morphTargetInfluences.some((v) => v > 0.05));
    const at = (m) => m.getVertexPosition(100, new THREE.Vector3()).applyMatrix4(m.matrixWorld);
    scene.updateMatrixWorld(true); assert.ok(at(head).distanceTo(at(line)) < 1e-6);
    const hits = new THREE.Raycaster(new THREE.Vector3(0, 1.6, 3), new THREE.Vector3(0, 0, -1)).intersectObject(avatar.object3d);
    assert.ok(hits.length && hits.every((h) => h.object.name !== 'cartoon-outline'), 'not something to touch');
  });
}

test('hair, clothes and people that come later get the look before their first picture', async () => {
  const avatar = createAvatar(buildMaleRig({ model: await load('male08') })), { scene, drawing } = onStage(avatar, 'stylized');
  draw(scene);
  const known = new Set(meshes(avatar.object3d));
  avatar.applySpec({ ...DEFAULT_SPEC, hair_style: 'wavy' }); avatar.wear({ layer: 'jacket', hat: 'beanie', eyewear: 'round', necklace: 'pearls' });
  const added = meshes(avatar.object3d).filter((m) => !known.has(m));
  assert.ok(added.length >= 4, `${added.length} new meshes`);
  const guest = createStyledAvatar(DEFAULT_SPEC); scene.add(new THREE.Group().add(guest.object3d)); // as someone in a live room
  draw(scene);
  for (const m of [...added, ...meshes(guest.object3d)].filter((x) => x.material.isMeshStandardMaterial)) assert.equal(compiled(m.material).uniforms.cartoon.value, 1, m.name);
  assert.ok(outlines(guest.object3d).some((o) => o.visible));
  const uniform = compiled(added.find((m) => m.material.isMeshStandardMaterial).material).uniforms.cartoon;
  drawing.set('realistic'); assert.equal(uniform.value, 0, 'one number for all of them');
});

test('only avatars change: the floor and other things on the stage do not', () => {
  const scene = new THREE.Scene(), floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial()); scene.add(floor);
  createDrawing(scene, { name: 'stylized' }); draw(scene);
  assert.equal(floor.children.length, 0); assert.equal(compiled(floor.material).uniforms.cartoon, undefined);
});

test('every kind of material takes all the pieces, and each keeps a shader of its own', () => {
  const eyes = eyeUniforms(1.6), head = new THREE.MeshStandardMaterial({ map: new THREE.Texture() }); addEyes(head, { closed: null }, eyes);
  const all = { head, hair: strandMaterial({}), cloth: clothMaterial({ a: '#ff0000', b: '#ffffff' }), plain: new THREE.MeshStandardMaterial() };
  const scene = new THREE.Scene(), root = new THREE.Group(); root.name = 'avatar-root'; scene.add(root);
  for (const m of Object.values(all)) root.add(new THREE.Mesh(new THREE.SphereGeometry(0.1), m));
  createDrawing(scene, { name: 'stylized' }); draw(scene);
  const keys = Object.values(all).map((m) => m.customProgramCacheKey());
  assert.equal(new Set(keys).size, keys.length, 'three.js would reuse the first shader for another material');
  for (const [name, m] of Object.entries(all)) {
    const f = compiled(m).fragmentShader;
    for (const piece of ['uniform float cartoon;', 'vec3 cartoonOwn', 'normal = nonPerturbedNormal;', 'vec3 band', 'outgoingLight = mix(paint']) assert.equal(f.split(piece).length, 2, `${name}: ${piece} once`);
    assert.equal((f.match(/\*= cartoonSmooth\(/g) ?? []).length, name === 'hair' ? 0 : 1, `${name}: smoothed once`);
  }
  const f = compiled(head).fragmentShader;
  assert.match(f, /cartoonSmooth\(map, uvM/, 'the mouth of a photo opens in the picture: smoothing follows it');
  assert.match(compiled(all.hair).fragmentShader, /hairVary = 0\.2/);
});

test('what gets an outline: solid things, not hair, glasses or small jewellery; a cut garment is cut in its outline too', () => {
  const ball = (r, m = {}) => new THREE.Mesh(new THREE.SphereGeometry(r), new THREE.MeshStandardMaterial(m));
  assert.ok(hasOutline(ball(0.1))); assert.ok(!hasOutline(ball(0.004))); assert.ok(!hasOutline(ball(0.1, { transparent: true }))); assert.ok(!hasOutline(ball(0.1, { alphaTest: 0.3 })));
  assert.ok(!hasOutline(new THREE.Mesh(new THREE.SphereGeometry(0.1), strandMaterial({}))));
  const glasses = new THREE.Group(); glasses.name = 'glasses'; glasses.add(ball(0.1)); assert.ok(!hasOutline(glasses.children[0]));
  const mesh = ball(0.1); assert.equal((hasOutline(mesh), mesh.geometry.boundingSphere), null, 'the rigs move points later: no bounds left behind');
  const scene = new THREE.Scene(), root = new THREE.Group(); root.name = 'avatar-root'; scene.add(root);
  root.add(new THREE.Mesh(new THREE.SphereGeometry(0.2), clothMaterial({ a: '#fff', b: '#000', cut: [0.05, 0.05, 0.5, 0.9] })));
  createDrawing(scene, { name: 'stylized' }); draw(scene);
  assert.match(compiled(outlines(root)[0].material, 'basic').fragmentShader, /if \(edge < 0\.0\) discard;/);
  assert.ok(inkWidth(0.7) < inkWidth(3.25) && inkWidth(3.25) < 0.004);
});

test('kept pictures hear of a change, and only of a change', () => {
  const drawing = createDrawing(new THREE.Scene()), heard = []; drawing.onChange((n) => heard.push(n));
  for (const n of ['realistic', 'stylized', 'stylized', 'realistic']) drawing.set(n);
  assert.deepEqual(heard, ['stylized', 'realistic']);
});

test('the page has the button and both choices', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['drawing-toggle', 'drawing-realistic', 'drawing-stylized']) assert.match(html, new RegExp(`id="${id}"`));
});

test('the lamps are warmer when stylized and come back exactly, also under a mood', () => {
  assert.deepEqual(Object.keys(LOOK_LAMPS), DRAWINGS);
  const scene = new THREE.Scene(), backdrop = scene.background = new THREE.Texture(), lamps = addStudioLights(scene), drawing = createDrawing(scene);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshStandardMaterial({ color: 0x8a92a8 }));
  drawing.onChange((name) => lamps.setLook(name)); // as stage.js does, before the mood's light is made
  const light = createMoodLight({ stage: { scene, drawing, lights: { ...lamps, ground, backdrop } } });
  const warmth = () => lamps.key.color.r / lamps.key.color.b, state = () => [lamps.key.intensity, lamps.key.color.getHexString()], run = () => { for (let t = 0; t < 5; t += 1 / 60) light.update(1 / 60); };
  const plain = state(), before = warmth();
  drawing.set('stylized'); assert.ok(warmth() > before); const warm = state();
  light.setMood('thinking'); run(); assert.notDeepEqual(state(), warm);
  drawing.set('realistic'); run(); light.setMood(null); run(); assert.deepEqual(state(), plain);
});

test('realistic: the hairs of a thin beard are faint, not black dots; hair of the head and a full beard are drawn as before', async () => {
  const avatar = createAvatar(buildMaleRig({ model: await load('male08') })), head = avatar.object3d.getObjectByName('head'), of = (style) => { const f = buildFuzz(head, style); return [f, compiled(f.material)]; };
  const [beard, s] = of('beard'), rule = s.fragmentShader.match(/thin = 1\.0 - smoothstep\(([\d.]+), ([\d.]+), fuzzFull\)/).slice(1).map(Number), thin = (d) => { beard.userData.density(d); return 1 - THREE.MathUtils.smoothstep(s.uniforms.fuzzFull.value, ...rule); };
  assert.match(s.fragmentShader, /if \(vLayer > 0\.001\) diffuseColor\.a \*= mix\(1\.0, 0\.4, thin\)/);
  assert.equal(thin(1), 0); assert.ok(thin(0.25) > 0.95); assert.ok(thin(0.5) > 0.2 && thin(0.5) < thin(0.35));
  assert.doesNotMatch(of('short')[1].fragmentShader, /thin = /);
});
test('a thin beard is only a soft shade when stylized; the hair of the head keeps its strands', async () => {
  const avatar = createAvatar(buildMaleRig({ model: await load('male08') })), head = avatar.object3d.getObjectByName('head');
  const start = (style) => buildFuzz(head, style).material.userData.cartoon.start;
  assert.match(start('beard'), /fuzzFull < 0\.55\) discard/); assert.doesNotMatch(start('short'), /discard/);
});

test('stylized black hair: only the locks that shine are lit, so it is neither one black nor one grey shape', async () => {
  const avatar = createAvatar(buildMaleRig({ model: await load('male08') })), { scene } = onStage(avatar, 'stylized'); draw(scene);
  const hair = meshes(avatar.object3d).map((m) => m.material).filter((m) => m.userData.cartoon?.hair); assert.ok(hair.length);
  for (const m of hair) {
    const code = compiled(m).fragmentShader, [from, to] = code.match(/lock = smoothstep\(([\d.]+), ([\d.]+), dot\(reflectedLight\.directSpecular/).slice(1).map(Number);
    const lock = (shine) => THREE.MathUtils.smoothstep(shine, from, to);
    assert.ok(lock(0.012) < 0.05, 'the even light on all of the hair'); assert.ok(lock(0.06) === 1, 'the band where it shines'); // both measured in the browser in the studio light
    assert.match(code, /\(own \+ 0\.02\) \/ \(grey \+ 0\.02\) \* mix\(0\.005, 0\.067, lock\)/);
  }
});

test('stylized: dark hair without shining strands gets a painted light: short hair and hers, tied back; not a beard, not silky hair, and nothing in Realistic', async () => {
  const painted = (m) => /shineGrey/.test(m.userData.cartoon.calm ?? ''), head = buildMaleRig({ model: await load('male08') }).parts.head;
  assert.ok(painted(strandMaterial({}))); assert.ok(!painted(strandMaterial({}, { silky: true })), 'combed hair shines by itself (surface.js, SILK_LIGHT)');
  assert.ok(painted(buildFuzz(head, 'short').material)); assert.ok(!painted(buildFuzz(head, 'beard').material));
  const avatar = createAvatar(buildMaleRig({ model: await load('male08') })), { scene } = onStage(avatar, 'stylized'); avatar.applySpec({ ...DEFAULT_SPEC, hair_style: 'short' }); draw(scene);
  const lit = meshes(avatar.object3d).map((m) => m.material).filter((m) => m.userData.cartoon && painted(m)); assert.ok(lit.length);
  for (const m of lit) { const code = compiled(m).fragmentShader, at = code.indexOf('shineGrey'); assert.match(code.slice(code.lastIndexOf('if (cartoon', at), at), /^if \(cartoon > 0\.5/); assert.equal(code.split('float shineGrey').length, 2, 'once, and only in the stylized part'); }
});
