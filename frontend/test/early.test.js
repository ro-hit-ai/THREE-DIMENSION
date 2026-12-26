// The first files (src/early.js), what waits for the graphics chip (stage.js) and the outlines that wait for the avatar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { FIRST } from '../src/early.js';
import { MODEL_URL, FACE_MODEL_URL } from '../src/avatar/maleRig.js';
import { MODEL_URL as HER_URL } from '../src/avatar/femaleRig.js';
import { unseenIn } from '../src/stage.js';
import { createDrawing } from '../src/avatar/drawing.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('the files asked for first are there, and are just those the first body is loaded from', () => {
  for (const [href] of [...FIRST.male, ...FIRST.female]) assert.ok(fs.existsSync(new URL(`../public${href}`, import.meta.url)), href);
  const names = (file, load, url) => [...read(file).match(new RegExp(`export async function ${load}[\\s\\S]*?\\n}`))[0].matchAll(/([\w-]+\.(?:glb|jpg|png|webp|bin))/g)].map((m) => url + m[1]);
  const face = ['json', 'bin'].map((e) => `${FACE_MODEL_URL}face-model.${e}`);
  assert.deepEqual(FIRST.male.map(([href]) => href).sort(), [...names('../src/avatar/maleRig.js', 'loadMaleBody', MODEL_URL), ...face].sort());
  assert.deepEqual(FIRST.female.map(([href]) => href).sort(), [...names('../src/avatar/femaleRig.js', 'loadFemaleBody', HER_URL), ...face].sort());
  assert.match(read('../src/main.js'), /^import \{ dropStill \} from '\.\/early\.js';/, 'before everything else');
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

test('the hair the page starts with comes from a thread: the same arrays, given out once', async () => {
  const { buildFor, hairFor, hairReady, startHair } = await import('../src/avatar/hairAhead.js'), { buildHair } = await import('../src/avatar/hairStyles.js');
  let ended = 0;
  const thread = () => ({ postMessage({ style, figure }) { queueMicrotask(() => this.onmessage({ data: { from: 'thread', ...buildFor(style, figure) } })); }, terminate() { ended++; } });
  startHair('cropped', 'male', thread); await hairReady();
  const first = hairFor('cropped', 'male'), second = hairFor('cropped', 'male');
  assert.equal(first.from, 'thread'); assert.equal(second.from, undefined, 'a second body gets its own'); assert.equal(ended, 1);
  assert.deepEqual(first.positions, second.positions); assert.deepEqual(second.positions, buildHair('cropped').positions);
  startHair('cropped', 'male', thread); await hairReady();
  assert.equal(hairFor('cropped', 'female').from, undefined, 'not for another figure');
});

test('no thread, a broken one or a silent one: the avatar does not wait for ever', async () => {
  const { hairFor, hairReady, startHair } = await import('../src/avatar/hairAhead.js');
  startHair('cropped', 'male', () => { throw new Error('no threads here'); }); await hairReady();
  startHair('cropped', 'male', () => ({ postMessage() { queueMicrotask(() => this.onerror()); }, terminate() {} })); await hairReady();
  startHair('cropped', 'male', () => ({ postMessage() {}, terminate() {} }), 20); await hairReady();
  startHair('bald', 'male', () => assert.fail('nothing to build')); await hairReady();
  assert.ok(hairFor('cropped', 'male').positions.length > 0);
});

test('her hair is built in a thread before she comes: the same arrays, for every use; without a thread nothing is lost', async () => {
  const { herOwn, startHerHair } = await import('../src/avatar/hairAhead.js'), { buildHerHair } = await import('../src/avatar/herHair.js'), sent = [];
  await startHerHair('bob', () => { throw new Error('no threads here'); }); await startHerHair('ponytail', () => assert.fail('nothing to build')); await startHerHair('short', () => assert.fail('not hers'));
  const hair = { ...buildHerHair('bob'), mark: 1 };
  const thread = () => ({ postMessage(job) { sent.push(job); queueMicrotask(() => this.onmessage({ data: hair })); }, terminate() {} });
  await startHerHair('bob', thread); assert.deepEqual(sent, [{ style: 'bob', own: true }]);
  const one = herOwn('bob'), two = herOwn('bob'); assert.equal(one.mark, 1, 'the one from the thread'); assert.ok(one.positions !== two.positions && one.positions.every((v, i) => v === two.positions[i]), 'points of its own');
  await startHerHair('bob', () => assert.fail('there already'));
});

test('the first picture: there from the start, a shade for whoever chose their own look, gone once', async () => {
  const html = read('../index.html'), { dropStill } = await import('../src/early.js');
  assert.match(html, /id="still"><img src="\/ui\/first-avatar\.webp(\?v=\d+)?"/); assert.ok(fs.statSync(new URL('../public/ui/first-avatar.webp', import.meta.url)).size < 40000);
  const keys = [...html.match(/const s = localStorage[^\n]*/)[0].matchAll(/'(avatar[\w-]+)'/g)].map((m) => m[1]), code = read('../src/dressUp.js') + read('../src/avatar/drawing.js');
  assert.equal(keys.length, 5); assert.ok(fs.statSync(new URL('../public/ui/first-avatar-woman.webp', import.meta.url)).size < 40000); for (const k of keys) assert.ok(code.includes(`'${k}'`), k);
  const classes = new Set(), still = { classList: { contains: (c) => classes.has(c), add: (c) => classes.add(c) }, removed: 0, remove() { this.removed++; } }, doc = { getElementById: () => still };
  dropStill(doc); dropStill(doc); await new Promise((r) => { setTimeout(r, 600); });
  assert.equal(still.removed, 1); dropStill({ getElementById: () => null });
});
