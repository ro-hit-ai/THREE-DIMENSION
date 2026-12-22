import test from 'node:test';
import assert from 'node:assert/strict';
import { chinRow, earOffset, planEars, MODEL_EARS, PLAIN_EARS, outlineStatus, CHIN_LIMIT, FIT_LIMIT, MODEL_OVAL, OVAL_ROWS, addFitMorph, fitDeltas, fitOffset, planFit, scaleAt, setFit } from '../src/avatar/headFit.js';

const oval = (k = 1, chin = MODEL_OVAL.chin + 0.015) => ({ rows: OVAL_ROWS, half: MODEL_OVAL.half.map((h) => h * k), chin, top: 0.75 });

test('an outline equal to the head\'s own changes nothing', () => {
  const plan = planFit(oval());
  assert.ok(plan.scale.every((s) => Math.abs(s - 1) < 1e-9) && plan.chin === 0);
  for (const [x, y, z] of [[0.07, 1.68, 0.02], [0.05, 1.62, 0.06], [0.03, 1.55, 0.05], [0.08, 1.7, -0.03]]) {
    const o = fitOffset(plan, x, y, z);
    assert.ok(Math.abs(o.dx) < 1e-9 && Math.abs(o.dy) < 1e-9);
  }
});

test('a narrower face narrows the sides, a wider one widens them, and it is mirrored exactly', () => {
  const narrow = planFit(oval(0.9)), wide = planFit(oval(1.1));
  assert.ok(fitOffset(narrow, 0.07, 1.65, 0.03).dx < 0 && fitOffset(wide, 0.07, 1.65, 0.03).dx > 0);
  for (const plan of [narrow, wide]) for (const [x, y, z] of [[0.071, 1.66, 0.03], [0.05, 1.6, 0.05], [0.09, 1.65, -0.01]]) {
    const a = fitOffset(plan, x, y, z), b = fitOffset(plan, -x, y, z);
    assert.equal(a.dx, -b.dx); assert.equal(a.dy, b.dy);
  }
});

test('the middle of the face and the eyes do not move; the neck does not move', () => {
  const plan = planFit(oval(0.85, 1.75));
  assert.equal(fitOffset(plan, 0, 1.65, 0.08).dx, 0);
  assert.equal(fitOffset(plan, 0.0325, 1.6845, 0.07).dx, 0); // the eye
  assert.equal(fitOffset(plan, 0.05, 1.6845, 0.06).dx, 0); // the eye corner
  const neck = fitOffset(plan, 0.05, 1.5, 0.0);
  assert.ok(Math.abs(neck.dx) < 1e-9 && Math.abs(neck.dy) < 1e-9);
});

test('the scale is clamped to +-20 %, even for an absurd outline', () => {
  const tiny = planFit(oval(0.5)), huge = planFit(oval(2.5));
  assert.ok(tiny.scale.every((s) => s >= 1 - FIT_LIMIT - 1e-9) && huge.scale.every((s) => s <= 1 + FIT_LIMIT + 1e-9));
  for (let r = -0.5; r < 3; r += 0.1) assert.ok(scaleAt(tiny, r) >= 1 - FIT_LIMIT - 1e-9 && scaleAt(huge, r) <= 1 + FIT_LIMIT + 1e-9);
});

test('the scale is smooth along the face: no row jumps from its neighbour', () => {
  const spiky = oval(1); spiky.half[4] *= 1.4;
  const plan = planFit(spiky);
  for (let i = 1; i < plan.scale.length; i++) assert.ok(Math.abs(plan.scale[i] - plan.scale[i - 1]) < 0.2);
  for (let r = -0.3; r < 2.6; r += 0.05) assert.ok(Math.abs(scaleAt(plan, r + 0.05) - scaleAt(plan, r)) < 0.06);
});

test('ears and hair move with the side of the face, never further than it', () => {
  const plan = planFit(oval(0.85));
  const face = fitOffset(plan, MODEL_OVAL.half[3] * 0.065, 1.66, 0.03).dx;
  const ear = fitOffset(plan, 0.088, 1.66, -0.01).dx;
  assert.ok(ear < 0 && Math.abs(ear) <= Math.abs(face) + 1e-9 + 0.0001 * 0 + Math.abs(plan.scale[3] - 1) * MODEL_OVAL.half[3] * 0.065);
});

test('length: a longer chin moves the chin and jaw down, the mouth and above stay, and it is clamped', () => {
  const plan = planFit(oval(1, MODEL_OVAL.chin + 0.015 + 0.1));
  assert.ok(fitOffset(plan, 0, 1.56, 0.07).dy < 0);
  assert.equal(fitOffset(plan, 0, 1.617, 0.07).dy, 0); // the mouth
  assert.equal(fitOffset(plan, 0, 1.68, 0.07).dy, 0);
  assert.equal(planFit(oval(1, 9)).chin, CHIN_LIMIT);
  assert.equal(planFit(oval(1, 0)).chin, -CHIN_LIMIT);
});

test('an unusable outline gives no plan (the estimate stays)', () => {
  assert.equal(planFit(null), null);
  assert.equal(planFit({}), null);
  assert.equal(planFit({ half: [1, 1, 1], chin: 1.6 }), null);
  const gap = oval(); gap.half[3] = null; assert.equal(planFit(gap), null);
  const nan = oval(); nan.half[0] = NaN; assert.equal(planFit(nan), null);
  const past = oval(); past.half[8] = null; assert.ok(planFit(past)); // the last row may be past the chin
});

test('the morph: deltas fill and empty, and the weight follows', () => {
  const THREE = { Float32BufferAttribute: class { constructor(a) { this.array = a; } } };
  const pos = new Float32Array([0.07, 1.66, 0.03, -0.07, 1.66, 0.03, 0, 1.5, 0]);
  const mesh = { geometry: { attributes: { position: { array: pos } }, morphAttributes: {} }, morphTargetDictionary: {}, morphTargetInfluences: [] };
  addFitMorph(mesh, THREE); addFitMorph(mesh, THREE);
  assert.equal(mesh.morphTargetInfluences.length, 1); // only added once
  setFit(mesh, planFit(oval(0.85)), pos);
  const d = mesh.geometry.morphAttributes.position[0].array;
  assert.ok(d[0] < 0 && d[3] > 0 && d[0] === -d[3]); assert.equal(mesh.morphTargetInfluences[0], 1);
  setFit(mesh, null, pos);
  assert.equal(mesh.morphTargetInfluences[0], 0); assert.ok(mesh.geometry.morphAttributes.position[0].array.every((v) => v === 0));
  assert.ok(fitDeltas(pos, null).every((v) => v === 0));
});

test('the panel line says plainly whether the outline was used, and why not', () => {
  assert.equal(outlineStatus({ face_oval: oval(0.9) }).used, true);
  assert.match(outlineStatus({ face_oval: oval(0.9) }).text, /used/);
  const off = outlineStatus({ face_oval: null, face_oval_reason: 'the outline is not stable (it changed by 0.20)' });
  assert.equal(off.used, false); assert.match(off.text, /not available.*not stable.*estimated from the landmarks/);
  assert.match(outlineStatus({ face_oval_reason: 'not set up (the optional landmark model is not installed)' }).text, /not set up/);
  assert.match(outlineStatus({}).text, /may be out of date/); // an old backend sends neither field
  assert.match(outlineStatus(undefined).text, /not available/);
  assert.match(outlineStatus({ face_oval: { half: [1], chin: 1.6 } }).text, /could not be applied/); // sent, but unusable here
});

test('the chin is planned from where the photo fit left it, not from the shipped head', () => {
  const o = oval(1, MODEL_OVAL.chin + 0.015 + 0.1);
  assert.ok(Math.abs(planFit(o, 0).chin - 0.1) < 1e-9);
  assert.ok(Math.abs(planFit(o, 0.06).chin - 0.04) < 1e-9); // the chin is already 0.06 lower: only 0.04 is left to do
  assert.ok(Math.abs(planFit(o, -0.09).chin - 0.19) < 1e-9); // the photo fit lifted it: the fit gives it back
  assert.equal(planFit(o, NaN).chin, planFit(o, 0).chin);
});

test('chinRow finds the bottom of the chin on the middle line, the same way after the chin moved', () => {
  const pos = new Float32Array([0, 1.58, 0.11, 0, 1.55, 0.13, 0.05, 1.54, 0.2, 0, 1.5, 0.05, 0, 1.7, 0.2]); // 1.5 is too far back (neck), 1.54 is off the middle
  assert.ok(Math.abs(chinRow(pos) - (1.6845 - 1.55) / 0.065) < 1e-6);
  const moved = pos.slice(); moved[1 + 3] -= 0.004; moved[1] -= 0.004; // the chin moves down 4 mm: the row follows
  assert.ok(Math.abs(chinRow(moved) - chinRow(pos) - 0.004 / 0.065) < 1e-6);
  assert.equal(chinRow(new Float32Array([0.05, 1.5, 0.1])), null);
});

test('ears: the shipped measures change nothing, the face and the back of the head never move', () => {
  const same = planEars(MODEL_EARS);
  assert.deepEqual(earOffset(same, 0.088, 1.66, 0), { dx: 0, dy: 0 });
  const other = planEars({ top: -0.4, bottom: 0.5, out: 0.2 });
  for (const p of [[0, 1.66, 0.12], [0.05, 1.66, 0.08], [0.07, 1.66, 0.06], [0.075, 1.66, -0.06], [0.06, 1.5, 0], [0.08, 1.76, 0]]) assert.deepEqual(earOffset(other, ...p), { dx: 0, dy: 0 });
});

test('ears: they move, grow and stand out as measured, the same on both sides, within limits', () => {
  const up = planEars({ top: -0.36, bottom: 0.47, out: 0.18 }), close = planEars({ top: -0.1, bottom: 0.85, out: 0.06 });
  const r = earOffset(up, 0.088, 1.66, 0), l = earOffset(up, -0.088, 1.66, 0);
  assert.ok(r.dy > 0.01 && r.dx > 0 && l.dx === -r.dx && l.dy === r.dy);
  assert.ok(earOffset(close, 0.088, 1.66, 0).dx < -0.005);
  const wild = planEars({ top: -3, bottom: 9, out: 5 });
  assert.ok(wild.tall <= 1.2 && wild.out <= 1.7 && Math.abs(wild.shift) <= 0.25);
});

test('ears that could not be read lie close to the head', () => {
  for (const none of [null, undefined, {}, { top: 1, bottom: 0, out: 0.1 }, { top: NaN, bottom: 1, out: 0.1 }]) assert.deepEqual(planEars(none), planEars(PLAIN_EARS));
  assert.ok(planEars(null).out < 1);
});

test('a typical narrow face keeps about the width of the head: a little narrower at the cheeks, not pinched at the jaw', () => {
  // read by the landmark model from a photo. With the bare head as the reference this face came out too wide; with the head-with-a-photo reference
  // it came out 5 to 8 % narrower on every row, which looked thinner than the photo
  const plan = planFit({ half: [1.01, 1.03, 1.04, 1.03, 1.01, 0.98, 0.93, 0.85, 0.72], chin: 1.81 });
  assert.ok(plan.scale.slice(0, 4).every((s) => s < 0.995 && s > 0.96), `cheeks ${plan.scale}`);
  assert.ok(plan.scale.every((s) => s > 0.96 && s < 1.05), `no row pinched or blown up: ${plan.scale}`);
  assert.ok(Math.abs(plan.chin) < 0.1, `chin ${plan.chin}`);
});

test('the photo is looked up where each vertex is shown after the fit, so its chin is not moved twice', async () => {
  const { photoLift } = await import('../src/avatar/headFit.js');
  const head = (await import('node:fs')).readFileSync(new URL('../public/models/male08/male08.glb', import.meta.url));
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { buildMaleRig } = await import('../src/avatar/maleRig.js');
  const r = buildMaleRig({ model: (await new GLTFLoader().parseAsync(head.buffer.slice(head.byteOffset, head.byteOffset + head.length), '')).scene });
  const shipped = r.parts.head.geometry.attributes.position.array;
  assert.ok(photoLift(shipped, null).every((v) => v === 0), 'no fit: the photo is looked up where it always was');
  // synthetic outlines, numbers only: the same face read with a short and with a long chin
  for (const chin of [1.5, 1.95]) {
    const plan = planFit(oval(1, chin));
    const lift = photoLift(shipped, plan), moved = fitDeltas(shipped, plan);
    let most = 0;
    for (let i = 0; i < lift.length; i++) { assert.ok(Math.abs(lift[i] - moved[3 * i + 1]) < 1e-9); most = Math.max(most, Math.abs(lift[i])); }
    // a photo chin at a given row below the eyes is drawn at that row: the vertex shown there looks the photo up there
    assert.ok(Math.abs(plan.chin) > 0.1 && most > 0.005, `the chin moves (${most} m)`);
  }
});
