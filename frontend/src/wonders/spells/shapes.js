// The spells of Moonquill Academy (docs/SPELL_ACADEMY.md) and how a drawn line is told to be one of them. No DOM, no three.js. A line is [[x, y], ...] with y down, as on a screen, in any size.
const TAU = 2 * Math.PI, N = 48;
const around = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), corners = (list) => list.flatMap(([x, y], i) => (i ? around(12, (t) => [list[i - 1][0] + (x - list[i - 1][0]) * t, list[i - 1][1] + (y - list[i - 1][1]) * t]).slice(1) : [[x, y]]));
/** Each spell: what it is called, what it does, and its line. closed: it ends where it began, so one may begin anywhere. */
export const SPELLS = [
  { id: 'kindle', name: 'Kindle', does: 'Makes warm', shape: 'a triangle', closed: true, line: corners([[0, -1], [0.95, 0.75], [-0.95, 0.75], [0, -1]]) },
  { id: 'mend', name: 'Mend', does: 'Makes whole what is broken', shape: 'a circle', closed: true, line: around(48, (t) => [Math.sin(t * TAU), -Math.cos(t * TAU)]) },
  { id: 'hush', name: 'Hush', does: 'Calms what is wild', shape: 'a wave', closed: false, line: around(48, (t) => [2 * t - 1, -0.36 * Math.sin(t * 2 * TAU)]) },
  { id: 'lift', name: 'Lift', does: 'Makes light what is heavy', shape: 'a spiral', closed: false, line: around(72, (t) => [t * Math.sin(t * 2.6 * TAU), -t * Math.cos(t * 2.6 * TAU)]) },
  { id: 'glimmer', name: 'Glimmer', does: 'Brings light into the dark', shape: 'a star', closed: true, line: corners([0, 2, 4, 1, 3, 0].map((k) => [Math.sin((k / 5) * TAU), -Math.cos((k / 5) * TAU)])) },
  { id: 'bloom', name: 'Bloom', does: 'Turns thorns into flowers', shape: 'a heart', closed: true, line: around(60, (t) => { const a = t * TAU; return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]; }) },
];
export const spellOf = (id) => SPELLS.find((s) => s.id === id);

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (line) => line.reduce((s, p, i) => s + (i ? far(line[i - 1], p) : 0), 0);
/** The same line with n points, equally far apart along it. */
export function even(line, n = N) {
  const step = lengthOf(line) / (n - 1), out = [[...line[0]]]; let gone = 0, prev = line[0]; if (!(step > 0)) return Array.from({ length: n }, () => [...line[0]]);
  for (let i = 1; i < line.length; ) { const d = far(prev, line[i]); if (gone + d >= step - 1e-9 && d > 0) { const k = Math.min(1, (step - gone) / d); prev = [prev[0] + (line[i][0] - prev[0]) * k, prev[1] + (line[i][1] - prev[1]) * k]; out.push(prev); gone = 0; if (out.length === n) break; if (k >= 1) i++; } else { gone += d; prev = line[i++]; } }
  while (out.length < n) out.push([...line.at(-1)]); return out;
}
/** In the middle and of size one; wide: how much its width is stretched to fit its height (a hand draws no true circles). */
function tidy(line) {
  const p = even(line), mid = [0, 1].map((k) => p.reduce((s, a) => s + a[k], 0) / p.length), q = p.map((a) => [a[0] - mid[0], a[1] - mid[1]]), size = Math.sqrt(q.reduce((s, a) => s + a[0] ** 2 + a[1] ** 2, 0) / q.length) || 1; return q.map((a) => [a[0] / size, a[1] / size]);
}
const apart = (a, b, turn) => { const c = Math.cos(turn), s = Math.sin(turn); let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.hypot(a[i][0] * c - a[i][1] * s - b[i][0], a[i][0] * s + a[i][1] * c - b[i][1]); return sum / a.length; };
const ways = (s) => { // from every beginning a hand may choose, both ways round, and a little narrower or wider
  const out = []; for (const wide of [0.78, 1, 1.28]) { const line = s.line.map(([x, y]) => [x * wide, y]); for (const l of [line, [...line].reverse()]) { if (!s.closed) { out.push(tidy(l)); continue; } const ring = even(l, 41).slice(0, 40); for (let k = 0; k < 40; k += 2) { const r = [...ring.slice(k), ...ring.slice(0, k)]; out.push(tidy([...r, r[0]])); } } } return out;
};
let made = null; const templates = () => (made ??= SPELLS.map((s) => ({ s, ways: ways(s) })));
const TURNS = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3], NEAR = 0.36;

/** line -> { spell: id or null, sure: 0..1, best: the nearest one }. Too short or too far from all of them: null. */
export function read(line, least = 0) {
  if (!line || line.length < 6 || lengthOf(line) <= least) return { spell: null, sure: 0, best: null };
  if (far(line[0], line.at(-1)) > 0.965 * lengthOf(line)) return { spell: null, sure: 0, best: null }; // a straight line is none
  const p = tidy(line), found = templates().map(({ s, ways: list }) => { let d = Infinity; for (const w of list) { if (apart(p, w, 0) > d + 0.5) continue; for (const t of TURNS) d = Math.min(d, apart(p, w, t)); } return { id: s.id, d }; }).sort((a, b) => a.d - b.d), [a, b] = found;
  return { spell: a.d < NEAR && b.d - a.d > 0.02 ? a.id : null, sure: Math.max(0, 1 - a.d / NEAR), best: a.id };
}
