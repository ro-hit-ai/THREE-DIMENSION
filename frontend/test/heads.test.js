import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseHead, writeHead, HeadFormatError, KNOWN_SHAPES } from '../src/heads/format.js';
import { blendVertices, faceFrames, localCovariances, splatCenters, splatCovariance } from '../src/heads/deform.js';
import { sortBackToFront, viewChanged } from '../src/heads/sort.js';
import { expressionWeights, weightsDiffer } from '../src/heads/expression.js';
import { syntheticHead } from '../src/heads/synthetic.js';

const close = (a, b, eps = 1e-5, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b}`);
const small = syntheticHead({ splats: 3000 });

// ---- file format ----

test('a head written and read back is the same, block for block', () => {
  const bytes = writeHead({ ...small, pivot: [0.01, 0.02, 0.03], info: { angles: small.header.angles, source: { method: 'test' } } });
  const back = parseHead(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.deepEqual(back.header.pivot, [0.01, 0.02, 0.03]);
  assert.deepEqual(back.header.angles, small.header.angles);
  assert.deepEqual(back.header.shapes, Object.keys(small.shapes));
  assert.deepEqual(back.vertices, small.vertices);
  assert.deepEqual(back.faces, small.faces);
  for (const k of Object.keys(small.splats)) assert.deepEqual(back.splats[k], small.splats[k], k);
  for (const k of Object.keys(small.shapes)) assert.deepEqual(back.shapes[k], small.shapes[k], k);
});

test('the synthetic head carries every shape the viewer drives', () => {
  assert.deepEqual([...Object.keys(small.shapes)].sort(), [...KNOWN_SHAPES].sort());
});

test('a file read from inside a larger buffer at an odd offset still reads', () => {
  const bytes = writeHead(small);
  const big = new Uint8Array(bytes.length + 3);
  big.set(bytes, 3);
  const back = parseHead(big.subarray(3));
  assert.equal(back.splats.binding.length, small.splats.binding.length);
});

test('wrong or damaged files are refused with a plain reason', () => {
  const good = writeHead(small);
  const expectError = (bytes, re) => assert.throws(() => parseHead(bytes), (e) => e instanceof HeadFormatError && re.test(e.message));
  expectError(new Uint8Array(4), /too short/);
  expectError(new TextEncoder().encode('PK\u0003\u0004 this is a zip file....'), /not a 3D head/);
  expectError(good.subarray(0, good.length - 10), /cut short/);
  const v2 = good.slice(); new DataView(v2.buffer).setUint32(4, 2, true);
  expectError(v2, /version 2/);
  // a splat pointing at a triangle that does not exist
  const bad = { ...small, splats: { ...small.splats, binding: small.splats.binding.slice() } };
  bad.splats.binding[5] = small.faces.length; // past the last triangle
  expectError(writeHead(bad), /past the last triangle/);
  const nan = { ...small, vertices: small.vertices.slice() };
  nan.vertices[7] = NaN;
  expectError(writeHead(nan), /not finite/);
});

test('a head file made by the Python exporter reads here (the two writers agree)', { skip: !existsSync(new URL('./fixtures/tiny.gshead', import.meta.url)) }, () => {
  const bytes = readFileSync(new URL('./fixtures/tiny.gshead', import.meta.url));
  const h = parseHead(bytes);
  const expected = JSON.parse(readFileSync(new URL('./fixtures/tiny.json', import.meta.url), 'utf8'));
  assert.deepEqual(h.header.counts, expected.counts);
  assert.deepEqual(h.header.shapes, expected.shapes);
  assert.deepEqual(Array.from(h.faces), expected.faces);
  expected.vertices.forEach((v, i) => close(h.vertices[i], v, 1e-6));
  expected.position.forEach((v, i) => close(h.splats.position[i], v, 1e-6));
  assert.deepEqual(Array.from(h.splats.color), expected.color);
  assert.deepEqual(Array.from(h.splats.binding), expected.binding);
  expected.jawOpen.forEach((v, i) => close(h.shapes.jawOpen[i], v, 1e-6));
});

// ---- moving splats with the mesh ----

test('a triangle frame: first edge, normal, in-plane axis, and the size', () => {
  const f = faceFrames([0, 0, 0, 2, 0, 0, 0, 1, 0], [0, 1, 2]);
  const s = 1.5; // (|v1 - v0| + height) / 2 = (2 + 1) / 2
  const want = [s, 0, 0, 0, 0, s, 0, -s, 0, 2 / 3, 1 / 3, 0];
  want.forEach((v, i) => close(f[i], v, 1e-6, `frame[${i}]`));
});

test('a collapsed triangle shrinks its splats instead of making NaN', () => {
  const f = faceFrames([0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2]);
  for (const v of f) assert.ok(Number.isFinite(v));
  close(f[0] ** 2 + f[1] ** 2 + f[2] ** 2, 0, 1e-12);
});

function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
function apply(R, t, k, pts) {
  const out = new Float32Array(pts.length);
  for (let i = 0; i < pts.length; i += 3) {
    for (let r = 0; r < 3; r++) out[i + r] = k * (R[r][0] * pts[i] + R[r][1] * pts[i + 1] + R[r][2] * pts[i + 2]) + t[r];
  }
  return out;
}

test('turning, moving and scaling the whole head moves and turns every splat the same way', () => {
  const { vertices, faces, splats } = small;
  const cov = localCovariances(splats.scale, splats.rotation);
  const f0 = faceFrames(vertices, faces);
  const R = rotY(0.7), t = [0.1, -0.2, 0.3], k = 1.5;
  const f1 = faceFrames(apply(R, t, k, vertices), faces);
  const c0 = splatCenters(f0, splats.position, splats.binding), c1 = splatCenters(f1, splats.position, splats.binding);
  const moved = apply(R, t, k, c0);
  for (let i = 0; i < c1.length; i++) close(c1[i], moved[i], 2e-5, `centre ${i}`);
  for (const i of [0, 17, 999, splats.binding.length - 1]) {
    const a = splatCovariance(f0, cov, splats.binding, i), b = splatCovariance(f1, cov, splats.binding, i);
    const A = [[a[0], a[1], a[2]], [a[1], a[3], a[4]], [a[2], a[4], a[5]]];
    const RA = R.map((row) => [0, 1, 2].map((c) => row[0] * A[0][c] + row[1] * A[1][c] + row[2] * A[2][c]));
    const RAR = RA.map((row) => [0, 1, 2].map((c) => k * k * (row[0] * R[c][0] + row[1] * R[c][1] + row[2] * R[c][2])));
    const want = [RAR[0][0], RAR[0][1], RAR[0][2], RAR[1][1], RAR[1][2], RAR[2][2]];
    want.forEach((v, j) => close(b[j], v, 1e-9 + 1e-4 * Math.abs(v), `cov ${i}.${j}`));
  }
});

test('the synthetic head puts every splat on its own triangle', () => {
  const { vertices, faces, splats } = small;
  const c = splatCenters(faceFrames(vertices, faces), splats.position, splats.binding);
  for (let i = 0; i < splats.binding.length; i += 7) {
    const f = splats.binding[i];
    const [a, b, d] = [0, 1, 2].map((q) => faces[3 * f + q] * 3);
    const P = [c[3 * i], c[3 * i + 1], c[3 * i + 2]];
    const A = [0, 1, 2].map((q) => vertices[a + q]), B = [0, 1, 2].map((q) => vertices[b + q]), D = [0, 1, 2].map((q) => vertices[d + q]);
    const u = B.map((v, q) => v - A[q]), w = D.map((v, q) => v - A[q]), p = P.map((v, q) => v - A[q]);
    const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    const uu = dot(u, u), uw = dot(u, w), ww = dot(w, w), pu = dot(p, u), pw = dot(p, w), den = uu * ww - uw * uw;
    const s = (ww * pu - uw * pw) / den, t = (uu * pw - uw * pu) / den;
    assert.ok(s > -1e-3 && t > -1e-3 && s + t < 1 + 1e-3, `splat ${i} is inside its triangle (${s}, ${t})`);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    close(dot(p, n) / Math.sqrt(dot(n, n)), 0, 1e-6, `splat ${i} on the plane`);
  }
});

test('shapes add up: weights scale and sum the vertex moves', () => {
  const base = [0, 0, 0, 1, 1, 1];
  const out = blendVertices(base, { a: [1, 0, 0, 0, 1, 0], b: [0, 0, 2, 0, 0, 2] }, { a: 0.5, b: -1, missing: 3 });
  assert.deepEqual(Array.from(out), [0.5, 0, -2, 1, 1.5, -1]);
});

test('opening the jaw moves the chin down and leaves the top of the head where it is', () => {
  const { vertices, shapes } = small;
  let chin = -1, top = -1;
  for (let v = 0; v < vertices.length / 3; v++) {
    const y = vertices[3 * v + 1], z = vertices[3 * v + 2];
    if (z > 0.06 && y < 0.03 && y > 0.0 && (chin < 0 || z > vertices[3 * chin + 2])) chin = v;
    if (top < 0 || y > vertices[3 * top + 1]) top = v;
  }
  assert.ok(shapes.jawOpen[3 * chin + 1] < -0.003, 'chin moves down');
  close(Math.hypot(...shapes.jawOpen.slice(3 * top, 3 * top + 3)), 0, 1e-9, 'top stays');
});

// ---- order ----

test('splats are sorted far to near for the camera', () => {
  const N = 5000;
  const centers = new Float32Array(N * 3).map(() => Math.random() - 0.5);
  const mv = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -3, 1]; // camera 3 m in front, looking down -z
  const order = sortBackToFront(centers, mv, new Uint32Array(N));
  assert.equal(new Set(order).size, N, 'every splat once');
  const span = 1 / 65535; // one bucket
  for (let i = 1; i < N; i++) assert.ok(centers[3 * order[i] + 2] >= centers[3 * order[i - 1] + 2] - span, 'nearer ones later');
});

test('the order is only redone when the view really changed', () => {
  const mv = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -3, 1];
  assert.equal(viewChanged(null, mv), true);
  assert.equal(viewChanged(mv, mv.slice()), false);
  const turned = mv.slice(); turned[2] = 0.01;
  assert.equal(viewChanged(mv, turned), true);
});

// ---- from the speech and the eyes to shape strengths ----

test('mouth, lips, blink and eyes map onto the head file shapes', () => {
  const rest = expressionWeights({});
  assert.deepEqual(rest, { jawOpen: 0, lipsWide: 0, lipsRound: 0, lipsSmile: 0, blink: 0, gazeYaw: 0, gazePitch: 0 });
  const ee = expressionWeights({ open: 0.5, widthFactor: 1.18, blink: 1, talk: 1 });
  assert.equal(ee.jawOpen, 0.5);
  close(ee.lipsWide, 1);
  assert.equal(ee.lipsRound, 0);
  assert.equal(ee.blink, 1);
  close(ee.lipsSmile, 0.25);
  const oo = expressionWeights({ open: 0.3, widthFactor: 0.68 });
  close(oo.lipsRound, 1);
  assert.equal(oo.lipsWide, 0);
  const look = expressionWeights({ gaze: [0.05, -0.1] }, { gazeYaw: 0.2, gazePitch: 0.2 });
  close(look.gazeYaw, 0.25);
  close(look.gazePitch, -0.5);
  const wild = expressionWeights({ open: 7, widthFactor: 9, blink: -2, gaze: [5, -5] });
  for (const v of Object.values(wild)) assert.ok(v >= -1 && v <= 1);
});

test('small changes in the face do not move the mesh again', () => {
  assert.equal(weightsDiffer({ jawOpen: 0.5 }, { jawOpen: 0.5005 }), false);
  assert.equal(weightsDiffer({ jawOpen: 0.5 }, { jawOpen: 0.51 }), true);
  assert.equal(weightsDiffer({}, { blink: 1 }), true);
});

// ---- the panel's wording, and the head on the avatar (these two import three.js: they run where it is installed) ----

test('the head list says what each head is waiting for', async () => {
  const { describeHead, checkLines } = await import('../src/heads/panel.js');
  const now = new Date('2026-12-21T12:00:00Z');
  const video = describeHead({ created_at: '2026-12-21T11:00:00Z', capture: { video: { duration_s: 31.4 } }, model: null }, now);
  assert.match(video, /Video from .*\(31 s\): waiting for the built head file/);
  const ready = describeHead({ created_at: '2026-12-20T11:00:00Z', model: { splats: 123456, size_mb: 6.1 } }, now);
  assert.match(ready, /ready, 123.456 splats, 6.1 MB/);
  assert.deepEqual(checkLines([{ status: 'warn', label: 'Turning', message: 'Turn more.' }]), [{ status: 'warn', badge: 'Advice', text: 'Turning: Turn more.' }]);
});

let three = true;
try { await import('three'); } catch { three = false; }

test('the speech, blinks and gestures drive the 3D head', { skip: !three && 'three.js is not installed here' }, async () => {
  const { buildSplatHeadRig } = await import('../src/heads/headRig.js');
  const { createAvatar } = await import('../src/avatar/index.js');
  const rig = buildSplatHeadRig(syntheticHead({ splats: 2000 }));
  const avatar = createAvatar(rig);
  assert.equal(avatar.kind, 'head3d');
  let hidden = 0, shown = 0;
  avatar.object3d.traverse((o) => { if (o.isMesh) (o.visible ? shown++ : hidden++); });
  assert.equal(shown, 1, 'only the splat head is drawn');
  assert.ok(hidden > 5, 'the stand-in body is hidden');
  avatar.setSpeaking(true);
  avatar.setMouth({ open: 0.7, widthFactor: 0.7, shape: 2 });
  avatar.update(0.05);
  const w = rig.splat.weights;
  close(w.jawOpen, 0.7, 1e-6);
  assert.ok(w.lipsRound > 0.9);
  avatar.setMouth({ open: 0 });
  avatar.update(0.05);
  assert.equal(rig.splat.weights.jawOpen, 0);
  const before = rig.joints.head.rotation.x + rig.joints.neck.rotation.x;
  avatar.play('nod');
  for (let i = 0; i < 12; i++) avatar.update(0.05);
  assert.notEqual(rig.joints.head.rotation.x + rig.joints.neck.rotation.x, before, 'a nod turns the head');
  rig.dispose();
});
