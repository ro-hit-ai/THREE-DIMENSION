import test from 'node:test';
import assert from 'node:assert/strict';
import { AVERAGE_OUTLINE, fitOutline, measureHardLight, measureOutline, modelHalfWidth } from '../src/avatar/faceOutline.js';
import { FACE_POINTS } from '../src/avatar/maleRig.js';
import { LANDMARK_NAMES, thinPlateWarp } from '../src/avatar/warp.js';

const N = 256, E = 0.345, SKIN = [200, 140, 100];
const LM = { right_eye: [0.3275, 0.42], left_eye: [0.6725, 0.42], nose: [0.5, 0.6], mouth_right: [0.37, 0.78], mouth_left: [0.63, 0.78] };
/** A flat picture: skin inside `half(y)`, hair above `hairline`, `wall` elsewhere. */
function picture(half, hairline, wall) {
  const px = new Uint8Array(N * N * 4);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = Math.abs(c / N - 0.5) / E, y = (r / N - 0.42) / E;
    px.set([...(x > half(y) ? wall : y < -hairline ? [25, 20, 18] : SKIN), 255], 4 * (r * N + c));
  }
  return px;
}
const EYES = { between: 0.065, y: FACE_POINTS.left_eye[1] };
const warp = thinPlateWarp(LANDMARK_NAMES.map((n) => FACE_POINTS[n]), LANDMARK_NAMES.map((n) => LM[n]));

test('the outline and the hairline of the face are found on a plain wall', () => {
  const narrow = (y) => modelHalfWidth(y) * 0.92, o = measureOutline(picture(narrow, 0.9, [245, 245, 240]), N, LM, SKIN);
  for (const y of [0, 0.5, 0.9]) for (const side of ['left', 'right']) assert.ok(Math.abs(o[side](y) - narrow(y)) < 0.05, `${side} ${y}: ${o[side](y)}`);
  assert.ok(Math.abs(o.hairline - 0.9) < 0.05, String(o.hairline));
});

test('a skin-coloured wall teaches nothing: the average outline is used', () => {
  const o = measureOutline(picture(modelHalfWidth, 0.9, SKIN), N, LM, SKIN);
  assert.ok(Math.abs(o.left(0.5) - modelHalfWidth(0.5)) < 1e-6);
});

test('the edge of the model looks up the inside edge of the face, never the wall; eyes and mouth stay on their points', () => {
  const narrow = (y) => modelHalfWidth(y) * 0.9, o = measureOutline(picture(narrow, 0.9, [245, 245, 240]), N, LM, SKIN);
  const { look, top } = fitOutline(warp, o, EYES, LM);
  for (const y of [1.70, 1.684, 1.65, 1.62]) for (const x of [-0.12, -0.08, 0.08, 0.12]) {
    const [u, v] = look(x, y), far = Math.abs(u - 0.5) / E, edge = narrow((v - 0.42) / E);
    assert.ok(far < edge && far > edge * 0.8, `${x} ${y}: ${far} of ${edge}`);
  }
  for (const n of ['right_eye', 'left_eye', 'nose', 'mouth_left']) { const [u, v] = look(...FACE_POINTS[n]); assert.ok(Math.hypot(u - LM[n][0], v - LM[n][1]) < 0.012, n); }
  assert.ok(top > 1, 'the forehead reaches the hairline of the model');
  assert.ok(look(0, EYES.y + 1.05 * EYES.between)[1] > 0.42 - 0.9 * E, 'and shows forehead there, not hair');
});

test('a low fringe is not drawn out into streaks: the photo stops earlier instead', () => {
  assert.ok(fitOutline(warp, { ...AVERAGE_OUTLINE, hairline: 0.6 }, EYES, LM).top < 0.8);
});

test('a pale, well lit forehead is skin, not the end of the face (the hairline is found above it)', () => {
  const SKIN2 = [205, 165, 140], PALE = [238, 224, 206]; // PALE: brighter and less saturated than the skin, not "warm" by the cheeks' standard
  const px = new Uint8ClampedArray(N * N * 4), e = 0.345 * N, cy = 0.42 * N;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const y = (r - cy) / e, x = (c - N / 2) / e;
    const col = Math.abs(x) > modelHalfWidth(y) ? [245, 245, 240] : y < -0.9 ? [25, 20, 18] : y < -0.2 ? PALE : SKIN2;
    px.set([...col, 255], 4 * (r * N + c));
  }
  assert.ok(Math.abs(measureOutline(px, N, LM, SKIN2).hairline - 0.9) < 0.06);
});

test('a dark beard is not taken for the end of the face', () => {
  // below the mouth only the beard on the chin still stands out: the face looks as if it ends there
  const px = picture((y) => modelHalfWidth(y) * (y > 1.4 ? 0.6 : 1), 0.9, [245, 245, 240]);
  assert.ok(measureOutline(px, N, LM, SKIN).chin < AVERAGE_OUTLINE.chin - 0.1, 'without a beard it is the chin');
  assert.ok(measureOutline(px, N, LM, SKIN, { beard: true }).chin >= AVERAGE_OUTLINE.chin);
});

test('shade that deepens gradually towards the temples is still forehead', () => {
  const px = picture(modelHalfWidth, 0.9, [12, 12, 14]), deep = [165, 110, 78];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = Math.abs(c / N - 0.5) / E, y = (r / N - 0.42) / E;
    if (y > -0.9 && y < 0 && x < modelHalfWidth(y)) px.set([...deep.map((v) => v * (1 - 0.62 * Math.min(1, x / modelHalfWidth(y)))), 255], 4 * (r * N + c));
  }
  const o = measureOutline(px, N, LM, deep);
  for (const y of [-0.4, -0.6]) assert.ok(o.left(y) > 0.9 * modelHalfWidth(y), `${y}: ${o.left(y)} of ${modelHalfWidth(y)}`);
});

test('a lamp close in front is told from even light and from light from one side', () => {
  const lit = (share) => { // share(x): brightness at x eye distances from the middle
    const px = new Uint8Array(N * N * 4);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const k = share((c / N - 0.5) / E) ** (1 / 2.2);
      px.set([...SKIN.map((v) => Math.round(v * k)), 255], 4 * (r * N + c));
    }
    return measureHardLight(px, N, LM);
  };
  assert.equal(lit(() => 1), 0);
  assert.equal(lit((x) => (Math.abs(x) < 0.55 ? 1 : 0.25)), 1);
  assert.equal(lit((x) => (x < 0.55 ? 1 : 0.25)), 0, 'one dark side only');
  const some = lit((x) => (Math.abs(x) < 0.55 ? 1 : 0.48));
  assert.ok(some > 0.2 && some < 0.8, `in between: ${some}`);
});
