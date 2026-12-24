// A voice message: records from the microphone while asked to, and gives it back as base64. The microphone is on only meanwhile.
import { LONGEST } from './together.js';

export async function recordNote({ deviceId = '', onStop }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(deviceId && { deviceId }) } });
  const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 }), parts = [], began = performance.now();
  let keep = true;
  rec.ondataavailable = (e) => parts.push(e.data);
  rec.onstop = async () => {
    clearTimeout(end); stream.getTracks().forEach((t) => t.stop());
    const seconds = (performance.now() - began) / 1000;
    if (!keep || seconds < 0.5) { onStop(null); return; }
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    onStop({ mime, seconds, data: btoa(s) });
  };
  rec.start();
  const end = setTimeout(() => rec.state === 'recording' && rec.stop(), LONGEST * 1000);
  return { /** send: false throws it away. */ stop(send = true) { keep = send; if (rec.state === 'recording') rec.stop(); } };
}
/** Something the page can play; free() it afterwards. */
export function playable({ mime, data }) {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: mime })), audio = new Audio(url);
  return { audio, free() { audio.pause(); URL.revokeObjectURL(url); } };
}
