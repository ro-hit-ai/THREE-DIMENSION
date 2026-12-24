// The hairs of her own ponytail: the shipped tail is a smooth body with a cut-out picture round it, whose edge is jagged. Fine strands laid over that body
// give it a soft outline and uneven ends. Pure maths on arrays, in the man's measures: metres, y up, face towards +z.
import { HAIR_GAP } from './hairStyles.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SLICES = 12;

/** The tail's middle and half its width and depth at even heights from top to bottom. places: x, y, z of all vertices of the head; tail: 1 for those of the tail */
export function tailShape(places, tail) {
  const pts = [];
  for (let i = 0; i < tail.length; i++) if (tail[i]) pts.push([places[3 * i], places[3 * i + 1], places[3 * i + 2]]);
  if (pts.length < 20) return null;
  const ys = pts.map((p) => p[1]), top = Math.max(...ys), bottom = Math.min(...ys), step = (top - bottom) / SLICES, out = [];
  for (let s = 0; s <= SLICES; s++) {
    const y = top - s * step, near = pts.filter((p) => Math.abs(p[1] - y) < 1.1 * step);
    if (near.length < 3) { if (out.length) out.push({ ...out.at(-1), y }); continue; }
    const lo = [0, 2].map((k) => Math.min(...near.map((p) => p[k]))), hi = [0, 2].map((k) => Math.max(...near.map((p) => p[k])));
    out.push({ y, x: (lo[0] + hi[0]) / 2, z: (lo[1] + hi[1]) / 2, wide: (hi[0] - lo[0]) / 2, deep: (hi[1] - lo[1]) / 2 });
  }
  return out;
}

/** The same arrays as buildHair in hairStyles.js. */
export function buildTail(shape, { seed = 11, strands = 2600, segments = 16 } = {}) {
  const rand = rng(seed), n = segments + 1, pos = [], normals = [], along = [], card = [], shade = [], hairs = [], idx = [];
  const at = (s) => { const x = Math.max(0, Math.min(shape.length - 1.0001, s * (shape.length - 1))), j = Math.floor(x), f = x - j, a = shape[j], b = shape[j + 1]; return Object.fromEntries(Object.keys(a).map((k) => [k, a[k] * (1 - f) + b[k] * f])); };
  const LOCKS = 22, locks = Array.from({ length: LOCKS }, () => ({ tone: 0.82 + 0.34 * rand(), end: 0.9 + 0.17 * rand(), out: 0.97 + 0.09 * rand() }));
  for (let h = 0; h < strands; h++) {
    const l = Math.floor(rand() * LOCKS), lock = locks[l], single = h % 14 === 0, middle = ((l + 0.5) / LOCKS) * 6.283, own = middle + (rand() - 0.5) * (6.283 / LOCKS) * 1.5;
    const start = 0.02 + 0.35 * rand() * rand(), end = Math.min(1.12, lock.end + 0.1 * (rand() - 0.5)), out = single ? 1.06 + 0.1 * rand() : lock.out + 0.05 * (rand() - 0.5), tone = lock.tone * (0.9 + 0.2 * rand()), id = rand(), line = [], away = [];
    for (let i = 0; i < n; i++) {
      const t = i / segments, s = start + (end - start) * t, c = at(Math.min(1, s)), a = own + (middle - own) * 0.6 * smooth(0.5, 1, s) + (single ? 0.12 * Math.sin(5 * t + 6 * id) : 0);
      const slim = (1 - 0.45 * smooth(0.85, 1.1, s)) * (1 + (out - 1) * smooth(0, 0.3, s)), way = [Math.cos(a), 0, Math.sin(a)];
      line.push([c.x + way[0] * (c.wide * slim + 0.001), c.y - Math.max(0, s - 1) * (shape[0].y - shape.at(-1).y), c.z + way[2] * (c.deep * slim + 0.001)]); away.push(way);
    }
    const first = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const t = i / segments, T = norm(line[Math.min(segments, i + 1)].map((v, k) => v - line[Math.max(0, i - 1)][k])), side = norm(cross(T, away[i])), nn = cross(side, T), up = nn[0] * away[i][0] + nn[2] * away[i][2] < 0 ? nn.map((v) => -v) : nn;
      const half = (single ? 0.0004 : 0.0013) * (0.25 + 0.75 * smooth(0, 0.12, t)) * (1 - 0.8 * smooth(0.65, 1, t)), g = tone * (0.75 + 0.25 * smooth(0, 0.25, t));
      for (const e of [-1, 1]) { for (let k = 0; k < 3; k++) pos.push(line[i][k] + e * half * side[k]); normals.push(...up); along.push(...T); card.push(e > 0 ? 1 : 0, 0.15 + 0.85 * t, id); shade.push(g); hairs.push(Math.max(1, (2 * half) / HAIR_GAP)); }
      if (i < segments) { const o = first + 2 * i; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
  }
  return { positions: new Float32Array(pos), shade: new Float32Array(shade), indices: new Uint32Array(idx), strands, normals: new Float32Array(normals), along: new Float32Array(along), card: new Float32Array(card), silver: new Float32Array(shade.length), hairs: new Float32Array(hairs), head: null };
}
