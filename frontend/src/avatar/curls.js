// Curly hair and the afro: hair that falls or stands in coils. Pure maths on arrays, in the man's measures: metres, y up, face towards +z.
//
// Every curl has a middle line that leaves the head and, when it is long, sinks under its own weight; its strands wind round that line together, a little
// apart, so a curl reads as one ringlet with a light and a shaded side. The gaps between curls are what shows the hair as curly.
import { HAIR_GAP, HEAD_TOP, lineOf, skinAlong } from './hairStyles.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const { c: C, r: R } = HEAD_TOP;

/**
 * curls, each: how many and the strands of each; coil: radius of a ringlet, pitch: metres down it for one turn; sink: how fast it bends down;
 * reach(d, p, r): its length in metres from the place p in direction d (r: random)
 */
export const CURLS = {
  curly: { curls: 430, each: 14, segments: 27, width: 0.0021, coil: 0.0075, pitch: 0.024, sink: 0.13, reach: (d, p, r) => 0.055 + 0.03 * r + 0.02 * smooth(0.2, 0.9, d[1]) },
  // the ends of an afro lie on a ball round the head, a little uneven
  afro: { curls: 1150, each: 8, segments: 15, width: 0.0021, coil: 0.0048, pitch: 0.019, sink: 0, reach: (d, p, r) => Math.max(0.02, 0.158 + 0.01 * r - Math.hypot(p[0], p[1] - 1.735, p[2] + 0.005)) },
};

/** The middle line of a curl from the head in direction d, evenly spaced points; it stays off the skull and does not come down over the face. */
function middle(cfg, d, r, rand) {
  const up = norm(d.map((v, i) => v / R[i])), k = skinAlong(d), start = d.map((v, i) => C[i] + v * R[i] * k), n = cfg.segments, h = cfg.reach(d, start, r) / n;
  const lean = [0, 1, 2].map(() => (rand() - 0.5) * 0.5), brow = Math.min(1.752, start[1]);
  let p = start, way = norm(up.map((v, i) => v + lean[i] + (cfg.sink ? [0.5 * Math.sign(d[0] || 1) * smooth(0.3, 0.9, d[2]), 0, 0][i] : 0))); // at the forehead curls fall to the sides
  const pts = [p];
  for (let i = 0; i < n; i++) {
    way = norm([way[0], way[1] - cfg.sink, way[2]]);
    p = p.map((v, j) => v + way[j] * h);
    const q = p.map((v, j) => (v - C[j]) / R[j]), l = Math.hypot(...q), least = skinAlong(q.map((v) => v / l)) * 1.07;
    if (cfg.sink && l < least) p = q.map((v, j) => C[j] + (v / l) * least * R[j]);
    if (p[2] > 0.045 && p[1] < brow && Math.abs(p[0]) < 0.075) p = [p[0], brow, p[2]]; // a fringe ends above the brows; a curl that starts lower does not go below its root
    pts.push(p);
  }
  return pts;
}

/** The same arrays as buildHair in hairStyles.js. */
export function buildCurls(style, { seed = 5 } = {}) {
  const cfg = CURLS[style], rand = rng(seed), n = cfg.segments + 1, pos = [], normals = [], along = [], card = [], shade = [], hairs = [], idx = [];
  let made = 0;
  for (let tries = 0; made < cfg.curls && tries < 40 * cfg.curls; tries++) {
    // spread evenly over the head (a spiral), not by lot: no bald spot, no knot
    const y = 1 - ((tries * 0.754877666) % 1) * 1.45, a = tries * 2.399963, w = Math.sqrt(1 - y * y), d = [Math.sin(a) * w, y, Math.cos(a) * w];
    if (C[1] + d[1] * R[1] * skinAlong(d) < lineOf(style, d) + 0.004) continue;
    const r = rand(), pts = middle(cfg, d, r, rand), phase = 6.283 * rand(), hand = rand() < 0.5 ? -1 : 1, tone = 0.78 + 0.4 * rand(), coil = cfg.coil * (0.75 + 0.5 * rand()), long = cfg.reach(d, pts[0], r);
    for (let s = 0; s < cfg.each; s++) {
      const first = pos.length / 3, id = rand(), late = 1.5 * (rand() - 0.5), out = 0.7 + 0.6 * rand(), own = (0.88 + 0.24 * rand()) * tone, line = [], away = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), T = norm(pts[Math.min(n - 1, i + 1)].map((v, j) => v - pts[Math.max(0, i - 1)][j])), U = norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), W = cross(T, U);
        const turn = phase + hand * ((6.283 * t * long) / cfg.pitch) + late, size = coil * out * smooth(0, 0.3, t) * (1 - 0.35 * t), ring = [0, 1, 2].map((j) => Math.cos(turn) * U[j] + Math.sin(turn) * W[j]);
        line.push(pts[i].map((v, j) => v + size * ring[j])); away.push(ring);
      }
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), p = line[i], T = norm(line[Math.min(n - 1, i + 1)].map((v, j) => v - line[Math.max(0, i - 1)][j])), head = norm(p.map((v, j) => (v - C[j]) / R[j] ** 2));
        const nn = norm(head.map((v, j) => v + 0.7 * away[i][j])), side = norm(cross(T, nn)), half = cfg.width * (0.2 + 0.8 * smooth(0, 0.22, t)) * (1 - 0.6 * smooth(0.6, 1, t)); // fine at the root: a hairline, not a row of teeth
        const facing = head[0] * away[i][0] + head[1] * away[i][1] + head[2] * away[i][2], g = own * (0.6 + 0.45 * smooth(0, 0.6, t)) * (1 + 0.28 * facing * smooth(0.1, 0.4, t)); // the inside of a curl and the roots lie in the shade
        for (const e of [-1, 1]) { pos.push(p[0] + e * half * side[0], p[1] + e * half * side[1], p[2] + e * half * side[2]); normals.push(...nn); along.push(...T); card.push(e > 0 ? 1 : 0, 0.15 + 0.85 * t, id); shade.push(g); hairs.push((2 * half) / HAIR_GAP); }
        if (i < n - 1) { const o = first + 2 * i; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      }
    }
    made++;
  }
  return { positions: new Float32Array(pos), shade: new Float32Array(shade), indices: new Uint32Array(idx), strands: made * cfg.each, normals: new Float32Array(normals), along: new Float32Array(along), card: new Float32Array(card), silver: new Float32Array(shade.length), hairs: new Float32Array(hairs), head: null };
}
