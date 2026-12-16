// Test page for a rigged base mesh (docs/MESH_TEST.md). Uses the app's stage, gestures, blinking and lip sync as they are.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { JOINT_NAMES } from '../avatar/rig.js';
import { audioElementClock, createLipSync, pickBeatGesture } from '../speech/sync.js';
import { createSpeech, deleteSpeech } from '../api.js';
import { createRetarget, JOINT_TO_BONE, proxyJoints } from '../avatar/retarget.js';
import { createMorphDriver, morphWeights } from '../avatar/faceMorphs.js';
import { createFaceBaker } from './faceBake.js';
import { drawTestFace, TEST_FACE_LANDMARKS } from './testFace.js';
import { createFpsMeter, graphicsName, modelReport } from '../stats.js';
import { demoTrack } from './demoTrack.js';

const $ = (id) => document.getElementById(id);
const stage = createStage($('stage'));
stage.controls.minDistance = 0.35;
const meter = createFpsMeter();
const gpu = graphicsName(stage.renderer);
$('fps-gpu').textContent = gpu.name;
if (gpu.software) $('fps-gpu').insertAdjacentHTML('afterend', '<small class="warn">Software drawing: this number says nothing about a normal browser.</small>');

const VIEWS = {
  Front: { az: 0 }, 'Three-quarter': { az: 40 }, Side: { az: 90 }, Back: { az: 180 },
  'Face front': { az: 0, face: true }, 'Face three-quarter': { az: 40, face: true }, 'Face side': { az: 90, face: true },
};
function setView({ az, face }) {
  const t = face ? new THREE.Vector3(0, 1.62, 0.06) : new THREE.Vector3(0, 0.95, 0);
  const d = face ? 0.62 : 3.3, a = THREE.MathUtils.degToRad(az);
  stage.controls.target.copy(t);
  stage.camera.near = face ? 0.02 : 0.1;
  stage.camera.updateProjectionMatrix();
  stage.camera.position.set(t.x + d * Math.sin(a), t.y + (face ? 0.01 : 0.25), t.z + d * Math.cos(a));
  stage.controls.update();
}

const rows = (table, data) => {
  table.replaceChildren(...data.map((cells) => {
    const tr = document.createElement('tr');
    for (const c of cells) { const td = document.createElement('td'); td.textContent = c; if (typeof c === 'number') td.className = 'n'; tr.appendChild(td); }
    return tr;
  }));
};
const button = (parent, text, fn) => { const b = document.createElement('button'); b.textContent = text; b.addEventListener('click', fn); parent.appendChild(b); };

async function loadModel() {
  const t0 = performance.now();
  const res = await fetch('/test-model.glb');
  if (!res.ok || !/gltf/.test(res.headers.get('content-type') ?? '')) throw new Error('The model file was not found. Start this page with: npx vite --config vite.meshtest.config.js');
  const data = await res.arrayBuffer();
  const t1 = performance.now();
  const gltf = await new GLTFLoader().parseAsync(data, '');
  return { model: gltf.scene, bytes: data.byteLength, readMs: t1 - t0, parseMs: performance.now() - t1 };
}

async function start() {
  const { model, bytes, readMs, parseMs } = await loadModel();
  const body = findBody(model);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });

  const report = modelReport(model);
  const retarget = createRetarget(model);
  const driver = createMorphDriver(model);
  const baker = createFaceBaker(stage.renderer, body, model);

  // --- the model behind the app's own rig interface ---
  const root = new THREE.Group();
  root.add(model);
  const { joints, rest } = proxyJoints();
  const manual = { blink: 0, open: 0, widthFactor: 1 };
  const avatar = createAvatar({
    root, joints, rest,
    setExpression(e) { // called last in avatar.update, when all joints are set
      retarget.apply(joints, { collar: $('collar').checked ? 1 : 0, palm: $('palm').checked ? Math.PI / 2 : 0 });
      const useManual = manual.open > 0;
      driver.set(morphWeights({ blink: Math.max(e.blink, manual.blink), open: useManual ? manual.open : e.open, widthFactor: useManual ? manual.widthFactor : e.widthFactor }));
    },
  });
  avatar.setReducedMotion(matchMedia('(prefers-reduced-motion: reduce)').matches);
  stage.scene.add(avatar.object3d);

  // the first draw uploads the textures and builds the shaders: count it as loading, people wait for it
  const t2 = performance.now();
  stage.render();
  stage.renderer.getContext().finish();
  const firstMs = performance.now() - t2;
  const drawn = { triangles: stage.renderer.info.render.triangles, calls: stage.renderer.info.render.calls };
  $('message').textContent = '';

  // --- speech ---
  let speech = null, beatCount = 0;
  const stopSpeech = () => {
    if (!speech) return;
    const s = speech; speech = null;
    s.audio?.pause();
    if (s.id) deleteSpeech(s.id);
    avatar.setSpeaking(false); avatar.setMouth({ open: 0 });
  };
  const startDemo = () => {
    stopSpeech();
    const track = demoTrack();
    const s = { t: 0 };
    s.sync = createLipSync(track, { time: () => s.t, playing: () => s.t < track.duration });
    s.done = () => s.t > track.duration + 0.3;
    speech = s;
  };
  const startSpeech = async () => {
    stopSpeech();
    const say = (t) => { $('speak-status').textContent = t; };
    const text = $('say').value.trim();
    if (!text) return;
    say('Making the speech...');
    $('speak').disabled = true;
    const r = await createSpeech({ text, voice: null });
    $('speak').disabled = false;
    if (!r.ok) { say(r.body?.error?.message ?? 'Could not make the speech. Is the backend running?'); return; }
    const audio = new Audio(r.body.audio_url);
    const s = { id: r.body.id, audio, sync: createLipSync(r.body, audioElementClock(audio)), done: () => audio.ended };
    speech = s;
    try { await audio.play(); say('Speaking...'); } catch { say('The browser blocked the sound. Press the button again.'); stopSpeech(); }
  };
  const tickSpeech = (dt) => {
    if (!speech) return;
    if ('t' in speech) speech.t += dt;
    const f = speech.sync.update(dt);
    avatar.setMouth(f); avatar.setSpeaking(f.active);
    for (const b of f.beats) { const g = pickBeatGesture(b, beatCount++); avatar.play(g.name, { strength: g.strength, quiet: true }); }
    if (speech.done()) { stopSpeech(); $('speak-status').textContent = ''; }
  };

  // --- face picture ---
  let bakeInfo = null;
  const updateFace = () => {
    const picture = drawTestFace(1024, { grid: $('grid').checked });
    const g = $('picture').getContext('2d');
    g.drawImage(picture, 0, 0, 260, 260);
    if ($('face').checked) bakeInfo = baker.bake(picture, TEST_FACE_LANDMARKS, { hardEdge: $('hard').checked, match: $('match').checked ? 1 : 0 });
    else baker.remove();
    model.traverse((o) => { if (o.isMesh && /eyebrow/i.test(o.name + o.material.name)) o.visible = $('brows').checked; });
  };
  for (const id of ['face', 'grid', 'hard', 'match', 'brows']) $(id).addEventListener('change', updateFace);
  updateFace();

  // --- panel ---
  const mb = (n) => `${(n / 2 ** 20).toFixed(1)} MB`, sec = (ms) => `${(ms / 1000).toFixed(2)} s`;
  const summary = () => [
    ['Triangles in the model', report.triangles.toLocaleString('en')],
    ['Triangles drawn per frame', `${drawn.triangles.toLocaleString('en')} (with shadows), ${drawn.calls} draw calls`],
    ['Bones / morph targets', `${report.bones.length} / ${driver.names.length} names`],
    ['Textures', `${report.textures.length}, about ${report.textureMB.toFixed(0)} MB on the graphics chip`],
    ['File', mb(bytes)],
    ['Load time', `${sec(readMs + parseMs + firstMs)} (read ${sec(readMs)}, unpack ${sec(parseMs)}, first picture ${sec(firstMs)})`],
    ['Window', `${stage.renderer.domElement.width} x ${stage.renderer.domElement.height} pixels`],
  ];
  rows($('summary'), summary());
  rows($('mapping'), JOINT_NAMES.map((n) => [n, JOINT_TO_BONE[n], retarget.bones[n] ? '' : 'missing']));
  rows($('meshes'), report.meshes.map((m) => [m.name, m.triangles, `${m.morphs.length} morphs`]));
  rows($('textures'), report.textures.map((t) => [t.name, t.slot, `${t.width} x ${t.height}`]));
  $('bones-title').textContent = `Bones (${report.bones.length})`;
  $('bones').textContent = report.bones.join(', ');
  $('morphs-title').textContent = `Morph targets (${driver.names.length})`;
  $('morphs').textContent = driver.names.join(', ');
  for (const [name, v] of Object.entries(VIEWS)) button($('views'), name, () => setView(v));
  for (const g of avatar.gestureNames) button($('gestures'), g, () => avatar.play(g));
  $('spin').addEventListener('change', () => stage.setAutoRotate($('spin').checked));
  $('blink').addEventListener('input', () => { manual.blink = +$('blink').value; });
  $('open').addEventListener('input', () => { manual.open = +$('open').value; });
  $('demo').addEventListener('click', startDemo);
  $('speak').addEventListener('click', startSpeech);
  $('stop').addEventListener('click', () => { stopSpeech(); $('speak-status').textContent = 'Stopped.'; });
  $('copy').disabled = false;
  $('copy').addEventListener('click', async () => {
    const f = meter.read();
    const text = [`Graphics: ${gpu.name}`, f && `Frames per second: ${f.average.toFixed(1)} average, ${f.slow.toFixed(1)} in the slow moments, worst frame ${f.worstMs.toFixed(0)} ms`,
      ...summary().map((r) => r.join(': '))].filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied.'; } catch { $('copied').textContent = 'Copying was blocked by the browser.'; }
  });
  document.addEventListener('visibilitychange', () => meter.reset());

  const step = (dt) => { tickSpeech(dt); avatar.update(dt); };
  let last = performance.now(), running = true, shown = 0;
  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    step((now - last) / 1000); last = now;
    stage.render();
    meter.frame(now);
    if (now - shown > 500) {
      shown = now;
      const f = meter.read();
      if (f) { $('fps-now').textContent = f.now.toFixed(0); $('fps-more').textContent = `last 5 s: ${f.average.toFixed(1)} average, ${f.slow.toFixed(1)} in the slow moments, worst ${f.worstMs.toFixed(0)} ms`; }
    }
  }
  requestAnimationFrame(loop);

  // for scripted checks: stop the clock and step by hand
  window.meshTest = {
    THREE, stage, model, body, avatar, joints, retarget, driver, baker, report, manual, setView, VIEWS, startDemo, updateFace,
    get bakeInfo() { return bakeInfo; }, get speech() { return speech; }, timings: { readMs, parseMs, firstMs, bytes }, drawn,
    pause() { running = false; }, step(dt) { step(dt); }, draw() { stage.render(); },
  };
}

/** The body is the mesh with the most morph targets. */
function findBody(model) {
  let best = null;
  model.traverse((o) => { if (o.isSkinnedMesh && (!best || (o.morphTargetInfluences?.length ?? 0) > (best.morphTargetInfluences?.length ?? 0))) best = o; });
  return best;
}

start().catch((e) => { $('message').textContent = e.message; console.error(e); });
