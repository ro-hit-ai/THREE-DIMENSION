// The three missions of the Future Gate (docs/FUTURE_GATE.md), one for each place one can land in: light over mirrors, a song to repeat, a garden to keep alive. Rules only: no DOM, no three.js. `r` () -> 0..1 is Math.random, or a test's.
const pick = (r, n) => Math.min(n - 1, Math.floor(r() * n));

// ---- the light: mirrors that are flipped until the beam reaches the crystal ----
export const COLS = 4, ROWS = 4, LIGHT_ROUNDS = [3, 5];
const key = (c, y) => c + y * COLS;
/** Where the beam goes from the left side of row `from`: { cells: [[c, y]...] with the points before and after the field, out: 'c,y', used: mirrors it met }. way 1: '/', -1: '\'. */
export function beam(from, mirrors) {
  const at = new Map(mirrors.map((m, i) => [key(m.c, m.y), i])), cells = [[-1, from]], used = []; let c = -1, y = from, dx = 1, dy = 0; // y grows upwards
  for (let n = 0; n < 4 * COLS * ROWS; n++) {
    c += dx; y += dy; cells.push([c, y]); if (c < 0 || c >= COLS || y < 0 || y >= ROWS) break;
    const i = at.get(key(c, y)); if (i === undefined) continue; used.push(i); [dx, dy] = mirrors[i].way > 0 ? [dy, dx] : [-dy, -dx];
  }
  return { cells, out: `${c},${y}`, used };
}
/** The fewest mirrors to flip until it is solved. */
export function flipsTo(from, mirrors, goal) { let best = Infinity; for (let m = 0; m < 1 << mirrors.length; m++) { let n = 0; const set = mirrors.map((x, i) => (m >> i & 1 ? (n++, { ...x, way: -x.way }) : x)); if (n < best && beam(from, set).out === goal) best = n; } return best; }
function puzzle(much, r) {
  for (let tries = 0; tries < 4000; tries++) {
    const from = pick(r, ROWS), taken = new Set(), mirrors = []; while (mirrors.length < much + 1) { const c = pick(r, COLS), y = pick(r, ROWS); if (taken.has(key(c, y))) continue; taken.add(key(c, y)); mirrors.push({ c, y, way: r() < 0.5 ? 1 : -1 }); } // one more than is needed
    const { used, out } = beam(from, mirrors); if (new Set(used).size !== much || out === `-1,${from}` || !mirrors.some((m) => m.c === 0 || m.y === from)) continue;
    const start = mirrors.map((m) => (r() < 0.6 ? { ...m, way: -m.way } : m)); if (flipsTo(from, start, out) < Math.min(3, much - 1)) continue; return { from, goal: out.split(',').map(Number), mirrors: start };
  }
  return { from: 0, goal: [COLS, 3], mirrors: [{ c: 1, y: 0, way: -1 }, { c: 1, y: 3, way: -1 }] }; // never so far
}
export function createLight({ r = Math.random, on = {} } = {}) {
  let round = 0, now = puzzle(LIGHT_ROUNDS[0], r), wait = 0; const m = {
    kind: 'light', get round() { return round; }, rounds: LIGHT_ROUNDS.length, get done() { return round >= LIGHT_ROUNDS.length; }, get puzzle() { return now; }, get beam() { return beam(now.from, now.mirrors); }, get solved() { return m.beam.out === now.goal.join(); }, get spots() { return now.mirrors.length; },
    tap(i) { if (m.done || wait > 0 || !now.mirrors[i]) return null; now.mirrors[i].way *= -1; on.flip?.(i); if (m.solved) { wait = 1.8; on.good?.(round + 1); } return 'flip'; },
    tick(dt) { if (wait <= 0) return; wait -= dt; if (wait <= 0) { round++; if (m.done) on.done?.(); else { now = puzzle(LIGHT_ROUNDS[round], r); on.next?.(round); } } },
    /** Which one to flip now, for whoever is stuck. */
    hint() { const g = now.goal.join(), n = flipsTo(now.from, now.mirrors, g); for (let i = 0; i < now.mirrors.length; i++) if (flipsTo(now.from, now.mirrors.map((x, k) => (k === i ? { ...x, way: -x.way } : x)), g) < n) return i; return null; },
  }; return m;
}

// ---- the song: jellyfish that light up one after the other; one touches them in the same order ----
export const SINGERS = 5, SONG_ROUNDS = [3, 4, 5];
export function createSong({ r = Math.random, on = {} } = {}) {
  let round = 0, song = [], nth = 0, plays = true, clock = -1.2, wrong = 0, wait = 0;
  const long = () => 0.62 + 0.14 * Math.min(3, wrong), again = (late) => { plays = true; clock = -late; nth = 0; }, add = (n) => { while (song.length < n) { const i = pick(r, SINGERS); if (i !== song.at(-1)) song.push(i); } }; add(SONG_ROUNDS[0]);
  const m = {
    kind: 'song', get round() { return round; }, rounds: SONG_ROUNDS.length, get done() { return round >= SONG_ROUNDS.length; }, spots: SINGERS, get song() { return song; }, get plays() { return plays; }, get nth() { return nth; },
    tap(i) {
      if (m.done || plays || wait > 0 || !(i >= 0 && i < SINGERS)) return null; if (i !== song[nth]) { wrong++; on.wrong?.(i); again(1.3); return 'wrong'; }
      nth++; on.note?.(i, true); if (nth === song.length) { wait = 1.3; on.good?.(round + 1); } return 'right';
    },
    again() { if (!plays && !m.done && wait <= 0) again(0.3); },
    tick(dt) {
      if (wait > 0) { wait -= dt; if (wait <= 0) { round++; wrong = 0; if (m.done) on.done?.(); else { add(SONG_ROUNDS[round]); on.next?.(round); again(0.6); } } return; }
      if (!plays || m.done) return; const was = Math.floor(clock / long()); clock += dt; const now = Math.floor(clock / long()); if (now !== was && now >= 0) { if (now < song.length) on.note?.(song[now], false); else { plays = false; nth = 0; on.yours?.(); } }
    },
    hint() { return plays ? null : song[nth]; },
  }; return m;
}

// ---- the garden: what is thirsty wants water before it wilts ----
export const PLANTS = 6, GARDEN_ROUNDS = [5, 7]; // plants that have to be saved in each round
export function createGarden({ r = Math.random, on = {} } = {}) {
  let round = 0, saved = 0, next = 1, misses = 0, wait = 0; const dry = Array(PLANTS).fill(0), whole = Array(PLANTS).fill(0); // dry: seconds left, 0: it is well
  const m = {
    kind: 'garden', get round() { return round; }, rounds: GARDEN_ROUNDS.length, get done() { return round >= GARDEN_ROUNDS.length; }, spots: PLANTS, get saved() { return saved; }, get needs() { return GARDEN_ROUNDS[Math.min(round, GARDEN_ROUNDS.length - 1)]; },
    /** How thirsty a plant is: 0 well, 1 about to wilt. */ thirst: (i) => (dry[i] > 0 ? 1 - dry[i] / whole[i] : 0), dry: (i) => dry[i] > 0,
    tap(i) { if (m.done || wait > 0 || !(i >= 0 && i < PLANTS)) return null; if (!(dry[i] > 0)) { on.well?.(i); return 'well'; } dry[i] = 0; saved++; on.saved?.(i); if (saved >= m.needs) { dry.fill(0); wait = 1.6; on.good?.(round + 1); } return 'saved'; },
    tick(dt) {
      if (m.done) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; saved = 0; next = 1; if (m.done) on.done?.(); else on.next?.(round); } return; }
      for (let i = 0; i < PLANTS; i++) if (dry[i] > 0 && (dry[i] -= dt) <= 0) { dry[i] = 0; misses++; saved = Math.max(0, saved - 1); on.lost?.(i); } // it comes back by itself, but it is one less
      const thirsty = dry.filter((d) => d > 0).length; if ((next -= dt) <= 0 && thirsty < 2 + round) { const well = [...dry.keys()].filter((i) => !(dry[i] > 0)), i = well[pick(r, well.length)]; dry[i] = whole[i] = (4.6 - 0.9 * round) * (1 + 0.25 * Math.min(4, misses)); next = (1.5 - 0.4 * round) * (1 + 0.15 * Math.min(4, misses)); on.thirsty?.(i); } // whoever is slower gets more time
    },
    hint() { let best = null; for (let i = 0; i < PLANTS; i++) if (dry[i] > 0 && (best === null || dry[i] < dry[best])) best = i; return best; },
  }; return m;
}
export const MISSIONS = { light: createLight, song: createSong, garden: createGarden };
