// The music at the club while two dance (doing.js): made here from plain tones, so there is no file, nothing is downloaded and nobody else's song is used.
// `notesOf(name, beat)` says what is played on a beat (no sound card needed, so the tests can read it); createDanceMusic plays it in step with the dance's clock.
const BEATS = { lively: 0.5, slow: 1 }; // seconds; avatar/dance.js moves to the same (BEAT; the slow sway takes four)
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const CHORDS = { lively: [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]], slow: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]] };
const TUNE = [72, null, 69, 71, 72, null, 76, null, 74, null, 71, null, 67, null, 69, null];

/** -> [{ kind: 'kick' | 'hat' | 'clap' | 'bass' | 'chord' | 'bell', at: beats after this one, notes, long: seconds }] */
export function notesOf(name, beat) {
  const chord = CHORDS[name][Math.floor(beat / 4) % 4], on = beat % 4;
  if (name === 'slow') return [...(on === 0 ? [{ kind: 'pad', at: 0, notes: chord, long: 4.4 }, { kind: 'bass', at: 0, notes: [chord[0] - 12], long: 2.4 }] : []), ...(on === 2 ? [{ kind: 'bass', at: 0, notes: [chord[0] - 5], long: 1.6 }] : []), ...[0, 0.5].map((at) => ({ kind: 'bell', at, notes: [chord[(on * 2 + at * 2) % 4] + 12], long: 1.4 })), ...(on % 2 ? [{ kind: 'hat', at: 0, long: 0.09 }] : [])];
  const high = beat >= 16 ? TUNE[beat % 16] : null; // the tune comes in after four bars
  return [{ kind: 'kick', at: 0, long: 0.2 }, { kind: 'hat', at: 0.5, long: 0.05 }, ...(on % 2 ? [{ kind: 'clap', at: 0, long: 0.12 }] : []), { kind: 'bass', at: 0.5, notes: [chord[0] - 12], long: 0.2 }, ...(on === 0 || on === 2 ? [{ kind: 'chord', at: on ? 0.5 : 0, notes: chord, long: 0.28 }] : []), ...(high ? [{ kind: 'bell', at: 0, notes: [high], long: 0.4 }] : [])];
}

/** @param volume 0 to 1: quiet enough to talk over */
export function createDanceMusic({ volume = 0.16, make = () => new (window.AudioContext ?? window.webkitAudioContext)() } = {}) {
  let ctx = null, out = null, noise = null, name = null, next = 0, failed = false;
  function open() {
    if (ctx || failed) return !!ctx;
    try { ctx = make(); noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { failed = true; ctx = null; } // no sound here: they dance without
    return !!ctx;
  }
  function shape(t, loud, long, soft = 0.005) { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + long); g.connect(out); return g; }
  function tone(type, f, t, long, loud, { to = null, soft, cut = 0 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + long * 0.7);
    let end = shape(t, loud, long, soft); if (cut) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; l.connect(end); end = l; } o.connect(end); o.start(t); o.stop(t + long + 0.02);
  }
  function hiss(t, long, loud, from) { const s = ctx.createBufferSource(), h = ctx.createBiquadFilter(); s.buffer = noise; h.type = 'highpass'; h.frequency.value = from; s.connect(h); h.connect(shape(t, loud, long, 0.002)); s.start(t); s.stop(t + long + 0.02); }
  function sound({ kind, notes = [], long }, t) {
    if (kind === 'kick') tone('sine', 130, t, long, 0.9, { to: 45 }); else if (kind === 'hat') hiss(t, long, 0.12, 7000); else if (kind === 'clap') hiss(t, long, 0.3, 1500);
    for (const n of notes) { if (kind === 'bass') tone('triangle', hz(n), t, long, 0.5, { soft: 0.02 }); else if (kind === 'chord') tone('sawtooth', hz(n), t, long, 0.12, { cut: 1500 }); else if (kind === 'pad') tone('triangle', hz(n), t, long, 0.16, { soft: 0.9, cut: 1200 }); else if (kind === 'bell') tone('sine', hz(n), t, long, 0.2, { soft: 0.01 }); }
  }
  const api = {
    get playing() { return name; },
    /** Every frame. dance: 'slow' | 'lively' | null; clock: seconds since it began. What sounds soon is given to the sound card a little ahead, so a slow picture does not make it stumble. */
    tick(dance, clock = 0) {
      if (dance !== name) { api.stop(); if (!dance || !open()) return; name = dance; next = Math.ceil(clock / BEATS[name]); out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination); ctx.resume?.()?.catch?.(() => {}); }
      if (!name || ctx.state === 'suspended') { if (name) next = Math.ceil(clock / BEATS[name]); return; }
      const b = BEATS[name]; if (next * b < clock - b) next = Math.ceil(clock / b); // the page was away
      for (; next * b < clock + 0.35; next++) for (const n of notesOf(name, next)) sound(n, ctx.currentTime + Math.max(0, (next + n.at) * b - clock));
    },
    stop() { if (out) { const o = out, t = ctx.currentTime; o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0.0001, t + 0.25); setTimeout(() => o.disconnect(), 5000); out = null; } name = null; },
  };
  return api;
}
