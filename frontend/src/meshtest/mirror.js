// Test page for mirror mode (mirror-test.html, used by tools/render-mirror.mjs). A rendered face (the Male body, its own shipped face, no photo)
// takes known poses: turns, nods, blinks, a wink, smiles, an open mouth. Its picture goes to the real face tracker as a webcam frame would, and what
// the tracker reads drives a Male, a Character > Female and a Male with a photo face (the drawn test face) through mirror mode. Every frame is stepped by hand, so a run is repeatable.
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { DEFAULT_SPEC } from '../avatar/spec.js';
import { createMirror, headAngles, scoresOf } from '../avatar/mirror.js';
import { loadTracker } from '../mirror/tracker.js';
import { drawTestFace, TEST_FACE_LANDMARKS } from './testFace.js';
import { CanvasTexture, SRGBColorSpace } from 'three';

const $ = (id) => document.getElementById(id);
const FPS = 15;
// What the rendered face does, each for `s` seconds. head: yaw + = to its own left, pitch + = down, roll + = top to its own right (mirror.js)
export const POSES = [
  { name: 'rest', s: 1.4 },
  { name: 'turn-own-left', s: 1.2, head: { yaw: 0.4 } },
  { name: 'turn-own-right', s: 1.2, head: { yaw: -0.4 } },
  { name: 'look-down', s: 1.2, head: { pitch: 0.3 } },
  { name: 'look-up', s: 1.2, head: { pitch: -0.3 } },
  { name: 'tilt', s: 1.2, head: { roll: 0.3 } },
  { name: 'blink', s: 0.8, face: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  { name: 'wink-morph-left', s: 0.8, face: { eyeBlinkLeft: 1 } },
  { name: 'smile', s: 1, face: { mouthSmileLeft: 1, mouthSmileRight: 1 } },
  { name: 'smile-morph-left', s: 1, face: { mouthSmileLeft: 1 } },
  { name: 'mouth-open', s: 1, face: { jawOpen: 1 } },
  { name: 'kiss', s: 1, face: { mouthPucker: 1, mouthFunnel: 0.6 } },
  { name: 'rest-again', s: 1 },
];
const ZERO = { yaw: 0, pitch: 0, roll: 0 };

/** A stage of its own (each has its own WebGL context, so each rig is built with its own renderer) with the avatar in the face view. */
function viewOf(id, build) {
  const stage = createStage($(id));
  const avatar = createAvatar(build(stage.renderer));
  stage.scene.add(avatar.object3d);
  stage.setView('face', { scale: avatar.viewScale, instant: true });
  avatar.setReducedMotion(true);
  return { stage, avatar };
}

async function start() {
  const [maleA, maleB, femaleB, maleC] = await Promise.all([loadMaleBody(), loadMaleBody(), loadFemaleBody(), loadMaleBody()]);
  const spec = { ...DEFAULT_SPEC };
  const views = {
    actor: viewOf('actor', (renderer) => buildMaleRig(maleA, { renderer, spec })),
    male: viewOf('male', (renderer) => buildMaleRig(maleB, { renderer, spec })),
    female: viewOf('female', (renderer) => buildFemaleRig(femaleB, { renderer, spec })),
    photo: viewOf('photo', (renderer) => { // the Male body with the drawn test face on, as a photo face (its mouth is drawn in the picture)
      const rig = buildMaleRig(maleC, { renderer, spec: { ...spec, skin_tone: '#b27c5d' } });
      const texture = new CanvasTexture(drawTestFace(1024)); texture.colorSpace = SRGBColorSpace;
      rig.setPhotoFace({ texture, landmarks: TEST_FACE_LANDMARKS, skinMedian: '#b97f5c', match: 0.9 });
      return rig;
    }),
  };
  const stages = Object.fromEntries(Object.entries(views).map(([k, v]) => [k, v.stage]));
  const actor = views.actor.avatar;
  // the tracker gets a copy of the rendered picture, as a webcam frame in a canvas of its own
  const frame = document.createElement('canvas');
  frame.width = stages.actor.renderer.domElement.width; frame.height = stages.actor.renderer.domElement.height;
  const g = frame.getContext('2d', { willReadFrequently: true });
  const tracker = await loadTracker();
  const mirrors = { mirrored: createMirror({ mirrored: true }), same: createMirror({ mirrored: false }) };
  window.mirrorTest = { ready: true, delegate: tracker.delegate, POSES, run, frameRGBA };

  /** Shows a pose for one frame and reads it back: actor posed, rendered, tracked, copies driven. */
  let clock = 0;
  function stepFrame(pose, dt) {
    clock += dt;
    actor.setMirror({ strength: 1, found: true, head: { ...ZERO, ...pose.head }, face: { eyeBlinkLeft: 0, eyeBlinkRight: 0, ...pose.face }, gaze: [0, 0], open: 0, widthFactor: 1 });
    actor.update(dt);
    stages.actor.render(dt);
    g.drawImage(stages.actor.renderer.domElement, 0, 0, frame.width, frame.height);
    const seen = tracker.detect(frame, clock * 1000);
    const states = { mirrored: mirrors.mirrored.update(seen, dt), same: mirrors.same.update(seen, dt) };
    for (const k of ['male', 'female', 'photo']) { views[k].avatar.setMirror(states.mirrored); views[k].avatar.update(dt); stages[k].render(dt); }
    return { seen, states };
  }

  /** Every pose in turn; for each, what the tracker read and what mirror mode made of it, averaged over its last third. onPose(name) is awaited after each (for screenshots). */
  async function run(onPose = async () => {}) {
    const results = [];
    for (const pose of POSES) {
      $('pose').textContent = `Pose: ${pose.name}`;
      const n = Math.round(pose.s * FPS), keep = [];
      for (let i = 0; i < n; i++) {
        const r = stepFrame(pose, 1 / FPS);
        if (i >= n - Math.max(2, Math.round(n / 3))) keep.push(r);
      }
      const found = keep.filter((r) => r.seen);
      const mean = (f) => (found.length ? found.reduce((a, r) => a + f(r), 0) / found.length : null);
      const names = ['eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPucker', 'mouthFunnel', 'mouthClose'];
      const tracked = Object.fromEntries(names.map((k) => [k, mean((r) => scoresOf(r.seen.scores)[k] ?? 0)]));
      const raw = ['yaw', 'pitch', 'roll'].map((k) => mean((r) => headAngles(r.seen.matrix)[k]));
      const out = (which) => {
        const st = keep[keep.length - 1].states[which];
        return { found: st.found, strength: st.strength, head: st.head, face: st.face, open: st.open, widthFactor: st.widthFactor };
      };
      results.push({ pose: pose.name, actor: { head: { ...ZERO, ...pose.head }, face: pose.face ?? {} }, foundShare: found.length / keep.length, tracked, rawHead: { yaw: raw[0], pitch: raw[1], roll: raw[2] }, same: out('same'), mirrored: out('mirrored') });
      await onPose(pose.name);
    }
    return results;
  }

  /** The tracker's picture of a pose after `frames` more frames of it, as 320 x 240 RGBA bytes in base64 (for a fake webcam video, tools/render-mirror.mjs). */
  function frameRGBA(poseName, frames = 1) {
    const pose = POSES.find((p) => p.name === poseName);
    for (let i = 0; i < frames; i++) stepFrame(pose, 1 / FPS);
    const small = document.createElement('canvas'); small.width = 320; small.height = 240;
    const s = small.getContext('2d', { willReadFrequently: true });
    s.fillStyle = '#cfd8e3'; s.fillRect(0, 0, 320, 240);
    s.drawImage(frame, 40, 0, 240, 240); // a 4:3 webcam picture with the face in the middle
    const bytes = s.getImageData(0, 0, 320, 240).data;
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }
  $('pose').textContent = 'Ready';
}
start().catch((e) => { $('pose').textContent = `Could not start: ${e.message}`; console.error(e); window.mirrorTest = { error: String(e?.stack ?? e) }; });
