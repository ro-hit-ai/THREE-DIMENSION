// One's hand before the camera, for pointing (docs/GRAVITY_RING.md): asked for only when the player presses the button. The pictures are read on this device by the hand tracker the Magic Mirror has, and never kept or sent.
import { loadHandAside } from '../../mirror/tracker.js';
import { createPinch } from './pinch.js';

const EVERY = 70; // milliseconds between two readings
/** reader: what is made of the hand's points, createPinch() or the like. onRead (what it says, here { seen, pinched, to }) -> { video, stop () }; throws when there is no camera, it is refused, or the tracker cannot start. */
export async function openHand({ onRead, media = navigator.mediaDevices, load = loadHandAside, reader = createPinch() }) {
  if (!media?.getUserMedia) throw new Error('no camera');
  const stream = await media.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } } }); let on = true, tracker = null, timer = 0;
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream }), stop = () => { on = false; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; tracker?.close(); };
  try { await video.play(); tracker = await load(); } catch (e) { stop(); throw e; }
  async function look() { if (!on) return; const t = performance.now(); try { if (video.videoWidth) { const hand = await tracker.read(video, t); if (on) onRead(reader.read(hand, video.videoWidth / video.videoHeight)); } } catch (e) { console.warn('hand', e); } if (on) timer = setTimeout(look, Math.max(0, EVERY - (performance.now() - t))); }
  if (on) look(); return { video, stop };
}
