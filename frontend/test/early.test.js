// The first files (src/early.js), what waits for the graphics chip (stage.js) and the outlines that wait for the avatar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { FIRST } from '../src/early.js';
import { MODEL_URL, FACE_MODEL_URL } from '../src/avatar/maleRig.js';
import { unseenIn } from '../src/stage.js';
import { createDrawing } from '../src/avatar/drawing.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('the files asked for first are there, and are just those the first body is loaded from', () => {
  for (const [href] of FIRST) assert.ok(fs.existsSync(new URL(`../public${href}`, import.meta.url)), href);
  const load = read('../src/avatar/maleRig.js').match(/export async function loadMaleBody[\s\S]*?\n}/)[0], names = [...load.matchAll(/([\w-]+\.(?:glb|jpg|png|webp))/g)].map((m) => MODEL_URL + m[1]);
  const face = ['json', 'bin'].map((e) => `${FACE_MODEL_URL}face-model.${e}`);
  assert.deepEqual(FIRST.map(([href]) => href).sort(), [...names, ...face].sort());
  assert.match(read('../src/main.js'), /^import '\.\/early\.js';/, 'before everything else');
});

test('only the topmost hidden parts count as not shown', () => {
  const [root, shown, hidden, inside, outline] = Array.from({ length: 5 }, () => new THREE.Group());
  root.add(shown, hidden); hidden.add(inside); shown.add(outline); hidden.visible = outline.visible = false;
  assert.deepEqual(unseenIn(root), [outline, hidden]);
});

test('outlines of an avatar that is not on the stage yet are made ready only when it is', async () => {
  const scene = new THREE.Scene(), drawing = createDrawing(scene), made = [], camera = new THREE.PerspectiveCamera(), renderer = { compile: (o) => made.push(o.name) };
  const root = new THREE.Group(); root.name = 'avatar-root'; root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
  const picture = async () => { scene.onBeforeRender(renderer, scene, camera); scene.onAfterRender(); await new Promise((r) => { setTimeout(r, 5); }); };
  scene.add(root); drawing.prepare(); scene.remove(root);
  await picture(); assert.deepEqual(made, []);
  scene.add(root);
  await picture(); assert.deepEqual(made, ['cartoon-outline']);
  await picture(); assert.equal(made.length, 1, 'once');
});
