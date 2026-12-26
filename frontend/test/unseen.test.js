// What is left out of a picture (src/avatar/unseen.js): only what cannot be in it, and only for that picture. What it looks like is checked in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EDGE, FAR, createDrawing, isFar } from '../src/avatar/drawing.js';
import { PROCEDURAL_STYLES, buildHair } from '../src/avatar/hairStyles.js';
import { HER_HAIR, buildHerHair } from '../src/avatar/herHair.js';
import { lighterHair } from '../src/avatar/unseen.js';
import { addStudioLights } from '../src/studio.js';

const person = (x, z) => {
  const root = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3), new THREE.MeshStandardMaterial());
  root.name = 'avatar-root'; root.position.set(x, 0, z); mesh.castShadow = true; mesh.frustumCulled = false; root.add(mesh);
  return { root, mesh };
};
function stage(...people) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1.6, 0.05, 60);
  addStudioLights(scene).key.shadow.camera.updateProjectionMatrix(); for (const p of people) scene.add(p.root);
  // (three.js does that when it draws the first shadow)
  camera.position.set(0, 2.15, 4.6); camera.lookAt(0, 1.15, 0); camera.updateMatrixWorld(); scene.updateMatrixWorld(true);
  const drawing = createDrawing(scene);
  return { scene, camera, drawing, before: () => scene.onBeforeRender({ compile() {} }, scene, camera), after: () => scene.onAfterRender() };
}

test('people far from the middle cast no shadow, those behind the camera are not drawn, and afterwards all is as it was', () => {
  const me = person(0, 0), near = person(1.2, 0), far = person(4, -4), behind = person(0, 9), gone = person(2, -6), all = [me, near, far, behind, gone];
  gone.root.visible = false;
  const s = stage(...all), state = () => all.map((p) => [p.root.visible, p.mesh.castShadow]), was = state();
  s.before();
  assert.deepEqual(state(), [[true, true], [true, true], [true, false], [false, true], [false, true]]);
  s.after(); assert.deepEqual(state(), was);
  s.before(); s.after(); assert.deepEqual(state(), was);
});

test('someone whose shadow falls into the picture from outside it keeps it', () => {
  const me = person(0, 0), beside = person(2.5, 2), s = stage(me, beside); // towards the lamp
  s.before(); assert.equal(beside.mesh.castShadow && beside.root.visible, true); s.after();
});

test('far away the line is not a second mesh, and it does not flicker at the border', () => {
  const me = person(0, 0), far = person(-2, -5), s = stage(me, far), line = (p) => p.mesh.children.find((o) => o.name === 'cartoon-outline').visible;
  s.drawing.set('stylized'); s.before(); s.after();
  assert.deepEqual([line(me), line(far)], [true, false]);
  assert.equal(isFar(FAR.from - 0.1, false), false); assert.equal(isFar(FAR.from - 0.1, true), true); assert.equal(isFar(FAR.until - 0.1, true), false);
  assert.ok(isFar(EDGE.from + 0.1, false, EDGE) && !isFar(EDGE.until - 0.1, true, EDGE) && EDGE.from < FAR.until && EDGE.until > 4.8, 'behind our own avatar on the square, before the hair gets lighter');
});

test('between the two borders the line is an edge in the shader and the hair keeps all its strands, in half their steps; near by it is whole', () => {
  const me = person(0, 0), hair = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()), h = buildHair('short'), index = new THREE.BufferAttribute(h.indices, 1);
  hair.geometry.setAttribute('position', new THREE.BufferAttribute(h.positions, 3)); hair.geometry.setAttribute('card', new THREE.BufferAttribute(h.card, 3)); hair.geometry.setIndex(index);
  const s = stage(me), depth = (p) => { p.root.updateMatrixWorld(true); s.camera.updateMatrixWorld(); return -new THREE.Vector3(0, 1, 0).applyMatrix4(p.root.matrixWorld).applyMatrix4(s.camera.matrixWorldInverse).z; };
  const between = person(0, -((EDGE.from + FAR.until) / 2 - depth(me))); between.root.add(hair); s.scene.add(between.root); between.root.updateMatrixWorld(true);
  s.drawing.set('stylized'); s.before();
  assert.equal(between.mesh.children.find((o) => o.name === 'cartoon-outline').visible, false); assert.equal(me.mesh.children.find((o) => o.name === 'cartoon-outline').visible, true);
  const strands = (i) => { let n = 1; for (let q = 6; q < i.count; q += 6) if (i.array[q] !== i.array[q - 1]) n++; return n; }, whole = strands(index), some = hair.geometry.index;
  assert.ok(some !== index && some.count < 0.62 * index.count, `${some.count} of ${index.count}`); assert.equal(strands(some), whole); s.after(); assert.ok(hair.geometry.index === index, 'whole again after the picture');
  me.root.add(hair); s.camera.position.multiplyScalar(0.4); s.camera.updateMatrixWorld(true); s.before(); assert.ok(hair.geometry.index === index, 'near by'); s.after();
});

test('far away hair has a sixth of its triangles for one picture; all of it comes back', () => {
  const far = person(0, -5), hair = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()), h = buildHair('short'), index = new THREE.BufferAttribute(h.indices, 1);
  hair.geometry.setAttribute('position', new THREE.BufferAttribute(h.positions, 3)); hair.geometry.setAttribute('card', new THREE.BufferAttribute(h.card, 3)); hair.geometry.setIndex(index);
  far.root.add(hair);
  const s = stage(person(0, 0), far);
  s.before(); assert.ok(hair.geometry.index.count < index.count / 4); s.after();
  assert.equal(hair.geometry.index, index);
});

const all = [...PROCEDURAL_STYLES.filter((k) => k !== 'photo').map((k) => [k, () => buildHair(k)]), ...Object.keys(HER_HAIR).map((k) => [`her ${k}`, () => buildHerHair(k)])];
for (const [name, make] of all) {
  test(`${name}: the lighter hair is as full on every side and as long`, () => {
    const h = make();
    if (h.indices.length < 6000) return; // hardly any strands: the fuzz is the hair
    const less = lighterHair(new THREE.BufferAttribute(h.indices, 1));
    assert.ok(less, 'made of ribbons'); assert.ok(less.count < h.indices.length / 2.5);
    const measure = (index) => { // the length of all ribbons in each eighth round the head, and how low their tips hang
      const round = new Array(8).fill(0), tips = [], p = (i) => [0, 1, 2].map((k) => h.positions[3 * i + k]);
      for (let q = 0; q < index.length; q += 6) { const a = p(index[q]), b = p(index[q + 2]), l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); round[Math.min(7, Math.floor((Math.atan2(a[0], a[2] - 0.02) / Math.PI + 1) * 4))] += l; if (index[q + 6] !== index[q + 2]) tips.push(b[1]); }
      const sum = round.reduce((x, y) => x + y);
      return { round: round.map((x) => x / sum), low: tips.sort((x, y) => x - y)[Math.floor(tips.length / 50)] }; // where the lowest strands end; not one stray strand
    };
    const was = measure(h.indices), now = measure(less.array);
    was.round.forEach((share, i) => assert.ok(Math.abs(share - now.round[i]) < 0.05, `eighth ${i}: ${share.toFixed(3)} and ${now.round[i].toFixed(3)}`));
    assert.ok(Math.abs(was.low - now.low) < 0.02);
  });
}
