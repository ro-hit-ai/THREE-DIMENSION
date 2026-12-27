// Flying after the lion's sparks (docs/STORY.md): the car flies on by itself, one leans left, right, up and down. For two both lean, and the car does what both together want.
// One cannot fail: a spark that was missed comes again further on. No DOM and no three.js. The leading page flies; the other one shows what it says.

export const WIDE = 5, HIGH = 3, SPEED = 16, GAP = 34, CATCH = 1.5, LEAN = 7, EASE = 3.2; // metres; metres a second; from spark to spark; how near is near enough; sideways at most; how fast it follows
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), noise = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** Where the k-th spark hangs, counted from the start: { s: metres ahead, x, y }. The same on both pages. Never further aside than one can fly in time. */
export function sparkAt(k) {
  let x = 0, y = 0;
  for (let i = 0; i <= k; i++) { x = clamp(x + (noise(i) - 0.5) * 8, -WIDE + 1, WIDE - 1); y = clamp(y + (noise(i + 50) - 0.5) * 4, -HIGH + 1, HIGH - 1); }
  return { s: (k + 1) * GAP + 20, x, y };
}

/** How the car lies in the air: rotation [x, y, z] about its middle, which is at (x, y). The place turns the car so, the page puts the two into its seats. */
export const tiltOf = (at) => [at.rise * 0.15, 0, -at.lean * 0.35];

/** @param ids of the sparks (tale.js), found () -> those caught; onCatch (id); rough: a storm, which pushes the car about; send (data) to the other page */
export function createFlight({ ids, found, onCatch, rough = false, leader = true, two = false, send = () => {} }) {
  const at = { s: 0, x: 0, y: 0, lean: 0, rise: 0 }, mine = [0, 0], theirs = [0, 0]; let k = 0, time = 0, wait = 0, shown = null;
  const axis = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0);
  return {
    at,
    /** The sparks in front of the car: [{ k, s, x, y }]. */
    get ahead() { return found().length >= ids.length ? [] : [k, k + 1, k + 2].map((i) => ({ k: i, ...sparkAt(i) })); },
    /** -1 … 1 to the right and up. */
    lean(x, y) { mine[0] = axis(x); mine[1] = axis(y); },
    left() { two = false; leader = true; theirs[0] = theirs[1] = 0; },
    take(data) {
      const f = data?.flight; if (!two || !Array.isArray(f) || !f.every(Number.isFinite)) return;
      if (leader && f.length === 2) { theirs[0] = axis(f[0]); theirs[1] = axis(f[1]); } else if (!leader && f.length === 4 && f[0] >= 0 && f[0] < 1e6 && f[3] >= 0) shown = { s: f[0], x: clamp(f[1], -WIDE, WIDE), y: clamp(f[2], -HIGH, HIGH), k: Math.floor(f[3]) };
    },
    tick(dt) {
      time += dt; wait -= dt;
      if (leader) {
        const push = rough ? [Math.sin(time * 0.9) * 0.35 + Math.sin(time * 2.3) * 0.2, Math.sin(time * 1.4) * 0.3] : [0, 0], ease = 1 - Math.exp(-EASE * dt);
        const want = [clamp(mine[0] + theirs[0], -1, 1) + push[0], clamp(mine[1] + theirs[1], -1, 1) + push[1]];
        at.lean += (want[0] - at.lean) * ease; at.rise += (want[1] - at.rise) * ease;
        at.s += SPEED * dt; at.x = clamp(at.x + at.lean * LEAN * dt, -WIDE, WIDE); at.y = clamp(at.y + at.rise * LEAN * 0.7 * dt, -HIGH, HIGH);
        for (let p = sparkAt(k); at.s >= p.s; p = sparkAt(++k)) if (Math.hypot(at.x - p.x, at.y - p.y) <= CATCH) { const id = ids.find((i) => !found().includes(i)); if (id) onCatch(id); }
      } else if (shown) {
        shown.s += SPEED * dt; k = shown.k; const near = 1 - Math.exp(-8 * dt), x = at.x; at.s = Math.abs(shown.s - at.s) > 20 ? shown.s : at.s + SPEED * dt + (shown.s - at.s - SPEED * dt) * near; at.x += (shown.x - at.x) * near; at.y += (shown.y - at.y) * near;
        if (dt > 0) at.lean += (clamp((at.x - x) / dt / LEAN, -1, 1) - at.lean) * near;
      }
      if (two && wait <= 0) { wait = 0.1; send({ flight: leader ? [at.s, at.x, at.y, k] : [...mine] }); }
    },
  };
}
