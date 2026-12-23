// Mirror mode (src/avatar/mirror.js, avatar/index.js setMirror, faceMorphs.js): what the face tracker reads becomes the avatar's head, lids,
// eyes and mouth. Numbers only, no camera and no graphics chip: the tracker's real output is checked by tools/render-mirror.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMirror, faceFromScores, gazeFromScores, headAngles, mirrorJoints, oneEuro, scoresOf } from '../src/avatar/mirror.js';
import { applyMirror, morphWeights, JAW_MAX } from '../src/avatar/faceMorphs.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildRig } from '../src/avatar/rig.js';

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
/** The tracker's 4x4 transform (column-major) of a face turned by yaw about y, then pitched up by `up` about x, then rolled about z. */
function transform({ yaw = 0, up = 0, roll = 0, at = [0, 0, -50] } = {}) {
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const c = Math.cos, s = Math.sin;
  const Ry = [[c(yaw), 0, s(yaw)], [0, 1, 0], [-s(yaw), 0, c(yaw)]];
  const Rx = [[1, 0, 0], [0, c(-up), -s(-up)], [0, s(-up), c(-up)]]; // a face looking up turns its forward towards +y: a negative turn about x
  const Rz = [[c(roll), -s(roll), 0], [s(roll), c(roll), 0], [0, 0, 1]];
  const R = mul(mul(Ry, Rx), Rz);
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, ...at, 1];
}
const OPEN = { eyeBlinkLeft: 0.06, eyeBlinkRight: 0.07, jawOpen: 0.02, mouthSmileLeft: 0.05, mouthSmileRight: 0.04 };
const run = (m, frame, seconds, fps = 30) => { let s; for (let t = 0; t < seconds; t += 1 / fps) s = m.update(frame, 1 / fps); return s; };

test('head angles come out of the tracker transform in the avatar convention', () => {
  const a0 = headAngles(transform());
  assert.ok(near(a0.yaw, 0) && near(a0.pitch, 0) && near(a0.roll, 0));
  const turned = headAngles(transform({ yaw: 0.4 }));
  assert.ok(near(turned.yaw, 0.4), 'turned to the face\'s own left (+x, the right of the camera picture) is + yaw, as the avatar turns to its left');
  const up = headAngles(transform({ up: 0.3 }));
  assert.ok(near(up.pitch, -0.3) && near(up.yaw, 0), 'looking up is - pitch: + is down, as in the nod gesture');
  const roll = headAngles(transform({ roll: 0.25 }));
  assert.ok(near(roll.roll, 0.25), 'the top of the head towards -x (the face\'s own right) is + roll, as a joint turned + about z');
  const all = headAngles(transform({ yaw: -0.5, up: 0.2, roll: 0.15 }));
  assert.ok(near(all.yaw, -0.5, 1e-9) && near(all.pitch, -0.2, 1e-9) && near(all.roll, 0.15, 1e-9), JSON.stringify(all));
  assert.equal(headAngles(null), null);
  assert.equal(headAngles(new Array(16).fill(0)), null);
});

test('scores are read from MediaPipe\'s categories or a plain object', () => {
  assert.deepEqual(scoresOf({ categories: [{ categoryName: 'jawOpen', score: 0.3 }, { categoryName: 'eyeBlinkLeft', score: 0.1 }] }), { jawOpen: 0.3, eyeBlinkLeft: 0.1 });
  assert.deepEqual(scoresOf({ jawOpen: 0.2 }), { jawOpen: 0.2 });
  assert.equal(scoresOf(null), null);
});

test('open eyes stay open, closed eyes close fully, and a mirror swaps the sides', () => {
  const rest = { eyeBlinkLeft: 0.08, eyeBlinkRight: 0.08 };
  const open = faceFromScores({ eyeBlinkLeft: 0.1, eyeBlinkRight: 0.09 }, rest, true);
  assert.ok(open.eyeBlinkLeft < 0.05 && open.eyeBlinkRight < 0.05);
  const wink = faceFromScores({ eyeBlinkLeft: 0.62, eyeBlinkRight: 0.1 }, rest, true); // the person's own left eye shut
  assert.ok(wink.eyeBlinkRight > 0.95 && wink.eyeBlinkLeft < 0.05, 'in a mirror the avatar closes its right eye (the same side of the screen)');
  const same = faceFromScores({ eyeBlinkLeft: 0.62, eyeBlinkRight: 0.1 }, rest, false);
  assert.ok(same.eyeBlinkLeft > 0.95 && same.eyeBlinkRight < 0.05, 'not mirrored: the same eye');
  const smile = faceFromScores({ mouthSmileLeft: 0.7, mouthSmileRight: 0.1 }, { mouthSmileLeft: 0.1, mouthSmileRight: 0.1 }, true);
  assert.ok(smile.mouthSmileRight > 0.6 && smile.mouthSmileLeft < 0.05, 'a lopsided smile stays lopsided, on the mirrored side');
  const resting = faceFromScores({ mouthSmileLeft: 0.25, mouthSmileRight: 0.25 }, { mouthSmileLeft: 0.25, mouthSmileRight: 0.25 }, true);
  assert.ok(resting.mouthSmileLeft < 0.1, 'a person whose mouth rests a little smiling does not make the avatar grin');
});

test('the mouth opens with the jaw, and lips pressed together keep it shut', () => {
  assert.ok(faceFromScores({ jawOpen: 0.03 }).jawOpen < 0.01);
  assert.ok(faceFromScores({ jawOpen: 0.6 }).jawOpen > 0.99);
  const half = faceFromScores({ jawOpen: 0.32 }).jawOpen;
  assert.ok(half > 0.4 && half < 0.6, `half open ${half}`);
  assert.ok(faceFromScores({ jawOpen: 0.32, mouthClose: 0.4 }).jawOpen < 0.25 * half + 1e-9, 'jaw down with the lips closed is no gap');
});

test('the eyes look the way the person looks, mirrored on the screen', () => {
  const toOwnLeft = { eyeLookOutLeft: 0.6, eyeLookInRight: 0.6 };
  assert.ok(gazeFromScores(toOwnLeft, false)[0] > 0.2, 'not mirrored: to the avatar\'s left (+ yaw)');
  assert.ok(gazeFromScores(toOwnLeft, true)[0] < -0.2, 'mirrored: to the avatar\'s right');
  assert.ok(gazeFromScores({ eyeLookDownLeft: 0.5, eyeLookDownRight: 0.5 })[1] > 0.1, 'down is + pitch');
  for (const g of [gazeFromScores({ eyeLookOutLeft: 1, eyeLookInRight: 1 }), gazeFromScores({ eyeLookUpLeft: 1, eyeLookUpRight: 1 })]) assert.ok(Math.abs(g[0]) <= 0.25 && Math.abs(g[1]) <= 0.2);
});

test('the first part of a second is taken as straight ahead, and a mirror turns the other way', () => {
  const camBelow = transform({ up: 0.15 }); // a laptop camera below the eyes sees the face from below
  for (const mirrored of [true, false]) {
    const m = createMirror({ mirrored });
    const s0 = run(m, { scores: OPEN, matrix: camBelow }, 1);
    assert.ok(!s0.centring && near(s0.head.pitch, 0, 1e-3) && near(s0.head.yaw, 0, 1e-3), 'the face at rest gives a head at rest');
    const s1 = run(m, { scores: OPEN, matrix: transform({ yaw: 0.3, up: 0.15 }) }, 1);
    assert.ok(near(s1.head.yaw, mirrored ? -0.3 : 0.3, 0.01), `yaw ${s1.head.yaw} mirrored ${mirrored}`);
    assert.ok(near(s1.head.pitch, 0, 0.01));
  }
});

test('the head follows a quick turn quickly and does not shake at rest', () => {
  const m = createMirror({ mirrored: false });
  run(m, { scores: OPEN, matrix: transform() }, 1);
  let s = run(m, { scores: OPEN, matrix: transform({ yaw: 0.5 }) }, 0.2);
  assert.ok(s.head.yaw > 0.35, `after 0.2 s the head has turned most of the way (${s.head.yaw})`);
  // jitter of half a degree each frame, as a tracker has, moves the head much less
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 60; i++) { s = m.update({ scores: OPEN, matrix: transform({ yaw: 0.5 + (i % 2 ? 0.009 : -0.009) }) }, 1 / 30); if (i > 20) { lo = Math.min(lo, s.head.yaw); hi = Math.max(hi, s.head.yaw); } }
  assert.ok(hi - lo < 0.006, `jitter left ${hi - lo}`);
  const f = oneEuro(); f.filter(1, 0.03); assert.equal(f.value, 1); f.reset(); assert.equal(f.value, null);
});

test('turns past what the neck can do are held at its limit', () => {
  const m = createMirror({ mirrored: false });
  run(m, { scores: OPEN, matrix: transform() }, 1);
  const s = run(m, { scores: OPEN, matrix: transform({ yaw: 1.3 }) }, 1);
  assert.ok(s.head.yaw <= 0.75 + 1e-9 && s.head.yaw > 0.7);
});

test('when the face is lost the avatar eases back to its own life, and comes back when it is found', () => {
  const m = createMirror();
  let s = run(m, { scores: OPEN, matrix: transform() }, 1);
  assert.equal(s.strength, 1);
  s = m.update(null, 0.1);
  assert.ok(s.strength < 1 && s.strength > 0 && !s.found);
  s = run(m, null, 0.5);
  assert.equal(s.strength, 0);
  s = run(m, { scores: OPEN, matrix: transform() }, 0.5);
  assert.equal(s.strength, 1);
  assert.equal(createMirror().update(null, 0.03).strength, 0, 'no face yet: nothing to copy');
});

test('re-centre learns straight ahead again', () => {
  const m = createMirror({ mirrored: false });
  run(m, { scores: OPEN, matrix: transform() }, 1);
  let s = run(m, { scores: OPEN, matrix: transform({ yaw: 0.2 }) }, 1);
  assert.ok(near(s.head.yaw, 0.2, 0.01));
  m.recentre();
  s = run(m, { scores: OPEN, matrix: transform({ yaw: 0.2 }) }, 1);
  assert.ok(near(s.head.yaw, 0, 0.01), 'the new rest is straight ahead');
});

test('the mouth signal for faces with a drawn mouth: open, wider for a smile, narrower for a kiss', () => {
  const m = createMirror();
  run(m, { scores: OPEN, matrix: transform() }, 1);
  const smile = run(m, { scores: { ...OPEN, mouthSmileLeft: 0.8, mouthSmileRight: 0.8 }, matrix: transform() }, 0.5);
  assert.ok(smile.widthFactor > 1.1 && smile.open < 0.05);
  const kiss = run(m, { scores: { ...OPEN, mouthPucker: 0.9 }, matrix: transform() }, 0.5);
  assert.ok(kiss.widthFactor < 0.75);
  const wide = run(m, { scores: { ...OPEN, jawOpen: 0.55 }, matrix: transform() }, 0.5);
  assert.ok(wide.open > 0.9);
});

test('the turn is shared between the neck and the head', () => {
  const j = mirrorJoints({ yaw: 0.4, pitch: 0.2, roll: -0.1 });
  assert.ok(near(j.neck[1] + j.head[1], 0.4) && near(j.neck[0] + j.head[0], 0.2) && near(j.neck[2] + j.head[2], -0.1));
  assert.ok(j.head[1] > j.neck[1] && j.neck[1] > 0);
  assert.ok(near(mirrorJoints({ yaw: 0.4, pitch: 0, roll: 0 }, 0.5).head[1] * 2, j.head[1]), 'strength scales it');
});

test('morph weights take each eye and each side of the mouth from the webcam', () => {
  const plain = morphWeights({ blink: 0, open: 0.5, talk: 1 });
  const weights = { eyeBlinkLeft: 1, eyeBlinkRight: 0, mouthSmileLeft: 0, mouthSmileRight: 0.8, jawOpen: 0.5, mouthPucker: 0 };
  const w = applyMirror(morphWeights({ blink: 0, open: 0.5, talk: 1 }), { weights, k: 1 });
  assert.equal(w.eyeBlinkLeft, 1); assert.equal(w.eyeBlinkRight, 0);
  assert.ok(near(w.mouthSmileRight, 0.8) && near(w.mouthSmileLeft, 0));
  assert.ok(near(w.jawOpen, 0.5 * JAW_MAX * 1.5));
  const half = applyMirror(morphWeights({ blink: 0, open: 0.5, talk: 1 }), { weights, k: 0.5 });
  assert.ok(near(half.eyeBlinkLeft, 0.5) && near(half.jawOpen, (plain.jawOpen + w.jawOpen) / 2), 'eased in and out');
  const drawn = applyMirror({ ...plain, jawOpen: 0.01, mouthSmileRight: 0 }, { weights, k: 1 }, JAW_MAX, { drawn: true });
  assert.ok(near(drawn.mouthSmileRight, 0.8) && drawn.jawOpen === 0.01, 'a mouth drawn on the photo opens in the picture: only the lids and the smile move');
  assert.deepEqual(applyMirror({ ...plain }, null), plain, 'without mirror mode nothing changes');
});

test('setMirror turns the avatar\'s head and gives it back its own movement when cleared', () => {
  const avatar = createAvatar(buildRig());
  avatar.setReducedMotion(true);
  for (let i = 0; i < 10; i++) avatar.update(1 / 30);
  const restYaw = avatar.joints.head.rotation.y;
  const m = createMirror({ mirrored: false });
  let s;
  for (let i = 0; i < 60; i++) { s = m.update({ scores: OPEN, matrix: transform() }, 1 / 30); avatar.setMirror(s); avatar.update(1 / 30); }
  for (let i = 0; i < 30; i++) { s = m.update({ scores: OPEN, matrix: transform({ yaw: 0.4 }) }, 1 / 30); avatar.setMirror(s); avatar.update(1 / 30); }
  const turned = avatar.joints.head.rotation.y - restYaw;
  assert.ok(turned > 0.2, `head turned ${turned}`);
  avatar.setMirror(null);
  avatar.update(1 / 30);
  assert.ok(Math.abs(avatar.joints.head.rotation.y - restYaw) < 0.05, 'back to its own pose');
  // the rig is handed the webcam's lids and mouth
  const seen = [];
  const rig = buildRig();
  rig.setExpression = (e) => seen.push(e);
  const withRig = createAvatar(rig);
  const m2 = createMirror({ mirrored: false });
  let st;
  for (let i = 0; i < 70; i++) { st = m2.update({ scores: i < 30 ? OPEN : { ...OPEN, eyeBlinkLeft: 0.6, jawOpen: 0.5 }, matrix: transform() }, 1 / 30); withRig.setMirror(st); withRig.update(1 / 30); }
  const last = seen[seen.length - 1];
  assert.ok(last.mirror && last.mirror.k === 1 && last.mirror.weights.eyeBlinkLeft > 0.9 && last.blink > 0.9 && last.open > 0.8 && last.exact, JSON.stringify(last));
  withRig.setMirror(null); withRig.update(1 / 30);
  assert.equal(seen[seen.length - 1].mirror, undefined, 'cleared: no webcam face');
  const gestureAfter = avatar.play('nod'); // gestures still play while mirroring
  avatar.setMirror(s);
  for (let i = 0; i < 80; i++) avatar.update(1 / 30);
  return gestureAfter;
});
