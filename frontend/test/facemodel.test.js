// The 3D face model fitted to the photo's points (src/avatar/faceModel.js, data in public/models/face-model/). Tested on faces the model makes
// itself (computer-made: never a photo of a real person), with noise and expressions added the way the landmark model adds them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FIT, POINTS, SHIPPED_READING, checkFit, fitFace, meshPoints, parseFaceModel, reach, shapeDeltas, shapeStatus, similarity, syntheticMesh, templeHalf, usedWeights } from '../src/avatar/faceModel.js';
import { OVAL_ROWS, seenWidths, trimToOutline } from '../src/avatar/headFit.js';

const DIR = new URL('../public/models/face-model/', import.meta.url);
const bytes = fs.readFileSync(new URL('face-model.bin', DIR));
const model = parseFaceModel(JSON.parse(fs.readFileSync(new URL('face-model.json', DIR), 'utf8')), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));

/** The shipped head's vertex positions, read from the GLB without three.js. */
const head = (() => {
  const b = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
  const n = b.readUInt32LE(12), js = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = 20 + n + 8;
  const node = js.nodes.find((x) => x.name === 'head'), acc = js.accessors[js.meshes[node.mesh].primitives[0].attributes.POSITION], view = js.bufferViews[acc.bufferView];
  const start = bin + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  return new Float32Array(b.buffer.slice(b.byteOffset + start, b.byteOffset + start + acc.count * 12));
})();

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const person = () => Float64Array.from({ length: model.K }, gauss);
const exprOf = (named) => Float64Array.from(model.expressions, (n) => named[n] ?? 0);
/** Points as the backend sends them, turned (radians), with noise (eye distances; depth three times noisier) and the depth scaled. */
function photoOf(id, { ex = null, yaw = 0, pitch = 0, noise = 0.012, depth = 1 } = {}) {
  return syntheticMesh(model, id, ex).map(([x, y, z]) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    let [a, b, c] = [cy * x - sy * z, y, sy * x + cy * z];
    [b, c] = [cp * b - sp * c, sp * b + cp * c];
    return [a + noise * gauss(), b + noise * gauss(), c * depth + 3 * noise * gauss()];
  });
}
const FACE = []; // the front of the face: what a photo shows
for (let i = 0; i < head.length / 3; i++) if (head[3 * i + 2] > 0.04 && head[3 * i + 1] > 1.55 && head[3 * i + 1] < 1.76) FACE.push(i);
const meanMm = (a, b = null) => (FACE.reduce((s, i) => s + Math.hypot(a[3 * i] - (b?.[3 * i] ?? 0), a[3 * i + 1] - (b?.[3 * i + 1] ?? 0), a[3 * i + 2] - (b?.[3 * i + 2] ?? 0)), 0) / FACE.length) * 1000;

test('the model file matches its header, is small, and carries its licences', () => {
  assert.equal(model.K, 50); assert.equal(model.L, POINTS); assert.equal(model.head, head.length / 3); assert.equal(model.hair, 334);
  assert.ok(bytes.length < 1.2e6, `${bytes.length} bytes`);
  assert.match(fs.readFileSync(new URL('LICENSE-ICT-FaceKit.txt', DIR), 'utf8'), /MIT License[\s\S]*University of Southern California|MIT License[\s\S]*Institute for Creative Technologies/);
  assert.match(fs.readFileSync(new URL('LICENSE-MediaPipe.txt', DIR), 'utf8'), /Apache License/);
});

test('the point fit finds a turn, a scale and a shift exactly', () => {
  const a = 0.2, R = [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]], src = model.lmMean, dst = new Float64Array(src.length);
  for (let i = 0; i < src.length / 3; i++) for (let r = 0; r < 3; r++) dst[3 * i + r] = 0.15 * (R[r][0] * src[3 * i] + R[r][1] * src[3 * i + 1] + R[r][2] * src[3 * i + 2]) + [0.1, -2, 0.3][r];
  const p = similarity(src, dst, new Float64Array(src.length / 3).fill(1));
  assert.ok(Math.abs(p.s - 0.15) < 1e-9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) assert.ok(Math.abs(p.R[r][c] - R[r][c]) < 1e-9);
});

test('a computer-made face is found again: the head comes out much closer to it than the shipped head is', () => {
  let shipped = 0, fitted = 0;
  for (let n = 0; n < 6; n++) {
    const id = person(), truth = shapeDeltas(model, id, 'head', head);
    const fit = fitFace(model, meshPoints(photoOf(id, { yaw: (rnd() - 0.5) * 0.3, pitch: (rnd() - 0.5) * 0.2, depth: 0.8 + 0.4 * rnd() })));
    assert.ok(checkFit(fit).ok, JSON.stringify(checkFit(fit)));
    shipped += meanMm(truth); fitted += meanMm(truth, shapeDeltas(model, usedWeights(fit), 'head', head));
  }
  assert.ok(fitted < 0.55 * shipped, `face off by ${(fitted / 6).toFixed(2)} mm fitted vs ${(shipped / 6).toFixed(2)} mm shipped`);
});

test('a smile or an open mouth in the photo does not end up in the shape of the head', () => {
  const id = person(), still = fitFace(model, meshPoints(photoOf(id, { noise: 0.005 })));
  const base = shapeDeltas(model, usedWeights(still), 'head', head);
  for (const ex of [{ mouthSmile_L: 0.8, mouthSmile_R: 0.8, cheekSquint_L: 0.4, cheekSquint_R: 0.4 }, { jawOpen: 0.5 }]) {
    const fit = fitFace(model, meshPoints(photoOf(id, { ex: exprOf(ex), noise: 0.005 })));
    const naive = fitFace(model, meshPoints(photoOf(id, { ex: exprOf(ex), noise: 0.005 })), { expressionPrior: 1e6 }); // expressions not allowed
    const d = meanMm(shapeDeltas(model, usedWeights(fit), 'head', head), base), dn = meanMm(shapeDeltas(model, usedWeights(naive), 'head', head), base);
    assert.ok(d < 0.6 * dn && d < 1.2, `${JSON.stringify(ex)}: ${d.toFixed(2)} mm with expressions, ${dn.toFixed(2)} mm without`);
    assert.ok(Math.max(...fit.ex) > 0.2, 'the expression is seen');
  }
});

test('turned heads, unreadable points and points that are no face are refused with a reason', () => {
  const id = person();
  assert.match(checkFit(fitFace(model, meshPoints(photoOf(id, { yaw: 0.5 })))).reason, /turned/);
  assert.match(checkFit(fitFace(model, meshPoints(photoOf(id, { pitch: 0.5 })))).reason, /tilted/);
  const noise = Array.from({ length: POINTS }, () => [gauss(), gauss(), gauss()]);
  assert.equal(checkFit(fitFace(model, meshPoints(noise))).ok, false);
  assert.equal(meshPoints(null), null); assert.equal(meshPoints([[0, 0, 0]]), null);
  assert.equal(meshPoints(photoOf(id).map((p, i) => (i === 7 ? [p[0], NaN, p[2]] : p))), null);
  assert.equal(checkFit(null).ok, false);
  const wild = { ...fitFace(model, meshPoints(photoOf(id))) };
  wild.id = Float64Array.from(wild.id, () => 9);
  assert.ok(usedWeights(wild).every((v) => v === FIT.maxWeight), 'weights are clamped');
});

test('the shipped head\'s own weights change nothing; eyes, the end of the neck and the back of the head keep their place', () => {
  assert.ok(shapeDeltas(model, model.c0, 'head', head).every((v) => Math.abs(v) < 1e-6));
  const d = shapeDeltas(model, person().map((v) => v * 1.5), 'head', head);
  let moved = 0;
  for (let i = 0; i < head.length / 3; i++) {
    const [x, y, z] = [head[3 * i], head[3 * i + 1], head[3 * i + 2]], m = Math.hypot(d[3 * i], d[3 * i + 1], d[3 * i + 2]);
    moved = Math.max(moved, m);
    if (Math.min(Math.hypot(x + 0.0319, y - 1.686, z - 0.094), Math.hypot(x - 0.0319, y - 1.686, z - 0.094)) < 0.02) assert.ok(m < 1e-6, `eye ${i} moved ${m}`);
    if (y < 1.49) assert.ok(m < 1e-6, `neck end ${i} moved ${m}`);
    if (z < -0.05) assert.ok(Math.abs(d[3 * i + 1]) < 1e-6 && Math.abs(d[3 * i + 2]) < 1e-6, `back of the head ${i} keeps height and depth`);
  }
  assert.ok(moved > 0.005, `the face changes (${moved})`);
  assert.deepEqual(reach([0, 1.6, 0.1]), [1, 1, 1]);
});

test('the shape is symmetric, and the hair follows the head', () => {
  const id = person(), d = shapeDeltas(model, id, 'head', head);
  let worst = 0;
  for (let i = 0; i < head.length / 3; i++) {
    const j = model.headMirror[i];
    if (j === i) continue;
    worst = Math.max(worst, Math.abs(d[3 * i] + d[3 * j]), Math.abs(d[3 * i + 1] - d[3 * j + 1]), Math.abs(d[3 * i + 2] - d[3 * j + 2]));
  }
  assert.ok(worst < 1e-4, `asymmetry ${worst}`); // a tenth of a millimetre: mirror vertices are paired within 1.5 mm, not always both ways
  const wide = Float64Array.from(model.c0), h = shapeDeltas(model, wide, 'hair', new Float32Array(model.hair * 3));
  assert.ok(h.every((v) => Math.abs(v) < 1e-6), 'the shipped weights leave the hair');
  assert.ok(templeHalf(head) > 0.07 && templeHalf(head) < 0.1, `temple half width ${templeHalf(head)}`);
});

test('the panel says whether the face model shaped the head, and why not', () => {
  const outline = { used: true, text: 'Face outline: used.' };
  assert.equal(shapeStatus(outline, null), outline);
  assert.equal(shapeStatus(outline, { used: true }).used, true);
  assert.match(shapeStatus(outline, { used: true }).text, /3D face model/);
  const no = shapeStatus({ used: false, text: 'Face outline: not available.' }, { used: false, reason: 'the head is turned' });
  assert.equal(no.used, false); assert.match(no.text, /not available.*not used \(the head is turned\)/);
});

/** The shipped head's triangles, read from the GLB. */
const headIndex = (() => {
  const b = fs.readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url)), n = b.readUInt32LE(12), js = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const acc = js.accessors[js.meshes[js.nodes.find((x) => x.name === 'head').mesh].primitives[0].indices], start = 20 + n + 8 + (js.bufferViews[acc.bufferView].byteOffset ?? 0) + (acc.byteOffset ?? 0);
  return Array.from({ length: acc.count }, (_, i) => (acc.componentType === 5125 ? b.readUInt32LE(start + 4 * i) : b.readUInt16LE(start + 2 * i)));
})();

test('the edge of the face narrows as the outline in the photo does: no jaw standing out below the ears, and never wider than the model made it', () => {
  for (let n = 0; n < 4; n++) {
    const deltas = shapeDeltas(model, person().map((v) => 0.6 * v), 'head', head), now = head.map((v, i) => v + deltas[i]), own = seenWidths(now, headIndex, head, OVAL_ROWS);
    const half = [...own].map((v, i) => v * [1, 1, 1, 1, 0.98, 0.95, 0.92, 0.9, 0.9][i]); // the photo's face is narrower from the cheeks down
    const trim = trimToOutline(head, deltas, headIndex, { half, chin: 1.72 }), got = seenWidths(now.map((v, i) => v + trim[i]), headIndex, head, OVAL_ROWS);
    for (const i of [5, 6, 7]) assert.ok(Math.abs(got[i] - half[i]) < 0.035 && got[i] < own[i] - 0.02, `row ${OVAL_ROWS[i]}: ${got[i]}, wanted ${half[i]}, was ${own[i]}`);
    for (const i of [1, 2, 3]) assert.ok(Math.abs(got[i] - own[i]) < 0.015, 'the cheekbones stay');
    for (let i = 0; i < trim.length; i += 3) {
      assert.ok(trim[i] * now[i] <= 0 && trim[i + 1] === 0 && trim[i + 2] === 0, 'only inwards');
      if (head[i + 2] < -0.055 || Math.abs(now[i]) < 0.02) assert.equal(Math.abs(trim[i]), 0, 'the back of the head and the middle of the face stay');
    }
    // the same outline from a camera that made the whole face 5 % wider changes hardly anything
    const wide = trimToOutline(head, deltas, headIndex, { half: half.map((v) => v * 1.05), chin: 1.72 });
    assert.ok(wide.every((v, i) => Math.abs(v - trim[i]) < 0.0012), 'the shape of the outline counts, not its size');
  }
  assert.equal(trimToOutline(head, new Float32Array(head.length), headIndex, null), null);
});

test('a picture of the shipped head gives the shipped head back: the error of the landmark model is taken off', () => {
  const mesh = JSON.parse(fs.readFileSync(new URL('./fixtures/shipped-head-mesh.json', import.meta.url), 'utf8')).face_mesh;
  const w = usedWeights(fitFace(model, meshPoints(mesh))), worst = (d) => FACE.reduce((m, i) => Math.max(m, Math.hypot(d[3 * i], d[3 * i + 1], d[3 * i + 2]) * 1000), 0);
  const raw = shapeDeltas(model, w, 'head', head), off = shapeDeltas(model, w, 'head', head, { from: SHIPPED_READING });
  assert.ok(worst(raw) > 10, `without it the forehead and chin are pushed together (${worst(raw).toFixed(1)} mm)`);
  assert.ok(worst(off) < 2.5 && meanMm(off) < 1, `at most ${worst(off).toFixed(1)} mm, ${meanMm(off).toFixed(1)} mm on average`);
});
