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
  curly: { curls: 430, each: 14, segments: 27, width: 0.0021, coil: 0.0075, pitch: 0.024, sink: 0.13, round: true, droop: 0.2, reach: (d, p, r) => 0.022 + 0.035 * smooth(1.67, 1.76, p[1]) + 0.026 * r },
  // the ends of an afro lie on a ball round the head, a little uneven
  afro: { curls: 1300, each: 8, segments: 15, width: 0.0021, coil: 0.0046, pitch: 0.019, sink: 0, round: true, droop: 0.5, reach: (d, p, r) => Math.max(0.018, 0.143 + 0.008 * r - Math.hypot(p[0], p[1] - 1.733, p[2] + 0.008)) },
  // hers grow all the way down (hairStyles.js has their hairline): curls that fall over the ears to the jaw, and an afro as round below as above
  'curly-her': { curls: 560, each: 12, segments: 26, width: 0.0023, coil: 0.0078, pitch: 0.025, sink: 0.13, round: true, droop: 0.2, reach: (d, p, r) => 0.035 + 0.065 * smooth(1.61, 1.72, p[1]) + 0.035 * r + 0.015 * smooth(0.2, 0.9, d[1]) },
  'afro-her': { curls: 1450, each: 8, segments: 15, width: 0.0022, coil: 0.0048, pitch: 0.019, sink: 0, round: true, droop: 0.75, reach: (d, p, r) => Math.max(0.028, 0.166 + 0.01 * r - Math.hypot(p[0], p[1] - 1.722, p[2] + 0.008)) },
};
/** What "curly" and "afro" are on her. */
export const HER_CURLS = { curly: 'curly-her', afro: 'afro-her' };
/** Hair that grows down round the ears: none on the ear, and in front of it the line climbs to the corner of the forehead (as in hairFuzz.js). */
const besideEar = (d) => {
  const k = skinAlong(d), x = Math.abs(d[0] * R[0] * k), y = C[1] + d[1] * R[1] * k, z = C[2] + d[2] * R[2] * k;
  return (x > 0.06 && z > -0.02 && z < 0.024 && y < 1.702) || (z >= 0.024 && y < 1.7 + 0.032 * smooth(0.03, 0.08, z) * smooth(0.5, 0.85, Math.abs(d[0])));
};
/** A man's hair in locks that lie along his head (a woman has her own, herHair.js). `flow`: which way a lock starts; `to`: hair pulled to a tie at that point, without falling; `bends`: between these heights the tail goes from moving mostly with the back (the third number: how much still with the head) to moving with the head. */
export const LOCKS = {
  // his longer hair: loose waves combed off the forehead to both sides, over the ears (wavy) or down to the jaw (bob)
  // `tip`: the height where a lock ends (r: random, f: 1 at the face, 0 at the back)
  wavy: { curls: 430, each: 20, segments: 20, width: 0.0031, coil: 0.0032, pitch: 0.085, sink: 32, off: 1.045, spread: 0.0105, tip: (r, f) => 1.582 + 0.075 * f + 0.035 * r, longest: 0.27 },
  bob: { curls: 430, each: 19, segments: 21, width: 0.0033, coil: 0.0042, pitch: 0.105, sink: 32, off: 1.045, spread: 0.0115, tip: (r, f) => 1.55 + 0.03 * f + 0.045 * r, longest: 0.36 },
  // combed back from the forehead, the strands to be seen
  swept: { curls: 430, each: 20, segments: 17, width: 0.0028, coil: 0.0012, pitch: 0.11, sink: 11, off: 1.05, spread: 0.0095, tip: (r) => 1.69 + 0.03 * r, longest: 0.13, start: 1.012, even: 0.007, low: 1.71, flow: (side, front, d) => { const back = smooth(0.1, 0.7, -d[2]); return [0.25 * d[0], 0.25 * front - 1.2 * back - 0.25 * (1 - front), -1 + back]; } },
  // short sides, the top combed over from a parting (`part`, metres to his left)
  sidepart: { curls: 330, each: 24, segments: 18, width: 0.0027, coil: 0.0011, pitch: 0.12, sink: 13, off: 1.05, spread: 0.0095, tip: (r) => 1.728 + 0.02 * r, longest: 0.15, start: 1.012, even: 0.006, low: 1.742, part: 0.04, flow: (side, front, d) => (side > 0 ? [0.8, -0.3, -0.7] : [-1, 0.45 * front, -0.45 + 0.1 * front]) },
  // short sides, loose curls on the top that fall a little forward
  curlytop: { curls: 300, each: 16, segments: 24, width: 0.0022, coil: 0.0066, pitch: 0.022, sink: 0.11, low: 1.738, round: true, droop: 0.35, spill: 0.6, reach: (d, p, r) => 0.007 + (0.017 + 0.014 * r) * smooth(1.74, 1.79, p[1]) + 0.004 * r + 0.012 * smooth(0.45, 0.85, d[1]) },
  ponytail: { curls: 760, each: 13, segments: 14, width: 0.0022, coil: 0.0005, pitch: 0.12, sink: 0, off: 1.016, spread: 0.0085, tip: () => 0, longest: 0.34, start: 1.006, even: 0.012, to: [0, 1.728, -0.082], extras: 1500, bends: [1.52, 1.7, 0.4] },
  topknot: { curls: 760, each: 13, segments: 14, width: 0.0022, coil: 0.0005, pitch: 0.12, sink: 0, off: 1.016, spread: 0.0085, tip: () => 0, longest: 0.34, start: 1.006, even: 0.012, to: [0, 1.81, -0.02], extras: 1500, drop: 0.008 },
};

/** A line again with n points. */
const evenly = (line, n) => Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * (line.length - 1), a = Math.min(line.length - 2, Math.floor(x)); return line[a].map((v, j) => v + (x - a) * (line[a + 1][j] - v)); });

/** A bent line without corners. */
const eased = (line) => { for (let k = 0; k < 3; k++) line = line.map((p, i) => (i && i < line.length - 1 ? p.map((v, j) => 0.5 * v + 0.25 * (line[i - 1][j] + line[i + 1][j])) : p)); return line; };

/** The middle line of a curl from the head in direction d, evenly spaced points; it stays off the skull and does not come down over the face. */
function middle(cfg, d, r, rand) {
  const up = norm(d.map((v, i) => v / R[i])), k = skinAlong(d), start = d.map((v, i) => C[i] + v * R[i] * k), n = cfg.segments, h = cfg.reach(d, start, r) / n;
  const lean = [0, 1, 2].map(() => (rand() - 0.5) * 0.5), brow = Math.min(1.752, start[1]) + (cfg.round ? 0.009 * rand() : 0);
  let p = start, way = norm(up.map((v, i) => v + lean[i] + (cfg.sink ? [0.5 * Math.sign(d[0] || 1) * smooth(0.3, 0.9, d[2]), 0, 0][i] : 0))); // at the forehead curls fall to the sides
  if (cfg.round) { // hers: from the crown they fall outwards instead of standing up; the fringe parts little; low ones hang over the ears and the nape
    const turn = Math.atan2(d[0], d[2]) + 2 * (rand() - 0.5), spill = cfg.sink ? (cfg.spill ?? 1) * smooth(0.6, 0.88, d[1]) : 0, part = cfg.sink ? 0.42 * Math.sign(d[0] || 1) * smooth(0.3, 0.9, d[2]) : 0;
    way = norm([(1 - spill) * (way[0] - part) + spill * Math.sin(turn), (1 - spill) * way[1] + 1.05 * spill - cfg.droop * (1 - smooth(0.05, 0.5, d[1])), ((1 - spill) * way[2] + spill * Math.cos(turn)) * (cfg.sink ? 1 - 0.65 * smooth(0.35, 0.8, d[2]) : 1)]); // over the forehead little goes forward, or it stands out like the peak of a cap
  }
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
const brink = (d) => 0.02 * smooth(0.6, 0.8, d[2]) * (1 - smooth(0.62, 0.8, d[1]));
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
  const k = skinAlong(d) * ((cfg.start ?? 1) + (cfg.start ? brink(d) : 0)), start = d.map((v, i) => C[i] + v * R[i] * k), side = Math.sign(start[0] - (cfg.part ?? PART)) || 1, front = smooth(0, 0.75, d[2]), tip = Math.min(cfg.tip(r, smooth(-0.3, 0.5, d[2])), start[1] - 0.025);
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
  // Some 180 000 points are worked out each time a style is chosen: plain numbers and arrays of the right size, no small lists for every point.
  const cfg = CURLS[style] ?? LOCKS[style], rand = rng(seed), n = cfg.segments + 1, most = cfg.curls * cfg.each + (cfg.extras ?? 0), v = 2 * n * most;
  const pos = new Float32Array(3 * v), normals = new Float32Array(3 * v), along = new Float32Array(3 * v), card = new Float32Array(3 * v), shade = new Float32Array(v), hairs = new Float32Array(v), idx = new Uint32Array(6 * cfg.segments * most);
  const line = new Float64Array(3 * n), away = new Float64Array(3 * n), turnUp = new Float64Array(3 * n), across = new Float64Array(3 * n), ts = Float64Array.from({ length: n }, (_, i) => i / (n - 1));
  const root = cfg.to ? 0.28 : 0.2, waves = !!cfg.spread, pull = waves ? 0.35 : 0.7, width = ts.map((t) => cfg.width * (root + (1 - root) * smooth(0, 0.22, t)) * (1 - 0.6 * smooth(0.6, 1, t))); // fine at the root: a hairline, not a row of teeth
  const swell = ts.map((t) => smooth(0, 0.3, t) * (1 - 0.35 * t)), gather = ts.map((t) => (cfg.to ? cfg.spread * (0.75 + 0.25 * smooth(0, 0.3, t)) * (1 - 0.5 * smooth(0.6, 1, t)) : waves ? cfg.spread * smooth(-0.1, 0.25, t) * (1 - 0.85 * smooth(0.35, 1, t)) : 0)); // a wave is a bundle that ends in a point
  const light = ts.map((t) => (cfg.tip ? 0.84 + 0.2 * smooth(0, 0.5, t) : 0.6 + 0.45 * smooth(0, 0.6, t))), inside = ts.map((t) => 0.28 * smooth(0.1, 0.4, t));
  let at = 0, tri = 0, made = 0, strands = 0;
  /** Two corners of a ribbon at a point (x, y, z) that runs along T and faces N. */
  const put = (i, x, y, z, Tx, Ty, Tz, Nx, Ny, Nz, half, id, g) => {
    let sx = Ty * Nz - Tz * Ny, sy = Tz * Nx - Tx * Nz, sz = Tx * Ny - Ty * Nx; const l = Math.hypot(sx, sy, sz) || 1; sx *= half / l; sy *= half / l; sz *= half / l;
    if (i < n - 1) { idx[tri++] = at; idx[tri++] = at + 1; idx[tri++] = at + 2; idx[tri++] = at + 1; idx[tri++] = at + 3; idx[tri++] = at + 2; }
    for (let e = -1; e < 2; e += 2, at++) {
      const o = 3 * at; pos[o] = x + e * sx; pos[o + 1] = y + e * sy; pos[o + 2] = z + e * sz; normals[o] = Nx; normals[o + 1] = Ny; normals[o + 2] = Nz; along[o] = Tx; along[o + 1] = Ty; along[o + 2] = Tz;
      card[o] = e > 0 ? 1 : 0; card[o + 1] = 0.15 + 0.85 * ts[i]; card[o + 2] = id; shade[at] = g; hairs[at] = (2 * half) / HAIR_GAP;
    }
  };
  for (let tries = 0; made < cfg.curls && tries < 40 * cfg.curls; tries++) {
    // spread evenly over the head (a spiral), not by lot: no bald spot, no knot
    const y = 1 - ((tries * 0.754877666) % 1) * 1.45, a = tries * 2.399963, w = Math.sqrt(1 - y * y), d = [Math.sin(a) * w, y, Math.cos(a) * w];
    if (C[1] + d[1] * R[1] * skinAlong(d) < lineOf(style, d) + 0.004 + (cfg.tip ? (cfg.even ?? 0.012) * ((tries * 0.618034) % 1) : 0) || pastLow(cfg, d) || ((cfg.round || cfg.to) && besideEar(d))) continue; // locks do not start in a row
    const r = rand(), pts = (cfg.tip ? wave : middle)(cfg, d, r, rand), phase = 6.283 * rand(), hand = rand() < 0.5 ? -1 : 1, tone = 0.78 + 0.4 * rand(), coil = cfg.coil * (0.75 + 0.5 * rand()) * (cfg.low && !cfg.tip ? 0.45 + 0.55 * smooth(cfg.low, cfg.low + 0.045, pts[0][1]) : 1); // smaller where the short sides begin
    const long = cfg.tip ? pts.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0) : cfg.reach(d, pts[0], r), frame = waves ? carried(pts) : null;
    for (let i = 0; i < n; i++) { // two directions across the lock, for all its strands
      let U = frame?.[i][0], W = frame?.[i][1];
      if (!frame) { const T = norm(pts[Math.min(n - 1, i + 1)].map((q, j) => q - pts[Math.max(0, i - 1)][j])); U = norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); W = cross(T, U); }
      for (let j = 0; j < 3; j++) { turnUp[3 * i + j] = U[j]; across[3 * i + j] = W[j]; }
    }
    for (let s = 0; s < cfg.each; s++) {
      const id = rand(), late = (waves ? 0.7 : 1.5) * (rand() - 0.5), lane = 6.283 * rand(), far = Math.sqrt(rand()), out = 0.7 + 0.6 * rand(), own = (0.88 + 0.24 * rand()) * tone, late0 = cfg.tip ? (cfg.to ? 0.09 : 0.14) * rand() : 0; // the hairs of a lock do not all start at one point
      const laneU = Math.cos(lane), laneW = Math.sin(lane);
      for (let i = 0; i < n; i++) {
        const turn = phase + hand * ((6.283 * ts[i] * long) / cfg.pitch) + late, size = coil * out * swell[i], wide = far * gather[i], ringU = Math.cos(turn), ringW = Math.sin(turn);
        const x = (late0 + (1 - late0) * ts[i]) * (n - 1), k = Math.min(n - 2, Math.floor(x)), f = x - k, p = pts[k], q = pts[k + 1], u = size * ringU + wide * laneU, m = size * ringW + (cfg.to ? 0.6 * smooth(0, 0.4, ts[i]) : 0.6) * wide * laneW;
        for (let j = 0; j < 3; j++) { const o = 3 * i + j; line[o] = p[j] + f * (q[j] - p[j]) + u * turnUp[o] + m * across[o]; away[o] = waves ? laneU * turnUp[o] + laneW * across[o] : ringU * turnUp[o] + ringW * across[o]; }
      }
      for (let i = 0; i < n; i++) {
        const o = 3 * i, b = 3 * Math.min(n - 1, i + 1), c = 3 * Math.max(0, i - 1), ax = away[o], ay = away[o + 1], az = away[o + 2];
        let Tx = line[b] - line[c], Ty = line[b + 1] - line[c + 1], Tz = line[b + 2] - line[c + 2], l = Math.hypot(Tx, Ty, Tz) || 1; Tx /= l; Ty /= l; Tz /= l;
        let hx = (line[o] - C[0]) / R[0] ** 2, hy = (line[o + 1] - C[1]) / R[1] ** 2, hz = (line[o + 2] - C[2]) / R[2] ** 2; l = Math.hypot(hx, hy, hz) || 1; hx /= l; hy /= l; hz /= l; // away from the head
        let Nx = hx + pull * ax, Ny = hy + pull * ay, Nz = hz + pull * az; l = Math.hypot(Nx, Ny, Nz) || 1; Nx /= l; Ny /= l; Nz /= l;
        put(i, line[o], line[o + 1], line[o + 2], Tx, Ty, Tz, Nx, Ny, Nz, width[i], id, own * light[i] * (1 + inside[i] * (hx * ax + hy * ay + hz * az))); // the inside of a curl and the roots lie in the shade
      }
      strands++;
    }
    made++;
  }
  // the tail or the knot behind the tie
  const tailFrom = at;
  const axis = cfg.extras ? Array.from({ length: 60 }, () => evenly(extraOf(style)(rand), n)).reduce((sum, l) => sum.map((p, i) => p.map((q, j) => q + l[i][j] / 60)), Array.from({ length: n }, () => [0, 0, 0])) : null, drop = cfg.drop ?? 0;
  for (let s = 0; s < (cfg.extras ?? 0); s++, strands++) {
    const drawn = extraOf(style)(rand), tail = Object.assign(eased(evenly(drawn, n)), { round: drawn.round }), id = rand(), own = 0.8 + 0.3 * rand();
    for (let i = 0; i < n; i++) {
      const p = tail[i], T = norm(tail[Math.min(n - 1, i + 1)].map((q, j) => q - tail[Math.max(0, i - 1)][j])), N = norm(p.map((q, j) => q - (tail.round ?? axis[i])[j]));
      put(i, p[0], p[1] - drop, p[2], ...T, ...N, 0.8 * cfg.width * (1 - 0.7 * smooth(0.6, 1, ts[i])), id, own);
    }
  }
  return { positions: pos.slice(0, 3 * at), shade: shade.slice(0, at), indices: idx.slice(0, tri), strands, normals: normals.slice(0, 3 * at), along: along.slice(0, 3 * at), card: card.slice(0, 3 * at), silver: new Float32Array(at), hairs: hairs.slice(0, at), head: cfg.bends ? new Float32Array(at).map((_, i) => (i < tailFrom ? 1 : cfg.bends[2] + (1 - cfg.bends[2]) * smooth(cfg.bends[0], cfg.bends[1], pos[3 * i + 1]))) : null };
}
