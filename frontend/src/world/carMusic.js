// The music in the car (docs/WORLD.md): four stations of our own, made from plain tones (tones.js), and Off. Both in the car hear the same station from the same moment on; either one may
// change it. How loud it is, and whether one hears it at all, is one's own. Goes over the room's line for two, as the ride does; what arrives is checked here. No DOM and no sound card, so
// the tests play two pages against each other. The buttons and the loudspeaker are in radio.js.
export const STATIONS = { evening: 'Evening drive', jazz: 'Jazz', lofi: 'Lo-fi', desi: 'Desi beats' };
export const BEATS = { evening: 0.625, jazz: 0.5, lofi: 0.78, desi: 0.6 }; // seconds

const CHORDS = {
  evening: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]],
  jazz: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 61, 64, 67]],
  lofi: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
};
// a line of 32 half beats, two for each station that take turns; null: a rest
const _ = null, LINES = {
  evening: [[76, _, _, _, 74, _, 72, _, 69, _, _, _, _, _, 72, _, 71, _, _, _, 67, _, _, _, 69, _, 71, _, 67, _, _, _], [_, _, 72, _, 76, _, _, _, 77, _, 76, _, 72, _, _, _, 79, _, _, _, 76, _, 74, _, 71, _, _, _, _, _, _, _]],
  jazz: [[_, _, 69, 72, _, 74, _, 72, 71, _, _, 67, _, _, _, _, _, _, 64, 67, _, 71, _, _, 69, _, 73, _, 76, _, _, _], [77, _, _, 74, _, _, 72, _, _, 71, _, _, 74, _, _, _, 76, _, 72, _, _, 67, _, _, _, _, 69, 73, _, 76, _, _]],
  lofi: [[72, _, _, 69, _, _, _, _, 71, _, _, 67, _, _, _, _, 69, _, _, 65, _, 64, _, _, 67, _, _, _, _, _, _, _], [_, _, _, _, 76, _, 72, _, _, _, _, _, 74, _, 71, _, _, _, _, _, 72, _, 69, _, _, _, 64, _, 67, _, _, _]],
  desi: [[72, _, 74, 76, _, _, 74, _, 76, _, 79, _, 81, _, 79, _, 76, _, _, 74, 76, _, 74, _, 72, _, _, _, 69, _, 72, _], [79, _, _, 81, 79, _, 76, _, 74, _, 76, _, 72, _, _, _, 69, _, 72, _, 74, _, 76, 74, 72, _, _, _, _, _, _, _]],
};
const line = (name, beat, half) => LINES[name][Math.floor(beat / 16) % 4 === 3 ? 1 : Math.floor(beat / 16) % 2][(beat % 16) * 2 + half];

/** What is played on a beat, as tones.js wants it. */
export function notesOf(name, beat) {
  const on = beat % 4, out = [], add = (kind, at, long, notes) => out.push({ kind, at, long, ...(notes && { notes }) }), chord = CHORDS[name]?.[Math.floor(beat / 4) % 4], tune = beat >= 16; // the tune comes in after four bars
  const swing = name === 'jazz' ? 0.66 : name === 'lofi' ? 0.58 : 0.5, sing = (kind, long) => { if (tune) for (const h of [0, 1]) { const n = line(name, beat, h); if (n) add(kind, h * swing, long, [n]); } };
  if (name === 'evening') {
    if (on === 0) add('pad', 0, 2.7, chord); add('bass', 0, 0.3, [chord[0] - 12]); add('bass', 0.5, 0.25, [chord[0] - 12]);
    if (on % 2 === 0) add('kick', 0, 0.2); else add('brush', 0, 0.16); add('hat', 0.5, 0.05); add('keys', 0, 0.5, [chord[beat % 4] + 12]); add('keys', 0.5, 0.4, [chord[(beat + 2) % 4] + 12]); sing('bell', 1.1);
  } else if (name === 'jazz') {
    const next = CHORDS.jazz[(Math.floor(beat / 4) + 1) % 4][0]; add('bass', 0, 0.42, [[chord[0], chord[1], chord[2], next > chord[0] ? next - 1 : next + 1][on] - 12]); // it walks into the next chord
    add('hat', 0, 0.12); if (on % 2) { add('hat', swing, 0.07); add('brush', 0, 0.14); } if (on === 0) add('keys', swing, 0.7, chord.slice(1)); if (on === 2 && beat % 8 > 3) add('keys', 0, 0.3, chord.slice(1)); sing('bell', 0.55);
  } else if (name === 'lofi') {
    if (on === 0) { add('kick', 0, 0.22); add('keys', 0, 2.6, chord); add('bass', 0, 1.3, [chord[0] - 12]); } if (on === 2) { add('kick', swing, 0.2); add('bass', swing, 0.7, [chord[2] - 12]); add('keys', 0, 1.1, chord.slice(2)); }
    if (on % 2) add('clap', 0, 0.09); add('hat', 0, 0.04); add('hat', swing, 0.03); sing('bell', 1.3);
  } else if (name === 'desi') { // eight half beats, as keherwa goes, over two strings that sound on
    if (on === 0) add('drone', 0, 2.6, [48, 55, 60]); const low = [[0], [0.5], [], [0]][on], high = [[0], [0, 0.5], [0, 0.5], [0, 0.5]][on];
    for (const at of low) add('low', at, 0.3); for (const at of high) add('high', at, 0.12); if (beat % 16 === 15) add('high', 0.25, 0.08); if (on % 2) add('clap', 0, 0.07); if (on === 0) add('bass', 0, 0.8, [36]); sing('string', 0.45);
  }
  return out;
}

const AGAIN = 4, MOST = 1e6, LONG = 1e5, KEY = 'avatar-studio-car-volume'; // seconds until it is said again, for who came later
const known = (k) => typeof k === 'string' && Object.hasOwn(STATIONS, k);

/** @param send (data) to the other page; first (): whether ours counts when both choose in the same moment; storage: keeps how loud it is here */
export function createCarMusic({ send, first = () => true, storage = null, onChange = () => {} }) {
  let station = null, clock = 0, n = 0, by = null, wait = 0, with_ = false, off = false, volume = 0.5; // n: how often it was changed in this ride: the later choice counts
  try { const v = storage?.getItem(KEY), k = Number(v); if (v && k >= 0 && k <= 1) volume = k; } catch { /* not kept */ }
  const tell = () => { wait = AGAIN; send({ music: { on: station, at: +clock.toFixed(2), n } }); };
  return {
    /** by: me | them, who changed it last; off: not for me; volume 0 to 1. */
    get state() { return { station, clock, by, off, volume }; },
    /** A station, or null: off, for both. */
    choose(k) { if (k !== null && !known(k)) return; if (k) off = false; if (k !== station) { station = k; clock = 0; n++; by = 'me'; tell(); } onChange(); },
    /** Only on this page. */
    mute(on = !off) { off = !!on; onChange(); },
    loud(v) { if (!Number.isFinite(v)) return; volume = Math.min(1, Math.max(0, v)); try { storage?.setItem(KEY, String(volume)); } catch { /* not kept */ } if (volume > 0) off = false; onChange(); },
    /** Another ride: nothing is on. */
    end() { station = by = null; clock = n = wait = 0; with_ = off = false; },
    take(data) {
      const m = data?.music; if (!m || typeof m !== 'object' || (m.on !== null && !known(m.on)) || !Number.isInteger(m.n) || m.n < 1 || m.n > MOST || typeof m.at !== 'number' || !(m.at >= 0 && m.at < LONG)) return;
      if (m.n < n || (m.n === n && m.on !== station && first())) return;
      if (m.n === n && m.on === station) { if (m.at > clock + 0.75) clock = m.at; return; } // said again: our page may have been away
      station = m.on; clock = m.at; n = m.n; by = 'them'; onChange();
    },
    /** Every frame of the ride. here: somebody sits beside us. */
    tick(dt, here = false) { if (station) clock += dt; if (here && !with_) wait = Math.min(wait, 0.5); with_ = here; if (here && n && (wait -= dt) <= 0) tell(); },
    /** What to play now, and how loud. car: we sit in it; talking: somebody does; recording: a voice message, which must not have it in it. -> [station | null, 0 to 1]. Evening drive is fuller, so it is taken down to the others. */
    heard({ car, talking = false, recording = false }) { return !car || off || recording || !volume ? [null, 0] : [station, volume * (talking ? 0.3 : 1) * (station === 'evening' ? 0.65 : 1)]; },
  };
}
