// Drawing a spell in the air with one's hand before the camera (docs/SPELL_ACADEMY.md): thumb and first finger together are the pen down, apart the pen up. Asked for only on the button; the pictures are read on this device by the hand tracker
// the Magic Mirror already has, and never kept or sent.
import { loadHandAside } from '../../mirror/tracker.js';
import { createPen } from './pen.js';

const EVERY = 50; // milliseconds between two readings
/** onRead (what the pen gives) -> { video, stop () }; throws when there is no camera, it is refused, or the tracker cannot start. */
export async function openPen({ onRead, media = navigator.mediaDevices, load = loadHandAside }) {
  if (!media?.getUserMedia) throw new Error('no camera');
  const stream = await media.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } } }); let on = true, tracker = null, timer = 0;
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream }), stop = () => { on = false; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; tracker?.close(); };
  try { await video.play(); tracker = await load(); } catch (e) { stop(); throw e; }
  const pen = createPen(); async function look() { if (!on) return; const t = performance.now(); try { if (video.videoWidth) { const hand = await tracker.read(video, t); if (on) onRead(pen.read(hand, video.videoWidth / video.videoHeight)); } } catch (e) { console.warn('spells: hand', e); } if (on) timer = setTimeout(look, Math.max(0, EVERY - (performance.now() - t))); }
  if (on) look(); return { video, stop };
}
