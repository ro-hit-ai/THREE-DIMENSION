// Test page for Magic Mirror (tryon-test.html, used by tools/render-tryon.mjs). Rendered faces, no real person: the Male with the drawn test face as a
// photo face, and the Character > Female, each in a webcam's framing (head and shoulders), turning, nodding, tilting and shaking the head. Each
// frame is handed back as a frame of a y4m video (YUV 4:2:0), for Chrome's fake camera to play to the app.
// Step 5: a rendered left hand too (the Male's), seen from the back of it, close, as a hand held up to a webcam: for rings and watches.
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { DEFAULT_SPEC, FEMALE_HAIR } from '../avatar/spec.js';
import { drawTestFace, TEST_FACE_LANDMARKS } from './testFace.js';

const $ = (id) => document.getElementById(id);
// head angles in radians (yaw + = to its own left, pitch + = down, roll + = top to its own right), each key held then eased to the next
export const SCRIPT = [
  [0, { yaw: 0, pitch: 0, roll: 0 }], [1.6, { yaw: 0, pitch: 0, roll: 0 }],
  [2.4, { yaw: 0.5, pitch: 0, roll: 0 }], [3.6, { yaw: 0.5, pitch: 0, roll: 0 }],
  [4.6, { yaw: -0.5, pitch: 0, roll: 0 }], [5.8, { yaw: -0.5, pitch: 0, roll: 0 }],
  [6.5, { yaw: 0, pitch: 0, roll: 0.28 }], [7.5, { yaw: 0, pitch: 0, roll: 0.28 }],
  [8.1, { yaw: 0, pitch: 0.25, roll: 0 }], [8.9, { yaw: 0, pitch: -0.2, roll: 0 }],
  [9.4, { yaw: 0.25, pitch: 0, roll: 0 }], [9.7, { yaw: -0.25, pitch: 0, roll: 0 }], [10.0, { yaw: 0.25, pitch: 0, roll: 0 }], [10.3, { yaw: 0, pitch: 0, roll: 0 }], // a quick shake: the earrings swing
  [12, { yaw: 0, pitch: 0, roll: 0 }],
];
export const LENGTH = SCRIPT.at(-1)[0];
const ease = (t) => t * t * (3 - 2 * t);
export function headAt(t) {
  let i = 0; while (i < SCRIPT.length - 2 && SCRIPT[i + 1][0] <= t) i++;
  const [t0, a] = SCRIPT[i], [t1, b] = SCRIPT[i + 1], f = ease(Math.max(0, Math.min(1, (t - t0) / (t1 - t0 || 1))));
  return Object.fromEntries(['yaw', 'pitch', 'roll'].map((k) => [k, a[k] + (b[k] - a[k]) * f]));
}

function viewOf(id, build) {
  const stage = createStage($(id));
  const avatar = createAvatar(build(stage.renderer));
  stage.scene.add(avatar.object3d);
  stage.setView('face', { scale: avatar.viewScale, instant: true });
  avatar.setReducedMotion(true);
  // a webcam's framing: a little further back than the face view, so the shoulders show
  const back = stage.camera.position.clone().sub(stage.controls.target);
  stage.camera.position.copy(stage.controls.target).addScaledVector(back, 1.55); stage.controls.target.y -= 0.03; stage.camera.position.y -= 0.02;
  return { stage, avatar };
}

/** The hand's video: the camera close to the back of the avatar's left hand, the hand turning a little and coming nearer and going back. */
export const HAND_LENGTH = 10;
function handView(id, build) {
  const stage = createStage($(id)), avatar = createAvatar(build(stage.renderer));
  stage.scene.add(avatar.object3d); avatar.setReducedMotion(true); stage.setView('face', { scale: avatar.viewScale, instant: true });
  stage.camera.fov = 50; stage.camera.updateProjectionMatrix();
  const bone = (n) => { let b = null; avatar.object3d.traverse((o) => { if (o.name === n && !b) b = o; }); return b; };
  const bones = Object.fromEntries(['Bip01_L_Hand', 'Bip01_L_Finger1', 'Bip01_L_Finger2', 'Bip01_L_Finger21', 'Bip01_L_Finger3', 'Bip01_L_Finger31', 'Bip01_L_Finger4', 'Bip01_L_Forearm'].map((n) => [n, bone(n)]));
  const at = (n) => bones[n].getWorldPosition(new THREE.Vector3());
  /** Where the camera stands at time t, and what the check needs to know: where the ring and the wrist are in the picture, and which way the back of the hand faces. */
  function aim(t) {
    avatar.object3d.updateMatrixWorld(true);
    const wrist = at('Bip01_L_Hand'), index = at('Bip01_L_Finger1'), pinky = at('Bip01_L_Finger4'), knuckle = at('Bip01_L_Finger2');
    const back = new THREE.Vector3().crossVectors(index.clone().sub(wrist), pinky.clone().sub(wrist)).normalize(); // a left hand: out of its back
    const along = knuckle.clone().sub(wrist).normalize(), middle = wrist.clone().lerp(knuckle, 0.75);
    const turn = 0.42 * Math.sin((t / HAND_LENGTH) * 2 * Math.PI), tip = 0.25 * Math.sin((t / HAND_LENGTH) * 4 * Math.PI + 1), far = 0.34 + 0.06 * Math.cos((t / HAND_LENGTH) * 2 * Math.PI);
    const dir = back.clone().applyAxisAngle(along, turn).applyAxisAngle(new THREE.Vector3().crossVectors(along, back).normalize(), tip);
    stage.controls.target.copy(middle); stage.camera.position.copy(middle).addScaledVector(dir, far); stage.camera.lookAt(middle); stage.camera.updateMatrixWorld(true);
    const ringAt = at('Bip01_L_Finger3').lerp(at('Bip01_L_Finger31'), 0.3);
    const seen = (p) => { const q = p.clone().project(stage.camera); return [(q.x + 1) / 2, (1 - q.y) / 2]; };
    const towards = (v) => v.clone().transformDirection(stage.camera.matrixWorldInverse).toArray(); // in the camera's space
    return { ring: seen(ringAt), wrist: seen(wrist), back: towards(back) };
  }
  return { stage, avatar, aim };
}

async function start() {
  const [m, f, f2, m2] = await Promise.all([loadMaleBody(), loadFemaleBody(), loadFemaleBody(), loadMaleBody()]);
  const views = {
    male: viewOf('male', (renderer) => {
      const rig = buildMaleRig(m, { renderer, spec: { ...DEFAULT_SPEC, skin_tone: '#b27c5d' } });
      const texture = new THREE.CanvasTexture(drawTestFace(1024)); texture.colorSpace = THREE.SRGBColorSpace;
      rig.setPhotoFace({ texture, landmarks: TEST_FACE_LANDMARKS, skinMedian: '#b97f5c', match: 0.9 });
      return rig;
    }),
    female: viewOf('female', (renderer) => buildFemaleRig(f, { renderer, spec: { ...DEFAULT_SPEC, hair_color: FEMALE_HAIR } })),
    portrait: viewOf('portrait', (renderer) => buildFemaleRig(f2, { renderer, spec: { ...DEFAULT_SPEC, hair_color: FEMALE_HAIR } })),
    hand: handView('hand', (renderer) => buildMaleRig(m2, { renderer, spec: { ...DEFAULT_SPEC, skin_tone: '#b27c5d' } })),
  };
  views.hand.avatar.wear?.({ layer: 'none', topColor: '#3d4f6a', wrist: 'none', rings: 'none' }); // bare wrists: the mirror's watch and ring, not the avatar's own
  const clocks = { male: 0, female: 0, portrait: 0, hand: 0 };
  let lastAim = null;

  /**
   * The next frame of a view's video (at `fps`), as Y, U and V planes in one base64 string.
   * still: the head does not move (for the shake check); noise: a webcam's grain, levels up and down at random in each pixel, and a faint flicker.
   */
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function frame(name, fps = 15, { still = false, noise = 0 } = {}) {
    const { stage, avatar } = views[name], dt = 1 / fps;
    const t = clocks[name] % (name === 'hand' ? HAND_LENGTH : LENGTH); clocks[name] += dt;
    if (name === 'hand') { avatar.update(dt); stage.render(dt); lastAim = views.hand.aim(still ? 2.5 : t); stage.renderer.render(stage.scene, stage.camera); } else { // the camera put after the stage's own step, so nothing moves it back
    avatar.setMirror({ strength: 1, found: true, head: still ? { yaw: 0.12, pitch: 0, roll: 0 } : headAt(t), face: { eyeBlinkLeft: 0, eyeBlinkRight: 0 }, gaze: [0, 0], open: 0, widthFactor: 1 });
    avatar.update(dt); stage.render(dt); }
    const c = stage.renderer.domElement, W = c.width, H = c.height;
    const copy = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = copy.getContext('2d', { willReadFrequently: true });
    g.drawImage(c, 0, 0);
    const rgba = g.getImageData(0, 0, W, H).data, y = new Uint8Array(W * H), u = new Uint8Array(W * H / 4), v = new Uint8Array(W * H / 4);
    const flicker = noise ? (rnd() - 0.5) * noise * 0.6 : 0;
    for (let i = 0; i < W * H; i++) {
      const grain = noise ? (rnd() + rnd() + rnd() - 1.5) * noise : 0;
      y[i] = Math.max(0, Math.min(255, Math.round(0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2] + grain + flicker)));
    }
    for (let j = 0; j < H / 2; j++) for (let i = 0; i < W / 2; i++) {
      let r = 0, gg = 0, b = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = 4 * ((2 * j + dy) * W + 2 * i + dx); r += rgba[k]; gg += rgba[k + 1]; b += rgba[k + 2]; }
      r /= 4; gg /= 4; b /= 4;
      u[j * W / 2 + i] = Math.max(0, Math.min(255, Math.round(128 - 0.168736 * r - 0.331264 * gg + 0.5 * b)));
      v[j * W / 2 + i] = Math.max(0, Math.min(255, Math.round(128 + 0.5 * r - 0.418688 * gg - 0.081312 * b)));
    }
    const all = new Uint8Array(W * H * 1.5); all.set(y); all.set(u, W * H); all.set(v, W * H * 1.25);
    let text = ''; for (let i = 0; i < all.length; i += 0x8000) text += String.fromCharCode(...all.subarray(i, i + 0x8000));
    return { w: W, h: H, t, yuv: btoa(text), ...(name === 'hand' ? { truth: lastAim } : {}) };
  }
  window.tryonTest = { ready: true, frame, LENGTH };
}
start().catch((e) => { console.error(e); window.tryonTest = { error: String(e?.stack ?? e) }; });
