// The camera for one's own shadow (docs/SECOND_SHADOW.md): asked for only on the button. Its picture is made tiny, read here for the outline, and forgotten; nothing is kept or sent.
import { H, W, createOutline } from './outline.js';

const EVERY = 80, STEADY = 25; // milliseconds between two readings; tries until we say that the picture does not stand still
/** onLearn ('more' | 'moved' | 'ready'), onRead ({ mask, much, head, moved }, seconds) -> { video, learn () begins anew with the empty picture, stop () } */
export async function openCamera({ onLearn, onRead, media = navigator.mediaDevices, onEnd = () => {} }) {
  if (!media?.getUserMedia) throw new Error('no camera');
  const stream = await media.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }), video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream }); let on = true, timer = 0, learning = false, tries = 0, last = 0;
  const stop = () => { on = false; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; }; for (const t of stream.getTracks()) t.addEventListener?.('ended', () => { if (on) { stop(); onEnd(); } });
  try { await video.play(); } catch (e) { stop(); throw e; }
  const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = small.getContext('2d', { willReadFrequently: true }), outline = createOutline(); g.translate(W, 0); g.scale(-1, 1); // as in a mirror
  function look() {
    if (!on) return; const now = performance.now(); if (video.videoWidth) { const s = Math.min(video.videoWidth / W, video.videoHeight / H), w = s * W, h = s * H; g.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, W, H); const p = g.getImageData(0, 0, W, H).data; if (learning) { const r = outline.learn(p); if (r === 'ready') learning = false; if (r !== 'moved' || ++tries % STEADY === 0) onLearn(r); } else if (outline.ready) onRead(outline.read(p), Math.min(0.3, (now - last) / 1000)); } last = now; timer = setTimeout(look, Math.max(0, EVERY - (performance.now() - now)));
  }
  look(); return { video, learn() { outline.forget(); tries = 0; learning = true; }, stop };
}
