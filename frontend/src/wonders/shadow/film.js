// The last seconds of one's shadow (docs/SECOND_SHADOW.md), so that it can do them again when it has come loose. Of a camera's outline (numbers), or of the avatar (drawn once more, small and white). Kept only in memory and only while one plays.
import * as THREE from 'three';
import { H, W } from './outline.js';

const LONG = 48, EVERY = 1 / 12, LAYER = 7; // pictures kept; seconds between two
const FRAME = { left: -1, right: 1, top: 2.4, bottom: 0 }; // what of the avatar's place is in the picture, in metres
export const WIDE = FRAME.right - FRAME.left, TALL = FRAME.top - FRAME.bottom;

function ring(make) {
  const all = []; let at = -1, count = 0, due = 0; return {
    all, /** the next picture to fill, when it is time for one */ next(dt) { if ((due -= dt) > 0) return null; due = EVERY; at = (at + 1) % LONG; count = Math.min(LONG, count + 1); return (all[at] ??= make()); },
    /** The picture of `ago` seconds before the last. */
    before(ago) { if (!count) return null; const n = Math.min(count - 1, Math.max(0, Math.round(ago / EVERY))); return all[(at - n + LONG) % LONG]; }, get long() { return count * EVERY; }, clear() { at = -1; count = 0; due = 0; },
  };
}
const tidy = (tex) => { tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; return tex; };

/** Of a camera's outlines: put (mask, head) */
export function outlineFilm() {
  const make = () => ({ tex: tidy(new THREE.DataTexture(new Uint8Array(W * H), W, H, THREE.RedFormat)), head: [0.5, 0.8] }), film = ring(make), live = make();
  const fill = (to, mask, head) => { for (let y = 0; y < H; y++) to.tex.image.data.set(mask.subarray(y * W, (y + 1) * W), (H - 1 - y) * W); to.tex.needsUpdate = true; if (head) to.head = [head[0], 1 - head[1]]; };
  return { live, film, put(mask, head, dt, keep) { fill(live, mask, head); const f = keep ? film.next(dt) : null; if (f) fill(f, mask, head ?? live.head); }, dispose() { for (const f of [live, ...film.all]) f.tex.dispose(); } };
}
/** Of the avatar: shoot (renderer, scene, avatar, dt, keep) draws it, nothing else, from where the lantern is. head: where its head is in the world */
export function avatarFilm() {
  const make = () => { const rt = new THREE.WebGLRenderTarget(4 * W, 4 * H, { depthBuffer: false, format: THREE.RedFormat }); tidy(rt.texture); return { rt, tex: rt.texture, head: [0.5, 0.72] }; }, film = ring(make), live = make();
  const eye = new THREE.OrthographicCamera(FRAME.left, FRAME.right, FRAME.top, FRAME.bottom, 0.1, 12), white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false }), clear = new THREE.Color(), box = new THREE.Vector4(); eye.layers.set(LAYER);
  return {
    live, film,
    shoot(renderer, scene, avatar, dt, keep, head) {
      const o = avatar.object3d, touched = [], x = o.position.x; o.traverse((m) => { if ((m.isMesh || m.isPoints) && !m.layers.isEnabled(LAYER)) { m.layers.enable(LAYER); touched.push(m); } }); eye.position.set(x, 0, 6);
      const was = { target: renderer.getRenderTarget(), over: scene.overrideMaterial, back: scene.background, alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate }; renderer.getClearColor(clear); renderer.getViewport(box); scene.overrideMaterial = white; scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0);
      const to = [live], f = keep ? film.next(dt) : null; if (f) to.push(f);
      try { for (const t of to) { renderer.setRenderTarget(t.rt); renderer.clear(); renderer.render(scene, eye); t.head = [(head.x - x - FRAME.left) / WIDE, (head.y - FRAME.bottom) / TALL]; } } finally { renderer.setRenderTarget(was.target); renderer.setViewport(box); renderer.setClearColor(clear, was.alpha); scene.overrideMaterial = was.over; scene.background = was.back; renderer.shadowMap.autoUpdate = was.shadows; touched.forEach((m) => m.layers.disable(LAYER)); }
    },
    dispose() { for (const f of [live, ...film.all]) f.rt.dispose(); white.dispose(); },
  };
}
