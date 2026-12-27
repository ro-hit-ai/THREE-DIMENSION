// Loose hair of Character > Female: long, long and wavy, and a bob. Pure maths on arrays, in the man's measures (womanFit.js): metres, y up, face towards +z.
//
// Every strand lies on a line that is combed, not simulated: it leaves the parting, runs over the head to the place where the head falls away, and hangs
// from there. Lines next to each other at the parting stay next to each other to the tips, so strands never cross and the scalp is never bare between
// them. A strand may start anywhere along its line (hair grows all over the head); the ones from the parting lie on top of those that start lower.
// Below the ears hair falls in locks: strands near each other draw together towards the tips, and every lock has its own length, depth, wave and tone. That,
// layers cut shorter towards the face, and loose single hairs at the edge are what keeps it from reading as one solid sheet. A man's long hair is made the same way.
import { HAIR_GAP, HEAD_TOP, skinAlong } from './hairStyles.js';
import { evenly, hangDown, withHead } from './hairHang.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Hers: close to the head on top, no roll over the forehead; fine: the share of short fine hairs that grow from the hairline itself, each from its own height, so that it is no ruled line; behind: on her right all of it falls behind the shoulder, on her left a part of it (`forward`) lies in front; open: half the width of the parting, where the skin shows; soft: how wide the short hair at the forehead fades into the skin (metres)
const SOFT = { across: 61, high: 36, arch: 0.012, lift: 0.5, wisps: 0.8, back: 0.13, fine: true, open: 0.0006, soft: 0.017 };
/**
 * strands, width (half a ribbon, metres); body: how far the top layer stands off the head; part: where the parting is (metres, + is her left);
 * tip(u, r): the height of the tips (u: 0 beside the face, 1 the middle of the back; r: random); wave: metres to each side, its length and from which height it starts;
 * forward: the hair with a smaller u lies in front of the shoulder; tuck: how far the tips turn in;
 * point: how much shorter the outer strands of a lock are, so it ends in a point; depth: how dark it is between two locks (0..1)
 * wisps: the share of the loose single hairs that hang beside the face, so that its edge is not a curtain's
 * locks: on each side; gather: how far a lock draws together at its tips (0..1); uneven: how much shorter a lock may be; frame: how much shorter the layers beside the face are
 */
export const HER_HAIR = {
  long: { ...SOFT, strands: 9000, segments: 26, width: 0.0034, body: 0.013, part: 0.012, tip: (u, r) => 1.285 - 0.05 * u - 0.05 * r * r, wave: 0.0065, waveLength: 0.2, forward: 0.34, behind: true, tuck: 0.012, locks: 22, gather: 0.55, uneven: 0.06, frame: 0.07, point: 0.045, depth: 0.5 },
  longwavy: { ...SOFT, strands: 9000, segments: 34, width: 0.0034, body: 0.0155, part: 0.024, tip: (u, r) => 1.3 - 0.05 * u - 0.05 * r * r, wave: 0.0125, waveLength: 0.135, forward: 0.36, behind: true, tuck: 0.004, locks: 20, gather: 0.52, uneven: 0.06, frame: 0.07, point: 0.05, depth: 0.55 },
  bob: { ...SOFT, strands: 8000, segments: 22, width: 0.0034, body: 0.0135, part: 0.026, tip: (u, r) => 1.556 + 0.02 * u + 0.012 * r * r, wave: 0.006, waveLength: 0.13, forward: 0, tuck: 0.02, locks: 20, gather: 0.72, uneven: 0.014, frame: 0.012, point: 0.016, depth: 0.5 },
};
/**
 * A man's longer hair, all of it parted and falling, with cuts of his own: to the cheekbones (wavy), to the jaw (bob), to the shoulders (long, longwavy).
 * arch: how far the hair beside the forehead goes out before it falls, so that it frames the face as a round arch and not as a tent; lift: how full it stands at the parting towards the crown (0..1; it is flat at the forehead)
 * waveTop: the height from which it waves (the hair beside the forehead lies still, or a wave would lift it off the temple)
 * across: where it starts beside the face (degrees from the front), high: the hairline (degrees up), back: the share of the hair that is combed back from the hairline (the rest starts at the parting)
 */
const HIS = { back: 0, fine: false, open: 0, soft: 0, behind: false, wisps: 0.4 };
export const HIS_HAIR = {
  wavy: { ...HER_HAIR.bob, ...HIS, across: 66, high: 34, arch: 0.13, lift: 0.45, part: 0.02, body: 0.022, tip: (u, r) => 1.65 - 0.075 * smooth(0, 0.45, u) + 0.018 * r ** 3, wave: 0.0105, waveLength: 0.075, waveTop: 1.85, tuck: 0.012, locks: 15, gather: 0.85, uneven: 0.035, frame: 0, point: 0.03, depth: 0.6 },
  bob: { ...HER_HAIR.bob, ...HIS, across: 66, high: 34, arch: 0.15, lift: 0.45, part: 0.026, body: 0.019, tip: (u, r) => 1.572 - 0.012 * u + 0.012 * r ** 3, wave: 0.008, waveLength: 0.12, waveTop: 1.8, tuck: 0.014, locks: 16, uneven: 0.022, frame: 0.014, point: 0.022 },
  long: { ...HER_HAIR.long, ...HIS, gather: 0.8, across: 70, high: 34, arch: 0.15, lift: 0.45, part: 0.016, body: 0.02, tip: (u, r) => 1.44 - 0.04 * u - 0.04 * r ** 0.75, forward: 0.1, wave: 0.0075, waveLength: 0.17, frame: 0.03, locks: 18 },
  longwavy: { ...HER_HAIR.longwavy, ...HIS, gather: 0.78, across: 68, high: 34, arch: 0.15, lift: 0.45, part: 0.026, body: 0.022, tip: (u, r) => 1.42 - 0.04 * u - 0.04 * r ** 0.75, forward: 0.14, frame: 0.03, locks: 17 },
};
const LOOSE = 420, LOOSE_WIDTH = 0.0004; // single hairs that stand a little off the rest, and half their width

const { c: C, r: R } = HEAD_TOP, DEG = Math.PI / 180;
/** The head without the corners of its table (hairStyles.js, HEAD_SKIN): long hair is smooth where it lies. */
function smoothSkin(d) {
  const [x, y, z] = d, a = 0.09, own = skinAlong(d); let sum = 2 * own;
  for (let k = 0; k < 4; k++) { const t = k === 0 ? a : k === 1 ? -a : 0, u = k === 2 ? a : k === 3 ? -a : 0, dx = x + t * (z + y), dy = y + u, dz = z - t * x, l = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz); near[0] = dx * l; near[1] = dy * l; near[2] = dz * l; sum += skinAlong(near); }
  return Math.max(own, sum / 6 + 0.004); // never in the head
}
const near = [0, 0, 0];
const onHead = (d, off) => { const k = smoothSkin(d), up = norm(d.map((v, i) => v / R[i])); return d.map((v, i) => C[i] + v * R[i] * k + up[i] * off); };
const dir = (azimuth, up) => [Math.sin(azimuth) * Math.cos(up), Math.sin(up), Math.cos(azimuth) * Math.cos(up)];

/** The line number u (0: beside the face, 1: the middle of the back) on a side (-1, 1): where it leaves the parting and where it leaves the head, as directions. */
function lineOf(cfg, side, u, low = 0) { // low: how much lower the line starts and hangs (degrees), so that the edge at the forehead is not ruled
  const back = smooth(0.2, 0.75, u), up = (mix(cfg.high ?? 27, 104, smooth(0, 0.5, u)) - low) * DEG; // along the parting, from the hairline over the top to the crown
  const px = (cfg.part * (1 - 0.7 * back)) / R[0], from = norm([px + side * ((cfg.open ? 0.0015 + cfg.open : 0) / R[0] + (cfg.arch ? -0.0015 : 0.0005) / (cfg.arch ? R[0] : 1) + 0.0035 * smooth(0, 0.05, u)), Math.sin(up), Math.cos(up)]);
  const azimuth = lineAcross(u, side, cfg.across);
  return { from, to: dir(azimuth, mix(5, -12, smooth(0, 0.4, u)) * DEG) };
}
/** A point of the way from one direction to another, the short way round (0..1). */
function between(a, b, t) {
  const w = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), s = Math.sin(w);
  return s < 1e-5 ? a : a.map((v, i) => (Math.sin((1 - t) * w) * v + Math.sin(t * w) * b[i]) / s);
}
/** How far from the middle of the head the skin and the ear are at the side, so falling hair goes over the ear and not through it. */
const earOut = (y, z) => 0.092 * smooth(1.64, 1.66, y) * (1 - smooth(1.7, 1.735, y)) * smooth(-0.03, -0.01, z) * (1 - smooth(0.03, 0.045, z));

/** The locks of one side, in order from the face to the back: where each lies (u) and what is its own. */
function locksOf(cfg, rand) {
  const out = [], from = rand(); // locks beside each other wave nearly together, so waves run on across the hair; those further apart do not
  for (let i = 0; i < cfg.locks; i++) out.push({ u: (i + 0.2 + 0.6 * rand()) / cfg.locks, shorter: rand() ** 1.5, high: rand(), tone: rand(), phase: 3.2 * Math.sin((9 * i) / cfg.locks + 6.283 * from) + 1.5 * rand(), forward: rand() - 0.5 });
  return out;
}
const lockAt = (locks, u) => locks.reduce((a, b) => (Math.abs(b.u - u) < Math.abs(a.u - u) ? b : a));

/** The same number of points again, closer together on the head, where a line bends, than where it hangs. */
function closer(pts, count) {
  const many = evenly(pts, 2 * count), at = [0];
  for (let i = 1; i < many.length; i++) at.push(at[i - 1] + 1 + 1.6 * smooth(1.68, 1.74, many[i][1]));
  const out = [];
  for (let k = 0, j = 0; k < count; k++) { const want = (at.at(-1) * k) / (count - 1); while (j < many.length - 1 && at[j] < want - 1e-9) j++; out.push(many[j]); }
  return out;
}

function strand(cfg, side, u, start, layer, rand, lock, figure, stray = 0, outer = 0, combed = false, dip = 0) {
  const { from, to } = lineOf(cfg, side, u, dip), edge = combed ? lineOf(cfg, side, 0, cfg.fine ? dip : 0) : null, pts = [], turns = 16, flat = cfg.lift ? mix(0.1, cfg.lift, smooth(0, 0.35, u)) : 0.25;
  const beside = mix(0.06, 1, smooth(0, 0.07, u) * 0.5 + smooth(0.02, 0.24, u) * 0.5), off = (t) => 0.0025 + (cfg.body * layer * beside * (0.85 + 0.3 * lock.high) + stray * smooth(0, 0.6, t)) * mix(flat, 1, smooth(0, 0.3, t)); // flatter at the parting and next to the face
  for (let i = 0; i <= turns; i++) {
    const t = mix(start, 1, i / turns), free = combed ? smooth(0, 0.35, i / turns) : cfg.arch && start > 0.02 ? mix(1, smooth(0, 0.3, i / turns), smooth(0.06, 0.12, u)) : 1; // hair that grows below the parting comes up from the skin, under the hair that lies over it
    let d = norm(between(from, to, t)); if (combed) d = norm(between(between(edge.from, edge.to, t), d, smooth(0, 0.85, i / turns))); // from the hairline back into its own line
    if (cfg.arch) { const up = cfg.arch * Math.sin(Math.PI * t) * smooth(-0.05, 0.3, t) * (1 - smooth(0.1, 0.45, u)); d = norm([d[0], d[1] + up, d[2]]); }
    const p = onHead(d, mix(0.0015, off(t), free));
    const out = earOut(p[1], p[2]), ear = out + 0.4 * off(1); if (out > 0 && Math.abs(p[0]) < ear) p[0] = side * mix(Math.abs(p[0]), ear, smooth(0.75, 1, t));
    pts.push(p);
  }
  // off the head: straight down, drifting towards where it will lie
  let p = pts.at(-1); const framing = cfg.frame * (1 - smooth(0.02, 0.24, u)) * smooth(0.2, 0.9, layer), tip = Math.min(cfg.tip(u, rand()) + (cfg.uneven * lock.shorter + framing + cfg.point * outer) * smooth(0.1, 0.8, layer), p[1] - 0.02), low = cfg.forward ? Math.max(tip, 1.598) : tip, top = p[1];
  for (let y = top - 0.008; y > low; y -= 0.008) {
    const x = side * Math.max(Math.abs(p[0]) - 0.0004, earOut(y, p[2]) + 0.4 * off(1));
    pts.push(p = [Math.abs(p[0]) < 0.02 ? p[0] : x, y, p[2]]);
  }
  if (cfg.fine && p[1] > low + 0.001) pts.push(p = [p[0], low, p[2]]); // it ends where it should, not at the last whole step
  if (tip < low - 0.01) {
    const front = lock.u + 0.1 * lock.forward < (side < 0 && cfg.behind ? -1 : cfg.forward); // a lock goes over the shoulder or behind it as a whole
    pts.push(...hangDown(p, tip, { front, lay: 0.008 + 0.01 * layer, figure, spread: 0.25 + 0.1 * layer, step: 0.012 }));
  }
  const n = cfg.segments, out = closer(pts, n + 1);
  // a lock waves as one, each in its own time; the wave grows from the ear down. Both sides meet in the middle of the back
  const phase = lock.phase + 1.1 * rand(), wide = (0.75 + 0.5 * lock.high) * (cfg.wave + 0.4 * stray), mid = 1 - 0.7 * smooth(0.75, 0.97, u), own = lineAcross(u, side, cfg.across), centre = lineAcross(lock.u, side, cfg.across);
  const lifted = cfg.waveTop ? smooth(0.2, 0.65, layer) : 1; // the hair underneath stays on the head: where two waves part, hair shows and not the background
  const light = []; // where a wave comes forward it catches the light, where it goes back it lies in the shade of the next
  const pts2 = out.map(([x, y, z], i) => {
    const fall = smooth(cfg.waveTop ?? 1.75, (cfg.waveTop ?? 1.75) - 0.15, y) * (cfg.waveTop ? mix(1, mix(0.1, 1, smooth(0.08, 0.3, u)), smooth(1.68, 1.73, y)) * smooth(0.05, 0.4, i / n) : 1), turns = phase + ((1.75 - y) / cfg.waveLength) * 6.283, a = Math.sin(turns), b = Math.cos(turns), l = Math.hypot(x, z) || 1;
    const down = Math.max(0, Math.min(1, (1.66 - y) / (1.66 - tip))), draw = mid * cfg.gather * down ** 0.8 * smooth(0.3, 0.75, layer) * (1 - Math.min(1, 40 * stray)) * (centre - own) * l; // the lock draws together towards its tip; the hair underneath hangs free and fills the gaps
    const turn = cfg.tuck * smooth(tip + 0.06, tip, y), w = wide * fall, away = w * 0.6 * (1 + b) * lifted - turn, aside = w * a * mid * smooth(0.15, 0.6, layer) + draw; // less in the middle of the back, where the two sides would part and show the neck
    light.push(1 + Math.min(0.3, 26 * wide) * fall * b);
    const to = [x + (x / l) * away + (z / l) * aside, y, z + (z / l) * away - (x / l) * aside];
    if (to[2] > 0.05 && y > 1.57 && y < 1.738) to[0] = side * Math.max(side * to[0], 0.055 * smooth(1.738, 1.726, y)); // no wave and no loose hair swings in front of an eye
    return to;
  });
  return { pts: pts2, light };
}
/** Where a line hangs round the head, as an angle (seen from above, 0 in front). */
const lineAcross = (u, side, first = 52) => side * mix(first, 185, u ** 0.8) * DEG;

/** The same arrays as buildHair in hairStyles.js. */
export function buildHerHair(style, { seed = 11, figure = 'her' } = {}) {
  const cfg = (figure === 'male' && HIS_HAIR[style]) || HER_HAIR[style], rand = rng(seed), n = cfg.segments + 1, total = cfg.strands, v = 2 * n * total;
  const positions = new Float32Array(3 * v), normals = new Float32Array(3 * v), alongs = new Float32Array(3 * v), card = new Float32Array(3 * v), shade = new Float32Array(v), hairs = new Float32Array(v), locks = { 1: locksOf(cfg, rand), [-1]: locksOf(cfg, rand) }, indices = new Uint32Array(6 * (n - 1) * total);
  for (let s = 0, q = 0; s < total; s++) {
    const side = s % 2 ? 1 : -1, combed = !!cfg.back && rand() < cfg.back, wisp = cfg.wisps && s >= total - LOOSE * cfg.wisps, u = combed ? 0.02 + 0.5 * rand() : wisp ? 0.05 * rand() : rand(), start = combed ? 0.93 * rand() : rand() < 0.45 ? 0.01 * rand() : 0.85 * rand(), layer = (1 - (combed ? 0.35 : 0.75) * start) * (0.55 + 0.45 * rand());
    const single = s >= total - LOOSE, lock = lockAt(locks[side], u + (0.35 * (rand() - 0.5)) / cfg.locks), outer = wisp ? 0 : Math.min(1, Math.abs(u - lock.u) * cfg.locks * 1.5) ** 1.5, edge = 1 - smooth(0, 0.05, u); // edge: at the hairline beside the face the hair is finer and lighter
    const { pts, light } = strand(cfg, side, u, start, layer, rand, lock, figure, wisp ? 0.0015 + 0.0045 * rand() : single ? 0.002 + 0.007 * rand() ** 2 : 0, outer, combed, combed ? (cfg.fine ? 6 * rand() ** 2 - 1.5 : 0) : (cfg.fine ? 5 : cfg.arch ? 0.9 : 2.6) * (1 - smooth(0, 0.05, u)) * ((s * 0.618034) % 1) ** 4), id = rand(), tone = (0.88 + 0.18 * rand()) * mix(0.62, 1.08, layer) * (1 + 0.15 * edge), first = 2 * n * s;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = i / (n - 1), along = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const head = norm(p.map((w, k) => (w - C[k]) / R[k] ** 2)), body = norm([p[0], 0.1, p[2] + 0.01]), k = smooth(1.7, 1.6, p[1]), nn = norm(head.map((w, j) => mix(w, body[j], k)));
      const across = norm(cross(along, nn)), w = (single ? LOOSE_WIDTH : cfg.width * mix(1, 0.45, edge) * (combed && cfg.fine ? 0.4 : 1)) * (cfg.fine && (combed || u < 0.2) ? mix(0.06, 1, smooth(0, 0.2, t)) : cfg.arch ? mix(0.75 - 0.65 * edge, 1, smooth(0, 0.1, t)) : 0.75 + 0.25 * smooth(0, 0.1, t)) * (cfg.arch ? 1 - 0.62 * smooth(0.72, 1, t) : 1 - 0.7 * smooth(0.6, 1, t));
      for (const e of [-1, 1]) {
        const o = first + 2 * i + (e > 0 ? 1 : 0);
        for (let j = 0; j < 3; j++) { positions[3 * o + j] = p[j] + e * w * across[j]; normals[3 * o + j] = nn[j]; alongs[3 * o + j] = along[j]; }
        // shade: the parting is a fine dark line
        // the hairs of a strand end from 0.45 on (strandMaterial): his only near the tip, so the ends are full
        card[3 * o] = single ? 0.5 + 0.05 * e : e > 0 ? 1 : 0; card[3 * o + 1] = cfg.arch && !single ? 0.12 + 0.33 * smooth(0, 0.45, t) + 0.55 * smooth(0.64, 1, t) : mix(single || edge > 0.5 ? 0.35 : 0.12, 1, t); card[3 * o + 2] = id; shade[o] = tone * light[i] * (cfg.arch && start < 0.02 && !combed ? mix(0.5, 1, smooth(0, 0.07, t)) : 1) * mix(1, (0.78 + 0.5 * lock.tone) * (1 - cfg.depth * outer), smooth(0.05, 0.45, t)); hairs[o] = (2 * w) / HAIR_GAP;
      }
      if (i < n - 1) { const o = first + 2 * i; indices.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q); q += 6; }
    }
  }
  const head = new Float32Array(v).map((_, i) => withHead(positions[3 * i + 1]));
  return { positions, shade, indices, strands: total, normals, along: alongs, card, silver: new Float32Array(v), hairs, head };
}

// Tried on five real photos. Hair that wide beside the forehead hangs loose, also where its lower part was lost in a dark background (tied-back hair measured 1.2 and 1.38, loose hair 1.47 to 1.8).
// Hair seen past the corner of the jaw nearly always goes on: jewellery and shade end the reading early.
const WIDE = 1.43, PAST_JAW = 1.25;
/**
 * The style that comes closest to her hair in the photo, one of FEMALE_HAIR_STYLES.
 * @param m measurements.hair (backend app/hair.py). `low`: how far down the hair beside the face reaches, in eye distances below the eyes; read down to 1.6, about the chin
 */
export function herStyleFromPhoto(m) {
  if (m?.kind === 'bald' || !Number.isFinite(m?.low) || (m.low < 0.6 && !(m.low > -0.1 && m.side > WIDE))) return 'ponytail'; // no hair beside the face below the ears: tied back or short; her own hair is the closest
  if (m.low >= 0.6 && m.low < PAST_JAW) return 'bob'; // it ends beside the mouth or the jaw
  const runs = Array.isArray(m.comb) ? m.comb.filter(Number.isFinite).length : 5; // strands that run one way: straight. Not measured: straight
  return runs >= 3 ? 'long' : 'longwavy';
}
