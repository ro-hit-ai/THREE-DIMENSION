import test from 'node:test';
import assert from 'node:assert/strict';
import { readBody } from './glbread.js';
import { BUST, FEMALE_FACE, SHOULDER_IN, femaleHeadOffset, movedNormals, planFemaleBody } from '../src/avatar/female.js';
import { shapeDeltas, SHAPE_NAMES } from '../src/avatar/headShape.js';
import { DEFAULT_SPEC, FIGURES, MALE_HAIR_STYLES, normalizeSpec, shapeWeights } from '../src/avatar/spec.js';
import { hangDown, surfaceAt, withHead } from '../src/avatar/hairHang.js';

const body = readBody();
const shipped = body.mesh('body'), names = body.boneNames('body');
const bones = Object.fromEntries(['L', 'R'].flatMap((s) => ['UpperArm', 'Forearm', 'Hand'].map((b) => [`Bip01_${s}_${b}`, body.boneAt(`Bip01_${s}_${b}`)])));
const plan = planFemaleBody({ positions: shipped.position, joints: shipped.joints, weights: shipped.weights, boneNames: names, bones });
const armShare = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (/_(UpperArm|Forearm|Hand|Finger\d*)$/.test(names[shipped.joints[4 * i + k]])) w += shipped.weights[4 * i + k]; return w; };

test('the body is a man unless a woman is chosen, and a man is never changed', () => {
  assert.deepEqual(FIGURES, ['male', 'female']);
  assert.equal(DEFAULT_SPEC.figure, 'male');
  assert.equal(normalizeSpec({}).figure, 'male');
  assert.equal(normalizeSpec({ figure: 'female' }).figure, 'female');
  assert.equal(normalizeSpec({ figure: 'robot' }).figure, 'male');
  assert.ok(!('shape_female' in shapeWeights(DEFAULT_SPEC)), 'the spec weights alone never shape a woman: the rig adds her only for figure female');
  assert.ok(['long', 'longwavy'].every((s) => MALE_HAIR_STYLES.includes(s)), 'the realistic body offers long hair');
});

test("her head: a slimmer neck, no Adam's apple, a softer brow; the face itself stays", () => {
  const head = body.mesh('head').position, d = shapeDeltas(head, 'shape_female');
  assert.ok(SHAPE_NAMES.includes('shape_female'));
  let neck = 0, apple = 0, eyesAndMouth = 0;
  for (let i = 0; i < head.length; i += 3) {
    const [x, y, z] = [head[i], head[i + 1], head[i + 2]], m = Math.hypot(d[i], d[i + 1], d[i + 2]);
    assert.ok(Number.isFinite(m) && m < 0.012, `moves at most a centimetre (${m})`);
    if (y < 1.56 && z < -0.04) neck = Math.max(neck, d[i + 2]); // the back of the neck comes forward: slimmer
    if (Math.abs(x) < 0.01 && Math.abs(y - 1.537) < 0.008 && z > 0.06) apple = Math.min(apple, d[i + 2]);
    if (y > 1.6 && y < 1.69 && z > 0.1) eyesAndMouth = Math.max(eyesAndMouth, m); // eyes, nose, mouth: the photo's places
  }
  assert.ok(neck > 0.002, `neck slimmer (${neck})`);
  assert.ok(apple < -0.003, `the bump at the throat goes back (${apple})`);
  assert.ok(eyesAndMouth < 0.0012, `the middle of the face stays (${eyesAndMouth})`);
  assert.ok(femaleHeadOffset(0.03, 1.708, 0.125).dz < -0.001, 'the brow ridge goes back');
  assert.ok(FEMALE_FACE.shape_jaw < 0 && FEMALE_FACE.shape_chin < 0, 'without a photo that shapes it, her jaw and chin are narrower');
});

test('her body: arms in with their bones, slimmer arms, a bust, a waist and hips; nothing far or broken', () => {
  const P = shipped.position, D = plan.delta;
  assert.deepEqual(plan.shift, { L: [-SHOULDER_IN, 0, 0], R: [SHOULDER_IN, 0, 0] }, 'each arm comes in towards the middle');
  let hand = null, bust = 0, waist = 0, hips = 0;
  for (let i = 0; i < P.length / 3; i++) {
    const [x, y, z] = [P[3 * i], P[3 * i + 1], P[3 * i + 2]], [dx, dy, dz] = [D[3 * i], D[3 * i + 1], D[3 * i + 2]];
    assert.ok([dx, dy, dz].every(Number.isFinite) && Math.hypot(dx, dy, dz) < 0.04, `vertex ${i} moves ${Math.hypot(dx, dy, dz)}`);
    if (armShare(i) > 0.999 && x > 0.55 && hand === null) hand = dx; // a vertex of the left hand
    if (armShare(i) < 0.01 && Math.abs(Math.abs(x) - 0.09) < 0.01 && Math.abs(y - 1.3) < 0.01 && z > 0.1) bust = Math.max(bust, dz);
    if (armShare(i) < 0.01 && Math.abs(y - 1.11) < 0.03 && Math.abs(x) > 0.12) waist = Math.max(waist, -dx * Math.sign(x));
    if (armShare(i) < 0.01 && Math.abs(y - 0.925) < 0.03 && Math.abs(x) > 0.12) hips = Math.max(hips, dx * Math.sign(x));
  }
  assert.ok(Math.abs(hand + SHOULDER_IN) < 0.006, `the hand comes in with the arm (${hand})`);
  assert.ok(bust > 0.6 * BUST, `bust ${bust}`);
  assert.ok(waist > 0.008, `waist ${waist}`);
  assert.ok(hips > 0.006, `hips ${hips}`);
});

test('normals: unchanged where nothing moved, unit length everywhere', () => {
  const P = shipped.position, after = P.map((v, i) => v + plan.delta[i]);
  const n = movedNormals(P, after, shipped.index, shipped.normal);
  const same = movedNormals(P, P, shipped.index, shipped.normal);
  for (let i = 0; i < n.length; i += 3) {
    assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-4);
    const len = Math.hypot(shipped.normal[i], shipped.normal[i + 1], shipped.normal[i + 2]) || 1;
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(same[i + k] - shipped.normal[i + k] / len) < 1e-4, 'no move, no change');
  }
});

test('long hair lies on the body: in front of the chest or behind the back, never inside; it goes with the chest below the jaw', () => {
  for (const figure of ['male', 'female']) {
    for (const [front, from] of [[true, [0.1, 1.598, 0.03]], [false, [0.1, 1.598, 0.03]], [false, [0, 1.598, -0.085]]]) {
      const pts = hangDown(from, 1.3, { front, figure, lay: 0.004 });
      assert.ok(pts.at(-1)[1] < 1.31 && pts.at(-1)[1] > 1.29);
      for (const [x, y, z] of pts) {
        const s = surfaceAt(x, y, figure);
        if (s) assert.ok(front ? z >= s.front + 0.0039 : z <= s.back - 0.0039, `${figure} ${front ? 'front' : 'back'}: point at ${y.toFixed(3)} inside the body`);
        assert.ok(Math.abs(x) <= 0.1701, 'clear of the arms');
      }
    }
  }
  assert.ok(surfaceAt(0.09, 1.29, 'female').front > surfaceAt(0.09, 1.29, 'male').front + 0.6 * BUST, 'over her bust');
  assert.equal(withHead(1.7), 1); assert.equal(withHead(1.4), 0);
});

test('hair from the photo: side hair down past the mouth makes long hair; a short cut stays as it was', async () => {
  const { buildHair, hangsOf, setPhotoStyle, LONG_LOW } = await import('../src/avatar/hairStyles.js');
  const hair = { line: [1.02, 0.98, 0.9, 0.74], top: 1.84, soft: 0.07, light: 14, color: [22, 5, 8], volume: 1.12, side: 1.26, outline: [1.32, 1.36, 1.3, 1.26, 1.3, 1.36, 1.32] };
  const lowest = (h) => { let y = 9; for (let i = 1; i < h.positions.length; i += 3) y = Math.min(y, h.positions[i]); return y; };
  setPhotoStyle({ ...hair, low: 0.18 });
  assert.equal(hangsOf('photo'), false);
  setPhotoStyle({ ...hair, low: LONG_LOW + 0.1 });
  assert.equal(hangsOf('photo'), false, "a man's photo hair is planned as before (side hair that low may be sideburns and beard)");
  setPhotoStyle({ ...hair, low: LONG_LOW + 0.1 }, { figure: 'female' });
  assert.ok(hangsOf('photo'));
  assert.ok(lowest(buildHair('photo')) > 1.55, 'it ends about where the photo shows it end');
  setPhotoStyle({ ...hair, low: 1.58 }, { figure: 'female' }); // as far down as hair.py can see: longer than the photo shows
  const long = buildHair('photo', { figure: 'female' });
  assert.ok(lowest(long) < 1.36, `past the shoulders (${lowest(long)})`);
  assert.ok(long.head && long.head.length === long.positions.length / 3);
  setPhotoStyle(null);
});

test('the browser keeps the chosen figure for the next photo', async () => {
  const { keepFigure, keptFigure } = await import('../src/dressUp.js');
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.deepEqual(keptFigure(storage), {});
  keepFigure(storage, { figure: 'female' });
  assert.deepEqual(keptFigure(storage), { figure: 'female' });
  keepFigure(storage, { figure: 'nonsense' });
  assert.deepEqual(keptFigure(storage), { figure: 'female' });
});

test('long hair leaves the eyes, nose and cheeks free', async () => {
  const { buildHair, setPhotoStyle } = await import('../src/avatar/hairStyles.js');
  const hair = { line: [1.02, 0.98, 0.9, 0.74], top: 1.84, soft: 0.07, light: 14, color: [22, 5, 8], volume: 1.12, side: 1.26, outline: [1.32, 1.36, 1.3, 1.26, 1.3, 1.36, 1.32] };
  const over = (h) => { const p = h.positions; let n = 0; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]) < 0.06 && p[i + 1] > 1.61 && p[i + 1] < 1.71 && p[i + 2] > 0.07) n++; return n; };
  for (const s of ['long', 'longwavy']) assert.equal(over(buildHair(s, { figure: 'female' })), 0, s);
  for (const low of [1.05, 1.58]) { setPhotoStyle({ ...hair, low }, { figure: 'female' }); assert.equal(over(buildHair('photo', { figure: 'female' })), 0, `photo hair to ${low}`); }
  setPhotoStyle(null);
});

test('the body somebody chose is kept, checked when it is read; a photo\'s hair never is', async () => {
  const { keepBody, keptBody } = await import('../src/dressUp.js'), { standardSpec } = await import('../src/avatar/faces.js'), { DEFAULT_SPEC } = await import('../src/avatar/spec.js');
  const m = new Map(), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, spec = { ...DEFAULT_SPEC, hair_style: 'ponytail', skin_tone: '#aa7755', head_width: 1.1 };
  assert.equal(keptBody(storage), null);
  keepBody(storage, { kind: 'female', spec }); const b = keptBody(storage);
  assert.equal(JSON.parse(m.get('avatar-studio-body')).first, false); keepBody(storage, { kind: 'male', spec: standardSpec('male') }); assert.equal(JSON.parse(m.get('avatar-studio-body')).first, true); keepBody(storage, { kind: 'female', spec });
  assert.equal(b.kind, 'female'); assert.equal(b.spec.hair_style, 'ponytail'); assert.equal(b.spec.skin_tone, '#aa7755'); assert.ok(!('head_width' in b.spec), 'nothing measured');
  keepBody(storage, { kind: 'head3d', spec }); keepBody(storage, { kind: 'male', spec: { ...spec, hair_style: 'photo' } }); assert.equal(keptBody(storage).kind, 'female', 'left as it was');
  m.set('avatar-studio-body', '{"kind":"male","spec":{"skin_tone":"red","hair_style":"photo"}}'); const odd = keptBody(storage); assert.equal(odd.kind, 'male'); assert.match(odd.spec.skin_tone, /^#/); assert.equal(odd.spec.hair_style, undefined);
  m.set('avatar-studio-body', 'null'); assert.equal(keptBody(storage), null);
});
