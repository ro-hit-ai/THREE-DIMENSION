// The eyes (eyes.js and how the realistic body uses it). No pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitIris, irisesOf, refineEyes } from '../src/avatar/findEyes.js';
import { EYE_GLSL, EYE_VERGENCE, corneaNormal, irisLift, eyeAngles, eyeballRadius, lidFollow, lidShade } from '../src/avatar/eyes.js';
import { createGaze } from '../src/avatar/faceAnim.js';
import { browsOf, buildMaleRig } from '../src/avatar/maleRig.js';

const file = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
const load = async () => (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
function seeded(a = 9) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

test('each eye turns in by the same small angle; the gaze itself is kept', () => {
  assert.deepEqual(eyeAngles([0, 0], 1), [-EYE_VERGENCE, 0]);
  assert.deepEqual(eyeAngles([0, 0], -1), [EYE_VERGENCE, 0]);
  const [l, r] = [eyeAngles([0.05, 0.03], 1), eyeAngles([0.05, 0.03], -1)];
  assert.ok(Math.abs((l[0] + r[0]) / 2 - 0.05) < 1e-12 && l[1] === 0.03 && r[1] === 0.03);
});

test('on the shipped body both eyes point slightly inwards, towards someone in front of the face', async () => {
  const r = buildMaleRig({ model: await load() });
  r.setExpression({ gaze: [0, 0] });
  r.root.updateMatrixWorld(true);
  for (const [name, inward] of [['Bip01_LEye', -1], ['Bip01_REye', 1]]) {
    const b = r.root.getObjectByName(name), centre = b.getWorldPosition(new THREE.Vector3());
    // a point straight ahead of the eye in the rest pose, carried along by the eye's turn
    const rest = buildMaleRig({ model: await load() }).root;
    rest.updateMatrixWorld(true);
    const rb = rest.getObjectByName(name), ahead = rb.worldToLocal(rb.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 1)));
    const now = b.localToWorld(ahead.clone()).sub(centre).normalize();
    assert.ok(Math.sign(now.x) === inward && Math.abs(now.x) > 0.01 && Math.abs(now.x) < 0.03, `${name}: ${now.toArray()}`);
    assert.ok(Math.abs(now.y) < 1e-3, 'no up or down');
  }
});

test('the upper lids follow the eyes down a little, never up, and never close them', () => {
  assert.equal(lidFollow(0), 0);
  assert.equal(lidFollow(-0.07), 0);
  assert.ok(lidFollow(0.05) > 0.05 && lidFollow(0.05) < 0.1);
  assert.ok(lidFollow(1) <= 0.15);
});

test('looking down lowers the lid shapes on the shipped body; blinks still close fully', async () => {
  const r = buildMaleRig({ model: await load() }), { head } = r.parts;
  const w = () => head.morphTargetInfluences[head.morphTargetDictionary.eyeBlinkLeft];
  r.setExpression({ gaze: [0, 0.06] });
  assert.ok(w() > 0.05 && w() < 0.15, `${w()}`);
  r.setExpression({ gaze: [0, -0.06] });
  assert.equal(w(), 0);
  r.setExpression({ blink: 1, gaze: [0, 0.06] });
  assert.equal(w(), 1);
});

test('the lids shade the eyeball: most under the upper lid, a little in the corners, none in the open middle', () => {
  assert.equal(lidShade([0, -0.07, 1]), 1);
  assert.ok(lidShade([0, 0.15, 0.99]) < 0.7);
  assert.ok(lidShade([0.7, -0.07, 0.7]) < 0.85 && lidShade([0.7, -0.07, 0.7]) > lidShade([0, 0.15, 0.99]));
  assert.ok(lidShade([0, 0.2, 0.98]) >= 0.45);
  assert.equal(lidShade([2, 2, 0]), 1, 'not on an eyeball');
});

test('the eyeballs of the shipped head are found around their bones, at their real size', async () => {
  const model = await load();
  model.updateMatrixWorld(true);
  const head = model.getObjectByName('head'), pos = head.geometry.attributes.position.array, uv = head.geometry.attributes.uv.array;
  for (const n of ['Bip01_LEye', 'Bip01_REye']) {
    const c = head.worldToLocal(model.getObjectByName(n).getWorldPosition(new THREE.Vector3())).toArray();
    const radius = eyeballRadius(pos, uv, c);
    assert.ok(radius > 0.015 && radius < 0.02, `${n}: ${radius}`);
  }
  assert.equal(eyeballRadius(pos, uv, [0, 0, 0]), 0, 'nothing there');
});

test('a glance away is reported once, when it starts, and never with reduced motion', () => {
  const g = createGaze({ rng: seeded() });
  let jumps = 0, frames = 0;
  for (let i = 0; i < 60 * 60; i++) { g.update(1 / 60); if (g.jumped) { jumps++; frames++; } }
  assert.ok(jumps > 3 && jumps < 40, `${jumps} glances in a minute`);
  const q = createGaze({ rng: seeded() });
  for (let i = 0; i < 60 * 60; i++) { q.update(1 / 60, [0, 0], true); assert.equal(q.jumped, false); }
});

/** Two drawn eyes, 350 px apart: a brown iris, its top under the lid, and a large reflection of a lamp in a different place in each. */
function drawnEyes({ glints = true } = {}) {
  const W = 700, H = 300, lum = new Float32Array(W * H).fill(0.62), eyes = [[175, 140], [525, 150]], R = 30;
  const put = (x, y, rx, ry, v, top = 0) => { for (let j = Math.max(0, top); j < H; j++) for (let i = 0; i < W; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 < 1) lum[j * W + i] = v; };
  eyes.forEach(([x, y], k) => {
    put(x, y + 4, 62, 28, 0.8, y - 18); put(x, y, R, R, 0.17, y - 18); put(x, y, 11, 11, 0.04, y - 18);
    if (glints) put(x + (k ? 6 : -10), y + (k ? 12 : -9), 12, 9, 0.8);
  });
  const lm = { right_eye: [(eyes[0][0] - 9) / W, (eyes[0][1] + 6) / H], left_eye: [(eyes[1][0] + 8) / W, (eyes[1][1] - 7) / H], nose: [0.5, 0.9] };
  return { W, H, lum, eyes, R, lm };
}

test('the middle and the size of the iris are found whatever lamp is reflected in it', () => {
  for (const glints of [false, true]) {
    const { W, H, lum, eyes, R, lm } = drawnEyes({ glints }), out = refineEyes(lum, W, H, lm);
    [out.right_eye, out.left_eye].forEach(([u, v], k) => assert.ok(Math.hypot(u * W - eyes[k][0], v * H - eyes[k][1]) < 3, `glints ${glints}, eye ${k}: ${u * W}, ${v * H}`));
    assert.ok(Math.abs(out.iris * 350 - R) < 2.5, `radius ${out.iris * 350}`);
  }
});

/** Pale irises (hardly darker than the white) under a brow whose shadow is darkest beside the nose of one eye, as in a photo with light from above. */
function paleEyes() {
  const W = 700, H = 400, lum = new Float32Array(W * H).fill(0.62), eyes = [[175, 220], [525, 220]];
  const put = (x, y, rx, ry, v) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 < 1) lum[j * W + i] = v; };
  for (const [x, y] of eyes) { put(x, y, 60, 22, 0.66); put(x, y, 30, 22, 0.6); }
  put(485, 178, 22, 18, 0.08); // the shadow
  return { W, H, lum, eyes, lm: { right_eye: [180 / W, 224 / H], left_eye: [520 / W, 224 / H], nose: [0.5, 0.9] } };
}

test('a dark shadow under the brow does not pull one eye away', () => {
  const { W, H, lum, lm } = paleEyes();
  assert.equal(refineEyes(lum, W, H, lm), lm);
});

test('the landmark model\'s irises are the start when it has them, and the edge of the iris may still correct them', () => {
  const near = (out, eyes, W, H, by) => [out.right_eye, out.left_eye].forEach(([u, v], k) => assert.ok(Math.hypot(u * W - eyes[k][0], v * H - eyes[k][1]) < by, `${u * W}, ${v * H}`));
  const p = paleEyes(), exact = p.eyes.map(([x, y]) => [x / p.W, y / p.H]);
  near(refineEyes(p.lum, p.W, p.H, p.lm, exact), p.eyes, p.W, p.H, 10);
  const d = drawnEyes(), off = d.eyes.map(([x, y]) => [(x + 9) / d.W, (y - 8) / d.H]);
  near(refineEyes(d.lum, d.W, d.H, d.lm, off), d.eyes, d.W, d.H, 3);
});

test('the irises from the backend land in the photo; anything incomplete is ignored', () => {
  const lm = { right_eye: [0.3, 0.4], left_eye: [0.7, 0.4] };
  const [r, l] = irisesOf({ iris_right: [-0.55, 0.1], iris_left: [0.45, -0.05] }, lm);
  [[r, [0.28, 0.44]], [l, [0.68, 0.38]]].forEach(([a, b]) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9));
  for (const f of [null, {}, { iris_right: [0, 0] }, { iris_right: [NaN, 0], iris_left: [0.5, 0] }]) assert.equal(irisesOf(f, lm), null);
});

test('no edge of an iris on plain skin', () => {
  assert.equal(fitIris(new Float32Array(400 * 400).fill(0.6), 400, 400, [200, 200], 140), null);
});

test('the iris is lifted just enough to end at the lower lid, never pushed down', () => {
  const ball = 0.0181 / 0.065;
  assert.ok(Math.abs(0.098 - irisLift(0.098, ball) - 0.29 * ball) < 1e-9);
  assert.equal(irisLift(0.06, ball), 0);
  assert.ok(irisLift(0.5, ball) <= 0.04);
});

test('the cornea brings the lamp reflection out from under the upper lid, onto the iris', () => {
  const lamp = new THREE.Vector3(3.6, 3.4, 5).normalize(), wanted = lamp.add(new THREE.Vector3(0, 0, 1)).normalize(); // facing half-way between lamp and viewer
  const at = (bulge) => { // the point of the eyeball that mirrors the lamp
    let best = [9];
    for (let x = -0.4; x < 0.5; x += 0.01) for (let y = -0.3; y < 0.5; y += 0.01) {
      const p = [x, y, Math.sqrt(1 - x * x - y * y)], n = new THREE.Vector3(...(bulge ? corneaNormal(p, [x / 0.32, y / 0.32]) : p)).normalize(), d = n.distanceTo(wanted);
      if (d < best[0]) best = [d, x, y];
    }
    return best;
  };
  assert.ok(at(false)[2] > 0.16, 'on a plain ball it is hidden by the lid');
  const [, x, y] = at(true);
  assert.ok(y > 0.03 && y < 0.14 && Math.hypot(x, y) < 0.3, `${x}, ${y}`);
  assert.deepEqual(corneaNormal([0.5, 0, 0.8], [1.6, 0]), [0.5, 0, 0.8], 'the white stays a ball');
});

test('the shader never samples the photo in a loop without explicit derivatives', () => {
  for (const [, body] of EYE_GLSL.matchAll(/for \([^{]*\{([^}]*)\}/g)) assert.ok(!/texture2D|eyePhotoAt/.test(body));
});

test('the brows are found in the photo from the face points, left to right, also with the head tilted; nothing without the points', () => {
  const mesh = Array.from({ length: 468 }, () => [0, 0, 0]);
  [[70, 46], [63, 53], [105, 52], [66, 65], [107, 55], [336, 285], [296, 295], [334, 282], [293, 283], [300, 276]].forEach(([up, low], i) => {
    const x = [-0.9, -0.7, -0.5, -0.3, -0.15, 0.15, 0.3, 0.5, 0.7, 0.9][i];
    mesh[up] = [x, -0.4, 0]; mesh[low] = [x, -0.3, 0];
  });
  const level = browsOf(mesh, { right_eye: [0.3, 0.4], left_eye: [0.7, 0.4] });
  assert.equal(level.length, 10);
  level.forEach(([x, y, half], i) => { assert.ok(!i || x > level[i - 1][0]); assert.ok(Math.abs(y - 0.26) < 1e-9 && Math.abs(half - 0.02) < 1e-9); });
  assert.ok(Math.abs(level[0][0] - 0.14) < 1e-9);
  const tilted = browsOf(mesh, { right_eye: [0.5, 0.2], left_eye: [0.5, 0.6] }); // a quarter turn
  assert.ok(Math.abs(tilted[0][0] - 0.64) < 1e-9 && Math.abs(tilted[0][1] - 0.04) < 1e-9);
  assert.equal(browsOf(null, { right_eye: [0.3, 0.4], left_eye: [0.7, 0.4] }), null);
  assert.equal(browsOf(mesh.map(() => [NaN, 0, 0]), { right_eye: [0.3, 0.4], left_eye: [0.7, 0.4] }), null);
});
