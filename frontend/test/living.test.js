import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PARTS, bodyPart, garmentPart, headPart, nearest, spread } from '../src/living/parts.js';
import { SHOTS, createFilmCamera, readView, sceneOf, shotPose, springTo, writeView } from '../src/living/camera.js';
import { arc, clampTurn, turnRange } from '../src/living/wheel.js';
import { choicesOf } from '../src/living/choices.js';

test('the head is hair above the hairline and at the back, face in front; ears belong to the face', () => {
  assert.equal(headPart([0, 1.79, 0.05]), 'hair');
  assert.equal(headPart([0, 1.70, -0.08]), 'hair');
  assert.equal(headPart([0, 1.68, 0.1]), 'face');
  assert.equal(headPart([0.08, 1.69, -0.01]), 'face');
});

test('the body is told apart by skin, height, limb and the picture', () => {
  assert.equal(bodyPart([0.25, 0.9, 0], { skin: 1 }), 'skin');
  assert.equal(bodyPart([0, 1.5, 0], { skin: 1 }), 'face');
  assert.equal(bodyPart([0.1, 0.05, 0]), 'shoes');
  assert.equal(bodyPart([0.1, 0.9, 0], { limb: 1 }), 'top', 'a sleeve that hangs low is still the top');
  assert.equal(bodyPart([0.1, 0.5, 0], { limb: 2 }), 'bottom');
  assert.equal(bodyPart([0.1, 0.9, 0], { uv: [0.2, 0.8] }), 'bottom');
  assert.equal(bodyPart([0.1, 1.2, 0], { uv: [0.2, 0.8] }), 'top', 'the shoulder seams reach into the trousers of the picture');
  assert.equal(garmentPart(0.985), 'bottom'); assert.equal(garmentPart(1.5), 'top');
});

test('the nearest surface under the pointer wins, and beside the avatar there is none', () => {
  const at = (...p) => Float32Array.from(p.flat()), per = () => 300;
  assert.equal(nearest(at([100, 100, 3.2, 0], [104, 100, 3.0, 1]), 2, 100, 100, per), 1, 'the arm in front, not the back behind it');
  assert.equal(nearest(at([100, 100, 3.0, 0], [110, 100, 3.0, 1]), 2, 101, 100, per), 0);
  assert.equal(nearest(at([100, 100, 3.0, 0]), 1, 130, 100, per), -1);
  assert.equal(nearest(at([100, 100, -1, 0]), 1, 100, 100, per), -1, 'behind the camera');
});

test('what the camera shows: a touched part, then a dance, talking, waiting for an answer, dressing up', () => {
  assert.equal(sceneOf({ part: 'top', gesture: 'dance', speaking: true }), 'top');
  assert.equal(sceneOf({ gesture: 'disco', speaking: true }), 'dance');
  assert.equal(sceneOf({ gesture: 'wave', speaking: true, section: 'clothes' }), 'talk');
  assert.equal(sceneOf({ writing: true }), 'listen');
  assert.equal(sceneOf({ section: 'hair' }), 'hair'); assert.equal(sceneOf({ section: 'scene' }), null);
  assert.equal(sceneOf(), null);
  for (const p of PARTS) assert.ok(SHOTS[p], p);
});

test('the spring gets there without overshooting, the same at 60 and at 12 frames a second', () => {
  const run = (fps) => { const s = [0, 0]; let most = 0; for (let i = 0; i < 1.5 * fps; i++) { springTo(s, 1, 1 / fps); most = Math.max(most, s[0]); } return [s[0], most]; };
  const [fast, most] = run(60), [slow] = run(12);
  assert.ok(Math.abs(fast - slow) < 1e-6); assert.ok(most <= 1); assert.ok(fast > 0.88);
});

test('a view is read and written back', () => {
  const p = new THREE.Vector3(0.7, 1.9, -2), t = new THREE.Vector3(0.1, 1.2, 0.1), p2 = new THREE.Vector3(), t2 = new THREE.Vector3();
  writeView(readView(p, t), p2, t2);
  assert.ok(p.distanceTo(p2) < 1e-9 && t.distanceTo(t2) < 1e-9);
});

function stand({ busy = false } = {}) {
  const camera = { position: new THREE.Vector3(0, 1.3, 3.25), aspect: 1.6 }, controls = { target: new THREE.Vector3(0, 0.95, 0), minDistance: 1.5, maxDistance: 8 }, stage = { camera, controls, gliding: false }, own = { busy };
  const film = createFilmCamera(stage, { allowed: () => !own.busy });
  const run = (seconds, want) => { for (let i = 0; i < seconds * 30; i++) film.update(1 / 30, want); };
  return { film, camera, controls, stage, own, run, far: () => camera.position.distanceTo(controls.target) };
}

test('it glides to the face while the avatar talks, holds over a pause, and comes back to where it was', () => {
  const s = stand(), from = s.camera.position.clone();
  s.run(1, null); assert.ok(s.camera.position.equals(from), 'nothing to show: not moved at all');
  s.run(4, 'talk'); assert.ok(s.far() < 1.6 && s.controls.target.y > 1.5);
  s.run(1, null); assert.ok(s.far() < 1.6, 'a pause between two sentences');
  s.run(6, null); assert.ok(s.camera.position.distanceTo(from) < 0.03, `${s.camera.position.toArray()}`);
  assert.equal(s.film.scene, null);
});

test('the person wins: the view they turned to stays, until something new begins later', () => {
  const s = stand();
  s.run(2, 'talk'); s.film.release(); s.camera.position.set(2, 1.5, 0);
  s.run(9, 'talk'); assert.deepEqual(s.camera.position.toArray(), [2, 1.5, 0]);
  s.run(1, null); s.run(3, 'dance'); assert.ok(s.far() > 3.4);
  s.film.release(); s.camera.position.set(2, 1.5, 0);
  s.run(1, null); s.run(1, 'talk'); assert.deepEqual(s.camera.position.toArray(), [2, 1.5, 0], 'only just turned');
  s.run(3, 'hair'); assert.ok(s.far() < 1.5, 'a part they clicked is shown at once');
});

test('it leaves the view alone when switched off, when something else owns it, and during a view change', () => {
  const s = stand({ busy: true }), from = s.camera.position.toArray();
  s.run(2, 'talk'); assert.deepEqual(s.camera.position.toArray(), from);
  s.own.busy = false; s.stage.gliding = true; s.run(2, 'talk'); assert.deepEqual(s.camera.position.toArray(), from);
  s.stage.gliding = false; s.film.setOn(false); s.run(2, 'talk'); assert.deepEqual(s.camera.position.toArray(), from);
  s.film.setOn(true); s.run(2, 'talk'); assert.ok(s.far() < 2);
});

test('it goes round the avatar the short way and never through it', () => {
  const s = stand(); s.camera.position.set(-0.3, 1.3, -3.2); let least = 9;
  for (let i = 0; i < 120; i++) { s.film.update(1 / 30, 'talk'); least = Math.min(least, Math.hypot(s.camera.position.x, s.camera.position.z)); }
  assert.ok(least > 1, String(least));
});

test('shots follow the body height and stay above the ground', () => {
  assert.ok(Math.abs(shotPose('talk', { scale: 1.1 }).at - 1.1 * shotPose('talk').at) < 1e-9);
  for (const n of Object.keys(SHOTS)) { const p = new THREE.Vector3(); writeView(shotPose(n, { time: 9 }), p, new THREE.Vector3()); assert.ok(p.y > 0.05, n); }
});

test('the wheel: the choice in the middle is the biggest, far ones fade, few ones rest in the middle', () => {
  const o = { radius: 220, gap: 78, room: 250 }, at = arc(15, 5, o);
  assert.ok(at[5].x > at[4].x && at[5].y === 0 && at[5].scale === 1 && at[5].opacity === 1);
  assert.equal(at[14].opacity, 0);
  assert.ok(arc(3, 1, { ...o, side: -1 })[1].x < 0);
  assert.deepEqual(turnRange(3, o), [1, 1]);
  const first = arc(15, clampTurn(0, 15, o), o)[0], last = arc(15, clampTurn(14, 15, o), o)[14];
  assert.ok(first.opacity === 1 && last.opacity === 1, 'the first and the last can be reached');
});

test('the quick choices make the change they name, and are only there when the body has them', () => {
  const spec = { hair_style: 'short', hair_color: '#17120f', skin_tone: '#dba981', facial_hair: 'none' }, look = { layer: 'none', topColor: null, layerColor: '#27324a', bottom: 'trousers' }, did = [];
  const from = { kind: 'male', canWear: true, hairStyles: [['short', 'Short'], ['long', 'Long']], spec: () => spec, look: () => look, hairImage: (s) => `h-${s}`, wearImage: (w, v) => `${w}-${v}` };
  const to = { spec: (p) => { did.push(p); Object.assign(spec, p); }, look: (p) => { did.push(p); Object.assign(look, p); } };
  const [styles, colours] = choicesOf('hair', from, to);
  assert.ok(styles.items[0].on() && colours.items[0].on());
  styles.items[1].pick(); assert.deepEqual(did.pop(), { hair_style: 'long' }); assert.ok(styles.items[1].on() && !styles.items[0].on());
  const [over, cloth] = choicesOf('top', from, to);
  cloth.items[0].pick(); assert.ok('topColor' in did.pop());
  over.items.find((i) => i.label === 'Jacket').pick(); assert.deepEqual(did.pop(), { layer: 'jacket' });
  cloth.items[1].pick(); assert.ok('layerColor' in did.pop(), 'with a jacket on, the colour is the jacket\'s');
  assert.equal(choicesOf('face', from, to).length, 2);
  assert.equal(choicesOf('face', { ...from, kind: 'female' }, to).length, 1, 'no beards for her');
  assert.deepEqual(choicesOf('top', { ...from, canWear: false }, to), []);
});

test('points are spread by area, not by triangle, and lie on the surface', () => {
  const position = [0, 0, 0, 1, 0, 0, 0, 1, 0, 5, 0, 0, 5.1, 0, 0, 5, 0.1, 0], { vertices, corners, weights } = spread(position, [0, 1, 2, 3, 4, 5], 500);
  let big = 0;
  for (let i = 0; i < 500; i++) { let x = 0, w = 0; for (let k = 0; k < 3; k++) { x += weights[3 * i + k] * position[3 * vertices[corners[3 * i + k]]]; w += weights[3 * i + k]; } assert.ok(Math.abs(w - 1) < 1e-6); if (x < 2) big++; }
  assert.ok(big > 485 && big < 500, String(big));
});
