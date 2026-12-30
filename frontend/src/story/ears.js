// The microphone for blowing (docs/STORY.md): only how loud it is, only while the whistle is at the lips. Nothing is recorded, kept or sent. Without the browser's filters: they take a breath for noise.
import { createBlow } from './meeting.js';

/** -> { hear (dt) -> { much, blown }, stop () }, or null: there is none, or we may not. */
export async function openEars() {
  let stream = null, c = null;
  const stop = () => { stream?.getTracks().forEach((t) => t.stop()); c?.close?.()?.catch?.(() => {}); stream = c = null; };
  try {
    if (!navigator.mediaDevices?.getUserMedia) return null;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    c = new (window.AudioContext ?? window.webkitAudioContext)(); await c.resume?.();
    const node = c.createAnalyser(), blow = createBlow(); node.fftSize = 1024; const wave = new Float32Array(node.fftSize); c.createMediaStreamSource(stream).connect(node); // to nowhere: one does not hear oneself
    return { stop, hear(dt) { if (!c) return { much: 0, blown: false }; node.getFloatTimeDomainData(wave); let sum = 0; for (const v of wave) sum += v * v; return blow.hear(Math.sqrt(sum / wave.length), dt); } };
  } catch { stop(); return null; }
}
