// The avatar acts out its words: which gesture (speech/act.js), what it looks like (avatar/acting.js) and the fingers (avatar/fingers.js).
import { armRoom, standPose } from '../src/avatar/stand.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ACT_GESTURES, FEELINGS } from '../src/avatar/acting.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { FACE_CHANNELS } from '../src/avatar/faceBones.js';
import { GESTURE_NAMES } from '../src/avatar/gestures.js';
import { createAvatar } from '../src/avatar/index.js';
import { REST_FACE } from '../src/avatar/gestures.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { createActor, pausesOf, planActs, timing } from '../src/speech/act.js';

/** A voice that needs 75 ms a letter and rests 0.35 s at each mark. */
function voice(text) {
  const envelope = Array(8).fill(0);
  for (const c of text) { const mark = /[.!?,;:]/.test(c); for (let i = 0; i < (mark ? 14 : /\d/.test(c) ? 10 : 3); i++) envelope.push(mark ? 0 : 0.8); }
  return { envelope, frame_ms: 25 };
}
const plays = (text) => planActs(text, voice(text)).filter((a) => a.play).map((a) => a.play);
const feels = (text) => planActs(text, voice(text)).filter((a) => a.feel).map((a) => a.feel);
const model = async (kind, file) => { const b = fs.readFileSync(new URL(`../public/models/${kind}/${file}`, import.meta.url)); return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')).scene; };
const man = async () => buildMaleRig({ model: await model('male08', 'male08.glb') });

test('the gestures go with the words', () => {
  for (const [text, want] of [
    ['Hello! I am your avatar.', ['hello']], ['Thanks for watching. Goodbye!', ['hello']], ['See you tomorrow.', ['hello']],
    ['There are three things to know.', ['count_3']], ['We have 4 new rooms.', ['count_4']],
    ['First, open the door. Second, walk right in. Third, sit down.', ['count_1', 'count_2', 'count_3']],
    ["I don't know what it means.", ['shrug']], ['I’m not sure about that.', ['shrug']], ['No, that is wrong.', ['shake']], ['Of course not.', ['shake']],
    ['Yes, that is it.', ['yes']], ["You're welcome.", ['yes']], ['Welcome to the studio.', ['open']], ['This is for everyone.', ['open']],
  ]) assert.deepEqual(plays(text), want, text);
});

test('words that only look like it get nothing', () => {
  for (const text of ['It was three years ago.', 'It costs 5 dollars.', 'Wait a second.', 'The first time was long ago.', 'There is no milk in it.', 'Never mind.', 'No problem.', 'It rose 3.5 points.', 'The sky has a colour.', '', '...']) assert.deepEqual(plays(text), [], text);
});

test('sad and glad sentences show in the face, and "not happy" is neither', () => {
  assert.deepEqual(feels("I'm so sorry to hear that. The door is brown. I am glad you came."), ['sorry', 'glad']);
  assert.deepEqual(feels('I am not happy with this. Are you happy?'), []);
  for (const f of Object.values(FEELINGS)) for (const c in f) assert.ok(FACE_CHANNELS.includes(c), c);
});

test('two gestures are never on top of each other', () => {
  const text = 'Hello everyone, welcome! Yes, of course, there are three things, five rooms and two doors. No, never. I have no idea, goodbye!', acts = planActs(text, voice(text)).filter((a) => a.play);
  assert.ok(acts.length >= 3, String(acts.length));
  assert.deepEqual(plays("First, open the door. Second, walk in. I don't know the rest."), ['count_1', 'count_2', 'shrug']);
  for (let i = 1; i < acts.length; i++) assert.ok(acts[i].t - acts[i - 1].t > 0.9, JSON.stringify(acts));
});

test('the time of a word follows the pauses of the sound', () => {
  const text = 'Hello! I am here, and the word is banana. Then nothing.', track = voice(text), when = timing(text, track);
  let at = 8; const real = [...text].map((c) => { const t = at * 0.025; at += /[.!?,;:]/.test(c) ? 14 : 3; return t; });
  for (const w of ['Hello', 'I am', 'and', 'word', 'banana', 'Then']) assert.ok(Math.abs(when(text.indexOf(w)) - real[text.indexOf(w)]) < 0.2, w);
  assert.equal(timing('Hello', { envelope: [0, 0, 0], frame_ms: 25 }), null);
  assert.deepEqual(planActs('Hello', { envelope: [], frame_ms: 25 }), []);
  assert.equal(pausesOf(track).pauses.length, 3);
  // a pause for breath where there is no mark does not move the rest
  const long = 'This sentence has no mark at all in it. Hello!', t2 = voice(long); t2.envelope.splice(40, 0, ...Array(6).fill(0));
  assert.ok(Math.abs(timing(long, t2)(40) - (8 + 38 * 3 + 6 + 14 + 3) * 0.025) < 0.2);
});

test('an actor follows the clock of the speech: once each, again after a restart, nothing while it waits', () => {
  const text = 'Hello! Now the rest of it. I have no idea.', actor = createActor(text, voice(text)), did = [], avatar = { play: (n, o) => { did.push(n); assert.ok(o.quiet); return Promise.resolve(); }, feel() {} };
  const run = () => { for (let t = 0; t < 5; t += 0.03) actor.update({ time: t, active: true }, avatar); };
  actor.update({ time: 0.3, active: false }, avatar); assert.deepEqual(did, []);
  run(); assert.deepEqual(did, ['hello', 'shrug']);
  run(); assert.equal(did.length, 4);
});

test('acting gestures use known joints, are not buttons, and are left alone by the talking beats but not by the person', () => {
  for (const [name, g] of Object.entries(ACT_GESTURES)) {
    assert.ok(g.act && !GESTURE_NAMES.includes(name), name);
    for (const reduced of [false, true]) for (let t = 0; t <= g.duration; t += 0.1) for (const [j, r] of Object.entries(g.pose(t, { reduced }).rot)) { assert.ok(JOINT_NAMES.includes(j)); assert.ok(r.every(Number.isFinite)); }
  }
  const a = createAvatar(), arm = () => a.joints.shoulder_l.rotation.z, run = (s) => { for (let i = 0; i < s * 40; i++) a.update(0.025); };
  a.play('point_l', { quiet: true }); run(0.8); const out = arm();
  a.play('beat_r', { quiet: true }); run(0.4); assert.ok(arm() > 1.3 && out > 1.3, 'the beat did not end it');
  a.play('nod'); run(0.6); assert.ok(arm() < 0.3, 'the person did');
  a.play('hello', { quiet: true }); run(0.5); assert.ok(a.joints.shoulder_r.rotation.z > -0.4, 'and it does not end what the person chose');
});

test('pointing: the arm goes out to its own side, about shoulder high, the head turns there, and it is held', async () => {
  for (const [side, sign] of [['l', 1], ['r', -1]]) {
    const r = await man(), a = createAvatar(r), at = (j) => { r.root.updateMatrixWorld(true); return r.bones[j].getWorldPosition(new THREE.Vector3()); };
    a.setReducedMotion(true); a.play(`point_${side}`);
    for (let i = 0; i < 20; i++) a.update(0.025);
    for (let t = 0.5; t < 2; t += 0.1) { const hand = at(`wrist_${side}`), shoulder = at(`shoulder_${side}`); assert.ok(sign * hand.x > 0.55 && hand.y > shoulder.y, `${side} ${t.toFixed(1)} ${hand.toArray()}`); assert.ok(sign * r.joints.head.rotation.y > 0.25); for (let i = 0; i < 4; i++) a.update(0.025); }
  }
});

test('fingers: counting shows as many as the number on both bodies, and the hand is as before afterwards', async () => {
  for (const make of [man, async () => buildFemaleRig({ model: await model('female01', 'female01.glb') })]) {
    const r = await make(), a = createAvatar(r); a.setReducedMotion(true);
    const world = (n) => { r.root.updateMatrixWorld(true); return r.root.getObjectByName(n).getWorldPosition(new THREE.Vector3()); };
    const reach = (f) => world(`Bip01_R_Finger${f}2`).distanceTo(world('Bip01_R_Hand')), rest = [1, 2, 3, 4].map(reach), before = r.root.getObjectByName('Bip01_R_Finger1').quaternion.clone();
    for (const n of [1, 2, 3, 4]) {
      a.play(`count_${n}`); for (let i = 0; i < 32; i++) a.update(0.025);
      assert.equal([1, 2, 3, 4].filter((f, i) => reach(f) > 0.9 * rest[i]).length, n, `${r.kind} ${n}`);
      assert.ok(world('Bip01_R_Finger12').y > world('Bip01_R_Hand').y + 0.08, 'the index finger is up');
      for (let i = 0; i < 80; i++) a.update(0.025);
    }
    assert.ok(r.root.getObjectByName('Bip01_R_Finger1').quaternion.angleTo(before) < 0.01);
  }
});

test('hands at rest: closed, the thumb near the index, not alike; a nod leaves them so and a wave opens one', async () => {
  for (const make of [man, async () => buildFemaleRig({ model: await model('female01', 'female01.glb') })]) {
    const r = await make(), world = (n) => { r.root.updateMatrixWorld(true); return r.root.getObjectByName(n).getWorldPosition(new THREE.Vector3()); };
    const at = (s, f, k = '') => world(`Bip01_${s}_Finger${f}${k}`), gap = (s, a, b) => Math.abs(at(s, a, 2).sub(at(s, b, 2)).dot(at(s, 1).sub(at(s, 4)).normalize())); // how far apart two fingers end, across the palm
    const open = { R: gap('R', 1, 4) }, tips = () => at('R', 0, 2).distanceTo(at('R', 1, 1)), thumb = tips();
    const a = createAvatar(r); a.setReducedMotion(true); const run = (n) => { for (let i = 0; i < n; i++) a.update(0.025); };
    run(4); const rest = { L: gap('L', 1, 4), R: gap('R', 1, 4) };
    assert.ok(rest.R < 0.9 * open.R, `${r.kind}: the hand that hangs`); // the left one is in the pocket or on the hip (posing.js)
    assert.ok(tips() < 0.85 * thumb, `${r.kind} thumb ${tips()} ${thumb}`);
    assert.ok(Math.abs(rest.L - rest.R) > 1e-4, 'not two alike');
    a.play('nod'); run(25); assert.ok(Math.abs(gap('R', 1, 4) - rest.R) < 1e-4, 'a nod');
    run(120); a.play('wave'); run(45); assert.ok(gap('R', 1, 4) > 0.95 * open.R, 'a wave'); assert.ok(Math.abs(gap('L', 1, 4) - rest.L) < 1e-4, 'the other hand');
  }
});

test('over a skirt the arms hang further out', () => {
  const out = (look) => standPose(1, armRoom(look)).rot.shoulder_l[2];
  assert.ok(out({ bottom: 'longskirt' }) > out({ bottom: 'skirt' }) && out({ bottom: 'skirt' }) > out({ layer: 'kurta' }) && out({ layer: 'kurta' }) > out({ bottom: 'trousers' })); assert.equal(armRoom(null), 0);
});

test('a feeling comes, goes by itself, and gives way to a mood', async () => {
  const seen = [], r = await man(), own = r.setExpression; r.setExpression = (e) => { seen.push(e.face?.smile ?? 0); own(e); };
  const a = createAvatar(r), run = (s) => { for (let i = 0; i < s * 40; i++) a.update(0.025); return seen.at(-1); };
  a.feel('glad', 1.5); assert.ok(run(1) > 0.5); assert.ok(Math.abs(run(1.5) - REST_FACE.smile) < 1e-9, 'back to the face at rest');
  a.feel('glad', 5); run(1); a.feel(null); assert.ok(Math.abs(run(0.6) - REST_FACE.smile) < 1e-9);
  a.setMood('angry', { gesture: false }); run(1); a.feel('glad', 2); assert.equal(run(1), 0);
});
