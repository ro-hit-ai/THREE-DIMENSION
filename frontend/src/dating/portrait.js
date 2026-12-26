// Draws the avatars on the dating cards: one body of each kind is kept beside the stage, in a small scene of its own, and dressed as whoever is asked
// for. The page has one 3D picture (the stage), so a card is drawn there, copied, and the stage drawn again before the browser shows anything.
import * as THREE from 'three';
import { createAvatar, createStyledAvatar } from '../avatar/index.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { createDrawing } from '../avatar/drawing.js';
import { clothesHere } from '../avatar/outfit.js';
import { addStudioLights } from '../studio.js';
import { lookToAvatar } from './look.js';

const VIEWS = { // y: what is in the middle, at standard height; tall: how much shows (metres); wide: width / height
  card: { y: 1.43, tall: 0.98, wide: 1.6, w: 960, h: 600 },
  face: { y: 1.64, tall: 0.46, wide: 1, w: 144, h: 144 },
};
const FOV = 24, KEPT = 80; // degrees; pictures kept

function backdrop(hue) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 320; c.height = 200;
  const f = g.createRadialGradient(160, 80, 0, 160, 80, 210);
  f.addColorStop(0, `hsl(${hue} 32% 62%)`); f.addColorStop(1, `hsl(${hue} 38% 24%)`);
  g.fillStyle = f; g.fillRect(0, 0, 320, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** @param stage createStage's; reducedMotion () -> boolean */
export function createPortraits({ stage, reducedMotion = () => false }) {
  const { renderer } = stage, bodies = {}, kept = new Map(), camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.05, 20), size = new THREE.Vector2();
  let scene = null, lamps = null, drawing = null, on = null, room = 1, stirred = false, line = Promise.resolve();

  const build = {
    male: async (spec) => createAvatar(buildMaleRig(await loadMaleBody(), { renderer, spec })),
    female: async (spec) => createAvatar(buildFemaleRig(await loadFemaleBody(), { renderer, spec })),
    styled: async (spec) => createStyledAvatar(spec),
  };
  /** One after the other: there is one body of each kind. */
  const queue = (job) => { const p = line.then(job); line = p.catch(() => {}); return p; };

  /** The body for a look, ready to be drawn. The first of its kind takes seconds, so it is waited for outside the queue: one that is ready can go on. */
  function body(a) {
    if (!scene) { scene = new THREE.Scene(); scene.environment = stage.scene.environment; scene.environmentIntensity = stage.scene.environmentIntensity; lamps = addStudioLights(scene); drawing = createDrawing(scene); }
    return bodies[a.kind] ??= build[a.kind](a.spec).then(async (avatar) => {
      scene.add(avatar.object3d); drawing.prepare(); scene.remove(avatar.object3d); // before the shaders are made, or they would be made twice
      await renderer.compileAsync(avatar.object3d, camera, scene).catch(() => {});
      return avatar;
    }).catch((e) => { delete bodies[a.kind]; throw e; });
  }
  async function dress(a, hue, name = stage.drawing.name) {
    const avatar = await body(a);
    drawing.set(name); lamps.setLook(name); // realistic or stylized, as the stage
    if (on !== avatar) { if (on) scene.remove(on.object3d); scene.add(avatar.object3d); on = avatar; }
    avatar.applySpec(a.spec); avatar.wear(a.wear); avatar.object3d.rotation.y = 0.16;
    if (scene.userData.hue !== hue) { scene.background?.dispose(); scene.background = backdrop(hue); scene.userData.hue = hue; }
    room = a.kind === 'styled' || a.wear.hat !== 'none' ? 1.2 : 1; // his large head, or a hat, needs more above
    for (let i = stirred ? 45 : 12; i > 0; i--) avatar.update(1 / 30); // hair and clothes come to rest, and arms after a wave
    stirred = false;
    drawing.prepare(); // what is new in hair and clothes
    await renderer.compileAsync(scene, camera).catch(() => {}); // the graphics chip gets ready while the page goes on
    return avatar;
  }
  /** Draws what is dressed into a canvas, and the stage back. */
  function shoot(canvas, view) {
    const v = VIEWS[view], k = on.viewScale || 1, tall = v.tall * room, y = (v.y + (tall - v.tall) * 0.3) * k;
    renderer.getSize(size);
    const r = renderer.getPixelRatio(), w = Math.min(size.x, size.y * v.wide), h = w / v.wide, W = Math.floor(w * r), H = Math.floor(h * r), high = renderer.domElement.height;
    camera.aspect = v.wide; camera.updateProjectionMatrix();
    camera.position.set(0, y + 0.03, tall / 2 / Math.tan((FOV * Math.PI) / 360)); camera.lookAt(0, y, 0); camera.updateMatrixWorld();
    try {
      renderer.setViewport(0, 0, w, h);
      renderer.render(scene, camera);
      canvas.getContext('2d').drawImage(renderer.domElement, 0, high - H + 1, W - 1, H - 1, 0, 0, // whole pixels: no edge of the stage
         canvas.width, canvas.height);
    } finally {
      renderer.setViewport(0, 0, size.x, size.y);
      renderer.render(stage.scene, stage.camera);
    }
  }
  const blank = (view) => Object.assign(document.createElement('canvas'), { width: VIEWS[view].w, height: VIEWS[view].h });

  return {
    /** A picture (data URL) of someone's avatar: view 'card' or 'face'. null when there is no avatar to show. */
    async picture(look, hue, view = 'card') {
      const name = stage.drawing.name, key = JSON.stringify([look, hue, name]); // drawn as it is named, also when the stage is switched before its turn comes
      if (!kept.has(key)) {
        if (kept.size >= KEPT) kept.delete(kept.keys().next().value);
        const a = lookToAvatar(look);
        kept.set(key, !a ? Promise.resolve(null) : Promise.all([clothesHere(a.kind, a.wear), body(a)]).then(([whole]) => queue(async () => {
          await dress(a, hue, name);
          const out = {};
          for (const view of Object.keys(VIEWS)) { const c = blank(view); shoot(c, view); out[view] = c.toDataURL('image/webp', 0.9); }
          if (!whole) kept.delete(key); // the sewn clothes did not come: the next one who asks gets a new picture
          await new Promise((r) => setTimeout(r)); // several in a row leave the page time to answer
          return out;
        })).catch((e) => { kept.delete(key); throw e; }));
      }
      return (await kept.get(key))?.[view] ?? null;
    },
    /**
     * The avatar comes alive in a canvas on the page. job: start(avatar) (false: not any more), then step(dt, avatar) about 30 times a second until it
     * says false. Ends when the canvas leaves the page. With reduced motion nothing moves and nothing is called.
     */
    async live(look, hue, canvas, job) {
      const a = lookToAvatar(look);
      if (!a || reducedMotion()) return;
      await Promise.all([clothesHere(a.kind, a.wear), body(a)]);
      await queue(() => act(a, hue, canvas, job));
    },
  };

  async function act(a, hue, canvas, job) {
    if (!canvas.isConnected) return;
    const avatar = await dress(a, hue);
    if (!canvas.isConnected || job.start(avatar) === false) return;
    stirred = true;
    await new Promise((resolve, reject) => {
      let last = performance.now();
      const step = (now) => {
        try {
          const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
          if (dt < 0.03) { requestAnimationFrame(step); return; }
          last = now;
          if (!canvas.isConnected || !job.step(dt, avatar)) { avatar.stop?.(); resolve(); return; }
          avatar.update(dt); shoot(canvas, 'card');
          requestAnimationFrame(step);
        } catch (e) { reject(e); }
      };
      requestAnimationFrame(step);
    });
  }
}
