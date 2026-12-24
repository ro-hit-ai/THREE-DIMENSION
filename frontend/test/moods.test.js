// Moods and reactions (moods.js, faceBones.js): the blend, the face's bones on both realistic bodies, and that speech and gestures still work.
// Read from the shipped GLBs; no pictures and no graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAvatar } from '../src/avatar/index.js';
import { JOINT_NAMES } from '../src/avatar/rig.js';
import { GESTURES } from '../src/avatar/gestures.js';
import { FADE, MOODS, MOOD_GESTURES, MOOD_NAMES, REACTION_NAMES, createMoodMixer, gestureFace } from '../src/avatar/moods.js';
import { FACE_BONES, FACE_CHANNELS, expressionOffsets, squintLid } from '../src/avatar/faceBones.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';

const glb = (dir, name) => { const f = fs.readFileSync(new URL(`../public/models/${dir}/${name}`, import.meta.url)); return async () => (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '')).scene; };
const BODIES = { male: [glb('male08', 'male08.glb'), buildMaleRig], female: [glb('female01', 'female01.glb'), buildFemaleRig] };
const run = (a, seconds) => { for (let i = 0; i < seconds * 40; i++) a.update(0.025); };

test('moods and their gestures use known joints and face channels, with finite numbers', () => {
  for (const ctx of [{ reduced: false }, { reduced: true }]) {
    for (const [name, m] of Object.entries(MOODS)) {
      for (const c of Object.keys(m.face)) assert.ok(FACE_CHANNELS.includes(c), `${name}: ${c}`);
      assert.ok(m.gesture in GESTURES || m.gesture in MOOD_GESTURES, `${name}: ${m.gesture}`);
      for (let t = 0; t < 10; t += 0.1) for (const [j, v] of Object.entries(m.pose(t, ctx))) {
        assert.ok(JOINT_NAMES.includes(j), `${name}: ${j}`);
        assert.ok(v.length === 3 && v.every(Number.isFinite) && v.every((x) => Math.abs(x) < 0.5), `${name}/${j}: a posture stays small (${v})`);
      }
    }
    for (const [name, g] of Object.entries({ ...MOOD_GESTURES, wave: GESTURES.wave })) {
      for (let t = 0; t <= g.duration; t += 0.05) {
        const pose = g.pose(t, ctx);
        for (const [j, v] of Object.entries(pose.rot)) assert.ok(JOINT_NAMES.includes(j) && v.length === 3 && v.every(Number.isFinite), `${name}/${j} at ${t}`);
        for (const [c, v] of Object.entries(gestureFace(g, t) ?? {})) assert.ok(FACE_CHANNELS.includes(c) && Number.isFinite(v), `${name}: ${c}`);
      }
    }
  }
  assert.deepEqual(MOOD_NAMES, ['happy', 'surprised', 'angry', 'thinking']);
  assert.deepEqual(REACTION_NAMES, ['wave', 'laugh']);
});

test('a mood blends in and out smoothly, and two moods crossing over always add up to one', () => {
  const m = createMoodMixer();
  assert.throws(() => m.set('grumpy'), /Unknown mood/);
  m.set('happy');
  let last = 0;
  for (let t = 0; t < FADE + 0.1; t += 0.02) {
    const { face } = m.update(0.02, t);
    assert.ok(face.smile >= last - 1e-9 && face.smile - last < 0.1, `no jump at ${t.toFixed(2)}: ${last} -> ${face.smile}`);
    last = face.smile;
  }
  assert.ok(Math.abs(last - MOODS.happy.face.smile) < 1e-9, 'all the way there after FADE');
  m.set('angry');
  for (let t = 0; t < FADE + 0.1; t += 0.02) {
    m.update(0.02, t);
    const s = m.shares;
    assert.ok(Math.abs(s.happy + s.angry - 1) < 1e-9, 'happy and angry share the face');
  }
  assert.equal(m.shares.happy, 0);
  m.set(null);
  m.update(FADE, 0);
  const { face, rot, gaze } = m.update(0.02, 0);
  assert.deepEqual(face, {}); assert.deepEqual(rot, {}); assert.deepEqual(gaze, [0, 0]);
});

test('the face bones: brows, lids and mouth corners go the right way, and a blink still closes a wide eye', () => {
  for (const off of [expressionOffsets({}), expressionOffsets()]) for (const v of Object.values(off)) assert.deepEqual(v.map((x) => Math.abs(x)), [0, 0, 0]);
  for (const k of Object.keys(expressionOffsets({ smile: 1 }))) assert.ok(k in FACE_BONES, k);
  const smile = expressionOffsets({ smile: 1 }), frown = expressionOffsets({ frown: 1 });
  assert.ok(smile.cornerL[1] > 0.1 && smile.cornerR[1] > 0.1, 'smile: both corners up');
  assert.ok(smile.cornerL[0] > 0 && smile.cornerR[0] < 0, 'and out to their own side');
  assert.ok(frown.cornerL[1] < 0 && frown.cornerR[1] < 0, 'frown: corners down');
  const up = expressionOffsets({ browUp: 1 }), down = expressionOffsets({ browDown: 1 });
  assert.ok(up.browInL[1] > 0.15 && up.browOutR[1] > 0.1 && up.browMid[1] > 0);
  assert.ok(down.browInL[1] < 0 && down.browInL[0] < 0 && down.browInR[0] > 0, 'drawn down and together');
  const one = expressionOffsets({ browUpL: 1 });
  assert.ok(one.browInL[1] > 0.15 && one.browInR[1] === 0, 'one brow up');
  assert.ok(expressionOffsets({ eyeWide: 1 }).lidTopL[1] > 0.05 && expressionOffsets({ eyeWide: 1 }, { blink: 1 }).lidTopL[1] === 0, 'a blink closes a wide eye');
  const side = expressionOffsets({ side: 1 });
  for (const k of ['cornerL', 'cornerR', 'upperMid', 'lowerMid']) assert.ok(side[k][0] > 0.05, `the mouth goes to one side: ${k}`);
  assert.ok(side.cornerL[1] > side.cornerR[1], 'the pulled corner goes up');
  assert.ok(squintLid({ squint: 1 }) > 0.2 && squintLid({ squint: 1 }, 1) === 0 && squintLid({}) === 0);
  for (const v of Object.values(expressionOffsets({ smile: 9, browUp: 9, eyeWide: NaN, side: -9 }))) assert.ok(v.every((x) => Number.isFinite(x) && Math.abs(x) < 0.5), 'odd input stays in bounds');
});

/** A point of the head moved into the head bone's place in the first frame, in metres: so head turns do not count, only the face itself. */
function headFrame(r) {
  const bone = r.parts.head.skeleton.getBoneByName('Bip01_Head');
  r.root.updateMatrixWorld(true);
  const ref = bone.matrixWorld.clone();
  return (p) => { r.root.updateMatrixWorld(true); return p.clone().applyMatrix4(bone.matrixWorld.clone().invert()).applyMatrix4(ref); };
}
/** The head vertex that a face bone carries most, and where it is now (skinned, in the world). */
function vertexOf(head, boneName) {
  const b = head.skeleton.bones.findIndex((x) => x.name === boneName), { skinIndex, skinWeight } = head.geometry.attributes;
  let best = -1, most = 0;
  for (let i = 0; i < skinIndex.count; i++) for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === b && skinWeight.getComponent(i, k) > most) { most = skinWeight.getComponent(i, k); best = i; }
  return () => head.getVertexPosition(best, new THREE.Vector3()).applyMatrix4(head.matrixWorld);
}

for (const [body, [load, build]] of Object.entries(BODIES)) {
  test(`${body}: each mood moves the skin of the face the way it should, and neutral puts it back`, async () => {
    const r = build({ model: await load() }), own = r.setExpression;
    r.setExpression = (e) => own({ ...e, blink: 0, gaze: [0, 0] }); // no random blinks or glances: only the mood moves the lids
    const a = createAvatar(r);
    a.setReducedMotion(true);
    a.update(0.025);
    const frame = headFrame(r), head = r.parts.head;
    const at = Object.fromEntries(['Bip01_LInnerEyebrow', 'Bip01_RInnerEyebrow', 'Bip01_LMouthCorner', 'Bip01_RMouthCorner', 'Bip01_LEyeBlinkTop'].map((n) => [n, vertexOf(head, n)]));
    const where = () => { r.root.updateMatrixWorld(true); return Object.fromEntries(Object.entries(at).map(([n, f]) => [n, frame(f())])); };
    const rest = where();
    const moved = (now, n) => now[n].clone().sub(rest[n]);
    const mm = (v) => v.toArray().map((x) => (x * 1000).toFixed(1)).join(', ');

    a.setMood('happy', { gesture: false }); run(a, FADE + 0.3);
    let now = where();
    for (const n of ['Bip01_LMouthCorner', 'Bip01_RMouthCorner']) assert.ok(moved(now, n).y > 0.002, `happy: ${n} up (${mm(moved(now, n))} mm)`);
    assert.ok(moved(now, 'Bip01_LMouthCorner').x > 0.001 && moved(now, 'Bip01_RMouthCorner').x < -0.001, 'and wider');

    a.setMood('surprised', { gesture: false }); run(a, FADE + 0.3);
    now = where();
    for (const n of ['Bip01_LInnerEyebrow', 'Bip01_RInnerEyebrow']) assert.ok(moved(now, n).y > 0.003, `surprised: ${n} up (${mm(moved(now, n))} mm)`);
    assert.ok(moved(now, 'Bip01_LEyeBlinkTop').y > 0.001, `the upper lid up (${mm(moved(now, 'Bip01_LEyeBlinkTop'))} mm)`);

    a.setMood('angry', { gesture: false }); run(a, FADE + 0.3);
    now = where();
    for (const n of ['Bip01_LInnerEyebrow', 'Bip01_RInnerEyebrow']) assert.ok(moved(now, n).y < -0.002, `angry: ${n} down (${mm(moved(now, n))} mm)`);
    assert.ok(now.Bip01_LInnerEyebrow.x - now.Bip01_RInnerEyebrow.x < rest.Bip01_LInnerEyebrow.x - rest.Bip01_RInnerEyebrow.x - 0.002, 'and together');
    for (const n of ['Bip01_LMouthCorner', 'Bip01_RMouthCorner']) assert.ok(moved(now, n).y < -0.001, `angry: ${n} down`);

    a.setMood('thinking', { gesture: false }); run(a, FADE + 0.3);
    now = where();
    assert.ok(moved(now, 'Bip01_LInnerEyebrow').y > moved(now, 'Bip01_RInnerEyebrow').y + 0.003, 'thinking: one brow up');
    assert.ok(moved(now, 'Bip01_LMouthCorner').x + moved(now, 'Bip01_RMouthCorner').x > 0.002, 'the mouth to one side'); // its middle: the trace of a smile at rest, which had it wider, is gone as well

    a.setMood(null); run(a, FADE + 0.3);
    now = where();
    for (const n of Object.keys(at)) assert.ok(moved(now, n).length() < 2e-4, `neutral: ${n} back (${mm(moved(now, n))} mm)`);
  });

  test(`${body}: a mood holds while talking, and speech still opens and shapes the mouth`, async () => {
    const r = build({ model: await load() }), seen = [], own = r.setExpression;
    r.setExpression = (e) => { seen.push(e); own(e); };
    const a = createAvatar(r);
    a.setMood('surprised', { gesture: false }); run(a, FADE + 0.2);
    let e = seen.at(-1);
    assert.ok(e.face.browUp > 0.99 && e.open > 0.3, 'surprise opens the mouth on its own');
    a.setSpeaking(true);
    run(a, 1);
    for (const open of [0, 0.6]) {
      a.setMouth({ open, widthFactor: 1.15 }); a.update(0.025);
      e = seen.at(-1);
      assert.ok(e.face.browUp > 0.99, 'the brows stay up while talking');
      assert.ok(open ? e.open === 0.6 && e.widthFactor === 1.15 : e.open < 0.1, `speech decides the mouth (${e.open})`);
    }
    a.setMood('happy', { gesture: false }); run(a, FADE + 0.2);
    assert.ok(seen.at(-1).face.smile > 0.8, 'smiling while talking');
  });

  test(`${body}: the mood gestures, wave and laugh play and end where they began; the feet stay down`, async () => {
    const r = build({ model: await load() }), a = createAvatar(r), seen = [], own = r.setExpression;
    r.setExpression = (e) => { seen.push(e); own(e); };
    a.setReducedMotion(true);
    run(a, 0.1);
    const bone = (n) => { r.root.updateMatrixWorld(true); return r.bones[n].getWorldPosition(new THREE.Vector3()); };
    const hand = bone('wrist_r'), foot = bone('ankle_l');
    for (const name of [...MOOD_NAMES, 'laugh', 'wave']) {
      const done = MOOD_NAMES.includes(name) ? a.setMood(name) : a.play(name);
      assert.equal(a.isPlaying, true, name);
      run(a, 4.5);
      await done;
      a.setMood(null, { gesture: false }); run(a, FADE + 0.6);
      assert.ok(bone('wrist_r').distanceTo(hand) < 0.03, `${name}: the hand comes back`);
      assert.ok(bone('ankle_l').distanceTo(foot) < 0.02, `${name}: the foot stays down`);
    }
    // the laugh: the mouth opens and closes with each "ha", with a wide smile
    a.play('laugh'); seen.length = 0; run(a, 1.5);
    const opens = seen.map((e) => e.open);
    assert.ok(Math.max(...opens) > 0.45 && Math.min(...opens.slice(20)) < 0.35, `ha-ha (${Math.min(...opens).toFixed(2)}..${Math.max(...opens).toFixed(2)})`);
    assert.ok(seen.at(-1).face.smile > 0.9 && seen.at(-1).face.squint > 0.4);
  });
}

test('the mood stays with the avatar, and the simple bodies take it without a face rig', () => {
  const a = createAvatar();
  assert.deepEqual(a.moodNames, MOOD_NAMES);
  assert.deepEqual(a.reactionNames, REACTION_NAMES);
  assert.equal(a.mood, null);
  a.setMood('angry'); run(a, 1);
  assert.equal(a.mood, 'angry');
  assert.ok(a.joints.head.rotation.x > 0.05, 'the chin down');
  assert.throws(() => a.setMood('grumpy'), /Unknown mood/);
  a.setMood(null); run(a, 2);
  assert.equal(a.mood, null);
});
