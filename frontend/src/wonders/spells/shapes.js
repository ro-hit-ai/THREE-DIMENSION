// The shapes of the spells of the Lantern Academy (docs/SPELL_ACADEMY.md), and which one a drawn line is. A line is resampled, moved to its middle and made one size (as wide as it is tall only if it was), then
// compared point by point with each spell's shape, both ways round, and for a closed shape from every starting point. No DOM, no three.js: points are [x, y], y up.
export const N = 32; // points a line is resampled to
export const LEAST = 0.12, FAR = 0.2; // the line must be at least this long (of the screen's height, or the camera's picture); how far it may be from a shape, on average, in its own size (up to half as much again when no other shape is near)

/** The six spells: what they do, and their shape, drawn in a box from -1 to 1. closed: it ends where it began. */
export const SPELLS = {
  ember: { name: 'Ember', does: 'a little fire, that warms and melts', looks: 'a zigzag from top to bottom, like a spark', closed: false, path: [[0.35, 1], [-0.45, 0.2], [0.45, -0.2], [-0.35, -1]] },
  brook: { name: 'Brook', does: 'water, that puts out fire', looks: 'a wave, from left to right', closed: false, wave: true },
  rise: { name: 'Rise', does: 'lifts what is heavy', looks: 'a line straight up', closed: false, path: [[0, -1], [0, 1]] },
  bloom: { name: 'Bloom', does: 'makes things grow, fast', looks: 'a circle', closed: true, round: true },
  glimmer: { name: 'Glimmer', does: 'a light that shows what is hidden', looks: 'a triangle', closed: true, path: [[0, 1], [0.95, -0.7], [-0.95, -0.7], [0, 1]] },
  hush: { name: 'Hush', does: 'puts to sleep what is awake', looks: 'a V, down and up', closed: false, path: [[-0.8, 1], [0, -1], [0.8, 1]] },
};
export const NAMES = Object.keys(SPELLS);

const length = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
/** n points at equal steps along the line. */
export function resample(points, n = N) {
  const p = points.filter((q) => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1])); if (p.length < 2) return null; const step = length(p) / (n - 1); if (!(step > 0)) return null;
  const out = [p[0].slice()]; let rest = 0, prev = p[0];
  for (let i = 1; i < p.length; i++) {
    let a = prev; const b = p[i]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (rest + d >= step && out.length < n) { const t = (step - rest) / d, q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; out.push(q); a = q; d = Math.hypot(b[0] - a[0], b[1] - a[1]); rest = 0; }
    rest += d; prev = b;
  }
  while (out.length < n) out.push(p.at(-1).slice()); return out;
}
/** To its middle, and one size: its larger side 1. A line stays a line. */
export function normalize(p) {
  let cx = 0, cy = 0; for (const [x, y] of p) { cx += x; cy += y; } cx /= p.length; cy /= p.length;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (const [x, y] of p) { lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; }
  const s = Math.max(hi[0] - lo[0], hi[1] - lo[1]) || 1; return p.map(([x, y]) => [(x - cx) / s, (y - cy) / s]);
}
const pathOf = (spell) => (spell.round ? Array.from({ length: 65 }, (_, i) => [Math.sin((i / 64) * Math.PI * 2), Math.cos((i / 64) * Math.PI * 2)]) : spell.wave ? Array.from({ length: 49 }, (_, i) => [-1 + i / 24, 0.45 * Math.sin((i / 48) * Math.PI * 3)]) : spell.path);
const SHAPES = Object.fromEntries(NAMES.map((k) => [k, normalize(resample(pathOf(SPELLS[k])))]));
/** The shape as it is drawn: for the spell book. */
export const shapeOf = (name) => SHAPES[name];

/** Sharp bends in a resampled line: a triangle has two (the third is where it began), a circle none. */
export function corners(p) {
  const turn = []; for (let i = 2; i < p.length - 2; i++) { const a = [p[i][0] - p[i - 2][0], p[i][1] - p[i - 2][1]], b = [p[i + 2][0] - p[i][0], p[i + 2][1] - p[i][1]], la = Math.hypot(...a), lb = Math.hypot(...b); turn.push(la && lb ? Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (la * lb)))) : 0); }
  let n = 0; for (let i = 0; i < turn.length; i++) if (turn[i] > 1.45 && turn[i] >= (turn[i - 1] ?? 0) && turn[i] > (turn[i + 1] ?? 0)) n++; return n;
}
const BENDS = Object.fromEntries(NAMES.map((k) => [k, corners(SHAPES[k])]));
const apart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]); return s / a.length; };
function distance(line, name) {
  const shape = SHAPES[name], back = [...shape].reverse(); let best = Math.min(apart(line, shape), apart(line, back));
  if (SPELLS[name].closed) { const ring = shape.slice(0, -1), n = ring.length; for (const way of [1, -1]) for (let k = 0; k < n; k++) { const turned = Array.from({ length: N }, (_, i) => ring[(((k + way * Math.round((i * n) / (N - 1))) % n) + n) % n]); best = Math.min(best, apart(line, turned)); } }
  return best;
}
/** A drawn line -> { spell: name or null, how: 'short' | 'unclear' | null, far: how far it is from the nearest, all: { name: far } }. size: the height of what it was drawn on. */
export function readSpell(points, size = 1) {
  const p = resample(points); if (!p || length(points.filter((q) => Number.isFinite(q?.[0]))) < LEAST * size) return { spell: null, how: 'short', far: Infinity, all: {} };
  const line = normalize(p), bends = corners(line), all = Object.fromEntries(NAMES.map((k) => [k, distance(line, k) + 0.035 * Math.min(2, Math.abs(bends - BENDS[k]))])), [best, next] = NAMES.slice().sort((a, b) => all[a] - all[b]);
  const gap = all[next] - all[best]; // further off, it must be plainly nearer one than the others
  if (all[best] > 1.5 * FAR || (all[best] > FAR && gap < 0.08) || gap < 0.012) return { spell: null, how: 'unclear', far: all[best], all, near: best };
  return { spell: best, how: null, far: all[best], all };
}
