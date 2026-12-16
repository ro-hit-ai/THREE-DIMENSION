import test from 'node:test';
import assert from 'node:assert/strict';
import { createFaceCanvas, eyelidColors, faceLayout, gapHalfWidth, jawShift, paintFace, sampleSkin } from '../src/avatar/faceCanvas.js';
import { buildStyledRig } from '../src/avatar/styledRig.js';
import { createStyledAvatar } from '../src/avatar/index.js';
import { TALK_GESTURES, TALK_GESTURE_NAMES } from '../src/avatar/gestures.js';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { DEFAULT_SPEC } from '../src/avatar/spec.js';

const LM = { right_eye: [0.327, 0.42], left_eye: [0.673, 0.42], nose: [0.5, 0.58], mouth_right: [0.4, 0.76], mouth_left: [0.6, 0.76], mouth: [0.5, 0.76] };
const near = (a, b, tol = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b}`);

test('layout maps landmark fractions to pixels at any texture size', () => {
  for (const S of [256, 512, 1024]) {
    const L = faceLayout(LM, S);
    near(L.eyes[0].x, 0.327 * S, 1e-6); near(L.eyes[1].x, 0.673 * S, 1e-6);
    near(L.eyes[0].y, 0.42 * S, 1e-6);
    near(L.eyeDist, 0.346 * S, 1e-6);
    near(L.mouth.x, 0.5 * S, 1e-6); near(L.mouth.y, 0.76 * S, 1e-6);
    near(L.mouth.width, 0.2 * S, 1e-6, 'mouth width from the corners');
    assert.ok(L.mouth.bottom <= S - 1);
  }
  // everything scales together
  const a = faceLayout(LM, 256), b = faceLayout(LM, 512);
  near(b.eyes[0].rx, 2 * a.eyes[0].rx, 1e-9); near(b.mouth.maxOpen, 2 * a.mouth.maxOpen, 1e-9);
});

test('layout follows a tilted or off-centre face (landmarks decide, nothing is hard-coded)', () => {
  const lm = { ...LM, right_eye: [0.3, 0.45], left_eye: [0.62, 0.43], mouth: [0.46, 0.8], mouth_right: [0.38, 0.8], mouth_left: [0.54, 0.8] };
  const L = faceLayout(lm, 512);
  near(L.eyes[0].x, 0.3 * 512, 1e-6); near(L.eyes[1].y, 0.43 * 512, 1e-6); near(L.mouth.x, 0.46 * 512, 1e-6);
  assert.ok(L.eyes[0].rx > 0 && L.eyes[0].ry > 0 && L.eyes[0].rx > L.eyes[0].ry);
  // without mouth corners the width falls back to a fraction of the eye distance
  const { mouth_left, mouth_right, ...few } = lm;
  assert.ok(faceLayout(few, 512).mouth.width > 0);
});

test('the jaw moves most at the mouth, fades sideways, and scales with the opening', () => {
  const L = faceLayout(LM, 512);
  near(jawShift(L, L.mouth.x, 1), L.mouth.maxOpen, 1e-9);
  assert.equal(jawShift(L, L.mouth.x, 0), 0);
  assert.ok(jawShift(L, L.mouth.x + L.mouth.width, 1) < L.mouth.maxOpen * 0.8);
  assert.ok(jawShift(L, L.mouth.x + 3 * L.mouth.sigma, 1) < 0.02 * L.mouth.maxOpen);
  assert.ok(gapHalfWidth(L, 0.7) < gapHalfWidth(L, 1) && gapHalfWidth(L, 1) < gapHalfWidth(L, 1.2));
  assert.ok(gapHalfWidth(L, 1.2) * 2 < L.mouth.width * 1.1, 'the gap stays inside the mouth corners');
});

test('sampleSkin averages opaque pixels only', () => {
  const S = 16, data = new Uint8ClampedArray(S * S * 4);
  for (let i = 0; i < S * S; i++) data.set([200, 100, 50, 255], i * 4);
  data.set([0, 0, 0, 0], (8 * S + 8) * 4); // a transparent pixel is ignored
  assert.deepEqual(sampleSkin(data, S, 8, 8, 2).map(Math.round), [200, 100, 50]);
  assert.equal(sampleSkin(new Uint8ClampedArray(S * S * 4), S, 8, 8, 2), null);
});

test('eyelid colours come from the skin above and below each eye', () => {
  const S = 512, L = faceLayout(LM, S), data = new Uint8ClampedArray(S * S * 4);
  for (let i = 0; i < S * S; i++) data.set([210, 160, 140, 255], i * 4);
  const lids = eyelidColors(data, L);
  assert.equal(lids.length, 2);
  for (const c of lids) assert.deepEqual(c.map(Math.round), [210, 160, 140]);
});

// ---- a recording 2D context: no browser needed to check what is drawn and when ----
function fakeCanvas() {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === 'calls') return calls;
      if (k === 'createLinearGradient') return () => grad;
      if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (k === 'getImageData') return (x, y, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([210, 160, 140, 255], i * 4); return { data: d }; };
      if (typeof k === 'string' && !(k in t)) return (...a) => { calls.push(k); };
      return t[k];
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return { width: 0, height: 0, getContext: () => ctx, ctx };
}

test('the face canvas redraws only when the quantised state changes', () => {
  const fc = createFaceCanvas({ image: { width: 512, height: 512 }, landmarks: LM, makeCanvas: fakeCanvas });
  assert.equal(fc.set({ blink: 0, open: 0 }), false, 'nothing to draw for the plain photo');
  assert.equal(fc.set({ blink: 0.4, open: 0 }), true);
  assert.equal(fc.set({ blink: 0.41, open: 0 }), false, 'a change too small to see');
  assert.equal(fc.set({ blink: 0.4, open: 0.5, widthFactor: 1 }), true);
  assert.equal(fc.set({ blink: 0.4, open: 0.5, widthFactor: 1 }), false);
  assert.equal(fc.set({ blink: 0, open: 0 }), true, 'back to the plain photo is drawn once');
  assert.equal(fc.set({ blink: 0, open: 0 }), false);
});

test('a blink draws eyelids over both eyes, an open mouth draws the interior; neither when idle', () => {
  const c = fakeCanvas(), ctx = c.ctx, L = faceLayout(LM, 512), lids = [[210, 160, 140], [210, 160, 140]];
  paintFace(ctx, {}, L, { blink: 0, open: 0 }, lids);
  assert.deepEqual([...new Set(ctx.calls)].sort(), ['clearRect', 'drawImage']);
  ctx.calls.length = 0;
  paintFace(ctx, {}, L, { blink: 1, open: 0 }, lids);
  assert.equal(ctx.calls.filter((k) => k === 'fill').length, 2, 'one lid per eye');
  assert.ok(!ctx.calls.includes('clip'));
  ctx.calls.length = 0;
  paintFace(ctx, {}, L, { blink: 0, open: 0.8, widthFactor: 1 }, lids);
  assert.ok(ctx.calls.includes('clip') && ctx.calls.includes('ellipse'));
  assert.ok(ctx.calls.filter((k) => k === 'drawImage').length > 10, 'lower face drawn in warped columns');
});

test('the styled rig uses a canvas for the photo face when one can be made, and animates the modelled face otherwise', () => {
  const tex = { image: { width: 512, height: 512 }, colorSpace: 'srgb', anisotropy: 1, dispose() {} };
  const rig = buildStyledRig(DEFAULT_SPEC);
  rig.setPhotoFace({ texture: tex, landmarks: LM, makeCanvas: fakeCanvas });
  assert.ok(rig.faceCanvas, 'canvas face created');
  assert.equal(rig.photoMesh.material.map, rig.photoMesh.material.emissiveMap);
  assert.equal(rig.photoMesh.material.map.isCanvasTexture, true);
  const v0 = rig.photoMesh.material.map.version;
  rig.setExpression({ blink: 1, open: 0 });
  assert.ok(rig.photoMesh.material.map.version > v0, 'texture re-uploaded after a change');
  const v1 = rig.photoMesh.material.map.version;
  rig.setExpression({ blink: 1, open: 0 });
  assert.equal(rig.photoMesh.material.map.version, v1, 'and not when nothing changed');
  rig.setPhotoFace(null);
  assert.equal(rig.faceCanvas, null);

  // photo face off: the modelled eyes and mouth animate
  const eye = rig.faceParts.eyes[0][0], mouth = rig.faceParts.mouth;
  rig.setExpression({ blink: 1, open: 0, widthFactor: 1 });
  assert.ok(eye.scale.y < 0.15, 'eyes shut');
  rig.setExpression({ blink: 0, open: 1, widthFactor: 1 });
  assert.equal(eye.scale.y, 1);
  assert.ok(mouth.scale.x > 0.02, 'mouth opens');
  rig.setExpression({ blink: 0, open: 0, widthFactor: 1 });
  near(mouth.scale.x, 0.0075, 1e-9, 'closed mouth is back to the original size');
});

test('without a canvas (no DOM) the photo face is still shown, just not animated', () => {
  const rig = buildStyledRig(DEFAULT_SPEC);
  rig.setPhotoFace({ texture: { image: null, dispose() {} }, landmarks: LM });
  assert.ok(rig.photoMesh && rig.faceCanvas === null);
  rig.setExpression({ blink: 1, open: 1 }); // must not throw
});

test('talking beats only use named joints, start and end at rest-friendly values and scale with strength', () => {
  assert.deepEqual(TALK_GESTURE_NAMES, ['beat_r', 'beat_l', 'beat_both']);
  for (const [name, g] of Object.entries(TALK_GESTURES)) {
    for (const t of [0, 0.2, 0.5, g.duration]) {
      for (const strength of [0, 0.5, 1]) {
        const pose = g.pose(t, { reduced: false }, { strength });
        for (const j of Object.keys(pose.rot)) assert.ok(JOINT_NAMES.includes(j), `${name} uses ${j}`);
        for (const v of Object.values(pose.rot).flat()) assert.ok(Number.isFinite(v) && Math.abs(v) < 1.8);
      }
    }
  }
  const hand = (s, reduced = false) => TALK_GESTURES.beat_r.pose(0.2, { reduced }, { strength: s }).rot.elbow_r[0];
  assert.ok(Math.abs(hand(1)) > Math.abs(hand(0.3)));
  assert.ok(Math.abs(hand(1, true)) < Math.abs(hand(1)), 'reduced motion shrinks it');
  assert.ok(Math.abs(TALK_GESTURES.beat_l.pose(0.2, {}, { strength: 1 }).rot.shoulder_l[2]) > 0 && TALK_GESTURES.beat_l.pose(0.2, {}, {}).rot.shoulder_l[2] > 0, 'left arm raises with +z');
});

test('beats blend with idle, never cut off a gesture the user asked for, and return to idle', async () => {
  const av = createStyledAvatar(DEFAULT_SPEC);
  const run = (sec) => { for (let t = 0; t < sec; t += 1 / 60) av.update(1 / 60); };
  const rest = av.joints.elbow_r.rotation.x;
  const p = av.play('beat_r', { strength: 1, quiet: true });
  run(0.3);
  assert.ok(av.joints.elbow_r.rotation.x < rest - 0.5, 'the arm comes up');
  assert.equal(av.isPlaying, false, 'a talking beat does not count as a user gesture');
  run(1.5);
  await p;
  near(av.joints.elbow_r.rotation.x, rest, 0.02, 'back at idle');
  const w = av.play('wave');
  run(0.2);
  const before = av.joints.shoulder_r.rotation.z;
  await av.play('beat_r', { strength: 1, quiet: true }); // skipped, resolves at once
  run(0.1);
  assert.ok(av.isPlaying, 'the wave is still going');
  assert.ok(av.joints.shoulder_r.rotation.z < before + 0.5);
  run(4); await w;
});

test('speaking moves the head a little and stops again', () => {
  const av = createStyledAvatar(DEFAULT_SPEC);
  const run = (sec, f) => { let m = 0; for (let t = 0; t < sec; t += 1 / 60) { f?.(); av.update(1 / 60); m = Math.max(m, Math.abs(av.joints.head.rotation.x)); } return m; };
  const quiet = run(3);
  av.setSpeaking(true);
  const talk = run(3, () => av.setMouth({ open: 1, widthFactor: 1, shape: 1 }));
  assert.ok(talk > quiet, `${talk} > ${quiet}`);
  av.setSpeaking(false); av.setMouth({ open: 0 });
  run(3);
  const after = run(3);
  assert.ok(Math.abs(after - quiet) < 0.02, 'idle again');
});

// ---------- match patch to skin ----------
import { applyGains, colorGains, hexToRgb } from '../src/avatar/faceCanvas.js';

test('colorGains: strength 0 leaves the photo alone, 1 moves the median exactly onto the target, in between is in between', () => {
  const src = [150, 100, 80], target = [200, 150, 120];
  assert.deepEqual(colorGains(src, target, 0), [1, 1, 1]);
  const full = colorGains(src, target, 1);
  full.forEach((g, i) => near(src[i] * g, target[i], 1e-9));
  const half = colorGains(src, target, 0.5);
  half.forEach((g, i) => near(src[i] * g, (src[i] + target[i]) / 2, 1e-9));
  assert.deepEqual(colorGains(null, target, 1), [1, 1, 1], 'no measurement, no correction');
  assert.ok(colorGains([10, 10, 10], [250, 250, 250], 1).every((g) => g <= 1.7), 'gains are limited');
  assert.ok(colorGains([250, 250, 250], [10, 10, 10], 1).every((g) => g >= 0.6));
});

test('a brownish, darker photo is pulled toward a lighter, more neutral skin tone (brightness and tint)', () => {
  const photoMedian = hexToRgb('#b07a5a'), body = hexToRgb('#d9a984');
  const g = colorGains(photoMedian, body, 1);
  const px = new Uint8ClampedArray([176, 122, 90, 255, 20, 20, 20, 128]);
  applyGains(px, g);
  assert.deepEqual([...px.slice(0, 3)], body, 'the median colour lands on the body skin');
  assert.equal(px[3], 255, 'alpha untouched'); assert.equal(px[7], 128);
  assert.ok(g[2] > g[0], 'the blue channel is lifted most: less brown');
});

test('the patch colour correction follows the strength slider and the skin tone', () => {
  const tex = { image: { width: 512, height: 512 }, colorSpace: 'srgb', anisotropy: 1, dispose() {} };
  const rig = buildStyledRig({ ...DEFAULT_SPEC, skin_tone: '#d9a984' });
  rig.setPhotoFace({ texture: tex, landmarks: LM, makeCanvas: fakeCanvas, skinMedian: '#8a5a40', match: 1 });
  const g1 = [...rig.faceCanvas.gains];
  assert.ok(g1.every((g) => g > 1), 'brightened');
  rig.setPhotoMatch(0);
  assert.deepEqual(rig.faceCanvas.gains, [1, 1, 1]);
  rig.setPhotoMatch(0.5);
  near(rig.faceCanvas.gains[0], (1 + g1[0]) / 2, 1e-9);
  rig.applySpec({ ...DEFAULT_SPEC, skin_tone: '#8a5a40' }); // body skin now equals the photo: nothing to correct
  near(rig.faceCanvas.gains[0], 1, 1e-6);
});
