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

const breath = () => new Promise((r) => setTimeout(r));
/** A look put on a piece at a time, so the page can answer in between: the body, then the face, then the hair. Each takes a few tenths of a second on a laptop. */
export const inSteps = (spec) => { const bare = { ...spec, hair_style: 'bald', facial_hair: 'none' }; return [{ ...bare, ready_face: '' }, bare, spec]; };
/** The pictures of what is in the scene that the graphics chip does not have yet, also those only the shaders know. */
export function unsent(renderer, scene) {
  const all = new Set(), add = (t) => { if (t?.isTexture && !t.isRenderTargetTexture && t.version > 0 && renderer.properties.get(t).__version !== t.version) all.add(t); };
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) add(v); for (const u of Object.values(renderer.properties.get(m).uniforms ?? {})) add(u?.value); } });
  return [...all];
}
/** Resolves when the graphics chip has done all it was given; the page goes on meanwhile. */
async function chipDone(gl) {
  const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  try {
    for (;;) { await new Promise((r) => setTimeout(r, 8)); const s = gl.clientWaitSync(done, 0, 0); if (gl.isContextLost() || s === gl.WAIT_FAILED) throw new Error('the graphics chip stopped'); if (s !== gl.TIMEOUT_EXPIRED) return; }
  } finally { gl.deleteSync(done); }
}
/** Gives one picture to the graphics chip, once it is free: just after the page came it is busy for seconds, and the page would wait for it. A file is unpacked in the background first; the chip would have it unpacked on the spot, and the page would wait. */
async function sendOne(renderer, t) {
  await chipDone(renderer.getContext());
  const { source } = t, file = source.data, flip = t.flipY; let open = null;
  if (typeof HTMLImageElement !== 'undefined' && file instanceof HTMLImageElement) open = await createImageBitmap(file, { imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: t.premultiplyAlpha ? 'premultiply' : 'none', colorSpaceConversion: 'none' }).catch(() => null);
  try { if (open) { source.data = open; t.flipY = false; } renderer.initTexture(t); } finally { if (open) { source.data = file; t.flipY = flip; open.close(); } } // the file stays: other code reads it
}
/** The lower left w x h pixels of what was just drawn on the page's 3D picture, lowest row first, without waiting for the graphics chip: they are asked for now and taken when it is done. */
async function fetchPixels(gl, w, h) {
  const buffer = gl.createBuffer(), data = new Uint8ClampedArray(w * h * 4);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, data.length, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  try {
    await chipDone(gl);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  } finally { gl.deleteBuffer(buffer); }
  return { w, h, data };
}

/** @param stage createStage's; reducedMotion () -> boolean */
export function createPortraits({ stage, reducedMotion = () => false }) {
  const { renderer } = stage, bodies = {}, kept = new Map(), camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.05, 20), size = new THREE.Vector2();
  let scene = null, lamps = null, drawing = null, on = null, room = 1, stirred = false, line = Promise.resolve();

  const send = async (textures) => { for (const t of textures) { await sendOne(renderer, t); await breath(); } }; // one by one: all at once they froze the page for over a second
  const sent = async (loaded) => { await send(Object.values(loaded.textures).filter((t) => t?.isTexture)); return loaded; };
  const build = {
    male: async (spec) => createAvatar(buildMaleRig(await sent(await loadMaleBody()), { renderer, spec })),
    female: async (spec) => createAvatar(buildFemaleRig(await sent(await loadFemaleBody()), { renderer, spec })),
    styled: async (spec) => createStyledAvatar(spec),
  };
  /** One after the other: there is one body of each kind. */
  const queue = (job) => { const p = line.then(job); line = p.catch(() => {}); return p; };

  /** The body for a look, ready to be drawn. The first of its kind takes seconds, so it is waited for outside the queue: one that is ready can go on. */
  function body(a) {
    if (!scene) { scene = new THREE.Scene(); scene.environment = stage.scene.environment; scene.environmentIntensity = stage.scene.environmentIntensity; lamps = addStudioLights(scene); drawing = createDrawing(scene); }
    return bodies[a.kind] ??= build[a.kind](inSteps(a.spec)[0]).then(async (avatar) => {
      await breath();
      scene.add(avatar.object3d); drawing.prepare(); scene.remove(avatar.object3d); // before the shaders are made, or they would be made twice
      await renderer.compileAsync(avatar.object3d, camera, scene).catch(() => {});
      return avatar;
    }).catch((e) => { delete bodies[a.kind]; throw e; });
  }
  async function dress(a, hue, name = stage.drawing.name) {
    const avatar = await body(a);
    drawing.set(name); lamps.setLook(name); // realistic or stylized, as the stage
    if (on !== avatar) { if (on) scene.remove(on.object3d); scene.add(avatar.object3d); on = avatar; }
    for (const s of inSteps(a.spec)) { avatar.applySpec(s); await breath(); }
    avatar.wear(a.wear); avatar.object3d.rotation.y = 0.16; await breath();
    if (scene.userData.hue !== hue) { scene.background?.dispose(); scene.background = backdrop(hue); scene.userData.hue = hue; }
    room = a.kind === 'styled' || a.wear.hat !== 'none' ? 1.2 : 1; // his large head, or a hat, needs more above
    for (let i = stirred ? 45 : 12; i > 0; i--) avatar.update(1 / 30); // hair and clothes come to rest, and arms after a wave
    stirred = false;
    await breath(); drawing.prepare(); // what is new in hair and clothes
    await renderer.compileAsync(scene, camera).catch(() => {}); // the graphics chip gets ready while the page goes on
    await send(unsent(renderer, scene));
    return avatar;
  }
  /** Draws what is dressed on the page's one 3D picture, does copy (its height, the part that was drawn: from the lower left, W x H), and the stage back. */
  function shoot(view, copy) {
    const v = VIEWS[view], k = on.viewScale || 1, tall = v.tall * room, y = (v.y + (tall - v.tall) * 0.3) * k;
    renderer.getSize(size);
    const r = renderer.getPixelRatio(), w = Math.min(size.x, size.y * v.wide), h = w / v.wide, W = Math.floor(w * r), H = Math.floor(h * r), high = renderer.domElement.height;
    camera.aspect = v.wide; camera.updateProjectionMatrix();
    camera.position.set(0, y + 0.03, tall / 2 / Math.tan((FOV * Math.PI) / 360)); camera.lookAt(0, y, 0); camera.updateMatrixWorld();
    try {
      renderer.setViewport(0, 0, w, h);
      renderer.render(scene, camera);
      return copy(high, W - 1, H - 1); // whole pixels: no edge of the stage
    } finally {
      renderer.setViewport(0, 0, size.x, size.y);
      if (!stage.covered) renderer.render(stage.scene, stage.camera);
    }
  }
  const onto = (canvas) => (high, w, h) => canvas.getContext('2d').drawImage(renderer.domElement, 0, high - h, w, h, 0, 0, canvas.width, canvas.height);
  /** The same as a picture that is kept (data URL). The page goes on while the graphics chip draws it and while it is packed: asked for at once it stood still for up to a second. */
  async function print(view) {
    const { w, h, data } = await shoot(view, (high, w, h) => fetchPixels(renderer.getContext(), w, h));
    const from = Object.assign(document.createElement('canvas'), { width: w, height: h }), to = Object.assign(document.createElement('canvas'), { width: VIEWS[view].w, height: VIEWS[view].h });
    from.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    const g = to.getContext('2d'); g.setTransform(1, 0, 0, -1, 0, to.height); g.drawImage(from, 0, 0, to.width, to.height); // the chip's first row is the lowest
    const blob = await new Promise((r) => to.toBlob(r, 'image/webp', 0.9)); if (!blob) throw new Error('the picture could not be packed');
    return new Promise((r, no) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
  }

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
          for (const view of Object.keys(VIEWS)) out[view] = await print(view);
          if (!whole) kept.delete(key); // the sewn clothes did not come: the next one who asks gets a new picture
          await breath(); // several in a row leave the page time to answer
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
          avatar.update(dt); shoot('card', onto(canvas));
          requestAnimationFrame(step);
        } catch (e) { reject(e); }
      };
      requestAnimationFrame(step);
    });
  }
}
