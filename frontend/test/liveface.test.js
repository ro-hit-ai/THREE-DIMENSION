// One's own face in a hangout (src/mirror/follow.js, liveFace.js): the camera is off until asked for and off again afterwards, the brows come along, and the others see it move.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFollower, whyNoCamera } from '../src/mirror/follow.js';
import { faceFromScores } from '../src/avatar/mirror.js';
import { createAvatar } from '../src/avatar/index.js';
import { buildRig } from '../src/avatar/rig.js';
import { createFrameBuffer } from '../src/rooms/timeline.js';
import { decodeFrame, encodeFrame } from '../src/rooms/protocol.js';

const FLAT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -50, 1], REST = { eyeBlinkLeft: 0.06, eyeBlinkRight: 0.06, jawOpen: 0.02, browInnerUp: 0.05 };
/** A camera, a <video> whose frames come when we say, and an avatar that keeps what it is given. */
function rig({ refuse = null, wait = null, perSecond } = {}) {
  const tracks = [], given = [], states = [], due = []; let read = 0, ended = 0;
  const video = { readyState: 4, srcObject: null, async play() {}, requestVideoFrameCallback: (f) => due.push(f), cancelVideoFrameCallback: () => { due.length = 0; } };
  const avatar = { setMirror: (s) => given.push(s) };
  const f = createFollower({ video, getAvatar: () => avatar, onState: (s) => states.push(s), onEnd: () => { ended++; }, perSecond,
    async getUserMedia() { if (refuse) throw Object.assign(new Error('no'), { name: refuse }); if (wait) await wait; const t = { live: true, onended: null, stop() { t.live = false; } }; tracks.push(t); return { getTracks: () => [t] }; },
    loadTracker: async () => ({ detect: () => { read++; return { scores: REST, matrix: FLAT }; } }) });
  return { f, video, tracks, given, states, async play(seconds, fps = 30, from = 1000) { for (let i = 0; i < seconds * fps; i++) { due.splice(0).forEach((g) => g(from + (i * 1000) / fps)); await new Promise((ok) => setImmediate(ok)); } }, get read() { return read; }, get ended() { return ended; } };
}

test('the camera is off until it is started, and off when it is stopped; the avatar has its own life back', async () => {
  const r = rig(); assert.equal(r.tracks.length, 0); assert.equal(await r.f.start(), true); await r.play(1.5);
  assert.deepEqual(r.states, ['centring', 'following']); assert.ok(r.given.length > 30 && r.given.at(-1).strength === 1); r.f.stop();
  assert.equal(r.tracks[0].live, false); assert.equal(r.video.srcObject, null); assert.equal(r.given.at(-1), null); const n = r.given.length; await r.play(1); assert.equal(r.given.length, n);
});
test('leaving while the camera is still starting turns it off as soon as it is there', async () => {
  let open; const r = rig({ wait: new Promise((ok) => { open = ok; }) }), started = r.f.start(); r.f.stop(); open(); assert.equal(await started, false); assert.equal(r.tracks[0].live, false); assert.equal(r.f.running, false);
});
test('why it did not start is told; a camera that goes away ends it', async () => {
  for (const [name, why] of [['NotAllowedError', 'denied'], ['NotFoundError', 'none'], ['NotReadableError', 'busy'], ['Error', 'failed']]) await assert.rejects(rig({ refuse: name }).f.start(), (e) => whyNoCamera(e) === why);
  const r = rig(); await r.f.start(); await r.play(0.5); r.tracks[0].onended(); assert.equal(r.ended, 1); assert.equal(r.f.running, false); assert.equal(r.given.at(-1), null);
});
test('the face is read no more often than asked', async () => { const r = rig({ perSecond: 15 }); await r.f.start(); await r.play(2, 60); assert.ok(r.read >= 24 && r.read <= 32, `${r.read} in two seconds`); });

test('brows: up on the right side of a mirror, down together, and nothing at rest', () => {
  const rest = { browInnerUp: 0.1, browDownLeft: 0.05, browDownRight: 0.05 }, still = faceFromScores(rest, rest); for (const k of ['browUpLeft', 'browUpRight', 'browDown', 'eyeWide']) assert.equal(still[k], 0, k);
  const one = faceFromScores({ browOuterUpLeft: 0.8 }, {}, true); assert.ok(one.browUpRight > 0.9 && one.browUpLeft === 0); assert.ok(faceFromScores({ browOuterUpLeft: 0.8 }, {}, false).browUpLeft > 0.9);
  const cross = faceFromScores({ browDownLeft: 0.6, browDownRight: 0.6 }, {}); assert.ok(cross.browDown > 0.9 && cross.browUpLeft === 0);
});
test('the avatar raises its brows with the person, over any mood, and lets go afterwards', () => {
  const seen = [], body = buildRig(); body.setExpression = (e) => seen.push(e.face); const a = createAvatar(body); a.setMood('angry', { gesture: false }); for (let i = 0; i < 90; i++) a.update(1 / 30); assert.ok(seen.at(-1).browDown > 0.5);
  a.setMirror({ strength: 1, head: { yaw: 0, pitch: 0, roll: 0 }, face: { browUpLeft: 0.8, browUpRight: 0.7, browDown: 0 } }); a.update(1 / 30); const f = seen.at(-1); assert.ok(Math.abs(f.browUpL - 0.8) < 1e-9 && Math.abs(f.browUpR - 0.7) < 1e-9 && Math.abs(f.browDown) < 1e-9, JSON.stringify(f));
  a.setMirror(null); a.update(1 / 30); assert.ok(seen.at(-1).browDown > 0.5);
});
test('on the others\' page the face moves evenly between two frames, and only numbers go over the line', () => {
  const at = (t, yaw, smile) => decodeFrame(JSON.parse(JSON.stringify(encodeFrame({ t, mirror: { strength: 1, found: true, picture: 'data:image/png;base64,AAAA', head: { yaw, pitch: 0, roll: 0 }, gaze: [yaw / 2, 0], open: 0, widthFactor: 1, face: { mouthSmileLeft: smile, browUpLeft: smile } } }))));
  const b = createFrameBuffer(); b.push(at(1, 0, 0)); b.push(at(1.1, 0.4, 1)); const m = b.sample(1.05).mirror;
  assert.ok(Math.abs(m.head.yaw - 0.2) < 1e-6 && Math.abs(m.face.mouthSmileLeft - 0.5) < 1e-6 && Math.abs(m.face.browUpLeft - 0.5) < 1e-6 && Math.abs(m.gaze[0] - 0.1) < 1e-6);
  assert.ok(!JSON.stringify(at(2, 0.1, 0.5)).includes('picture'));
});
