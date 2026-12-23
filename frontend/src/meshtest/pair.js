// Test page for the conversation (conversation-test.html): the man, with the drawn test face, and the woman on the stage together,
// saying made-up lines without sound (demoTrack), through the same scene and player as the app (src/conversation/).
// Used by tools/render-conversation.mjs to render pictures in headless Chrome.
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { DEFAULT_SPEC, FEMALE_HAIR } from '../avatar/spec.js';
import { createPairScene } from '../conversation/scene.js';
import { createConversation } from '../conversation/player.js';
import { parseScript, SAMPLE_SCRIPT } from '../conversation/script.js';
import { drawTestFace, TEST_FACE_LANDMARKS } from './testFace.js';
import { demoTrack } from './demoTrack.js';

const $ = (id) => document.getElementById(id);
const stage = createStage($('stage'));

async function start() {
  const [m, f] = await Promise.all([loadMaleBody(), loadFemaleBody()]);
  const male = createAvatar(buildMaleRig(m, { renderer: stage.renderer, spec: DEFAULT_SPEC }));
  const female = createAvatar(buildFemaleRig(f, { renderer: stage.renderer, spec: { ...DEFAULT_SPEC, hair_color: FEMALE_HAIR } }));
  const texture = new THREE.CanvasTexture(drawTestFace(1024)); texture.colorSpace = THREE.SRGBColorSpace;
  male.applySpec({ ...DEFAULT_SPEC, skin_tone: '#b27c5d' });
  male.setPhotoFace({ texture, landmarks: TEST_FACE_LANDMARKS, skinMedian: '#b97f5c', match: 0.9 }); // "your avatar": the drawn test face in place of a photo
  stage.scene.add(male.object3d, female.object3d);
  const scene = createPairScene();
  scene.place({ male, female });
  stage.setView('pair', { instant: true });
  $('message').textContent = '';

  let player = null, now = null; // now: the clock of the line playing
  const lengths = [3.2, 2.6, 3.4, 2.4, 3]; // seconds of each made-up line
  function play(script = SAMPLE_SCRIPT) {
    const { turns } = parseScript(script);
    let n = 0;
    player = createConversation({
      turns,
      make: async () => ({ ok: true, body: { id: `line${n}`, ...demoTrack(lengths[n++ % lengths.length]) } }),
      open: (track) => {
        const c = { t: 0, end: track.duration, done: null };
        return { clock: { time: () => c.t, playing: () => c.t >= 0 && c.t < c.end }, play: () => { now = c; return new Promise((r) => { c.done = r; }); }, stop: () => c.done?.() };
      },
      sleep: async () => {},
      gap: 0,
    });
    player.start().then(() => { player = null; });
  }
  function step(dt) {
    if (now) { now.t += dt; if (now.t >= now.end) { const c = now; now = null; c.done(); } }
    scene.update(player?.tick(dt) ?? null, player?.who ?? null);
    male.update(dt); female.update(dt);
  }
  $('play').onclick = () => play();
  let last = performance.now(), running = true;
  requestAnimationFrame(function loop(t) { if (!running) return; requestAnimationFrame(loop); step(Math.min(0.1, (t - last) / 1000)); last = t; stage.render(); });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  window.pairTest = {
    stage, male, female, scene, play, step,
    /** Moves the made-up conversation on by `seconds` in steps of 1/30 s, letting the player start each line. */
    async run(seconds) { for (let i = 0; i < Math.round(seconds * 30); i++) { step(1 / 30); await settle(); } },
    get line() { return player?.index ?? -1; },
    pause() { running = false; }, draw() { stage.render(); },
  };
}
start().catch((e) => { $('message').textContent = `Could not load the bodies: ${e.message}`; console.error(e); });
