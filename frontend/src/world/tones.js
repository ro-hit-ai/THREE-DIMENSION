// Music made here from plain tones, for the club (danceMusic.js) and the car (carMusic.js): no file, nothing is downloaded and nobody else's song is used.
// createPlayer plays what `notesOf(name, beat)` says, in step with a clock: [{ kind, at: beats after this one, notes: [as on a piano, 60 is the middle C], long: seconds }].
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** What sounds how: a tone of each note (wave, loud, soft: seconds it takes to come, cut: nothing above this), a drum (from one height to another), and hiss above a height. */
export const KINDS = {
  kick: { drum: [130, 45], loud: 0.9 }, hat: { hiss: 7000, loud: 0.12 }, clap: { hiss: 1500, loud: 0.3 }, brush: { hiss: 3200, loud: 0.1 },
  low: { drum: [88, 132], loud: 0.55 }, high: { drum: [420, 392], loud: 0.24, hiss: 4500 }, // the two drums of a tabla
  bass: { wave: 'triangle', loud: 0.5, soft: 0.02 }, chord: { wave: 'sawtooth', loud: 0.12, cut: 1500 }, pad: { wave: 'triangle', loud: 0.16, soft: 0.9, cut: 1200 }, bell: { wave: 'sine', loud: 0.2, soft: 0.01 },
  keys: { wave: 'triangle', loud: 0.13, soft: 0.012, cut: 1800 }, string: { wave: 'sawtooth', loud: 0.15, cut: 2200 }, drone: { wave: 'sawtooth', loud: 0.05, soft: 0.5, cut: 700 },
};

/** @param beats { name: seconds between two beats }; volume 0 to 1 */
export function createPlayer({ beats, notesOf, volume, make = () => new (window.AudioContext ?? window.webkitAudioContext)() }) {
  let ctx = null, out = null, noise = null, name = null, next = 0, failed = false, level = 1;
  function open() {
    if (ctx || failed) return !!ctx;
    try { ctx = make(); noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { failed = true; ctx = null; } // no sound here: it stays quiet
    return !!ctx;
  }
  function shape(t, loud, long, soft = 0.005) { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + long); g.connect(out); return g; }
  function tone(type, f, t, long, loud, { to = null, soft, cut = 0 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + long * 0.7);
    let end = shape(t, loud, long, soft); if (cut) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; l.connect(end); end = l; } o.connect(end); o.start(t); o.stop(t + long + 0.02);
  }
  function hiss(t, long, loud, from) { const s = ctx.createBufferSource(), h = ctx.createBiquadFilter(); s.buffer = noise; h.type = 'highpass'; h.frequency.value = from; s.connect(h); h.connect(shape(t, loud, long, 0.002)); s.start(t); s.stop(t + long + 0.02); }
  function sound({ kind, notes = [], long }, t) {
    const k = KINDS[kind]; if (k.drum) tone('sine', k.drum[0], t, long, k.loud, { to: k.drum[1] }); if (k.hiss) hiss(t, k.drum ? 0.03 : long, k.drum ? 0.08 : k.loud, k.hiss);
    if (k.wave) for (const n of notes) tone(k.wave, hz(n), t, long, k.loud, k);
  }
  const api = {
    get playing() { return name; },
    /** Whether it can be heard: a browser holds the sound back until the page is touched. */
    get ready() { return !!ctx && ctx.state !== 'suspended'; },
    /** Every frame. what: one of the names, or null; clock: seconds since it began; loud: 0 to 1, for a while quieter. What sounds soon is given to the sound card a little ahead, so a slow picture does not make it stumble. */
    tick(what, clock = 0, loud = 1) {
      if (what !== name) { api.stop(); if (!what || !open()) return; name = what; level = loud; next = Math.ceil(clock / beats[name]); out = ctx.createGain(); out.gain.value = volume * loud; out.connect(ctx.destination); ctx.resume?.()?.catch?.(() => {}); }
      if (name && Math.abs(loud - level) > 0.004) { level = loud; const t = ctx.currentTime; out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(Math.max(0.0001, volume * loud), t + 0.25); }
      if (!name || ctx.state === 'suspended') { if (name) next = Math.ceil(clock / beats[name]); return; }
      const b = beats[name]; if (next * b < clock - b) next = Math.ceil(clock / b); // the page was away
      for (; next * b < clock + 0.35; next++) for (const n of notesOf(name, next)) sound(n, ctx.currentTime + Math.max(0, (next + n.at) * b - clock));
    },
    stop() { if (out) { const o = out, t = ctx.currentTime; o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0.0001, t + 0.25); setTimeout(() => o.disconnect(), 5000); out = null; } name = null; },
  };
  return api;
}
