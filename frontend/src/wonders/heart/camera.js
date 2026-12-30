// The camera under a fingertip (docs/HEARTBEAT_DOOR.md): asked for only on the button; the back one, with its lamp on where the phone lets a page do that. Its picture is made tiny, read here for how bright it is, and forgotten. Nothing is kept or sent.
import { createPulse, look } from './pulse.js';

const W = 24, H = 18;
/** onRead (what pulse.js put gives), some 30 times a second. -> { lamp: whether it is on, stop () }; throws when there is no camera or it is refused. */
export async function openFinger({ onRead, media = navigator.mediaDevices, onEnd = () => {} }) {
  if (!media?.getUserMedia) throw new Error('no camera');
  const stream = await media.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30 } } }), video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream }), track = stream.getVideoTracks()[0]; let on = true, frame = 0, timer = 0;
  const stop = () => { on = false; clearTimeout(timer); if (frame) video.cancelVideoFrameCallback?.(frame); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; }; track.addEventListener?.('ended', () => { if (on) { stop(); onEnd(); } });
  try { await video.play(); } catch (e) { stop(); throw e; }
  let lamp = false; try { if (track.getCapabilities?.().torch) { await track.applyConstraints({ advanced: [{ torch: true }] }); lamp = true; } } catch { /* without its lamp: a bright room does it too */ } if (!on) throw new Error('stopped');
  const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = small.getContext('2d', { willReadFrequently: true }), pulse = createPulse();
  const next = () => { if (!on) return; if (video.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(read); else timer = setTimeout(read, 33); };
  function read() { if (!on) return; if (video.videoWidth) { g.drawImage(video, 0, 0, W, H); onRead(pulse.put(look(g.getImageData(0, 0, W, H).data), performance.now() / 1000)); } next(); }
  next(); return { lamp, stop };
}
