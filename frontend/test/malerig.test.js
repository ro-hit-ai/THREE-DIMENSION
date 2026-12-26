// The realistic body, read from the shipped GLB (public/models/male08). No pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar } from '../src/avatar/index.js';
import { GESTURES, GESTURE_NAMES } from '../src/avatar/gestures.js';
import { refineEyes } from '../src/avatar/findEyes.js';
import { FACE_POINTS, buildMaleRig, faceShape } from '../src/avatar/maleRig.js';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { DEFAULT_SPEC } from '../src/avatar/spec.js';
import { EDITABLE } from '../src/specEditor.js';

const DIR = new URL('../public/models/male08/', import.meta.url);
const file = fs.readFileSync(new URL('male08.glb', DIR));
const load = async () => (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
const rig = async () => buildMaleRig({ model: await load() });
const at = (r, joint) => { r.root.updateMatrixWorld(true); return r.bones[joint].getWorldPosition(new THREE.Vector3()); };
const run = (a, seconds) => { for (let i = 0; i < seconds * 40; i++) a.update(0.025); };

test('the shipped body stays light, has its licence beside it, and has every joint', async () => {
  const r = await rig();
  const tris = Object.values(r.parts).reduce((s, m) => s + m.geometry.index.count / 3, 0);
  assert.ok(tris < 8000, `${tris} triangles`);
  const bytes = fs.readdirSync(DIR).reduce((s, f) => s + fs.statSync(new URL(f, DIR)).size, 0);
  assert.ok(bytes < 5e6, `${bytes} bytes`);
  assert.match(fs.readFileSync(new URL('LICENSE.md', DIR), 'utf8'), /MIT License[\s\S]*Microsoft/);
  for (const n of JOINT_NAMES) assert.ok(r.bones[n] && r.joints[n], n);
  assert.equal(createAvatar(r).kind, 'male');
});

test('all gestures play and end where they began; feet stay on the ground except in the hop', async () => {
  const r = await rig(), a = createAvatar(r);
  a.setReducedMotion(true); // no idle sway, so start and end can be compared
  const hand = at(r, 'wrist_r'), foot = at(r, 'ankle_l');
  for (const g of GESTURE_NAMES) {
    const done = a.play(g);
    run(a, Math.max(4.5, GESTURES[g].duration + 1.2));
    await done;
    assert.ok(at(r, 'wrist_r').distanceTo(hand) < 0.03, g);
    assert.ok(at(r, 'ankle_l').distanceTo(foot) < 0.02, g);
  }
});

test('wave lifts the hand beside the head; think brings it under the chin, in front of the chest', async () => {
  const r = await rig(), a = createAvatar(r);
  a.play('wave'); run(a, 1.5);
  assert.ok(at(r, 'wrist_r').y > 1.5 && at(r, 'wrist_r').x < -0.3);
  run(a, 3);
  a.play('think'); run(a, 1.6);
  const w = at(r, 'wrist_r'), e = at(r, 'elbow_r');
  assert.ok(w.y > 1.38 && w.y < 1.55 && Math.abs(w.x) < 0.14 && w.z > 0.14, JSON.stringify(w));
  assert.ok(e.z > 0.1, 'the elbow is in front of the body, not in it');
});

test('nodding does not move the shoulders, and bending the spine does not move the thighs', async () => {
  const r = await rig();
  r.setExpression({});
  const before = at(r, 'shoulder_l'), leg = at(r, 'hip_l');
  r.joints.neck.rotation.x = 0.4;
  r.setExpression({});
  assert.ok(at(r, 'shoulder_l').distanceTo(before) < 1e-6);
  r.joints.spine.rotation.x = 0.3;
  r.setExpression({});
  assert.ok(at(r, 'hip_l').distanceTo(leg) < 1e-6);
});

test('blink and mouth signals reach the face shapes', async () => {
  const r = await rig(), { head } = r.parts;
  const w = (n) => head.morphTargetInfluences[head.morphTargetDictionary[n]];
  r.setExpression({ blink: 1, open: 1, widthFactor: 1, shape: 1 });
  assert.equal(w('eyeBlinkLeft'), 1); assert.equal(w('eyeBlinkRight'), 1);
  assert.ok(w('jawOpen') > 0.4);
  r.setExpression({ blink: 0, open: 0, widthFactor: 1, shape: 0 });
  const resting = (i) => i === head.morphTargetDictionary.shape_length ? true : head.morphTargetInfluences[i] === 0; // the chin is shortened a trace by default
  assert.ok([...head.morphTargetInfluences].every((v, i) => resting(i)));
});

test('the five face points lie on the front of the model', async () => {
  const r = await rig(), p = r.parts.head.geometry.attributes.position;
  for (const [n, [x, y]] of Object.entries(FACE_POINTS)) {
    let best = Infinity;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0.08) best = Math.min(best, Math.hypot(p.getX(i) - x, p.getY(i) - y));
    assert.ok(best < 0.005, `${n}: nearest point ${(best * 1000).toFixed(1)} mm`);
  }
});

test('spec and photo calls are safe: height scales, odd landmarks keep the shipped face', async () => {
  const r = await rig(), lm = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42], nose: [0.5, 0.62], mouth_right: [0.37, 0.79], mouth_left: [0.63, 0.79] };
  r.applySpec({ ...DEFAULT_SPEC, height: 1.1 });
  assert.equal(r.root.scale.y, 1.1);
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: lm, skinMedian: '#8a5a40', match: 0.9 });
  assert.ok(r.hasPhoto);
  r.setPhotoMatch(0.2);
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: { ...lm, nose: undefined } });
  assert.ok(!r.hasPhoto);
  r.setPhotoFace(null);
  assert.deepEqual(EDITABLE.male, ['ready_face', 'body_shape', 'figure', 'skin_tone', 'colour_cast', 'hair_color', 'hair_style', 'facial_hair', 'height', 'face_ratio', 'jaw_width', 'chin', 'chin_shorten', 'eye_spacing', 'nose_width', 'mouth_width']);
});

test('the head takes the proportions of the photo, within limits, and goes back when the photo is off', async () => {
  const lm = { right_eye: [0.33, 0.42], left_eye: [0.67, 0.42], nose: [0.49, 0.632], mouth_right: [0.345, 0.765], mouth_left: [0.652, 0.768] };
  const s = faceShape(lm);
  assert.ok(s.nose[1] < FACE_POINTS.nose[1] - 0.004, 'longer nose');
  assert.ok(s.mouth_left[0] > FACE_POINTS.mouth_left[0] + 0.003 && s.mouth_right[0] === -s.mouth_left[0], 'wider mouth, both sides equal');
  assert.ok(Math.abs(faceShape({ ...lm, nose: [0.5, 3] }).nose[1] - FACE_POINTS.nose[1]) <= 0.0091, 'limited');
  const r = await rig(), p = r.parts.head.geometry.attributes.position, before = p.array.slice();
  r.setPhotoFace({ texture: new THREE.Texture(), landmarks: lm });
  let face = 0, rest = 0;
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.array[3 * i] - before[3 * i], p.array[3 * i + 1] - before[3 * i + 1]);
    if (before[3 * i + 2] < 0.02 || before[3 * i + 1] < 1.54) rest = Math.max(rest, d); else face = Math.max(face, d);
  }
  assert.ok(face > 0.004 && face < 0.015, `face moved ${face}`);
  assert.ok(rest < 1e-6, `neck, ears and skull stay: ${rest}`);
  r.setPhotoFace(null);
  assert.deepEqual(p.array, before);
});

test('eye points a little off are moved onto the iris; brows and plain skin are left alone', () => {
  const W = 400, H = 400, draw = (eyes) => {
    const l = new Float32Array(W * H).fill(0.6);
    const oval = (x, y, rx, ry, v) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 < 1) l[j * W + i] = v; };
    for (const x of [130, 270]) { oval(x, 132, 36, 7, 0.08); if (eyes) { oval(x, 168, 28, 11, 0.85); oval(x, 168, 11, 11, 0.15); } }
    return l;
  };
  const lm = { right_eye: [0.345, 0.40], left_eye: [0.66, 0.435], nose: [0.5, 0.6] };
  const out = refineEyes(draw(true), W, H, lm);
  assert.ok(Math.hypot(out.right_eye[0] * W - 130, out.right_eye[1] * H - 168) < 4, String(out.right_eye));
  assert.ok(Math.hypot(out.left_eye[0] * W - 270, out.left_eye[1] * H - 168) < 4, String(out.left_eye));
  assert.equal(out.nose, lm.nose);
  assert.equal(refineEyes(draw(false), W, H, lm), lm);
});

test('the eye points stay exactly where they are when there is no clear iris, or when they are already right', () => {
  const W = 400, H = 400, lm = { right_eye: [0.325, 0.42], left_eye: [0.675, 0.42], nose: [0.5, 0.6] }; // pixels 130/270, 168
  const face = (paint) => {
    const l = new Float32Array(W * H).fill(0.6);
    const oval = (x, y, rx, ry, v) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 < 1) l[j * W + i] = v; };
    for (const x of [130, 270]) { oval(x, 132, 36, 7, 0.08); paint(oval, x); }
    return l;
  };
  const eye = (oval, x) => { oval(x, 168, 28, 11, 0.85); oval(x, 168, 11, 11, 0.15); };
  // closed eyes: only a long dark lash line
  assert.equal(refineEyes(face((oval, x) => oval(x, 172, 30, 3, 0.1)), W, H, lm), lm, 'closed eyes');
  // sunglasses: dark everywhere around the point
  assert.equal(refineEyes(face((oval, x) => oval(x, 168, 55, 34, 0.07)), W, H, lm), lm, 'sunglasses');
  // one eye covered: moving only the other would tilt the face
  assert.equal(refineEyes(face((oval, x) => { if (x === 130) eye(oval, x - 6); }), W, H, lm), lm, 'one eye hidden');
  // already right: no visible change (under one pixel)
  const out = refineEyes(face(eye), W, H, lm);
  for (const k of ['right_eye', 'left_eye']) assert.ok(Math.hypot((out[k][0] - lm[k][0]) * W, (out[k][1] - lm[k][1]) * H) < 1, `${k} moved to ${out[k]}`);
});

test('eyes are looked up magnified: points near an eye move towards its centre, far points stay', async () => {
  const { magnifyEyes, mouthSpeech } = await import('../src/avatar/maleRig.js');
  const c = [[0.35, 0.4], [0.65, 0.4]], unit = 0.3;
  assert.deepEqual(magnifyEyes(0.35, 0.4, c, unit), [0.35, 0.4]); // the centre stays
  const [u] = magnifyEyes(0.4, 0.4, c, unit);
  assert.ok(u > 0.35 && u < 0.4, 'a point beside the eye is taken from nearer the centre');
  assert.deepEqual(magnifyEyes(0.5, 0.8, c, unit), [0.5, 0.8]); // far from both eyes
  assert.deepEqual(magnifyEyes(0.4, 0.4, null, unit), [0.4, 0.4]);
  assert.equal(mouthSpeech(0), 0);
  assert.equal(mouthSpeech(1), 1);
  assert.ok(mouthSpeech(0.2) > 0.3 && mouthSpeech(0.2) < 0.6, 'quiet speech still shows a gap');
});

test('a woman: her shape on the body with her arms and their bones, long hair on the body; back to a man is his shape exactly', async () => {
  const r = await rig(), a = createAvatar(r), body = r.parts.body, p = body.geometry.attributes.position.array, shipped = p.slice();
  const skinned = (i) => { r.root.updateMatrixWorld(true); return body.getVertexPosition(i, new THREE.Vector3()); };
  let handVertex = 0; for (let i = 0; i < p.length / 3; i++) if (p[3 * i] > p[3 * handVertex]) handVertex = i; // the tip of the left hand
  const hand = skinned(handVertex), wrist = at(r, 'wrist_l');
  r.applySpec({ ...DEFAULT_SPEC, figure: 'female', hair_style: 'long' });
  assert.ok(p.some((v, i) => Math.abs(v - shipped[i]) > 0.01), 'the body has her shape');
  const handNow = skinned(handVertex), wristNow = at(r, 'wrist_l');
  assert.ok(wristNow.x < wrist.x - 0.015 && Math.abs(wristNow.y - wrist.y) < 0.002, `the arm comes in with its bones (${wrist.x} -> ${wristNow.x})`);
  assert.ok(Math.abs(handNow.x - hand.x - (wristNow.x - wrist.x)) < 0.002, 'and the hand with it: skin and bones agree');
  const long = [];
  r.root.traverse((o) => { if (o.isSkinnedMesh && o.name === 'hair-long-long') long.push(o); });
  assert.equal(long.length, 1, 'long hair is bound to the body');
  assert.ok(long[0].visible);
  for (const g of ['wave', 'nod']) { a.play(g); run(a, 3); }
  assert.ok(Number.isFinite(at(r, 'wrist_l').x));
  r.applySpec({ ...DEFAULT_SPEC });
  assert.deepEqual(Array.from(p), Array.from(shipped), "his body exactly as shipped");
  const back = skinned(handVertex), wristBack = at(r, 'wrist_l');
  assert.ok(back.clone().sub(wristBack).distanceTo(hand.clone().sub(wrist)) < 0.01, 'his hand sits on his wrist again'); // after the gestures the arm itself may stand a little elsewhere
  assert.ok(!long[0].visible, 'her hair is not shown');
});
