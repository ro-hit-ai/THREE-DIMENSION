// What follows what behind the Heartbeat Door (docs/HEARTBEAT_DOOR.md): three doors that open only to someone calm, and between them two passages where the dark comes after one at the pace of one's own heart. No DOM, no three.js.
export const DOORS = 3, HALL = 26, PACE = 1.2, LAMPS = 4.2; // metres of a passage; metres a second one walks; metres between two lamps
const FULL = 9, LOSE = 16, OPENS = 2.6, BEHIND = 7.5, BACK = 1.6, REST = 68, QUIET = 0.36, FIRST = 4.6; // seconds of calm that open a door; seconds in which all of it goes again; of the door's opening; how far off the dark begins; seconds in the dark when it has one; a pulse one starts from, without a camera; how quick a heart may be before the dark gains on it; how near it is when a passage begins
export const BREATH = { in: 4, out: 6 }; // seconds: slower out than in is what quiets a heart
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** The ring one breathes with: { in: whether it grows, size 0..1 } */
export function breathAt(t) { const long = BREATH.in + BREATH.out, k = ((t % long) + long) % long, grows = k < BREATH.in, q = grows ? k / BREATH.in : 1 - (k - BREATH.in) / BREATH.out; return { in: grows, size: 0.5 - 0.5 * Math.cos(Math.PI * q) }; }

/** One's heart: read (from the camera), or a made-up one that answers to walking, to fear and to breathing with the ring. */
export function createHeart() {
  let own = null, base = null, list = [], bpm = REST, fit = 0; // own: the last pulse read; base: one's own calm
  return {
    /** A pulse from the camera, or null when none is seen. */
    read(x, t) { own = x; if (!x) return; list.push([t, x]); while (list[0][0] < t - 90) list.shift(); const s = list.map((q) => q[1]).sort((a, b) => a - b), low = s[Math.floor(s.length * 0.25)]; base = base === null ? x : list.length < 6 ? low : base + (low - base) * 0.2; },
    /** The camera was put away. */ forget() { own = base = null; list = []; bpm = REST; fit = 0; }, get reads() { return own !== null; }, get known() { return base !== null; },
    /** walks, fear 0..1; breath: whether one breathes in now (held), or null; ring: what it should be. Only for the made-up heart. */
    tick(dt, { walks = false, fear = 0, breath = null, ring = null } = {}) { if (breath !== null && ring) fit += ((breath === ring.in ? 1 : 0) - fit) * (1 - Math.exp(-dt / 2.2)); else fit += (0.35 - fit) * (1 - Math.exp(-dt / 4)); const to = REST + (walks ? 32 : 0) + 8 * fear + 14 * (0.55 - fit); bpm += (to - bpm) * (1 - Math.exp(-dt / (to > bpm ? 5 : 3.4))); },
    get bpm() { return own ?? bpm; }, get base() { return base ?? REST; }, get fit() { return fit; },
    /** How much quicker than when calm, 0..1 */ get fast() { return clamp((this.bpm - this.base - 3) / 26); },
    /** more: beats that are forgiven, the longer one waits */ calm(more = 0) { return own !== null || base !== null ? own !== null && own <= base + 4 + more : fit > 0.62 - more * 0.04 && bpm < REST + 9 + more; },
  };
}

/** on: { door (n), opening (n), hall (n), caught (), end () } */
export function createNight({ heart, on = {} }) {
  const t = { phase: 'door', n: 0, time: 0, all: 0, full: 0, s: 0, dark: -BEHIND, kept: 0, walks: false }, tell = (what, ...a) => on[what]?.(...a), to = (phase) => { t.phase = phase; t.time = 0; };
  return Object.defineProperties(t, Object.getOwnPropertyDescriptors({
    /** How near the dark is, 0 (far) to 1 (here) */ get near() { return t.phase === 'hall' ? clamp(1 - (t.s - t.dark) / BEHIND) : t.phase === 'caught' ? 1 : 0; }, /** nothing goes on while the finger is off, say */ held: false,
    /** walk: one walks now */
    tick(dt, { walk = false } = {}) {
      t.walks = t.phase === 'hall' && walk && !t.held; if (t.phase === 'end' || t.held) return; t.time += dt; t.all += dt;
      if (t.phase === 'door') { t.full = clamp(t.full + (heart.calm(Math.max(0, t.time - 25) / 3) ? dt / FULL : -dt / LOSE)); if (t.full >= 1) { to('opening'); tell('opening', t.n); } } // who waits long is forgiven more and more: nobody stands before a door for ever
      else if (t.phase === 'opening') { if (t.time > OPENS) { t.n++; t.full = 0; if (t.n >= DOORS) { to('end'); tell('end'); } else { Object.assign(t, { s: 0, dark: -FIRST, kept: 0 }); to('hall'); tell('hall', t.n); } } }
      else if (t.phase === 'hall') {
        if (walk) t.s = Math.min(HALL, t.s + PACE * dt); if (t.time > 1) t.dark = Math.max(t.s - BEHIND, t.dark + ((t.n > 1 ? 2.3 : 1.9) * (heart.fast - QUIET) + (walk ? 0.3 : 0)) * dt); // a quick heart draws it on, a calm one sends it back
        t.kept = Math.max(t.kept, Math.floor(t.s / LAMPS) * LAMPS);
        if (t.s >= HALL) { to('door'); tell('door', t.n); } else if (t.dark >= t.s - 0.15) { to('caught'); tell('caught'); }
      } else if (t.phase === 'caught' && t.time > BACK) { t.s = t.kept; t.dark = t.s - FIRST - 1.4; to('hall'); }
    },
  }));
}
