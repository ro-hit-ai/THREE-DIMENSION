// What follows what with the Second Shadow (docs/SECOND_SHADOW.md). It copies, comes loose, plays a trick and points at a hidden thing; when that is found it runs, and has to be caught before it copies again. Three times. No DOM, no three.js.
export const TRICKS = ['late', 'tall', 'ceiling'], ROUNDS = TRICKS.length, NEED = [1, 2, 2]; // how often it slips away before it is caught
export const THINGS = [ // on the wall: metres to the right of its middle, and up
  { id: 'clock', at: [-1.0, 2.36], name: 'the clock', found: 'The clock starts again. It had stopped at the hour you were born.' },
  { id: 'moth', at: [0.02, 2.62], name: 'the paper moth', found: 'The moth folds its wings, and there is a word inside: soon.' },
  { id: 'key', at: [1.08, 2.3], name: 'the small key', found: 'A small key. It is warm, as if somebody had just let go of it.' },
  { id: 'boat', at: [-1.14, 1.42], name: 'the paper boat', found: 'The boat is folded from a letter that was never sent.' },
  { id: 'bell', at: [1.16, 1.46], name: 'the little bell', found: 'The bell rings once, and somewhere in the house another one answers.' },
  { id: 'marble', at: [1.06, 0.5], name: 'the marble', found: 'There is a whole night sky inside the marble.' },
  { id: 'feather', at: [-1.1, 0.52], name: 'the feather', found: 'The feather falls upwards.' },
];
const FREE = 3.2, SEEN = 6, LATEST = 14, TRICK = 4.6, GO = 0.8, REST = 1.9, BACK = 2.4, LIKE = 0.5, HELD = 0.45; // seconds: at least and at most until it comes loose; of a trick; from place to place, and at rest there; until it is one's own again; how alike the outlines must be, and for how long
/** Where it hides while it runs: metres from its own place, and its size. */
export const SPOTS = [[-0.62, 0, 0.62], [0.5, 0, 0.5], [0, 1.1, 0.42], [0.42, 0, 0.8], [-0.3, 0, 0.45]];

/** on: { loose (trick), points (thing), found (thing), runs (), slips (), caught (round), end () } */
export function createTale({ on = {}, random = Math.random } = {}) {
  const left = THINGS.map((t) => t.id), t = { phase: 'copy', round: 0, time: 0, moves: 0, seen: 0, thing: null, found: [], spot: 0, way: 1, caught: 0, held: 0 };
  const to = (phase) => { t.phase = phase; t.time = 0; }, tell = (what, ...a) => on[what]?.(...a);
  const hop = () => { let n; do n = Math.floor(random() * SPOTS.length); while (n === t.spot); t.spot = n; t.way = 0; t.time = 0; t.held = 0; };
  function run() { t.caught = 0; to('run'); hop(); tell('runs'); }
  function catchIt() { t.caught++; if (t.caught < NEED[t.round]) { hop(); tell('slips'); return 'slips'; } to('caught'); tell('caught', t.round); return 'caught'; }
  return Object.defineProperties(t, Object.getOwnPropertyDescriptors({ // not assign: that would read the getters once and for all
    /** The player did something their shadow could copy. */
    did() { if (t.phase === 'copy') t.moves++; },
    get trick() { return TRICKS[t.round]; }, /** it points now */ get points() { return t.phase === 'loose' && t.time >= TRICK; }, /** it stands still in a hiding place */ get rests() { return t.phase === 'run' && t.time >= GO; },
    /** A thing on the wall was touched. -> 'found' | 'no' | null */
    pick(id) { if (!t.points || !THINGS.some((x) => x.id === id) || t.found.includes(id)) return null; if (id !== t.thing) return 'no'; t.found.push(id); tell('found', THINGS.find((x) => x.id === id)); to('found'); return 'found'; },
    /** -> 'caught' | 'slips' | 'missed' | null */
    grab() { return t.phase !== 'run' ? null : t.time < GO ? 'missed' : catchIt(); },
    /** seen: one's outline is there (with a camera), or null without one; like: how well it covers the one that hides, 0 to 1 */
    tick(dt, { seen = null, like = 0 } = {}) {
      if (t.phase === 'end') return; t.time += dt;
      if (t.phase === 'copy') { if (seen) t.seen += dt; if (seen === null ? (t.moves >= 2 && t.time > FREE) || t.time > LATEST : t.seen > SEEN) { t.thing = left.splice(Math.floor(random() * left.length), 1)[0]; to('loose'); tell('loose', t.trick); } }
      else if (t.phase === 'loose') { if (t.time >= TRICK && t.time - dt < TRICK) tell('points', THINGS.find((x) => x.id === t.thing)); }
      else if (t.phase === 'found') { if (t.time > 3.4) run(); }
      else if (t.phase === 'run') { t.way = Math.min(1, t.time / GO); t.held = t.rests && like >= LIKE ? t.held + dt : 0; if (t.held >= HELD) catchIt(); else if (t.time > GO + REST * (seen === null ? 1 : 3)) hop(); } // with a camera there is time to stand as it does
      else if (t.phase === 'caught' && t.time > BACK) { t.round++; t.moves = t.seen = 0; if (t.round >= ROUNDS) { to('end'); tell('end'); } else { to('copy'); tell('copies', t.round); } }
    },
  }));
}
