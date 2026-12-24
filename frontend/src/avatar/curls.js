// Curly hair, the afro, and a man's loose waves (medium wavy, bob): hair that falls or stands in coils. Pure maths on arrays, in the man's measures: metres, y up, face towards +z.
//
// Every curl has a middle line that leaves the head and, when it is long, sinks under its own weight; its strands wind round that line together, a little
// apart, so a curl reads as one ringlet with a light and a shaded side. The gaps between curls are what shows the hair as curly.
import { HAIR_GAP, HEAD_TOP, extraOf, lineOf, skinAlong } from './hairStyles.js';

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
const PART = 0.022; // a parting a little to one side
export const CURLS = {
  curly: { curls: 430, each: 14, segments: 27, width: 0.0021, coil: 0.0075, pitch: 0.024, sink: 0.13, reach: (d, p, r) => 0.055 + 0.03 * r + 0.02 * smooth(0.2, 0.9, d[1]) },
  // the ends of an afro lie on a ball round the head, a little uneven
  afro: { curls: 1150, each: 8, segments: 15, width: 0.0021, coil: 0.0048, pitch: 0.019, sink: 0, reach: (d, p, r) => Math.max(0.02, 0.158 + 0.01 * r - Math.hypot(p[0], p[1] - 1.735, p[2] + 0.005)) },
};
/** A man's hair in locks that lie along his head (a woman has her own, herHair.js). `flow`: which way a lock starts; `to`: hair pulled to a tie at that point, without falling. */
export const LOCKS = {
  // his longer hair: loose waves combed off the forehead to both sides, over the ears (wavy) or down to the jaw (bob)
  // `tip`: the height where a lock ends (r: random, f: 1 at the face, 0 at the back)
  wavy: { curls: 430, each: 20, segments: 20, width: 0.0031, coil: 0.0032, pitch: 0.085, sink: 32, off: 1.045, spread: 0.0105, tip: (r, f) => 1.582 + 0.075 * f + 0.035 * r, longest: 0.27 },
  bob: { curls: 430, each: 19, segments: 21, width: 0.0033, coil: 0.0042, pitch: 0.105, sink: 32, off: 1.045, spread: 0.0115, tip: (r, f) => 1.55 + 0.03 * f + 0.045 * r, longest: 0.36 },
  // combed back from the forehead, the strands to be seen
  swept: { curls: 430, each: 20, segments: 17, width: 0.0028, coil: 0.0012, pitch: 0.11, sink: 11, off: 1.05, spread: 0.0095, tip: (r) => 1.69 + 0.03 * r, longest: 0.13, start: 1.012, even: 0.007, low: 1.71, flow: (side, front, d) => { const back = smooth(0.1, 0.7, -d[2]); return [0.25 * d[0], 0.25 * front - 1.2 * back - 0.25 * (1 - front), -1 + back]; } },
  ponytail: { curls: 420, each: 20, segments: 14, width: 0.0026, coil: 0.0006, pitch: 0.12, sink: 0, off: 1.022, spread: 0.013, tip: () => 0, longest: 0.34, start: 1.014, even: 0.009, to: [0, 1.775, -0.078], extras: 1300 },
  topknot: { curls: 420, each: 20, segments: 14, width: 0.0026, coil: 0.0006, pitch: 0.12, sink: 0, off: 1.022, spread: 0.013, tip: () => 0, longest: 0.34, start: 1.014, even: 0.009, to: [0, 1.81, -0.02], extras: 1300, drop: 0.008 },
};

/** A line again with n points. */
const evenly = (line, n) => Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * (line.length - 1), a = Math.min(line.length - 2, Math.floor(x)); return line[a].map((v, j) => v + (x - a) * (line[a + 1][j] - v)); });

/** A bent line without corners. */
const eased = (line) => { for (let k = 0; k < 3; k++) line = line.map((p, i) => (i && i < line.length - 1 ? p.map((v, j) => 0.5 * v + 0.25 * (line[i - 1][j] + line[i + 1][j])) : p)); return line; };

/** The middle line of a curl from the head in direction d, evenly spaced points; it stays off the skull and does not come down over the face. */
function middle(cfg, d, r, rand) {
  const up = norm(d.map((v, i) => v / R[i])), k = skinAlong(d), start = d.map((v, i) => C[i] + v * R[i] * k), n = cfg.segments, h = cfg.reach(d, start, r) / n;
  const lean = [0, 1, 2].map(() => (rand() - 0.5) * 0.5), brow = Math.min(1.752, start[1]);
  let p = start, way = norm(up.map((v, i) => v + lean[i] + (cfg.sink ? [0.5 * Math.sign(d[0] || 1) * smooth(0.3, 0.9, d[2]), 0, 0][i] : 0))); // at the forehead curls fall to the sides
  const pts = [p];
  for (let i = 0; i < n; i++) {
    way = norm([way[0], way[1] - cfg.sink, way[2]]);
    p = p.map((v, j) => v + way[j] * h);
    const q = p.map((v, j) => (v - C[j]) / R[j]), l = Math.hypot(...q), least = skinAlong(q.map((v) => v / l)) * 1.07 * (1 + 0.03 * r);
    if (cfg.sink && l < least) p = q.map((v, j) => C[j] + (v / l) * least * R[j]);
    if (p[2] > 0.045 && p[1] < brow && Math.abs(p[0]) < 0.075) p = [p[0], brow, p[2]]; // a fringe ends above the brows; a curl that starts lower does not go below its root
    pts.push(p);
  }
  return pts;
}

/** His forehead ends in a low ridge that HEAD_SKIN does not have: hair that lies flat starts further out there. */
const brink = (d) => 0.035 * smooth(0.6, 0.8, d[2]) * (1 - smooth(0.62, 0.8, d[1]));
/** A lock pulled tight along the head to the tie. */
function pulled(cfg, start, rand) {
  const unit = (p) => norm(p.map((v, j) => (v - C[j]) / R[j])), a = unit(start), b = unit(cfg.to), angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), off = cfg.off + 0.02 * rand(), n = cfg.segments;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, w = [Math.sin((1 - t) * angle), Math.sin(t * angle)].map((v) => v / Math.max(1e-4, Math.sin(angle))), d = norm(a.map((v, j) => w[0] * v + w[1] * b[j])), k = skinAlong(d) * (cfg.start + brink(d) + (off - cfg.start) * smooth(0, 0.2, t));
    return d.map((v, j) => C[j] + v * R[j] * k);
  });
}
/**
 * The middle line of a loose wave: combed from the parting to the side and back, lying on the head, and hanging from where the head falls away.
 * It ends at a height, not after a length, so that locks from the crown cover those below them.
 */
function wave(cfg, d, r, rand) {
  const k = skinAlong(d) * ((cfg.start ?? 1) + (cfg.start ? brink(d) : 0)), start = d.map((v, i) => C[i] + v * R[i] * k), side = Math.sign(start[0] - PART) || 1, front = smooth(0, 0.75, d[2]), tip = Math.min(cfg.tip(r, smooth(-0.3, 0.5, d[2])), start[1] - 0.025);
  const step = 0.005, layer = cfg.off + 0.04 * rand() + 0.07 * smooth(1.68, 1.8, start[1]) * rand(), out = (q) => norm(q.map((v, j) => (v - C[j]) / R[j] ** 2)), fan = 0.35 * (rand() - 0.5);
  if (cfg.to) return pulled(cfg, start, rand);
  let p = start, up = out(p), way = cfg.flow ? cfg.flow(side, front, d) : [side * (0.12 + 0.85 * smooth(-0.4, 0.4, d[2]) * smooth(0.1, 0.6, d[1])), -0.5 * (1 - front), -0.55 * front * smooth(0, 0.5, d[1]) - 0.15 + fan], flat = way[0] * up[0] + way[1] * up[1] + way[2] * up[2];
  way = norm(way.map((v, j) => v + (0.22 * front - flat) * up[j])); // along the head, lifted a little at the forehead
  const line = [p];
  for (let i = 0; i * step < cfg.longest && p[1] > tip; i++) {
    const open = smooth(0.03, 0.075, p[2]) * (1 - smooth(0.055, 0.078, Math.abs(p[0]))); // over the forehead hair is held by its root: it goes aside before it falls
    way = norm([way[0] + open * 0.12 * side, way[1] - cfg.sink * step * (1 - open), way[2] - 0.02 * open]);
    p = p.map((v, j) => v + way[j] * step); up = out(p);
    const q = p.map((v, j) => (v - C[j]) / R[j]), l = Math.hypot(...q), least = skinAlong(q.map((v) => v / l)) * ((cfg.start ?? 1) + (layer - (cfg.start ?? 1)) * smooth(0, 6, i)), into = way[0] * up[0] + way[1] * up[1] + way[2] * up[2];
    if (l < least) { p = q.map((v, j) => C[j] + (v / l) * least * R[j]); if (into < 0) way = norm(way.map((v, j) => v - into * up[j])); } // it slides along the head
    else if (l > least * 1.02) way = norm(way.map((v, j) => v - Math.min(0.35, 3 * (l / least - 1.02)) * up[j])); // and does not stand away from it
    line.push(p);
  }
  return evenly(line, cfg.segments + 1);
}

/** Two directions across a line at each of its points, carried along it without a jump. */
function carried(pts) {
  const out = []; let U = null;
  for (let i = 0; i < pts.length; i++) {
    const T = norm(pts[Math.min(pts.length - 1, i + 1)].map((v, j) => v - pts[Math.max(0, i - 1)][j])), from = U ?? cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), k = from[0] * T[0] + from[1] * T[1] + from[2] * T[2];
    U = norm(from.map((v, j) => v - k * T[j])); out.push([U, cross(T, U)]);
  }
  return out;
}

/** Whether a place is on the short back of a cut whose locks are on the top only. */
const pastLow = (cfg, d) => cfg.low && C[1] + d[1] * R[1] * skinAlong(d) < cfg.low;

/** The same arrays as buildHair in hairStyles.js. */
export function buildCurls(style, { seed = 5 } = {}) {
  const cfg = CURLS[style] ?? LOCKS[style], rand = rng(seed), n = cfg.segments + 1, pos = [], normals = [], along = [], card = [], shade = [], hairs = [], idx = [];
  let made = 0;
  for (let tries = 0; made < cfg.curls && tries < 40 * cfg.curls; tries++) {
    // spread evenly over the head (a spiral), not by lot: no bald spot, no knot
    const y = 1 - ((tries * 0.754877666) % 1) * 1.45, a = tries * 2.399963, w = Math.sqrt(1 - y * y), d = [Math.sin(a) * w, y, Math.cos(a) * w];
    if (C[1] + d[1] * R[1] * skinAlong(d) < lineOf(style, d) + 0.004 + (cfg.tip ? (cfg.even ?? 0.012) * ((tries * 0.618034) % 1) : 0) || pastLow(cfg, d)) continue; // locks do not start in a row
    const r = rand(), pts = (cfg.tip ? wave : middle)(cfg, d, r, rand), phase = 6.283 * rand(), hand = rand() < 0.5 ? -1 : 1, tone = 0.78 + 0.4 * rand(), coil = cfg.coil * (0.75 + 0.5 * rand()), long = cfg.tip ? pts.reduce((sum, p, i) => sum + (i ? Math.hypot(...p.map((v, j) => v - pts[i - 1][j])) : 0), 0) : cfg.reach(d, pts[0], r);
    const frame = cfg.spread ? carried(pts) : null;
    for (let s = 0; s < cfg.each; s++) {
      const first = pos.length / 3, id = rand(), late = (cfg.spread ? 0.7 : 1.5) * (rand() - 0.5), lane = 6.283 * rand(), far = Math.sqrt(rand()), out = 0.7 + 0.6 * rand(), own = (0.88 + 0.24 * rand()) * tone, line = [], away = [], late0 = cfg.tip ? 0.14 * rand() : 0; // the hairs of a lock do not all start at one point
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), T = norm(pts[Math.min(n - 1, i + 1)].map((v, j) => v - pts[Math.max(0, i - 1)][j])), U = cfg.spread ? frame[i][0] : norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), W = cfg.spread ? frame[i][1] : cross(T, U), wide = cfg.spread ? cfg.spread * far * smooth(-0.1, 0.25, t) * (1 - 0.85 * smooth(0.35, 1, t)) : 0; // a wave is a bundle that ends in a point
        const turn = phase + hand * ((6.283 * t * long) / cfg.pitch) + late, size = coil * out * smooth(0, 0.3, t) * (1 - 0.35 * t), ring = [0, 1, 2].map((j) => Math.cos(turn) * U[j] + Math.sin(turn) * W[j]);
        const x = (late0 + (1 - late0) * t) * (n - 1), k = Math.min(n - 2, Math.floor(x));
        line.push(pts[k].map((v, j) => v + (x - k) * (pts[k + 1][j] - v) + size * ring[j] + wide * (Math.cos(lane) * U[j] + 0.6 * Math.sin(lane) * W[j]))); away.push(cfg.spread ? [0, 1, 2].map((j) => Math.cos(lane) * U[j] + Math.sin(lane) * W[j]) : ring);
      }
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), p = line[i], T = norm(line[Math.min(n - 1, i + 1)].map((v, j) => v - line[Math.max(0, i - 1)][j])), head = norm(p.map((v, j) => (v - C[j]) / R[j] ** 2));
        const nn = norm(head.map((v, j) => v + (cfg.spread ? 0.35 : 0.7) * away[i][j])), side = norm(cross(T, nn)), root = cfg.to ? 0.28 : 0.2, half = cfg.width * (root + (1 - root) * smooth(0, 0.22, t)) * (1 - 0.6 * smooth(0.6, 1, t)); // fine at the root: a hairline, not a row of teeth
        const facing = head[0] * away[i][0] + head[1] * away[i][1] + head[2] * away[i][2], g = own * (cfg.tip ? 0.84 + 0.2 * smooth(0, 0.5, t) : 0.6 + 0.45 * smooth(0, 0.6, t)) * (1 + 0.28 * facing * smooth(0.1, 0.4, t)); // the inside of a curl and the roots lie in the shade
        for (const e of [-1, 1]) { pos.push(p[0] + e * half * side[0], p[1] + e * half * side[1], p[2] + e * half * side[2]); normals.push(...nn); along.push(...T); card.push(e > 0 ? 1 : 0, 0.15 + 0.85 * t, id); shade.push(g); hairs.push((2 * half) / HAIR_GAP); }
        if (i < n - 1) { const o = first + 2 * i; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      }
    }
    made++;
  }
  // the tail or the knot behind the tie
  const axis = cfg.extras ? Array.from({ length: 60 }, () => evenly(extraOf(style)(rand), n)).reduce((sum, l) => sum.map((p, i) => p.map((v, j) => v + l[i][j] / 60)), Array.from({ length: n }, () => [0, 0, 0])) : null;
  for (let s = 0; s < (cfg.extras ?? 0); s++) {
    const line = eased(evenly(extraOf(style)(rand), n)).map(([x, y, z]) => [x, y - (cfg.drop ?? 0), z]), first = pos.length / 3, id = rand(), own = 0.8 + 0.3 * rand();
    for (let i = 0; i < n; i++) {
      const p = line[i], t = i / (n - 1), T = norm(line[Math.min(n - 1, i + 1)].map((v, j) => v - line[Math.max(0, i - 1)][j])), nn = norm(p.map((v, j) => v - axis[i][j] + (j === 1 ? cfg.drop ?? 0 : 0))), side = norm(cross(T, nn)), half = 0.8 * cfg.width * (1 - 0.7 * smooth(0.6, 1, t));
      for (const e of [-1, 1]) { pos.push(p[0] + e * half * side[0], p[1] + e * half * side[1], p[2] + e * half * side[2]); normals.push(...nn); along.push(...T); card.push(e > 0 ? 1 : 0, 0.15 + 0.85 * t, id); shade.push(own); hairs.push((2 * half) / HAIR_GAP); }
      if (i < n - 1) { const o = first + 2 * i; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
  }
  return { positions: new Float32Array(pos), shade: new Float32Array(shade), indices: new Uint32Array(idx), strands: made * cfg.each + (cfg.extras ?? 0), normals: new Float32Array(normals), along: new Float32Array(along), card: new Float32Array(card), silver: new Float32Array(shade.length), hairs: new Float32Array(hairs), head: null };
}
