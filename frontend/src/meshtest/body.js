// Test page for the realistic male body (docs/MALE_BODY.md). It uses the same rig as the app, src/avatar/maleRig.js.
// ?body=female: Character > Female instead (src/avatar/femaleRig.js).
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { DEFAULT_SPEC } from '../avatar/spec.js';
import { createLipSync, pickBeatGesture } from '../speech/sync.js';
import { createFpsMeter, graphicsName, modelReport } from '../stats.js';
import { drawHardFace, drawTestFace, drawWomanFace, HARD_FACE_LANDMARKS, TEST_FACE_LANDMARKS, WOMAN_FACE_LANDMARKS } from './testFace.js';
import { demoTrack } from './demoTrack.js';
import { syntheticMesh } from '../avatar/faceModel.js';

const $ = (id) => document.getElementById(id);
const stage = createStage($('stage'));
stage.controls.minDistance = 0.35;
const meter = createFpsMeter();
$('fps-gpu').textContent = graphicsName(stage.renderer).name;

const VIEWS = { Front: [0], 'Three-quarter': [40], Side: [90], Back: [180], 'Face front': [0, 1], 'Face three-quarter': [40, 1], 'Face side': [90, 1] };
function setView([az, face]) {
  const t = face ? new THREE.Vector3(0, 1.66, 0.04) : new THREE.Vector3(0, 0.95, 0), d = face ? 0.62 : 3.4, a = az * Math.PI / 180;
  stage.camera.near = face ? 0.02 : 0.1;
  stage.camera.updateProjectionMatrix();
  stage.controls.target.copy(t);
  stage.camera.position.set(t.x + d * Math.sin(a), t.y + (face ? 0.01 : 0.25), t.z + d * Math.cos(a));
  stage.controls.update();
}

async function start() {
  const t0 = performance.now();
  const female = new URLSearchParams(location.search).get('body') === 'female';
  const assets = await (female ? loadFemaleBody() : loadMaleBody());
  const rig = (female ? buildFemaleRig : buildMaleRig)(assets, { renderer: stage.renderer, spec: { ...DEFAULT_SPEC, skin_tone: $('skin').value } });
  const report = modelReport(assets.model);
  const manual = { blink: 0, open: 0, widthFactor: 1 };
  const own = rig.setExpression;
  rig.setExpression = (e) => own({ ...e, blink: Math.max(e.blink, manual.blink), ...(manual.open > 0 && { open: manual.open, widthFactor: manual.widthFactor }) });
  const avatar = createAvatar(rig);
  stage.scene.add(avatar.object3d);
  stage.render();
  stage.renderer.getContext().finish();
  const ms = performance.now() - t0;
  $('message').textContent = '';

  for (const [k, v] of [['Triangles in the model', report.triangles.toLocaleString('en')], ['Drawn per frame', `${stage.renderer.info.render.triangles.toLocaleString('en')} (with shadows), ${stage.renderer.info.render.calls} draw calls`],
    ['Bones', report.bones.length], ['Load time', `${(ms / 1000).toFixed(2)} s`], ['Window', `${stage.renderer.domElement.width} x ${stage.renderer.domElement.height} pixels`]]) {
    const tr = $('summary').insertRow(); tr.insertCell().textContent = k; tr.insertCell().textContent = v;
  }
  const button = (row, text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; $(row).append(b); };
  for (const [k, v] of Object.entries(VIEWS)) button('views', k, () => setView(v));
  for (const g of avatar.gestureNames) button('gestures', g, () => avatar.play(g));
  for (const m of ['neutral', ...avatar.moodNames]) button('moods', m, () => avatar.setMood(m === 'neutral' ? null : m));
  for (const r of avatar.reactionNames) button('moods', r, () => avatar.play(r));
  $('spin').onchange = () => stage.setAutoRotate($('spin').checked);
  $('blink').oninput = () => { manual.blink = +$('blink').value; };
  $('open').oninput = () => { manual.open = +$('open').value; };
  const look = () => {
    rig.applySpec({ ...DEFAULT_SPEC, ...(window.bodyTest?.spec ?? {}), skin_tone: $('reach').checked ? '#262322' : $('skin').value }); // bodyTest.spec: more of the spec, for the renders (tools/render-shots.mjs)
    if (!$('face').checked) { rig.setPhotoFace(null); return; }
    const woman = $('woman').checked, hard = !woman && $('hard').checked;
    const texture = new THREE.CanvasTexture(woman ? drawWomanFace(1024) : hard ? drawHardFace(1024, $('beard').checked ? { hairline: 0.08, beard: true } : {}) : drawTestFace(1024, { grid: $('grid').checked }));
    texture.colorSpace = THREE.SRGBColorSpace;
    rig.setPhotoFace({ texture, landmarks: woman ? WOMAN_FACE_LANDMARKS : hard ? HARD_FACE_LANDMARKS : TEST_FACE_LANDMARKS, skinMedian: woman ? '#d9a27f' : hard ? '#c98d66' : '#b97f5c', match: $('reach').checked ? 0 : 0.9, fit: window.bodyTest?.fit ?? null, faceMesh: window.bodyTest?.faceMesh ?? null, baseline: window.bodyTest?.baseline ?? null });
  };
  for (const id of ['skin', 'face', 'hard', 'beard', 'woman', 'reach', 'grid']) $(id).oninput = look;

  let talk = null, beats = 0;
  $('demo').onclick = () => { const track = demoTrack(), s = talk = { t: 0, end: track.duration }; s.sync = createLipSync(track, { time: () => s.t, playing: () => s.t < s.end }); };
  const step = (dt) => {
    if (talk) {
      talk.t += dt;
      const f = talk.sync.update(dt);
      avatar.setMouth(f); avatar.setSpeaking(f.active);
      for (const b of f.beats) { const g = pickBeatGesture(b, beats++); avatar.play(g.name, { strength: g.strength, quiet: true }); }
      if (talk.t > talk.end + 0.3) talk = null;
    }
    avatar.update(dt);
  };
  let last = performance.now(), running = true, shown = 0;
  requestAnimationFrame(function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    step(Math.max(0, now - last) / 1000); last = now;
    stage.render(); meter.frame(now);
    const f = meter.read();
    if (f && now - shown > 500) { shown = now; $('fps-now').textContent = f.now.toFixed(0); $('fps-more').textContent = `last 5 s: ${f.average.toFixed(1)} average, ${f.slow.toFixed(1)} in the slow moments`; }
  });
  document.addEventListener('visibilitychange', () => meter.reset());
  // meshOf(weights): the 3D points of a face the face model makes itself (computer-made, for renders and checks), for window.bodyTest.faceMesh
  const meshOf = (id, ex) => (assets.faceModel ? syntheticMesh(assets.faceModel, id, ex) : null);
  window.bodyTest = { stage, rig, avatar, manual, report, setView, VIEWS, look, step, meshOf, faceShape: () => rig.faceShape(), pause() { running = false; }, draw() { stage.render(); } };
}
start().catch((e) => { $('message').textContent = `Could not load the body: ${e.message}`; console.error(e); });
