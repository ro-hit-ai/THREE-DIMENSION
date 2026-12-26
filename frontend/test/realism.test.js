// Studio light, skin relief, hair fuzz and gaze: the parts that can be checked without a graphics card.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGaze } from '../src/avatar/faceAnim.js';
import { LAYERS, buildFuzz, jawIndex, onEar, scalpIndex } from '../src/avatar/hairFuzz.js';
import { PROCEDURAL_STYLES, buildHair, fuzzOf, skullOf } from '../src/avatar/hairStyles.js';
import { addFitMorph, setFit } from '../src/avatar/headFit.js';
import { SOFT_HIGHLIGHTS, useSoftHighlights } from '../src/studio.js';

function seeded(a = 5) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

test('the eyes hold the viewer while the head turns, look away now and then, and stay within the photo of the eye', () => {
  const still = createGaze({ rng: () => 0.5 });
  for (let i = 0; i < 60; i++) still.update(1 / 60, [0.05, -0.02], true);
  const [yaw, pitch] = still.update(1 / 60, [0.05, -0.02], true);
  assert.ok(Math.abs(yaw + 0.05) < 1e-6 && Math.abs(pitch - 0.02) < 1e-6, 'turned back by as much as the head turned');
  const g = createGaze({ rng: seeded() });
  let away = 0, n = 60 * 60;
  for (let i = 0; i < n; i++) {
    const [x, y] = g.update(1 / 60, [0.3 * Math.sin(i / 200), 0]);
    assert.ok(Math.abs(x) <= 0.1 + 1e-9 && Math.abs(y) <= 0.07 + 1e-9);
  }
  const h = createGaze({ rng: seeded() });
  for (let i = 0; i < n; i++) if (Math.abs(h.update(1 / 60)[0]) > 0.03) away++;
  assert.ok(away > 0 && away < 0.4 * n, `looks away ${away} of ${n} frames`);
});

/** A dome standing in for the head: same height and place as the real one. */
function dome() {
  const geo = new THREE.SphereGeometry(0.1, 24, 16);
  geo.translate(0, 1.7, 0.025);
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const bone = new THREE.Bone(), mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.add(bone); mesh.bind(new THREE.Skeleton([bone]));
  mesh.morphTargetDictionary = {}; mesh.morphTargetInfluences = [];
  addFitMorph(mesh, THREE);
  return mesh;
}

test('fuzz grows on the head itself: it shares vertices and shape changes, and leaves the face and neck free', () => {
  const head = dome(), fuzz = buildFuzz(head, 'cropped'), p = head.geometry.attributes.position;
  assert.equal(fuzz.geometry.attributes.position, p);
  assert.equal(fuzz.morphTargetInfluences, head.morphTargetInfluences);
  assert.equal(fuzz.geometry.instanceCount, LAYERS);
  const used = scalpIndex(p, head.geometry.index);
  assert.ok(used.length > 0 && used.length < head.geometry.index.count);
  for (const i of used) assert.ok(p.getY(i) > 1.6 && !(p.getZ(i) > 0.07 && p.getY(i) < 1.7));
});

test('the beard at the sides is fuzz on the jaw with its own shader, not the one of the scalp hair', () => {
  const head = dome(), beard = buildFuzz(head, 'beard'), hair = buildFuzz(head, 'cropped'), p = head.geometry.attributes.position;
  assert.equal(beard.geometry.attributes.position, p);
  const used = jawIndex(p, head.geometry.index);
  assert.ok(used.length > 0);
  for (const i of used) assert.ok(p.getY(i) < 1.7 && p.getY(i) > 1.55 && p.getZ(i) > 0.01); // up to the sideburn in front of the ear
  // both materials are made by the same function: without a key of their own three.js gives the second the shader of the first
  assert.notEqual(beard.material.customProgramCacheKey(), hair.material.customProgramCacheKey());
});

test('a new head shape is sent to the graphics card again, also for everything that shares vertices with the head', () => {
  const head = dome(), fuzz = buildFuzz(head, 'cropped'), dropped = [];
  head.geometry.addEventListener('dispose', () => dropped.push('head'));
  fuzz.geometry.addEventListener('dispose', () => dropped.push('fuzz'));
  setFit(head, null);
  assert.deepEqual(dropped.sort(), ['fuzz', 'head']);
});

test('every built-in hair style has fuzz under it and gives the hair shader what it needs', () => {
  for (const s of PROCEDURAL_STYLES) {
    assert.ok(fuzzOf(s), s);
    const h = buildHair(s), n = h.positions.length;
    assert.ok(h.normals.length === n && h.along.length === n && h.card.length === n, s);
    assert.ok(h.along.every(Number.isFinite) && h.normals.every(Number.isFinite), s);
  }
});

test('short hair: strands on the top only, close to the head, so nothing hangs or stands off at the back', () => {
  const { positions: p, strands } = buildHair('short'), { c, r } = skullOf('short');
  assert.ok(strands > 3000);
  let far = 0, low = 9;
  for (let i = 0; i < p.length; i += 3) {
    far = Math.max(far, Math.hypot((p[i] - c[0]) / r[0], (p[i + 1] - c[1]) / r[1], (p[i + 2] - c[2]) / r[2]));
    low = Math.min(low, p[i + 1]);
  }
  assert.ok(far < 1.3, `farthest ${far.toFixed(2)}`); assert.ok(low > 1.7, `lowest ${low.toFixed(3)}`);
});

test('the tone curve really replaces the empty one of this three.js version', () => {
  useSoftHighlights({});
  assert.ok(THREE.ShaderChunk.tonemapping_pars_fragment.includes(SOFT_HIGHLIGHTS), 'three.js changed its text: update useSoftHighlights');
});

test('hair fuzz: none grows on the ear, and the skin just above, before and behind it still carries hair', () => {
  // points of the shipped head, metres: ear canal, the bowl, the rim, the top of the ear
  for (const p of [[0.071, 1.664, 0.011], [0.077, 1.673, 0.008], [0.091, 1.683, -0.008], [0.087, 1.691, 0.005]]) assert.ok(onEar(...p) && onEar(-p[0], p[1], p[2]), `${p}`);
  for (const p of [[0.083, 1.713, 0.012], [0.078, 1.69, 0.032], [0.076, 1.695, -0.032], [0, 1.8, 0]]) assert.ok(!onEar(...p), `${p}`);
});
