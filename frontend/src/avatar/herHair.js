// Loose hair of Character > Female: long, long and wavy, and a bob. Pure maths on arrays, in the man's measures (womanFit.js): metres, y up, face towards +z.
//
// Every strand lies on a line that is combed, not simulated: it leaves the parting, runs over the head to the place where the head falls away, and hangs
// from there. Lines next to each other at the parting stay next to each other to the tips, so strands never cross and the scalp is never bare between
// them. A strand may start anywhere along its line (hair grows all over the head); the ones from the parting lie on top of those that start lower.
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

/**
 * strands, width (half a ribbon, metres); body: how far the top layer stands off the head; part: where the parting is (metres, + is her left);
 * tip(u, r): the height of the tips (u: 0 beside the face, 1 the middle of the back; r: random); wave: metres to each side, its length and from which height it starts;
 * forward: the hair with a smaller u lies in front of the shoulder; tuck: how far the tips turn in
 */
export const HER_HAIR = {
  long: { strands: 9000, segments: 26, width: 0.0034, body: 0.012, part: 0.006, tip: (u, r) => 1.3 - 0.05 * u - 0.05 * r * r, wave: 0.0015, waveLength: 0.16, forward: 0.22, tuck: 0 },
  longwavy: { strands: 9000, segments: 34, width: 0.0034, body: 0.017, part: 0.022, tip: (u, r) => 1.32 - 0.05 * u - 0.06 * r * r, wave: 0.0085, waveLength: 0.115, forward: 0.27, tuck: 0 },
  bob: { strands: 8000, segments: 22, width: 0.0034, body: 0.015, part: 0.026, tip: (u, r) => 1.556 + 0.02 * u + 0.012 * r * r, wave: 0.001, waveLength: 0.12, forward: 0, tuck: 0.016 },
};

const { c: C, r: R } = HEAD_TOP, DEG = Math.PI / 180;
const onHead = (d, off) => { const k = skinAlong(d), up = norm(d.map((v, i) => v / R[i])); return d.map((v, i) => C[i] + v * R[i] * k + up[i] * off); };
const dir = (azimuth, up) => [Math.sin(azimuth) * Math.cos(up), Math.sin(up), Math.cos(azimuth) * Math.cos(up)];

/** The line number u (0: beside the face, 1: the middle of the back) on a side (-1, 1): where it leaves the parting and where it leaves the head, as directions. */
function lineOf(cfg, side, u) {
  const back = smooth(0.2, 0.75, u), up = mix(27, 104, smooth(0, 0.5, u)) * DEG; // along the parting, from the hairline over the top to the crown
  const px = (cfg.part * (1 - 0.7 * back)) / R[0], from = norm([px + side * 0.004, Math.sin(up), Math.cos(up)]);
  const azimuth = side * mix(52, 185, u ** 0.8) * DEG;
  return { from, to: dir(azimuth, mix(5, -12, smooth(0, 0.4, u)) * DEG) };
}
/** A point of the way from one direction to another, the short way round (0..1). */
function between(a, b, t) {
  const w = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), s = Math.sin(w);
  return s < 1e-5 ? a : a.map((v, i) => (Math.sin((1 - t) * w) * v + Math.sin(t * w) * b[i]) / s);
}
/** How far from the middle of the head the skin and the ear are at the side, so falling hair goes over the ear and not through it. */
const earOut = (y, z) => 0.092 * smooth(1.64, 1.66, y) * (1 - smooth(1.7, 1.735, y)) * smooth(-0.03, -0.01, z) * (1 - smooth(0.03, 0.045, z));

function strand(cfg, side, u, start, layer, rand) {
  const { from, to } = lineOf(cfg, side, u), pts = [], turns = 12;
  const beside = mix(0.45, 1, smooth(0, 0.22, u)), off = (t) => 0.0025 + cfg.body * layer * beside * mix(0.3, 1, smooth(0, 0.25, t)); // flatter at the parting and next to the face
  for (let i = 0; i <= turns; i++) {
    const t = mix(start, 1, i / turns), d = norm(between(from, to, t)), p = onHead(d, off(t));
    const out = earOut(p[1], p[2]), ear = out + 0.4 * off(1); if (out > 0 && Math.abs(p[0]) < ear) p[0] = side * mix(Math.abs(p[0]), ear, smooth(0.75, 1, t));
    pts.push(p);
  }
  // off the head: straight down, drifting towards where it will lie
  let p = pts.at(-1); const tip = Math.min(cfg.tip(u, rand()), p[1] - 0.02), low = cfg.forward ? Math.max(tip, 1.598) : tip, top = p[1];
  for (let y = top - 0.008; y > low; y -= 0.008) {
    const x = side * Math.max(Math.abs(p[0]) - 0.0004, earOut(y, p[2]) + 0.4 * off(1));
    pts.push(p = [Math.abs(p[0]) < 0.02 ? p[0] : x, y, p[2]]);
  }
  if (tip < low - 0.01) {
    const front = u + 0.06 * (rand() - 0.5) < cfg.forward;
    pts.push(...hangDown(p, tip, { front, lay: 0.008 + 0.01 * layer, figure: 'her', spread: 0.25 + 0.1 * layer, step: 0.012 }));
  }
  const n = cfg.segments, out = evenly(pts, n + 1);
  // lines next to each other wave together, further ones apart, without a step between them; the wave grows from the ear down
  const s = side * (1 - smooth(0.6, 0.95, u)); // both sides meet in the middle of the back
  const own = 0.5 + 0.28 * Math.sin(47 * u + s) + 0.22 * Math.sin(111 * u + 2 * s), phase = 2.2 * Math.sin(13 * u + 2 * s) + 1.3 * Math.sin(31 * u + s) + 0.35 * rand();
  return { lock: own, pts: out.map(([x, y, z]) => {
    const fall = smooth(1.75, 1.6, y), a = Math.sin(phase + ((1.75 - y) / cfg.waveLength) * 6.283), b = Math.cos(phase + ((1.75 - y) / cfg.waveLength) * 6.283), l = Math.hypot(x, z) || 1;
    const turn = cfg.tuck * smooth(low + 0.05, low, y), w = cfg.wave * fall, away = w * 0.6 * (1 + b) - turn;
    return [x + (x / l) * away + (z / l) * w * a, y, z + (z / l) * away - (x / l) * w * a];
  }) };
}

/** The same arrays as buildHair in hairStyles.js. */
export function buildHerHair(style, { seed = 11 } = {}) {
  const cfg = HER_HAIR[style], rand = rng(seed), n = cfg.segments + 1, total = cfg.strands, v = 2 * n * total;
  const positions = new Float32Array(3 * v), normals = new Float32Array(3 * v), alongs = new Float32Array(3 * v), card = new Float32Array(3 * v), shade = new Float32Array(v), hairs = new Float32Array(v), indices = new Uint32Array(6 * (n - 1) * total);
  for (let s = 0, q = 0; s < total; s++) {
    const side = s % 2 ? 1 : -1, u = rand(), start = rand() < 0.45 ? 0.01 * rand() : 0.85 * rand(), layer = (1 - 0.75 * start) * (0.55 + 0.45 * rand());
    const { pts, lock } = strand(cfg, side, u, start, layer, rand), id = rand(), tone = (0.86 + 0.2 * rand()) * (0.9 + 0.24 * lock) * mix(0.72, 1.04, layer), first = 2 * n * s;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = i / (n - 1), along = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const head = norm(p.map((w, k) => (w - C[k]) / R[k] ** 2)), body = norm([p[0], 0.1, p[2] + 0.01]), k = smooth(1.7, 1.6, p[1]), nn = norm(head.map((w, j) => mix(w, body[j], k)));
      const across = norm(cross(along, nn)), w = cfg.width * (0.75 + 0.25 * smooth(0, 0.1, t)) * (1 - 0.7 * smooth(0.6, 1, t));
      for (const e of [-1, 1]) {
        const o = first + 2 * i + (e > 0 ? 1 : 0);
        for (let j = 0; j < 3; j++) { positions[3 * o + j] = p[j] + e * w * across[j]; normals[3 * o + j] = nn[j]; alongs[3 * o + j] = along[j]; }
        card[3 * o] = e > 0 ? 1 : 0; card[3 * o + 1] = mix(0.12, 1, t); card[3 * o + 2] = id; shade[o] = tone; hairs[o] = (2 * w) / HAIR_GAP;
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
