// The music at the club while two dance (doing.js): made here from plain tones, so there is no file, nothing is downloaded and nobody else's song is used.
// `notesOf(name, beat)` says what is played on a beat (no sound card needed, so the tests can read it); createDanceMusic plays it in step with the dance's clock.
import { createPlayer } from './tones.js';

const BEATS = { lively: 0.5, slow: 1 }; // seconds; avatar/dance.js moves to the same (BEAT; the slow sway takes four)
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
export const createDanceMusic = ({ volume = 0.16, make } = {}) => createPlayer({ beats: BEATS, notesOf, volume, make });
