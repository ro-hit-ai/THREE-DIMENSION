// What a story sounds like (docs/STORY.md): quiet music for each place, from plain tones like the car's radio (world/tones.js), and a few short sounds. No file, nothing downloaded, our own notes.
import { createPlayer } from '../world/tones.js';

export const BEATS = { night: 0.9, road: 0.44, storm: 0.38, ring: 0.52, home: 0.46, below: 1.15, free: 0.42, dawn: 0.8 }; // seconds
/** Which music a scene has. */
export const musicFor = (scene, picks = {}) => ({ call: 'night', crossing: 'road', flight: picks.way === 'storm' ? 'storm' : 'road', ring: 'ring', news: 'ring', below: 'below', noor: 'below', home: 'home', free: 'free', light: 'dawn', answer: 'below', dawn: 'dawn' })[scene] ?? 'night';

const MINOR = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]], BRIGHT = [[53, 57, 60], [48, 55, 64], [50, 57, 65], [55, 59, 62]]; // chords: a minor, F, C, G; F, C, d minor, G
const TUNE = [76, null, 74, 72, null, 69, 71, null, 72, 69, null, null, 67, null, 69, null], WALTZ = [69, 72, 76, 75, null, 72, 71, 74, 77, 76, null, null, 74, 77, 81, 80, null, 77, 76, 72, 68, 69, null, null];
const at = (list, i) => list[((i % list.length) + list.length) % list.length];
const pad = (notes, long) => ({ kind: 'pad', at: 0, notes, long }), bell = (n, long = 2.4, late = 0) => (n === null ? [] : [{ kind: 'bell', at: late, notes: [n], long }]);

/** What is played on a beat, as tones.js wants it. */
export function notesOf(name, beat) {
  const long = BEATS[name], bar8 = Math.floor(beat / 8);
  if (name === 'night') { const c = at(MINOR, bar8); return [...(beat % 8 === 0 ? [pad(c, 8 * long + 1)] : []), ...(beat % 2 === 0 && bar8 % 2 ? bell(at(TUNE, beat / 2)) : [])]; }
  if (name === 'road' || name === 'storm') {
    const storm = name === 'storm', c = at(storm ? MINOR : BRIGHT, bar8), out = [{ kind: 'keys', at: 0, notes: [c[at([0, 1, 2, 1], beat)] + 12], long: 0.5 }];
    if (beat % 8 === 0) out.push(pad(c, 8 * long + 0.8)); if (beat % 4 === 0) out.push({ kind: 'bass', at: 0, notes: [c[0] - 12], long: 1.2 }); if (storm ? beat % 2 === 1 : beat % 4 === 2) out.push({ kind: 'brush', at: 0, long: 0.12 }); if (storm && beat % 4 === 0) out.push({ kind: 'low', at: 0, long: 0.35 });
    if (!storm && beat % 4 === 0 && bar8 % 4 > 1) out.push(...bell(at(TUNE, beat / 4), 1.6)); return out;
  }
  if (name === 'ring' || name === 'home') { // a music box that has gone on without anybody
    const full = name === 'home', c = at([[57, 60, 64], [52, 56, 62], [50, 53, 57], [52, 56, 62]], Math.floor(beat / 6)), third = beat % 3, out = bell(at(WALTZ, beat), 1.8);
    if (third === 0) out.push({ kind: 'bass', at: 0, notes: [c[0] - 12], long: 1.1 }); else if (full) out.push({ kind: 'keys', at: 0, notes: c, long: 0.35 });
    if (beat % 6 === 0) out.push(pad(c, 6 * long + 0.8)); return out;
  }
  if (name === 'below') return [...(beat % 6 === 0 ? [pad(at([[45, 52, 57], [41, 48, 57]], beat / 6), 6 * long + 1.5)] : []), ...(beat % 6 === 4 ? bell(at([76, 71, 72, 64], (beat - 4) / 6), 3.5) : [])];
  const c = at(BRIGHT, bar8), quick = name === 'free'; // free, dawn
  return [...(beat % 8 === 0 ? [pad([...c, c[0] + 12], 8 * long + 1)] : []), ...(quick ? [{ kind: 'keys', at: 0, notes: [c[at([0, 2, 1, 2], beat)] + 12], long: 0.45 }] : []), ...(beat % 4 === 0 ? [{ kind: 'bass', at: 0, notes: [c[0] - 12], long: 1.5 }] : []), ...(beat % 2 === 0 ? bell(at(TUNE, beat / 2) === null ? null : at(TUNE, beat / 2), 2) : [])];
}

const KEEP = 'story-sound'; // 'off' stays off
export function createStorySound({ volume = 0.32, storage = globalThis.localStorage } = {}) {
  let ctx = null, off = false, clock = 0, last = null, noise = null; try { off = storage?.getItem(KEEP) === 'off'; } catch { /* no storage: on */ }
  const make = () => (ctx ??= new (window.AudioContext ?? window.webkitAudioContext)()), player = createPlayer({ beats: BEATS, notesOf, volume, make });
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  function tone(n, late, long, loud, { type = 'sine', to = null, cut = 0, soft = 0.01 } = {}) {
    const t = ctx.currentTime + late, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(hz(n), t); if (to !== null) o.frequency.exponentialRampToValueAtTime(hz(to), t + long);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + long); let end = g; if (cut) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; l.connect(g); end = l; }
    o.connect(end); g.connect(ctx.destination); o.start(t); o.stop(t + long + 0.05);
  }
  /** Breath: hiss below a height, that swells and goes. */
  function breath(late, long, loud, cut) {
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + late, s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; l.type = 'lowpass'; l.frequency.value = cut; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + long * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    s.connect(l).connect(g).connect(ctx.destination); s.start(t); s.stop(t + long + 0.05);
  }
  const roar = (loud) => { tone(38, 0, 2.2, 0.3 * loud, { type: 'sawtooth', to: 29, cut: 260, soft: 0.35 }); tone(45, 0.08, 1.7, 0.12 * loud, { type: 'sawtooth', to: 33, cut: 340, soft: 0.3 }); breath(0, 2.3, 0.4 * loud, 420); };
  const SOUNDS = {
    spark() { tone(81, 0, 0.7, 0.07); tone(88, 0.07, 0.9, 0.06); }, find() { tone(76, 0, 1.1, 0.08); }, lamp() { tone(64, 0, 1.8, 0.1); tone(71, 0.1, 1.8, 0.06); breath(0, 0.5, 0.05, 1800); },
    ring() { for (const late of [0, 1.7]) { tone(79, late, 0.5, 0.05); tone(84, late + 0.16, 0.7, 0.05); } }, radio() { breath(0, 1.4, 0.06, 5200); roar(0.4); }, roar() { roar(1); },
    breath() { breath(0, 1.5, 0.16, 520); breath(1.7, 1.9, 0.1, 420); }, shies() { breath(0, 0.45, 0.14, 700); tone(41, 0, 0.7, 0.1, { type: 'sawtooth', to: 36, cut: 220, soft: 0.08 }); }, // Noor, near by
    tick() { tone(86, 0, 0.09, 0.025); }, // something small and light strikes the ring (wonders/gravity/)
    beat() { tone(38, 0, 0.2, 0.26, { to: 28, cut: 240, soft: 0.02 }); tone(35, 0.2, 0.22, 0.17, { to: 27, cut: 220, soft: 0.02 }); }, hinge() { tone(50, 0, 1.6, 0.05, { type: 'sawtooth', to: 43, cut: 420, soft: 0.5 }); breath(0.1, 1.8, 0.06, 900); }, // a heart, and the door that heard it (wonders/heart/)
    light() { tone(64, 0, 2.2, 0.05, { soft: 0.4 }); tone(71, 0.25, 2.2, 0.04, { soft: 0.4 }); }, home() { tone(57, 0, 0.9, 0.05, { to: 69, soft: 0.2 }); breath(0, 0.8, 0.05, 1500); }, free() { [69, 72, 76].forEach((n, i) => tone(n, i * 0.16, 0.7, 0.035)); }, call() { tone(88, 0, 0.4, 0.02); }, blow() { breath(0, 0.9, 0.12, 2600); },
    shot() { breath(0, 0.22, 0.32, 2600); tone(43, 0, 0.18, 0.2, { type: 'sawtooth', to: 31, cut: 520, soft: 0.003 }); }, click() { tone(93, 0, 0.04, 0.03, { type: 'square', cut: 3000, soft: 0.002 }); tone(86, 0.12, 0.05, 0.03, { type: 'square', cut: 3000, soft: 0.002 }); }, // the frontier's revolver, and its reload (wonders/frontier/)
    groan() { tone(40, 0, 1.1, 0.07, { type: 'sawtooth', to: 36, cut: 320, soft: 0.25 }); breath(0, 1, 0.05, 500); }, bell() { for (const late of [0, 1.1]) { tone(64, late, 2.6, 0.08); tone(76, late, 1.8, 0.035); tone(83, late, 1.2, 0.02); } },
    gramophone() { breath(0, 2.6, 0.03, 3800); [69, 72, 76, 75].forEach((n, i) => tone(n, 0.2 + i * 0.42, 0.7, 0.045, { type: 'triangle', cut: 1500 })); }, // a record: a little hiss, and the first notes of the circus's waltz
  };
  return {
    get off() { return off; },
    /** Every frame; name: what the music is, or null. */
    tick(dt, name, loud = 1) { if (name !== last) { last = name; clock = 0; } player.tick(off ? null : name, clock, loud); if (player.ready) clock += dt; }, // from its very first beat, and that one waits until it can be heard
    /** One of the short sounds. */
    play(what) { if (off || !SOUNDS[what]) return; try { make(); ctx.resume?.()?.catch?.(() => {}); SOUNDS[what](); } catch { /* no sound here: the words say it too */ } },
    turn(on) { off = !on; clock = 0; try { storage?.setItem(KEEP, off ? 'off' : 'on'); } catch { /* until the page is closed */ } }, stop() { player.stop(); last = null; },
  };
}
