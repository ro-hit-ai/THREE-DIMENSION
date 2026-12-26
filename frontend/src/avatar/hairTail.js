// The ponytail of Character > Female: strands instead of the two painted sheets of her model. Pure maths on arrays, in her own model's measures (metres, y up,
// face towards +z), where the tie of her tied-back hair is. It hangs on her head's bone, as the sheets did.
//
// With it come the fine short hairs at her forehead and temples, so that the hair painted on her head does not begin as an edge.
//
// A tail is round: narrow in the tie, full below it, and it ends in locks of their own lengths. Strands of a lock draw together towards its tip.
import { HAIR_GAP } from './hairStyles.js';
import { evenly } from './hairHang.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** The middle of the tail from inside the tie to its end. */
const MIDDLE = evenly([[-0.008, 1.651, -0.152], [-0.008, 1.651, -0.174], [-0.008, 1.649, -0.188], [-0.007, 1.640, -0.201], [-0.006, 1.624, -0.209], [-0.005, 1.6, -0.212], [-0.004, 1.56, -0.211], [-0.004, 1.51, -0.207], [-0.003, 1.46, -0.203], [-0.002, 1.41, -0.203], [0, 1.352, -0.21]], 33);
const TAIL = { strands: 1000, single: 110, segments: 14, width: 0.0024, locks: 19, wave: 0.0045 };
/** Half the tail's width and depth at a share s of its length. */
const wide = (s) => mix(0.0235, 0.047, smooth(0.12, 0.42, s)) * (1 - 0.5 * smooth(0.6, 1, s)), deep = (s) => mix(0.0195, 0.032, smooth(0.12, 0.42, s)) * (1 - 0.45 * smooth(0.6, 1, s));
const at = (s) => { const x = Math.min(MIDDLE.length - 1.0001, Math.max(0, s) * (MIDDLE.length - 1)), i = Math.floor(x), f = x - i; return MIDDLE[i].map((v, k) => mix(v, MIDDLE[i + 1][k], f)); };

/** The same arrays as buildHair in hairStyles.js. */
export function buildHerTail({ seed = 23 } = {}) {
  const rand = rng(seed), n = TAIL.segments + 1, total = TAIL.strands, v = 2 * n * total, locks = Array.from({ length: TAIL.locks }, (_, i) => ({ a: i * 2.4, r: Math.sqrt((i + 0.5) / TAIL.locks), end: 0.99 - 0.17 * Math.sqrt((i + 0.5) / TAIL.locks) - 0.09 * rand(), tone: rand(), phase: 6.283 * rand() }));
  const positions = new Float32Array(3 * v), normals = new Float32Array(3 * v), alongs = new Float32Array(3 * v), card = new Float32Array(3 * v), shade = new Float32Array(v), hairs = new Float32Array(v), indices = new Uint32Array(6 * (n - 1) * total);
  for (let s = 0, q = 0; s < total; s++) { // from the outside inwards: what lies under other hair is then not drawn
    const single = s >= total - TAIL.single, a = 6.283 * rand(), r = single ? 1 : (1 - (s + rand()) / (total - TAIL.single + 1)) ** 0.36, own = [r * Math.cos(a), r * Math.sin(a)];
    const lock = locks.reduce((p, l) => (Math.hypot(l.r * Math.cos(l.a) - own[0], l.r * Math.sin(l.a) - own[1]) < Math.hypot(p.r * Math.cos(p.a) - own[0], p.r * Math.sin(p.a) - own[1]) ? l : p));
    const middle = [lock.r * Math.cos(lock.a), lock.r * Math.sin(lock.a)], outer = Math.min(1, Math.hypot(own[0] - middle[0], own[1] - middle[1]) * 3.2), id = rand(), stray = single ? 0.003 + 0.008 * rand() ** 2 : 0;
    const end = lock.end * (1 - 0.1 * outer * rand() - 0.12 * rand() ** 3), phase = lock.phase + 0.7 * rand(), pts = [], from = single ? 0.1 + 0.4 * rand() : 0;
    for (let i = 0; i < n; i++) {
      const t = mix(from, end, i / (n - 1)), c = at(t), w = wide(t), d = deep(t), together = 0.42 * smooth(0.35, end, t) * (single ? 0.3 : 1), x = mix(own[0], middle[0], together), z = mix(own[1], middle[1], together), l = Math.hypot(x, z) || 1;
      const swing = TAIL.wave * smooth(0.25, 0.7, t), out = stray * smooth(0, 0.5, i / (n - 1));
      // across the tail: its own x, and the direction square to its middle line (at the tie it leaves the head backwards, below it hangs)
      const e = at(t + 0.02), b = at(t - 0.02), run = norm([0, e[1] - b[1], e[2] - b[2]]), side = [0, -run[2], run[1]];
      const px = x * w + (x / l) * out + swing * Math.sin(phase + 11 * t), pz = -(z * d + (z / l) * out + swing * Math.cos(phase + 9 * t));
      pts.push([c[0] + px, c[1] + side[1] * pz, c[2] + side[2] * pz]);
    }
    const depth = Math.min(1, Math.hypot(own[0], own[1])), tone = (0.86 + 0.22 * rand()) * mix(0.6, 1.05, depth ** 2) * mix(0.68, 1.3, lock.tone) * (1 - 0.35 * outer), first = 2 * n * s;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a0 = pts[Math.max(0, i - 1)], b0 = pts[Math.min(n - 1, i + 1)], t = i / (n - 1), along = norm([b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]]), c = at(mix(from, end, t));
      let nn = [(p[0] - c[0]) / wide(t), (p[1] - c[1]) / deep(t), (p[2] - c[2]) / deep(t)]; const flat = nn[0] * along[0] + nn[1] * along[1] + nn[2] * along[2]; nn = norm(nn.map((x, k) => x - flat * along[k] + 1e-4));
      const across = norm(cross(along, nn)), w = (single ? 0.0003 : TAIL.width) * mix(0.6, 1, smooth(0, 0.3, t)) * (1 - 0.7 * smooth(0.6, 1, t));
      for (const e of [-1, 1]) {
        const o = first + 2 * i + (e > 0 ? 1 : 0);
        for (let k = 0; k < 3; k++) { positions[3 * o + k] = p[k] + e * w * across[k]; normals[3 * o + k] = nn[k]; alongs[3 * o + k] = along[k]; }
        card[3 * o] = single ? 0.5 + 0.05 * e : e > 0 ? 1 : 0; card[3 * o + 1] = single ? 0.35 + 0.65 * t : 0.1 + 0.33 * smooth(0, 0.3, t) + 0.57 * smooth(0.62, 1, t); card[3 * o + 2] = id; shade[o] = tone * mix(0.7, 1, smooth(0, 0.25, t)); hairs[o] = (2 * w) / HAIR_GAP;
      }
      if (i < n - 1) { const o = first + 2 * i; indices.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q); q += 6; }
    }
  }
  return { positions, shade, indices, strands: total, normals, along: alongs, card, silver: new Float32Array(v), hairs, head: null };
}

/** What fills the tail: a smooth body under the outer strands, in their shade. It hides the strands behind it, which then cost nothing to draw, and closes the gaps. { positions, indices } */
export function buildTailCore() {
  const rings = 16, round = 14, positions = [], indices = [];
  for (let i = 0; i <= rings; i++) {
    const t = 0.02 + (0.74 * i) / rings, c = at(t), e = at(t + 0.02), b = at(t - 0.02), run = norm([0, e[1] - b[1], e[2] - b[2]]), k = 0.84 * (1 - smooth(0.5, 1, i / rings));
    for (let j = 0; j < round; j++) { const a = (j / round) * 6.2832, x = Math.cos(a) * wide(t) * k, z = -Math.sin(a) * deep(t) * k; positions.push(c[0] + x, c[1] - run[2] * z, c[2] + run[1] * z); }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < round; j++) { const a = i * round + j, b = i * round + ((j + 1) % round); indices.push(a, a + round, b, b, a + round, b + round); }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** Where the hair painted on her head begins, by the angle from the front (every 10 degrees; the same on both sides): heights in her model. */
const LINE = [1.703, 1.697, 1.696, 1.695, 1.693, 1.690, 1.686, 1.680, 1.676, 1.670, 1.660], DEG = Math.PI / 180;
export const herLine = (angle) => { const x = Math.min(LINE.length - 1.001, Math.abs(angle) / (10 * DEG)), i = Math.floor(x); return mix(LINE[i], LINE[i + 1], x - i); };
const STEP = 2 * DEG, LOW = 1.6, HIGH = 1.738, RISE = 0.003, COLS = 111, ROWS = Math.round((HIGH - LOW) / RISE) + 1;
/** How far her skin is from the upright line through the middle of her head, by angle (-110 to 110 degrees) and height. */
function skinTable(p, index) {
  const far = new Float32Array(COLS * ROWS), P = (i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [P(index[t]), P(index[t + 1]), P(index[t + 2])];
    if (Math.max(a[1], b[1], c[1]) < LOW || Math.min(a[2], b[2], c[2]) < -0.06) continue;
    const n = Math.min(24, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2])) / 0.0012));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
      const q = [0, 1, 2].map((k) => (a[k] * (n - i - j) + b[k] * i + c[k] * j) / n), col = Math.round(Math.atan2(q[0], q[2]) / STEP) + 55, row = Math.round((q[1] - LOW) / RISE);
      if (col >= 0 && col < COLS && row >= 0 && row < ROWS) far[row * COLS + col] = Math.max(far[row * COLS + col], Math.hypot(q[0], q[2]));
    }
  }
  return (angle, y) => {
    const x = Math.max(0, Math.min(COLS - 1.001, angle / STEP + 55)), z = Math.max(0, Math.min(ROWS - 1.001, (y - LOW) / RISE)), i = Math.floor(x), j = Math.floor(z), at = (u, v) => far[(j + v) * COLS + i + u], all = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
    return Math.min(...all) > 0 ? mix(mix(all[0], all[1], x - i), mix(all[2], all[3], x - i), z - j) : 0;
  };
}
const FINE = { hairs: 560, points: 7, width: 0.0001 };
/** The fine hairs along her hairline, on her head's own surface (positions and triangles of the head mesh): combed back like the rest, some of them loose. The same arrays as buildHerTail. */
export function buildHerFineHairs(position, index, { seed = 31 } = {}) {
  const rand = rng(seed), skin = skinTable(position, index), n = FINE.points, out = { positions: [], normals: [], along: [], card: [], shade: [], hairs: [], indices: [] };
  let made = 0;
  for (let tries = 0; made < FINE.hairs && tries < 4 * FINE.hairs; tries++) {
    const angle = (rand() * 2 - 1) * 80 * DEG, loose = rand() < 0.12, beside = smooth(0.35, 1.2, Math.abs(angle)), out1 = 0.0004 + (loose ? 0.003 : 0.0009) * rand(), long = 0.009 + 0.014 * rand(), turn = (rand() - 0.5) * (loose ? 1.6 : 0.7), bend = (rand() - 0.5) * 0.9;
    let a = angle, y = herLine(angle) - 0.0035 + 0.011 * rand() + 0.0016 * Math.sin(angle * 31 + 2 * Math.sin(angle * 13)); const pts = [];
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1), r = skin(a, y); if (!r) break;
      const stand = 0.0003 + out1 * Math.sin(2.2 * s); pts.push([Math.sin(a) * (r + stand), y + 0.4 * stand, Math.cos(a) * (r + stand)]);
      const way = mix(0.12, 1.15, beside) + turn + bend * s, h = long / (n - 1); a += (Math.sign(angle || 1) * Math.sin(way) * h) / r; y += Math.cos(way) * h; // up from the forehead, back at the temples
    }
    if (pts.length < n) continue;
    const id = rand(), tone = 0.85 + 0.5 * rand(), first = out.positions.length / 3;
    pts.forEach((p, i) => {
      const u = pts[Math.max(0, i - 1)], v = pts[Math.min(n - 1, i + 1)], t = i / (n - 1), along = norm(v.map((c, k) => c - u[k])), nn = norm([p[0], 0.45 * Math.hypot(p[0], p[2]), p[2]]), across = norm(cross(along, nn)), w = FINE.width * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.15 + t)));
      for (const e of [-1, 1]) { out.positions.push(...p.map((c, k) => c + e * w * across[k])); out.normals.push(...nn); out.along.push(...along); out.card.push(0.5 + 0.05 * e, 0.35 + 0.65 * t, id); out.shade.push(tone); out.hairs.push(1); }
      if (i < n - 1) { const o = first + 2 * i; out.indices.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    });
    made++;
  }
  const f = (k) => new Float32Array(out[k]);
  return { positions: f('positions'), normals: f('normals'), along: f('along'), card: f('card'), shade: f('shade'), hairs: f('hairs'), silver: new Float32Array(out.shade.length), indices: new Uint32Array(out.indices), strands: made, head: null };
}
