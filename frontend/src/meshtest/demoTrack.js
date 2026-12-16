// A made-up speech track in the same shape as the backend's /api/speech answer, for testing the mouth without sound.
// About three syllables a second with pauses; each syllable is "aa", "oo" or "ee".
export function demoTrack(seconds = 6, frame_ms = 25) {
  const n = Math.round((seconds * 1000) / frame_ms);
  const envelope = new Array(n).fill(0), shapes = new Array(n).fill(0), beats = [];
  const peaks = [0.9, 0.55, 0.75, 0.4, 1, 0.6, 0.8], kinds = [1, 2, 3, 1, 2, 1, 3];
  for (let i = 0, t = 0.2; t < seconds - 0.3; i++) {
    const len = 0.22 + 0.05 * (i % 3);
    for (let f = Math.floor((t * 1000) / frame_ms); f < Math.min(n, ((t + len) * 1000) / frame_ms); f++) {
      const x = ((f * frame_ms) / 1000 - t) / len;
      envelope[f] = Math.max(0, Math.sin(Math.PI * x)) * peaks[i % 7];
      shapes[f] = kinds[i % 7];
    }
    if (i % 7 === 4) beats.push({ t: t + len / 2, kind: 'emphasis', strength: 0.9 });
    t += len + (i % 7 === 6 ? 0.45 : 0.06);
  }
  return { frame_ms, envelope, shapes, beats, duration: seconds };
}
