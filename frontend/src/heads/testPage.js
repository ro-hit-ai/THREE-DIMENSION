// Test page for the 3D head (head-test.html): the drawn test head, or a .gshead file chosen here, on the app's own stage, with
// sliders for the face and the gestures. window.headTest is used by tools/render-head.mjs to take screenshots in headless Chrome.
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildSplatHeadRig } from './headRig.js';
import { syntheticHead } from './synthetic.js';
import { parseHead } from './format.js';
import { createFpsMeter } from '../stats.js';

const $ = (id) => document.getElementById(id);
const stage = createStage($('stage'));
const message = $('message');
const meter = createFpsMeter();
const manual = {}; // slider values that override what the avatar does by itself
let avatar = null, rig = null, paused = false, demo = null;

const VIEWS = { Front: [0, 0.55], 'Three-quarter': [35, 0.55], Side: [90, 0.55], Back: [180, 0.6], Close: [0, 0.32] };

function faceCentre() {
  const b = rig.splat.bounds;
  const local = new THREE.Vector3((b.min[0] + b.max[0]) / 2, b.min[1] + 0.62 * (b.max[1] - b.min[1]), (b.min[2] + b.max[2]) / 2);
  avatar.object3d.updateMatrixWorld(true);
  return rig.joints.head.localToWorld(local);
}

function setView([az, dist]) {
  const c = stage.camera, o = stage.controls, t = faceCentre(), a = (az * Math.PI) / 180;
  c.near = 0.01; c.updateProjectionMatrix();
  o.minDistance = 0.15; o.maxDistance = 4;
  o.target.copy(t);
  c.position.set(t.x + dist * Math.sin(a), t.y + 0.02, t.z + dist * Math.cos(a));
  o.update();
}

function show(head, label) {
  if (avatar) { stage.scene.remove(avatar.object3d); rig.dispose(); }
  const r = buildSplatHeadRig(head);
  const real = r.setExpression;
  r.setExpression = (e) => real({ ...e, ...manual });
  rig = r;
  avatar = createAvatar(rig);
  stage.scene.add(avatar.object3d);
  const b = rig.splat.bounds;
  $('info').textContent = `${label}: ${rig.splat.splatCount.toLocaleString()} splats, ${head.faces.length / 3} triangles, `
    + `${((b.max[1] - b.min[1]) * 100).toFixed(1)} cm tall. Shapes: ${head.header.shapes.join(', ') || 'none'}.`;
  setView(VIEWS.Front);
  message.style.display = 'none';
  if (!$('gestures').children.length) {
    for (const name of avatar.gestureNames) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = name;
      b.addEventListener('click', () => avatar.play(name));
      $('gestures').append(b);
    }
  }
}

for (const [name, v] of Object.entries(VIEWS)) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = name;
  b.addEventListener('click', () => setView(v));
  $('views').append(b);
}
$('spin').addEventListener('change', (e) => stage.setAutoRotate(e.target.checked));
for (const [id, key] of [['open', 'open'], ['width', 'widthFactor'], ['blink', 'blink']]) {
  $(id).addEventListener('input', (e) => { manual[key] = Number(e.target.value); });
}
$('talk').addEventListener('click', () => {
  delete manual.open; delete manual.widthFactor;
  demo = { t: 0 };
  avatar.setSpeaking(true);
});
$('file').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  message.style.display = ''; message.textContent = 'Reading the head file...';
  try {
    show(parseHead(await f.arrayBuffer()), f.name);
  } catch (err) {
    message.textContent = err.message;
  }
});

/** The talk demo: a made-up mouth track (no sound), about 4 seconds. */
function demoMouth(t) {
  const open = Math.max(0, Math.sin(t * 9.0) * 0.5 + Math.sin(t * 3.1) * 0.3);
  const shape = Math.floor(t * 2.5) % 3;
  return { open: Math.min(1, open), widthFactor: [1, 0.72, 1.15][shape], shape: [1, 2, 3][shape] };
}

const timer = new THREE.Timer();
function step(dt) {
  if (demo) {
    demo.t += dt;
    avatar.setMouth(demoMouth(demo.t));
    if (demo.t > 4) { demo = null; avatar.setMouth({ open: 0 }); avatar.setSpeaking(false); }
  }
  avatar?.update(dt);
}
function frame(now) {
  meter.frame(now ?? performance.now());
  timer.update();
  if (!paused) { step(timer.getDelta()); stage.render(); }
  requestAnimationFrame(frame);
}
setInterval(() => { const f = meter.read(); $('fps').textContent = f ? `${f.now.toFixed(0)} fps (low ${f.slow.toFixed(0)})` : '- fps'; }, 500);

const params = new URLSearchParams(location.search);
const src = params.get('src'); // a head file served next to the page, for local checks: ?src=/my-head.gshead
if (src && /^\/[\w./-]+\.gshead$/.test(src)) {
  fetch(src).then((r) => r.arrayBuffer()).then((buf) => show(parseHead(buf), src)).catch((e) => { message.textContent = e.message; });
} else {
  show(syntheticHead({ splats: Number(params.get('splats')) || 60000 }), 'Drawn test head');
}
frame();

window.headTest = {
  stage, VIEWS, manual,
  get avatar() { return avatar; },
  get rig() { return rig; },
  setView,
  pause() { paused = true; },
  step,
  draw() { stage.render(0); },
  talkAt(t) { avatar.setSpeaking(true); avatar.setMouth(demoMouth(t)); },
  /** How much of the middle of the picture is not plain background (0..1), read straight after drawing. */
  coverage() {
    stage.render(0);
    const gl = stage.renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const x0 = Math.floor(w * 0.3), y0 = Math.floor(h * 0.2), cw = Math.floor(w * 0.4), ch = Math.floor(h * 0.6);
    const px = new Uint8Array(cw * ch * 4);
    gl.readPixels(x0, y0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const bg = [0xe9, 0xee, 0xf5];
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 30) n++;
    return n / (cw * ch);
  },
};
