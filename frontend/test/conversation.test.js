import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { parseScript, MAX_TURNS, SAMPLE_SCRIPT } from '../src/conversation/script.js';
import { attention, lookAngles, LOOK, nodAt, nodTimes, PAIR, placeFor } from '../src/conversation/pair.js';
import { createConversation } from '../src/conversation/player.js';
import { defaultVoices } from '../src/conversation/voices.js';
import { createPairScene } from '../src/conversation/scene.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildRig } from '../src/avatar/rig.js';
import { proxyJoints } from '../src/avatar/retarget.js';
import { viewPose } from '../src/stage.js';

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b}`);

// ---- the script ----
test('a script is split into turns by who says each line', () => {
  const { turns, errors } = parseScript('Him: Hello there.\n\nHer: Hi!\nhe:   How are you?\nSHE: Fine, thanks.');
  assert.deepEqual(errors, []);
  assert.deepEqual(turns.map((t) => [t.who, t.text, t.line]), [['male', 'Hello there.', 1], ['female', 'Hi!', 3], ['male', 'How are you?', 4], ['female', 'Fine, thanks.', 5]]);
  assert.equal(parseScript(SAMPLE_SCRIPT).turns.length, 5, 'the sample plays');
});

test('lines without a name take turns, and two names of their own are given to him and her in order', () => {
  assert.deepEqual(parseScript('Hello.\nHi.\nHow are you?').turns.map((t) => t.who), ['male', 'female', 'male']);
  const named = parseScript('Rohith: Good morning!\nPriya: Morning.\nRohith: Coffee?');
  assert.deepEqual(named.turns.map((t) => t.who), ['male', 'female', 'male']);
  assert.deepEqual(named.names, { male: 'Rohith', female: 'Priya' });
  // "Him:" further down still keeps the man for him, so the name that comes first is hers
  assert.deepEqual(parseScript('Priya: Hi.\nHim: Hello, Priya.').turns.map((t) => t.who), ['female', 'male']);
  const three = parseScript('Ann: One.\nBen: Two.\nCal: Three.');
  assert.equal(three.turns.length, 2);
  assert.match(three.errors[0], /Line 3: only two people/);
  // a colon inside the line is not a name
  assert.equal(parseScript('Him: Look at this: a cat.').turns[0].text, 'Look at this: a cat.');
  assert.equal(parseScript('See https://example.org').turns[0].text, 'See https://example.org', 'a web address is not a name');
});

test('too long and too many lines are reported, empty ones skipped', () => {
  const long = parseScript(`Him: ${'a'.repeat(1001)}\nHer: ok`);
  assert.equal(long.turns.length, 1);
  assert.match(long.errors[0], /Line 1 is too long/);
  const many = parseScript(Array.from({ length: MAX_TURNS + 5 }, (_, i) => `${i % 2 ? 'Her' : 'Him'}: line ${i}`).join('\n'));
  assert.equal(many.turns.length, MAX_TURNS);
  assert.equal(many.errors.length, 1);
  assert.deepEqual(parseScript('Him:\n   \nHer:  ').turns, []);
});

// ---- voices ----
test('each one gets a voice of their own kind; with no female voice she gets another one and the panel says so', () => {
  const voices = [{ id: 'David', gender: 'Male' }, { id: 'Zira', gender: 'Female' }, { id: 'piper:joe', gender: 'Male' }];
  assert.deepEqual(defaultVoices(voices), { male: 'David', female: 'Zira', noFemale: false, noMale: false });
  assert.equal(defaultVoices(voices, { male: 'piper:joe', female: 'gone' }).male, 'piper:joe', 'a kept pick comes back');
  assert.equal(defaultVoices(voices, { female: 'gone' }).female, 'Zira', 'a pick that is no longer installed falls back');
  const men = defaultVoices([{ id: 'David', gender: 'Male' }, { id: 'Mark', gender: 'Male' }]);
  assert.deepEqual(men, { male: 'David', female: 'Mark', noFemale: true, noMale: false });
  assert.equal(defaultVoices([{ id: 'David', gender: 'Male' }]).female, 'David');
  assert.equal(defaultVoices([]).male, null);
});

// ---- where they stand and look ----
test('they stand either side of the middle, turned toward each other', () => {
  const m = placeFor('male'), f = placeFor('female');
  assert.ok(m.x < 0 && f.x > 0, 'him on the left, her on the right');
  assert.equal(m.x, -f.x);
  assert.ok(m.yaw > 0 && f.yaw < 0, 'each turned toward the other');
  // three.js turns +z toward +x for a positive turn: his front points to her side
  assert.ok(Math.sin(m.yaw) > 0);
});

test('the look angles point at the other head, in the avatar\'s own frame', () => {
  near(lookAngles([0, 1.6, 0], 0, [0, 1.6, 2])[0], 0, 1e-9, 'straight ahead');
  near(lookAngles([0, 1.6, 0], 0, [1, 1.6, 0])[0], Math.PI / 2, 1e-9, 'to its +x side');
  near(lookAngles([0, 1.6, 0], 0.5, [Math.sin(0.5), 1.6, Math.cos(0.5)])[0], 0, 1e-9, 'ahead of a turned body');
  assert.ok(lookAngles([0, 1.7, 0], 0, [0, 1.55, 1])[1] > 0, 'a lower head: pitch down (+)');
  const m = placeFor('male'), f = placeFor('female');
  const [yaw, pitch] = lookAngles([m.x, 1.68, 0], m.yaw, [f.x, 1.6, 0]);
  near(yaw, Math.PI / 2 - PAIR.turn, 1e-9, 'what is left of the quarter turn');
  assert.ok(pitch > 0, 'he looks down a little to her');
  const listen = attention([yaw, pitch], 'listener'), speak = attention([yaw, pitch], 'speaker');
  assert.ok(listen.yaw > speak.yaw && speak.yaw > 0, 'the listener turns further than the speaker');
  assert.ok(listen.yaw <= LOOK.maxYaw && Math.abs(attention([3, 2], 'listener').pitch) <= LOOK.maxPitch, 'within the limits');
  near(listen.yaw + listen.eyes[0], yaw, 1e-9, 'the eyes make up the rest');
});

test('the listener nods once in a longer line, softly, and not in a short one', () => {
  assert.deepEqual(nodTimes(1.5), []);
  assert.deepEqual(nodTimes(4, [{ t: 0.5 }, { t: 1.8 }, { t: 3.7 }]), [1.8], 'after the first clause');
  near(nodTimes(4)[0], 2.2, 1e-9);
  assert.equal(nodAt(1.7, 1.8), 0);
  near(nodAt(2.2, 1.8), LOOK.nod, 1e-9, 'deepest in the middle');
  assert.equal(nodAt(2.7, 1.8), 0);
});

// ---- playing the lines ----
/** A fake backend and audio: every line is 1 s long; `heard()` ends the line now playing. */
function fakeShow({ fail = -1, block = -1 } = {}) {
  const log = [], ends = [];
  let n = 0;
  return {
    log, ends,
    make: async ({ text, voice }) => { const i = n++; log.push(`make ${i} ${voice}`); return i === fail ? { ok: false, body: { error: { message: 'no voice' } } } : { ok: true, body: { id: `s${i}`, text, duration: 1, frame_ms: 25, envelope: Array(40).fill(0.8), shapes: Array(40).fill(1), beats: [] } }; },
    open: (track) => {
      let t = 0, playing = false, done;
      return {
        clock: { time: () => t, playing: () => playing },
        play: () => { if (track.id === `s${block}`) return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); log.push(`play ${track.id}`); playing = true; t = 0.5; return new Promise((r) => { done = () => { playing = false; r(); }; ends.push(() => done()); }); },
        stop: () => { log.push(`stop ${track.id}`); done?.(); },
      };
    },
    release: (track) => log.push(`release ${track.id}`),
    sleep: async () => {},
  };
}
const settle = () => new Promise((r) => setImmediate(r));

test('the lines play in turn, each in its own voice, and the next one is made while one plays', async () => {
  const turns = parseScript('Him: One.\nHer: Two.\nHim: Three.').turns, show = fakeShow(), lines = [];
  const c = createConversation({ turns, voiceFor: (w) => (w === 'male' ? 'David' : 'Zira'), ...show, onLine: (i, t) => lines.push(`${i}:${t.who}`) });
  assert.equal(c.who, 'male', 'before the first line: the first speaker');
  const done = c.start();
  await settle();
  assert.deepEqual(show.log, ['make 0 David', 'make 1 Zira', 'play s0'], 'line 2 is made while line 1 plays');
  const said = c.tick(1 / 60);
  assert.equal(said.who, 'male');
  assert.ok(said.frame.open > 0.5, 'his mouth follows his line');
  show.ends.shift()(); await settle();
  assert.equal(c.tick(1 / 60).who, 'female');
  assert.equal(c.who, 'female');
  show.ends.shift()(); await settle();
  show.ends.shift()();
  const r = await done;
  assert.deepEqual(r, { ok: true, stopped: false });
  assert.deepEqual(lines, ['0:male', '1:female', '2:male']);
  assert.deepEqual(show.log.filter((l) => l.startsWith('release')), ['release s0', 'release s1', 'release s2'], 'every audio file is deleted again');
  assert.equal(c.tick(1 / 60), null, 'nothing speaks after the end');
});

test('Stop ends the line now playing and deletes the one made ahead', async () => {
  const show = fakeShow(), c = createConversation({ turns: parseScript('A\nB\nC').turns, ...show });
  const done = c.start();
  await settle();
  c.stop();
  assert.deepEqual(await done, { ok: true, stopped: true });
  await settle();
  assert.ok(show.log.includes('stop s0'));
  assert.deepEqual(show.log.filter((l) => l.startsWith('release')).sort(), ['release s0', 'release s1']);
  assert.ok(!show.log.includes('play s1'));
});

test('a line that cannot be made or played ends the conversation with the reason', async () => {
  const made = fakeShow({ fail: 1 }), c = createConversation({ turns: parseScript('A\nB\nC').turns, ...made });
  const done = c.start();
  await settle();
  made.ends.shift()();
  const r = await done;
  assert.equal(r.ok, false); assert.equal(r.line, 1); assert.equal(r.reason, 'no voice');
  const blocked = fakeShow({ block: 0 }), b = await createConversation({ turns: parseScript('A\nB').turns, ...blocked }).start();
  assert.match(b.reason, /blocked the audio/);
  await settle();
  assert.ok(blocked.log.includes('release s0') && blocked.log.includes('release s1'), 'nothing is left on the backend');
});

// ---- the avatars ----
const forward = (avatar, joint) => { avatar.object3d.updateMatrixWorld(true); return new THREE.Vector3(0, 0, 1).applyQuaternion(avatar.joints[joint].getWorldQuaternion(new THREE.Quaternion())); };
const run = (avatar, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) avatar.update(1 / 60); };

test('setLookAt turns the head that way, eased, and back again; the eyes look further', () => {
  let gaze = null;
  const a = createAvatar({ ...buildRig(), setExpression: (e) => { gaze = e.gaze; } });
  a.setReducedMotion(true);
  run(a, 1);
  const ahead = forward(a, 'head');
  a.setLookAt({ yaw: 0.6, pitch: 0.1, eyes: [0.05, 0] });
  a.update(1 / 60);
  const start = Math.atan2(forward(a, 'head').x, forward(a, 'head').z);
  run(a, 2);
  const f = forward(a, 'head'), yaw = Math.atan2(f.x, f.z);
  assert.ok(start < 0.1, `eased in, not at once (${start})`);
  near(yaw - Math.atan2(ahead.x, ahead.z), 0.6, 0.03, 'the head turns to its +x side');
  assert.ok(f.y < ahead.y - 0.05, 'and looks down');
  near(gaze[0], 0.05, 0.02, 'the eyes look a little further than the head');
  a.play('beat_r', { strength: 1, quiet: true }); run(a, 0.3);
  near(Math.atan2(forward(a, 'head').x, forward(a, 'head').z) - Math.atan2(ahead.x, ahead.z), 0.6, 0.06, 'a talking beat does not turn it back');
  a.setLookAt(null); run(a, 2.5);
  near(Math.atan2(forward(a, 'head').x, forward(a, 'head').z), Math.atan2(ahead.x, ahead.z), 0.02, 'back to the front');
});

test('in the scene the listener looks at the speaker and only the speaker\'s mouth moves', () => {
  const mouths = { male: [], female: [] }, make = (who) => { const a = createAvatar(); const set = a.setMouth; a.setMouth = (m) => { mouths[who].push(m.open ?? 0); set(m); }; a.setReducedMotion(true); return a; };
  const cast = { male: make('male'), female: make('female') }, scene = createPairScene();
  scene.place(cast);
  const said = { who: 'male', frame: { open: 0.7, widthFactor: 1, shape: 1, active: true, beats: [] }, t: 0.3, duration: 3, beats: [] };
  for (let i = 0; i < 120; i++) { scene.update(said, 'male'); cast.male.update(1 / 60); cast.female.update(1 / 60); }
  const toward = (me, other) => { const p = cast[me].joints.head.getWorldPosition(new THREE.Vector3()), q = cast[other].joints.head.getWorldPosition(new THREE.Vector3()); return forward(cast[me], 'head').normalize().dot(q.sub(p).setY(0).normalize()); };
  const body = (me) => new THREE.Vector3(0, 0, 1).applyQuaternion(cast[me].object3d.quaternion).dot(cast[me === 'male' ? 'female' : 'male'].object3d.position.clone().sub(cast[me].object3d.position).normalize());
  assert.ok(toward('female', 'male') > body('female') + 0.25, 'she turns her head to him, beyond where her body points');
  assert.ok(toward('male', 'female') > body('male') + 0.1, 'he looks at her too, a little less');
  assert.ok(toward('female', 'male') > toward('male', 'female'), 'the listener turns further');
  assert.equal(mouths.male.at(-1), 0.7); assert.equal(mouths.female.at(-1), 0);
  scene.release();
  assert.equal(cast.male.object3d.position.x, 0); assert.equal(cast.female.object3d.rotation.y, 0);
  assert.equal(scene.cast, null);
});

test('the realistic bodies, whose joints are not in the scene, still look at each other', () => {
  // like maleRig / femaleRig: 16 joints that only drive the bones; she is shorter (faceHeight)
  const body = (faceHeight) => { const a = createAvatar({ root: new THREE.Group(), ...proxyJoints(), faceHeight }); const looks = []; const set = a.setLookAt; a.setLookAt = (l) => { looks.push(l); set(l); }; return { a, looks }; };
  const him = body(1), her = body(0.956), scene = createPairScene();
  scene.place({ male: him.a, female: her.a });
  scene.update(null, 'female');
  const full = Math.PI / 2 - PAIR.turn;
  near(him.looks[0].yaw, Math.min(full * LOOK.listener, LOOK.maxYaw), 1e-6, 'he listens: turned to her');
  near(her.looks[0].yaw, -full * LOOK.speaker, 1e-6, 'she speaks: turned to him, the other way');
  assert.ok(him.looks[0].pitch > 0.01 && her.looks[0].pitch < -0.01, 'he looks down to her, she up to him');
});

test('the stage has a view for the two of them, wider than the body view', () => {
  const pair = viewPose('pair'), body = viewPose('body');
  assert.ok(pair.target.y > body.target.y, 'from the knees up');
  const halfWidth = (p) => p.position.distanceTo(p.target) * Math.tan(20 * Math.PI / 180) * 1.4; // at a usual window shape
  assert.ok(halfWidth(pair) > PAIR.gap + 0.35, 'both fit side by side');
});
