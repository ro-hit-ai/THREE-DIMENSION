// Hair styles for the realistic head that the shipped hair mesh does not have: medium wavy and swept-up.
// Hair is built in code as many thin tapered ribbons (strands) grown from the scalp, bent by gravity and a wave, and kept
// outside the skull so none goes through the head. Pure maths on arrays; the same style and seed always give the same hair.
// Model coordinates: metres, y up, face towards +z. The skull is approximated by an ellipsoid.
// Long hair (`hang`) goes on below the head and lies on the neck, shoulders, chest and back (hairHang.js); a man's and a woman's body differ there.
import { HANG_FROM, evenly, hangDown, withHead } from './hairHang.js';

export const SKULL = { c: [0, 1.7, -0.015], r: [0.088, 0.122, 0.115] };
// The head's own top, measured on the male head (above 1.70 m): further forward and smaller at the back than SKULL. Close-cut hair
// has to sit right on it (SKULL buries it at the front and floats it 2-4 cm off the back); the longer styles keep SKULL.
export const HEAD_TOP = { c: [0, 1.7, 0.025], r: [0.084, 0.111, 0.109] };
// The real head against HEAD_TOP: how far its skin is from the centre, in hundredths of the ellipsoid's radii (ears left out), every 7.5 degrees: rows from 60 below the
// middle to the top, columns from the front round to the back. HEAD_TOP alone buries hair at the back corners by 4 mm and floats it at the temples.
const HEAD_SKIN = [
  [139, 138, 137, 135, 134, 132, 130, 128, 126, 125, 124, 127, 130, 132, 134, 135, 136, 136, 136, 133, 130, 125, 120, 119, 117],
  [138, 137, 135, 133, 130, 128, 125, 123, 122, 120, 119, 120, 121, 123, 125, 126, 126, 126, 125, 122, 119, 116, 113, 112, 111],
  [137, 135, 134, 130, 127, 123, 120, 117, 117, 115, 114, 113, 112, 114, 116, 116, 117, 115, 113, 110, 108, 106, 105, 104, 105],
  [128, 124, 120, 120, 119, 116, 113, 112, 111, 110, 109, 108, 108, 108, 109, 110, 111, 109, 107, 105, 104, 102, 102, 101, 102],
  [117, 114, 108, 109, 112, 111, 109, 107, 106, 104, 103, 103, 103, 103, 103, 104, 106, 106, 105, 103, 102, 100, 100, 100, 101],
  [125, 117, 100, 102, 104, 106, 105, 103, 101, 99, 99, 100, 100, 101, 102, 104, 105, 104, 103, 102, 101, 100, 99, 99, 99],
  [115, 99, 92, 94, 97, 99, 98, 97, 96, 95, 95, 96, 98, 100, 102, 103, 104, 103, 102, 102, 101, 100, 99, 98, 99],
  [99, 102, 97, 87, 92, 95, 94, 93, 92, 92, 93, 94, 95, 98, 101, 102, 104, 103, 102, 103, 102, 101, 99, 99, 100],
  [98, 98, 96, 97, 99, 99, 96, 94, 92, 91, 91, 92, 93, 96, 100, 102, 104, 105, 104, 104, 102, 101, 99, 99, 99],
  [97, 98, 99, 100, 101, 99, 96, 94, 93, 92, 92, 94, 95, 98, 101, 103, 104, 105, 104, 105, 103, 102, 100, 99, 100],
  [96, 97, 98, 98, 98, 97, 96, 94, 93, 92, 93, 95, 98, 103, 103, 103, 104, 104, 103, 103, 102, 101, 100, 100, 101],
  [95, 96, 97, 97, 96, 95, 95, 94, 93, 94, 95, 97, 100, 103, 103, 104, 105, 103, 103, 102, 103, 102, 100, 100, 100],
  [94, 95, 95, 95, 94, 95, 95, 94, 94, 94, 95, 97, 100, 102, 103, 103, 103, 103, 102, 101, 102, 101, 100, 100, 101],
  [101, 101, 102, 101, 101, 100, 97, 95, 95, 95, 97, 98, 100, 101, 103, 102, 103, 103, 102, 102, 102, 100, 100, 100, 100],
  [105, 105, 104, 103, 103, 101, 100, 100, 97, 97, 97, 98, 100, 101, 104, 104, 102, 101, 101, 102, 102, 101, 101, 100, 101],
  [104, 103, 103, 103, 103, 103, 101, 99, 98, 98, 98, 99, 99, 99, 100, 102, 102, 101, 101, 100, 100, 100, 100, 101, 102],
  [102, 102, 101, 101, 101, 100, 100, 100, 99, 99, 99, 99, 99, 99, 99, 100, 101, 101, 100, 99, 98, 98, 98, 99, 99],
  [100, 100, 100, 100, 100, 99, 99, 98, 98, 98, 99, 99, 98, 98, 98, 98, 98, 98, 98, 99, 98, 98, 98, 98, 98],
  [99, 98, 98, 98, 98, 98, 99, 98, 98, 98, 99, 98, 98, 97, 97, 97, 97, 97, 97, 97, 97, 97, 97, 98, 98],
  [98, 98, 98, 98, 98, 98, 98, 98, 98, 99, 98, 98, 98, 98, 98, 97, 97, 97, 97, 97, 97, 97, 97, 97, 97],
  [98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98],
];
/** The skin's distance from the middle of HEAD_TOP in a direction (1 = on the ellipsoid). */
export function skinAlong(d) {
  const e = Math.max(0, Math.min(19.999, (Math.asin(Math.max(-1, Math.min(1, d[1]))) * 57.2958 + 60) / 7.5)), a = Math.min(23.999, (Math.abs(Math.atan2(d[0], d[2])) * 57.2958) / 7.5);
  const i = Math.floor(e), j = Math.floor(a), u = e - i, v = a - j, S = HEAD_SKIN;
  return ((S[i][j] * (1 - v) + S[i][j + 1] * v) * (1 - u) + (S[i + 1][j] * (1 - v) + S[i + 1][j + 1] * v) * u) / 100;
}
/** The fuzz of a style (hairFuzz.js), or null. Lengths in metres. */
export const fuzzOf = (style) => (STYLES[style]?.fuzz ? { higher: 0, width: 1, ...STYLES[style].fuzz } : null);
/** Lines of the tail or the knot of tied hair. */
export const extraOf = (style) => STYLES[style]?.extra;
/** Only fuzz, no strands on top. */
export const fuzzOnly = (style) => style === 'cropped' || !!STYLES[style]?.only;
export const skullOf = (style) => STYLES[style]?.skull ?? SKULL;

// a small seeded random generator (mulberry32), so hair never changes between runs
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }; // written out: hair calls it some hundred thousand times
/** Numbers written one after the other into a typed array that grows: a head of hair has millions, and plain lists of that size cost more time than the hair. */
class Floats {
  constructor(room = 1 << 16) { this.a = new Float32Array(room); this.length = 0; }
  more(n) { if (this.length + n > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } }
  two(p, q) { this.more(2); const { a, length: i } = this; a[i] = p; a[i + 1] = q; this.length = i + 2; }
  six(p, q, r, s, t, u) { this.more(6); const { a, length: i } = this; a[i] = p; a[i + 1] = q; a[i + 2] = r; a[i + 3] = s; a[i + 4] = t; a[i + 5] = u; this.length = i + 6; }
  done() { return this.a.slice(0, this.length); }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Height of the hairline for a direction (unit vector) from the middle of the skull: high on the forehead, low at the nape. */
export function hairlineY(d) {
  const front = Math.max(0, d[2]), back = Math.max(0, -d[2]);
  return 1.69 + 0.067 * front ** 1.3 - 0.06 * back * smooth(0.3, 1, back);
}

// Each style: how many strands, how long they are, how much they stand off the scalp (lift), and which way they are combed
// (comb(t, d, side) -> a direction in space; the strand starts along it and gravity bends it down the head).
const STYLES = {
  // short: the everyday cut. Faded sides, a textured top of 2 to 3 cm lying forward, its front edge lifted; tufts point a little every way
  short: {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, recede: 0.013, fade: 0.01, sideRise: 0.06, width: 0.0042, crown: 0.3, tint: 0.8, // strands only on the top; sides and back are fuzz
    fuzz: { top: 0.009, sides: 0.004, front: 0, recede: 0.013, sideRise: 0.016, soft: 0.013, comb: [0, 0.1, 0.4] },
    strands: 6500, segments: 6, higher: 0.013,
    length: (t) => 0.006 + (0.009 + 0.011 * t.rand) * t.top + 0.004 * t.front * t.top,
    lift: 0.2, gravity: 0.14, wave: 0.006, waveLength: 0.04, offset: 1.03,
    comb: (t, d, side) => (t.top > 0.3 ? [side * (0.4 * t.rand - 0.15), 0.1 + 0.35 * t.front, 0.8 - 0.3 * t.front] : [d[0] * 0.1, -0.5, -0.3]),
  },
  // medium wavy: hangs to about ear height, parted so the front falls to the side, a wave across each strand
  wavy: {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, width: 0.006,
    fuzz: { top: 0.007, sides: 0.005, front: 0, recede: 0, sideRise: 0, soft: 0.0085, comb: [0, -0.6, -0.5] },
    strands: 4500, segments: 9, length: (t) => (0.05 + 0.035 * t.rand) * (1 - 0.2 * t.front), lift: 0.12, gravity: 0.32, wave: 0.014, waveLength: 0.05, offset: 1.035,
    comb: (t, d, side) => (t.front > 0.3 ? [side * 0.25, 0.1, -0.9] : [d[0] * 0.1, -0.7, -0.5]),
  },
  // swept up: short and flat at the sides and back, a full top lifted at the front and combed up and back
  quiff: {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, recede: 0.014, fade: 0.008, sideRise: 0.05, width: 0.0065,
    fuzz: { top: 0.006, sides: 0.0035, front: 0, recede: 0.014, sideRise: 0.016, soft: 0.012, comb: [0, 0.2, -0.8] },
    strands: 5200, segments: 8, higher: 0.014,
    length: (t) => 0.014 + 0.03 * t.front * t.top ** 0.7 * (0.85 + 0.3 * t.rand) + 0.034 * t.top,
    lift: 0.4, gravity: 0.16, wave: 0.004, waveLength: 0.05, offset: 1.03,
    comb: (t, d, side) => (t.top > 0.35 ? [side * 0.03, 0.3 + 0.5 * t.front, -0.85 + 0.3 * t.front] : [d[0] * 0.1, -0.1, -0.9]),
  },
  // cropped: close-cut all over, short strands standing off the scalp, a receding hairline with the corners of the forehead cut back
  cropped: {
    strands: 11000, segments: 3, tint: 1.6, // tint: the strands are lighter than the colour of the head's own painted hair, which shows at the hairline, so the two meet
    fuzz: { top: 0.0085, sides: 0.0025, front: 0.002, recede: 0.018, sideRise: 0.016, soft: 0.014, comb: [0, -0.15, 0.5] }, // drawn as fuzz on the head itself (hairFuzz.js); the strands below are for rigs without it
    scalp: 1.0, skull: HEAD_TOP, start: 1.02, capGrow: 1.015, higher: 0.013, fade: 0.01, sideRise: 0.04, recede: 0.035, width: 0.0045,
    length: (t) => 0.007 + 0.006 * t.top + 0.004 * t.rand,
    lift: 0.1, gravity: 0.12, wave: 0, waveLength: 0.05, offset: 1.03,
    comb: (t, d) => [d[0] * 0.2, 0.15, 0.3 * d[2] - 0.3], // lying back along the head, so the front does not stand out like a visor
  },
  // swept back: short, tapered sides combed back over the ears, a longer top and front all combed back from a high hairline
  swept: {
    fuzz: { top: 0.006, sides: 0.0045, front: 0, recede: 0.02, sideRise: 0.016, soft: 0.012, comb: [0, -0.1, -0.9] }, // short sides and the ground under the strands
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, scalp: 0.9, recede: 0.02,
    strands: 5200, segments: 8, higher: 0.016, fade: 0.008, sideRise: 0.05, width: 0.0078, streaks: 0.22, // fewer, wider strands so the combing shows; a share of them lighter (grey streaks)
    length: (t) => 0.018 + 0.057 * t.top + 0.05 * t.front * t.top ** 0.7 * (0.85 + 0.3 * t.rand),
    lift: 0.25, gravity: 0.2, wave: 0.005, waveLength: 0.05, offset: 1.03,
    comb: (t, d, side) => (t.top > 0.35 ? [side * 0.05, 0.1 + 0.35 * t.front, -0.95] : [d[0] * 0.1, -0.1, -0.9]), // the sides go back over the ears, not down
  },
  // ---- dress-up styles (wardrobe.js): bold shapes; `free`: the strands stand off the head everywhere, also at the back ----
  afro: {
    skull: HEAD_TOP, start: 1.0, capGrow: 1.015, width: 0.0034, higher: 0.011, recede: 0.007, tint: 0.8, free: true, fuzz: { top: 0.009, sides: 0.009, front: 0, recede: 0.007, sideRise: 0.004, soft: 0.01, comb: [0, 0.2, 0] },
    strands: 14000, segments: 14, clump: 0.13, length: (t) => (0.075 + 0.045 * t.rand ** 0.5) * (0.72 + 0.28 * smooth(-0.1, 0.5, d1(t))), lift: 0.9, gravity: 0, wave: 0.2, waveLength: 0.026, offset: 1.02, comb: (t, d) => d,
  },
  curly: {
    skull: HEAD_TOP, start: 1.0, capGrow: 1.015, width: 0.0042, higher: 0.011, recede: 0.007, tint: 0.8, free: true, fuzz: { top: 0.007, sides: 0.006, front: 0, recede: 0.007, sideRise: 0.006, soft: 0.01, comb: [0, -0.4, -0.2] },
    strands: 10000, segments: 14, clump: 0.2, length: (t) => 0.062 + 0.03 * t.rand, lift: 0.5, gravity: 0.12, wave: 0.2, waveLength: 0.034, offset: 1.03, comb: (t, d, side) => [d[0] + side * (0.3 * t.front + 0.5 * t.top), 0, d[2] - 0.7 * t.front],
  },
  spiky: {
    skull: HEAD_TOP, start: 1.0, capGrow: 1.015, width: 0.0048, higher: 0.013, recede: 0.012, sideRise: 0.05, crown: 0.2, free: true, fuzz: { top: 0.006, sides: 0.0035, front: 0, recede: 0.012, sideRise: 0.016, soft: 0.012, comb: [0, 0.4, 0] },
    strands: 6500, segments: 5, clump: 0.19, length: (t) => (0.014 + 0.024 * t.top) * (0.7 + 0.45 * t.rand), lift: 0.25, gravity: 0, wave: 0, waveLength: 0.05, offset: 1.02,
    // neighbours lean to the middle of their tuft, so the hair ends in points
    comb: (t, d) => { const at = (v) => (Math.round(v / 0.19) * 0.19 - v) * 5; return [d[0] + at(d[0]) + 0.25 * Math.sin(9 * Math.round(d[2] / 0.19)), d[1] + 0.25, d[2] + at(d[2]) + 0.25 * Math.sin(7 * Math.round(d[0] / 0.19))]; },
  },
  mohawk: {
    skull: HEAD_TOP, start: 1.0, capGrow: 1.015, width: 0.004, higher: 0.013, free: true, fuzz: { top: 0.0025, sides: 0.0015, front: 0, recede: 0.012, sideRise: 0.016, soft: 0.012, comb: [0, 0.1, -0.4], full: 0.75 },
    where: (d) => Math.abs(d[0]) < 0.17 && (d[1] > 0.35 || d[2] < 0), strands: 5200, segments: 6, length: (t) => (0.03 + 0.022 * t.top) * (0.75 + 0.35 * t.rand), lift: 0.8, gravity: 0, wave: 0.002, waveLength: 0.05, offset: 1.02,
    comb: (t, d) => [-3 * d[0], d[1] + 0.2, d[2] - 0.35],
  },
  bob: {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.02, width: 0.006, aside: true, fuzz: { top: 0.005, sides: 0.006, front: 0, recede: 0, sideRise: 0, soft: 0.0085, comb: [0, -0.6, -0.5] },
    strands: 7000, segments: 13, length: (t) => 0.12 + 0.1 * t.d[1] + 0.045 * t.top + 0.012 * t.rand, clump: 0.16, lift: 0.06, gravity: 0.9, wave: 0.006, waveLength: 0.09, offset: 1.055,
    comb: (t, d, side) => [side * (0.3 + 0.3 * t.front), 0, -0.7 * t.front - 0.1],
  },
  // ---- long hair, past the shoulders: straight, and with soft waves ----
  long: longStyle({ tip: (t) => 1.3 - 0.05 * (1 - t.front) - 0.035 * t.rand }),
  longwavy: longStyle({ tip: (t) => 1.33 - 0.05 * (1 - t.front) - 0.04 * t.rand, wave: 0.011, waveLength: 0.075, clump: 0.12 }),
  ponytail: { ...tied([0, 1.728, -0.082]), extra: (rand) => (rand() < 0.1 ? band(rand, [0, 1.725, -0.092]) : tail(rand, [[0, 1.726, -0.08], [0, 1.732, -0.107], [0, 1.698, -0.119], [0, 1.64, -0.117], [0, 1.58, -0.119], [0, 1.51, -0.136]])) },
  topknot: { ...tied([0, 1.808, -0.02]), extra: knot },
};
const d1 = (t) => t.d[1];
/**
 * Long hair: falls from the head like a bob, beside the face, and from the jaw on lies on the body down to `tip` (metres above the floor, for a strand: t has
 * top, front, rand and d, the root's direction). `front`: the share of the hair at the sides of the face that comes forward over the shoulders.
 */
function longStyle({ tip, front = 0.4, wave = 0.002, waveLength = 0.08, clump = 0.14, ...more }) {
  return {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.02, width: 0.0055, aside: true, clump, fuzz: { top: 0.005, sides: 0.006, front: 0, recede: 0, sideRise: 0, soft: 0.0085, comb: [0, -0.6, -0.5] },
    strands: 9000, segments: 24, nape: 0.03, lift: 0.06, gravity: 0.9, wave, waveLength, offset: 1.05, length: () => 0.3,
    comb: (t, d, side) => [side * (0.3 + 0.3 * t.front) * smooth(-0.45, 0.15, d[2]), 0, -0.7 * t.front - 0.1], // parted on top; at the back it falls straight, without a parting
    hang: { tip, front }, ...more,
  };
}
/** Which clump of hair a place on the head belongs to: [its own random number, another one]. Clumps curl and shine together. */
function clumpOf(size, d) {
  const at = d.map((v) => Math.round(v / size)), h = (k) => { const s = Math.sin(at[0] * 127.1 + at[1] * 311.7 + at[2] * 74.7 + k) * 43758.5453; return s - Math.floor(s); };
  return [h(0), h(9.2)];
}
/** Hair pulled tight over the head to one point, where the tail or the knot starts. */
function tied(to) {
  const { c, r } = HEAD_TOP, k = norm(to.map((v, i) => (v - c[i]) / r[i]));
  return {
    skull: HEAD_TOP, start: 1.012, capGrow: 1.015, width: 0.0032, free: true, clump: 0.11, nape: 0.03, sideSoft: 1.3, fuzz: { top: 0.002, sides: 0.002, front: 0, recede: 0.016, sideRise: 0, soft: 0.009, comb: [0, 0.3, -0.8] },
    strands: 9000, segments: 9, higher: 0.009, recede: 0.016, fade: 0.014, lift: 0.04, gravity: 0, wave: 0.001, waveLength: 0.05, offset: 1.035, extras: 1500,
    length: (t) => 0.9 * 0.1 * Math.acos(Math.max(-1, Math.min(1, t.d[0] * k[0] + t.d[1] * k[1] + t.d[2] * k[2]))) + 0.004, toward: k, comb: (t, d) => k.map((v, i) => v - d[i]),
  };
}
/** One hair of the strand wound round the tie. */
function band(rand, at) {
  const a = rand() * 6.283, along = 0.011 * (rand() - 0.5), size = 0.0098 + 0.0012 * rand(), pts = [];
  for (let i = 0; i <= 9; i++) { const t = a + i * 0.3; pts.push([size * Math.cos(t), at[1] + size * Math.sin(t), at[2] + along]); }
  return Object.assign(pts, { round: at });
}
/** One strand of a tail along a path: the tail is thin where it is tied, full in the middle, and falls in a few locks that end at their own heights. */
function tail(rand, path) {
  const lock = Math.floor(rand() * 13), own = (k) => { const s = Math.sin(lock * 127.1 + k) * 43758.5453; return s - Math.floor(s); };
  const a = lock * 2.4 + 0.7 * (rand() - 0.5), q = Math.min(1, Math.sqrt((lock + 0.5) / 13) + 0.3 * (rand() - 0.5)), end = 0.82 + 0.13 * own(1) + 0.05 * rand(), pts = [];
  for (let i = 0; i <= 9; i++) {
    const s = (i / 9) * end, x = s * (path.length - 1.0001), j = Math.floor(x), f = x - j, w = 0.007 + 0.021 * Math.sin(Math.PI * Math.min(1, 0.12 + s * 0.95));
    pts.push([0, 1, 2].map((k) => path[j][k] * (1 - f) + path[j + 1][k] * f + q * w * [Math.cos(a), 0, Math.sin(a)][k]));
  }
  const { c, r } = HEAD_TOP; // it starts on the head, not in it
  for (const p of pts) { const k = 1 - ((p[0] - c[0]) / r[0]) ** 2 - ((p[1] - c[1]) / r[1]) ** 2; if (k > 0) p[2] = Math.min(p[2], c[2] - r[2] * Math.sqrt(k)); }
  return pts;
}
/** One strand of a knot on top of the head: part of a turn round a ball. */
function knot(rand) {
  const high = rand() * 1.7 - 0.85, a = rand() * 6.283, size = 0.029 * (0.88 + 0.14 * rand()), lean = 0.35 * (rand() - 0.5), pts = [];
  for (let i = 0; i <= 9; i++) { const t = a + i * 0.22, y = high + lean * (i / 9 - 0.5), w = Math.sqrt(Math.max(0.02, 1 - y * y)); pts.push([size * w * Math.cos(t), 1.838 + size * 0.85 * y, -0.022 + size * w * Math.sin(t)]); }
  return pts;
}
/** How much higher than the natural hairline a style starts (a receding or swept-back hairline). */
export const hairTint = (style) => STYLES[style]?.tint ?? 1;
/** How dark the scalp cap under the strands is, against the strands: short hair shows the scalp, so it must not be much darker than the hair. */
/** The scalp cap's size against the skull ellipsoid: the real head sticks out of the ellipsoid at the front and top, so close-cut hair needs a bigger one to show. */
export const capGrow = (style) => STYLES[style]?.capGrow ?? 1.012;
export const scalpDarkness = (style) => STYLES[style]?.scalp ?? 0.7;
export const hairHigher = (style) => STYLES[style]?.higher ?? 0;
/** Extra hairline height for a direction: styles with tapered sides start higher above the ears, so no helmet ring. */
export const hairRise = (style, d) => {
  const c = STYLES[style] ?? {}, x = Math.abs(d[0]);
  return (c.sideRise ?? 0) * smooth(0.45, 0.95, x) + (c.recede ?? 0) * smooth(0.25, 0.5, x) * (1 - smooth(0.7, 0.95, x)) * smooth(0.1, 0.5, d[2]) // recede: the corners of the forehead
    - (c.nape ?? 0) * smooth(0.3, 0.7, -d[2]); // nape: longer hair starts lower behind the ears and at the back of the neck
};
/** For the shader (hairFuzz.js): how much lower the hair starts at the nape, how far down the sideburn goes (height; 0: none), how soft the edge is at the sides, share of grey hairs at the temples. */
export const edgesOf = (style) => { const c = STYLES[style] ?? {}; return [c.nape ?? 0, c.sideburn ?? 0, c.sideSoft ?? 3, c.silver ?? 0]; };
/** Metres per eye distance on the model, and the height of its eyes. */
const EYE = 0.065, EYE_Y = 1.6845;
// What the outline of a head without hair gives in hair.py: half its width 1.25 and 0.7 eye distances above the eyes
// (checked against close-cropped heads). Everything further out is hair.
const BARE = { volume: 0.9, side: 1.1 };
// The outline of the same bare head from 0.6 eye distances above the eyes: [degrees from straight up, distance]; the directions of hair.py
const OUTLINE = [-75, -50, -25, 0, 25, 50, 75].map((a) => [a, 1 / Math.hypot(Math.sin(a / 57.296) / 1.1, Math.cos(a / 57.296) / 1.16)]);
/** Where the curve of the photo's hairline counts: from this depth (metres) to the front. Behind it the sides have the style's own line. */
const CURVE = { from: 0.035, to: 0.07 };

/**
 * A hair style from the hair measured in the photo (backend app/hair.py; unit there: eye distances).
 * The hairline follows the measured curve; length and stand follow how far the hair's outline is from the head; thin or faded hair gets a softer edge.
 */
export function planPhotoHair(m, figure = 'male') {
  // Hair cannot be narrower than the skull under it: such a reading means dark hair ran into a dark wall. It counts as not measured, not as a shaved head
  if (m && Number.isFinite(m.volume) && m.volume < 0.75 * BARE.volume) m = { ...m, volume: null, outline: null, side: m.side >= BARE.side ? m.side : null };
  const num = (v, d) => (Number.isFinite(v) ? v : d), lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const four = (v) => (Array.isArray(v) && v.length === 4 && v.every(Number.isFinite) ? v : null);
  const line = four(m?.line) ?? [1.08, 1.06, 1.0, 0.8], middle = lim(line[0], 0.88, 1.2);
  // each side has its own hairline, pulled a little towards the average: shade or a strand on one side is not a hairline
  const curve = [0, 1].map((s) => line.map((v, i) => EYE_Y + EYE * lim(middle + 0.3 * (v - line[0]) + 0.7 * ((i ? four(m?.line_sides?.[s])?.[i] ?? v : v) - line[0]), 0.45, 1.25)));
  const thick = lim((num(m?.volume, 1.0) - BARE.volume) * EYE, 0.002, 0.04), sides = lim((num(m?.side, 1.14) - BARE.side) * EYE, 0.002, 0.005); // metres
  const soft = lim(num(m?.soft, 0.12) * EYE * 1.5, 0.006, 0.028), streaks = lim((num(m?.light, 10) - 13) / 60, 0, 0.12);
  // In dark hair the strands that are much lighter than the rest are grey ones. A front photo cannot say where on the head they are; hair greys at the temples first.
  const dark = !Array.isArray(m?.color) || num(m.color[0], 30) < 38, silver = dark ? lim((num(m?.light, 10) - 13) / 16, 0, 0.6) * (1 - smooth(6, 11, Math.hypot(num(m?.color?.[1], 0), num(m?.color?.[2], 0)))) : 0; // in clearly brown hair the light strands are shine
  const base = { skull: HEAD_TOP, start: 1.01, capGrow: 1.015, offset: 1.03, waveLength: 0.05, curve, streaks, silver };
  const sideRise = lim(EYE_Y - EYE * num(m?.low, -0.4) - 1.69, -0.004, 0.016); // how far down the sides the hair reaches
  const sideburn = lim(EYE_Y - EYE * (num(m?.low, -0.4) + 0.1), 1.645, 1.7);
  const reach = num(m?.low, -0.4);
  // side hair down past the nose: long hair. Only for a woman: on a man the same reading can be sideburns that run into a beard, and his hair stays as it was
  if (figure === 'female' && reach >= LONG_LOW && thick >= 0.0052) return longFromPhoto(m, base, { reach, thick, soft });
  if (thick < 0.0052) { // close-cut: every hair stands by itself, and the skin shows between them
    const top = Math.max(0.0035, 1.5 * thick);
    return { ...base, only: true, nape: 0.045, sideburn, sideSoft: 2, strands: 1, segments: 2, width: 0.003, length: () => 0.004, lift: 0.1, gravity: 0.1, wave: 0, comb: () => [0, 0, 1],
      fuzz: { top, sides: Math.min(sides, 0.6 * top), front: 0, recede: 0, sideRise, soft, comb: [0, -0.15, 0.5], full: 0.8 } };
  }
  const back = line[3] - line[0] > -0.2, fringe = line[0] < 0.85; // corners as high as the middle: combed back; hair low on the forehead: combed forward
  const fuzz = { behind: back && !fringe ? 0.005 : 0, top: back && !fringe ? 0.0015 : 0.0065, sides: back && !fringe ? 0.0015 : sides, front: 0, recede: 0, sideRise: sideRise - 0.016, soft: Math.max(soft, 0.011), comb: fringe ? [0, 0.1, 0.4] : back ? [0, -0.1, -0.9] : [0, 0.2, -0.8] };
  // (the short hair under the strands goes 1.6 cm further down at the sides, thinning out: a taper, not a bare step above the ear)
  const loose = Math.min(1, thick / 0.017); // 1: hair that stands 1.7 cm off the corners of the head
  // Thickness in metres all round the outline that puts the edge of the hair where the photo has it (standFor); beside the forehead, the measured width there.
  // A camera close to the face sees less of the top, so the top is at least in keeping with the corners.
  const full = Number.isFinite(m?.side) ? lim(standFor(m.side, BARE.side), sides, 0.03) : sides, high = Number.isFinite(m?.volume) ? lim(standFor(m.volume, BARE.volume), 0.002, 0.035) : thick;
  const round = OUTLINE.map(([a, bare], i) => { const v = m?.outline?.[i]; return Number.isFinite(v) ? lim(standFor(v, bare), 0.002, 0.035) : Math.abs(a) > 60 ? full : high; });
  const corners = (round[1] + round[5]) / 2;
  for (const i of [2, 3, 4]) round[i] = Math.max(round[i], 0.55 * corners, 0.5 * high);
  const around = (x, y) => { const a = (Math.atan2(x, Math.max(y, 1e-3)) * 57.3 + 75) / 25, k = lim(Math.floor(a), 0, 5), f = lim(a - k, 0, 1); return round[k] + (round[k + 1] - round[k]) * f; };
  const sweep = lim((round[4] + round[5] - round[1] - round[2]) / (round[1] + round[2] + round[4] + round[5]) * 2, -0.7, 0.7); // fuller on one side: it is combed there
  // Which way the strands run above the hairline (degrees from upright, five places from left to right): hair that shows its strands going up is combed up and back
  const runs = !fringe && Array.isArray(m?.comb) && m.comb.length === 5 ? m.comb.map((v) => (Number.isFinite(v) ? lim(v, -90, 90) : null)) : null;
  const known = runs?.map((v, i) => [v, i]).filter(([v]) => v !== null) ?? [];
  // as directions (to the right, up); a strand that lies nearly flat falls outwards, so it is read from the middle to the side
  const flow = known.map(([v, i]) => { const a = v / 57.296, out = i - 2; let f = [Math.sin(a), Math.cos(a)]; if (Math.abs(v) > 55 && out * v < 0) f = [-f[0], -f[1]]; return [(out * 0.35 * EYE) / 1, f]; });
  const up = flow.length >= 3 ? lim(flow.reduce((s, [, f]) => s + Math.max(0, f[1]), 0) / flow.length, 0, 1) : 0; // 1: straight up everywhere
  const flowAt = (x) => {
    if (x <= flow[0][0]) return flow[0][1];
    for (let i = 1; i < flow.length; i++) if (x <= flow[i][0]) { const t = (x - flow[i - 1][0]) / (flow[i][0] - flow[i - 1][0]); return flow[i][1].map((v, k) => flow[i - 1][1][k] * (1 - t) + v * t); }
    return flow.at(-1)[1];
  };
  const rooted = (d) => smooth(0.35, 0.7, d[2]) * (1 - smooth(0.8, 0.95, d[1])); // the front, from the hairline to the top of the head
  const combed = (way) => (up > 0 ? (t, d) => { const k = rooted(d), f = flowAt(HEAD_TOP.c[0] + d[0] * HEAD_TOP.r[0]), w = way(t, d); return [w[0] * (1 - k) + (f[0] + 0.25 * tuft(d)) * k, w[1] * (1 - k) + f[1] * k, w[2] * (1 - k) - 0.45 * k]; } : way);
  // Hair combed back with its strands to be seen is long enough to lie over the crown and the ears; how long at the back no front photo shows
  const long = back && !fringe ? 0.7 + 0.3 * Math.max(loose, up) : 0;
  // the sides: as wide as the photo beside the forehead, down to where the side hair ends (low), where it lies close to the head; above that the outline
  const lowest = (EYE_Y - EYE * num(m?.low, -0.4) - HEAD_TOP.c[1]) / HEAD_TOP.r[1]; // where the hair at the sides ends, as a height on HEAD_TOP
  const sideAt = (d) => sides + (full - sides) * smooth(Math.max(-0.12, Math.min(0.1, lowest - 0.15)), 0.22, d[1]), beside = (d) => { const s = sideAt(d); return s + (around(d[0], d[1]) - s) * smooth(0.3, 0.5, d[1]); };
  // full hair lies in locks: neighbours lean the same way, the next lock another
  const tuft = (d) => Math.sin(10 * d[0] + 4 * Math.sin(5 * d[2])) * Math.cos(9 * d[2] - 6 * d[0]);
  return { ...base, fuzz, tint: 0.55, strands: 16000, segments: 11, width: 0.0015, fade: 0.002, crown: -0.9, sideRise: Math.min(0.026, sideRise + 0.01), wave: (0.2 + 0.75 * loose) * (1 - 0.5 * up), tuft, long,
    nape: long ? 0.062 : 0.03, sideburn, sideSoft: 2, locks: 440,
    rise: (d) => 0.85 * Math.min(1, 1.5 * up) * rooted(d), vary: lim((num(m?.contrast, 3) - 3) / 5.5, 0, 0.8),
    // how far the hair stands off the head in a direction: as measured all round the outline and beside the forehead, less at the back (no front photo shows it), and with a lift where it leaves the forehead
    stand: (d) => settle(Math.max(0.013 * up * rooted(d), long * (0.0045 + (0.001 + 0.0025 * smooth(0.2, 0.6, Math.abs(d[0]))) * smooth(0.1, 0.6, d[1])), beside(d) * (1 - 0.35 * smooth(0.2, 0.9, -d[2])) * (1 + (fringe ? 0 : 0.35 + 0.45 * up) * smooth(0.3, 0.75, d[2]) * smooth(0.25, 0.6, d[1]) * (1 - smooth(0.65, 0.9, d[1]))))), // hair whose strands can be seen going up stands at least a centimetre there
    length: (t) => (long ? (0.05 + 0.045 * t.top) * long : (0.03 + 0.02 * t.top) * (0.7 + 0.4 * loose)) * (0.75 + 0.5 * t.rand),
    comb: fringe ? (t, d) => [0.6 * tuft(d) + 0.4 * d[0] + sweep, -0.1, 0.9]
      : combed(back ? (t, d) => [0.3 * tuft(d) + 0.2 * d[0] + sweep, 0.1, -0.95]
        : (t, d) => [0.6 * tuft(d) + 0.4 * d[0] + 1.3 * sweep, 0.1, -0.7]) };
}
/** Side hair that reaches this far below the eyes (eye distances; past the nose, beside the mouth) is long hair: it falls from the head, it does not lie on it. */
export const LONG_LOW = 0.95;
/** hair.py reads the side hair only down to 1.6 eye distances below the eyes (about the chin): from here on the photo cannot say where it ends. */
export const LONG_SEEN = 1.5;
/**
 * Long hair from the photo: its hairline, colour streaks and fullness as measured; it ends where the photo shows it end, or, when it goes on past the
 * bottom of what hair.py can see, a little below the shoulders (how much longer no face photo shows).
 */
function longFromPhoto(m, base, { reach, thick, soft }) {
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), end = reach >= LONG_SEEN ? null : EYE_Y - EYE * reach;
  const o = Array.isArray(m?.outline) && m.outline.length === 7 && [1, 2, 4, 5].every((i) => Number.isFinite(m.outline[i])) ? m.outline : null;
  const sweep = o ? lim(((o[4] + o[5] - o[1] - o[2]) / (o[1] + o[2] + o[4] + o[5])) * 6, -0.5, 0.5) : 0; // fuller on one side: the parting is on the other
  const straight = Array.isArray(m?.comb) && m.comb.filter(Number.isFinite).length >= 3; // strands that agree on a direction: straight, not waves or curls
  const cfg = longStyle({ tip: end === null ? (t) => 1.33 - 0.05 * (1 - t.front) - 0.04 * t.rand : (t) => end - 0.012 * t.rand, wave: straight ? 0.002 : 0.009 });
  return {
    ...cfg, curve: base.curve, streaks: base.streaks, silver: base.silver, offset: 1.04 + lim(thick * 0.8, 0, 0.025), fuzz: { ...cfg.fuzz, comb: [0, -0.8, -0.2], soft: Math.max(soft, 0.008) }, long: 0, nape: 0.03, // `long` is the combed-back flag of the short plan
    comb: (t, d, side) => [(side * (0.3 + 0.3 * t.front) + sweep * t.front) * smooth(-0.45, 0.15, d[2]), 0, -0.7 * t.front - 0.1],
  };
}
// one full spot in the outline does not stick out as a flap: hair far off the head sinks (SINK)
const settle = (v) => (v > SINK ? SINK + 0.5 * (v - SINK) : v);
/**
 * How far the hair has to stand off the head (metres) so that its edge, seen from the photo's camera, is where hair.py found it (eye distances):
 * `v` is the measured distance, `bare` what a head without hair gives there. A photo taken at arm's length (about 65 cm) shows the sides of the head,
 * 11 cm behind the eyes, smaller than the eyes (SEEN); the outermost strands stand a little further out than the stand (ENVELOPE) and every strand
 * starts ROOT off the skin. Checked by measuring the built hair the way hair.py measures a photo (test/hairvolume.test.js).
 */
export const SEEN = 0.855;
const ENVELOPE = 0.9, ROOT = 0.0045, SINK = 0.03; // Hair more than SINK off the head sinks under its own weight: beyond it half counts
function standFor(v, bare) { return Math.max(0, ((v - bare) * EYE / SEEN - ROOT) / ENVELOPE); }
/** Sets what style 'photo' looks like (figure: whose hair it is, see planPhotoHair). */
export function setPhotoStyle(m, { figure = 'male' } = {}) { STYLES.photo = planPhotoHair(m, figure); }
setPhotoStyle(null);
// The short cuts lie in locks like the hair from a photo (planPhotoHair), from the numbers such a photo would give; fuzz, hairline and the short sides stay the style's own: locks on the top only.
function lyingCut(style, m, more = {}) {
  const own = STYLES[style], { curve, tint, ...plan } = planPhotoHair(m);
  STYLES[style] = { ...plan, higher: own.higher, recede: own.recede, sideRise: own.sideRise, crown: own.crown ?? -0.05, low: 1.71, nape: 0, long: 0, length: (t) => (0.018 + 0.03 * t.top + 0.02 * t.front) * (0.75 + 0.5 * t.rand), fuzz: { ...own.fuzz, sideRise: Math.min(own.fuzz.sideRise, plan.fuzz.sideRise) }, tint: 0.7, ...more };
}
const NATURAL = { line: [1.08, 1.06, 1.0, 0.86], low: -0.35, light: 9, soft: 0.13 };
lyingCut('short', { ...NATURAL, volume: 1.07, side: 1.13, contrast: 6 }, { strands: 13000, width: 0.0018 });
lyingCut('swept', { ...NATURAL, line: [1.14, 1.13, 1.1, 1.0], volume: 1.15, side: 1.17, contrast: 6 }, { strands: 13000, width: 0.0018 });
lyingCut('quiff', { ...NATURAL, line: [1.12, 1.11, 1.08, 0.98], volume: 1.27, side: 1.13, contrast: 7, comb: [-20, -8, 0, 8, 20] }, { strands: 14000, width: 0.0018 });
// Two cuts of today with faded sides; their tops are locks (curls.js), the numbers here are for the sides and the hairline
STYLES.sidepart = { ...STYLES.short, higher: 0.012, recede: 0.007, fuzz: { ...STYLES.short.fuzz, top: 0.005, recede: 0.007, sideRise: 0.02 } };
STYLES.curlytop = { ...STYLES.short, higher: 0.012, recede: 0.007, sideRise: 0.06, fuzz: { ...STYLES.short.fuzz, top: 0.006, recede: 0.007, sideRise: 0.022, soft: 0.012 } };
/** The hairline at the front, or null: [left of the photo, right], each with the heights at 0, 1/4, 1/2 and 3/4 eye distance from the middle. */
export const curveOf = (style) => STYLES[style]?.curve ?? null;
export const CURVE_GLSL = /* glsl */`
  uniform vec4 fuzzCurve, fuzzCurveR; // x = 0: the style's own hairline
  float curved(float line, vec3 p) {
    if (fuzzCurve.x <= 0.0) return line;
    vec4 k = p.x < 0.0 ? fuzzCurve : fuzzCurveR;
    float a = abs(p.x) / ${(EYE / 4).toFixed(5)};
    float y = mix(mix(k.x, k.y, smoothstep(0.0, 1.0, a)), mix(k.z, k.w, clamp(a - 2.0, 0.0, 1.4)), smoothstep(1.0, 2.0, a));
    return mix(line, y, smoothstep(${CURVE.from}, ${CURVE.to}, p.z));
  }`;
/**
 * The shape of a cut's own front line, which would otherwise run straight across (the skull falls away to the sides by as much as the corners are raised):
 * lower in the middle, small corners set back above the temples, and not the same on both sides. Broad and low, or it looks like a zigzag. Metres.
 * Only cuts with corners have it (their fuzz has a `recede`); the line of a photo was measured, and hers is round. BROW_GLSL is the same for the shader.
 */
const BROW = { corner: 0.014, dip: 0.003, uneven: [[0.0016, 7, 0.9], [0.001, 17, 2]] };
/** How much of it a style has, 0 to 1: a cut whose corners are cut back deep already (combed back, cropped) gets only a little more, or it looks like hair loss. */
export function browOf(style) {
  const c = STYLES[style], own = style === 'photo' || c?.toward ? 0 : Math.max(0, c?.fuzz?.recede ?? 0); // toward: tied back, on her head too; that pull makes its own line
  return Math.min(1, own / 0.013) * (1 - 0.75 * smooth(0.014, 0.018, own));
}
export function browRise(style, d) {
  const x = Math.abs(d[0]), k = browOf(style); if (!k) return 0;
  return k * smooth(0.1, 0.5, d[2]) * (BROW.corner * smooth(0.2, 0.55, x) * (1 - smooth(0.68, 0.9, x)) - BROW.dip * (1 - smooth(0, 0.25, x)) + BROW.uneven.reduce((sum, [high, often, from]) => sum + high * Math.sin(often * d[0] + from), 0));
}
export const BROW_GLSL = /* glsl */`
  uniform float fuzzBrow;
  float browRise(vec3 d) {
    float x = abs(d.x);
    return fuzzBrow * smoothstep(0.1, 0.5, d.z) * (${BROW.corner.toFixed(5)} * smoothstep(0.2, 0.55, x) * (1.0 - smoothstep(0.68, 0.9, x)) - ${BROW.dip.toFixed(5)} * (1.0 - smoothstep(0.0, 0.25, x))${BROW.uneven.map(([high, often, from]) => ` + ${high.toFixed(5)} * sin(${often.toFixed(2)} * d.x + ${from.toFixed(2)})`).join('')});
  }`;
/** The hairline of a style for a direction, with everything that raises it: the same as the shader's. */
export function lineOf(style, d) {
  const own = hairlineY(d) + hairHigher(style) + hairRise(style, d) + browRise(style, d), curve = curveOf(style)?.[d[0] < 0 ? 0 : 1];
  if (!curve) return own;
  const { c, r } = skullOf(style), x = Math.abs(c[0] + d[0] * r[0]), z = c[2] + d[2] * r[2], a = x / (EYE / 4);
  const mix = (p, q, t) => p + (q - p) * t;
  const y = mix(mix(curve[0], curve[1], smooth(0, 1, a)), mix(curve[2], curve[3], Math.max(0, Math.min(1.4, a - 2))), smooth(1, 2, a));
  return mix(own, y, smooth(CURVE.from, CURVE.to, z));
}
export const PROCEDURAL_STYLES = Object.keys(STYLES);
// Her curls and her afro (curls.js) start at a lower line than his: down to the nape, and close round the ears. After the list, for they are no choices of their own: "curly" and "afro" on her body
STYLES['curly-her'] = { ...STYLES.curly, higher: 0.004, recede: -0.008, nape: 0.03, fuzz: { ...STYLES.curly.fuzz, higher: 0.007, recede: -0.012, sideRise: 0, soft: 0.013 } }; // recede below 0: the corners of the forehead are filled, so the line is an arch
STYLES['afro-her'] = { ...STYLES.afro, higher: 0.004, recede: 0, nape: 0.03, fuzz: { ...STYLES.afro.fuzz, higher: 0.007, recede: -0.012, sideRise: 0, soft: 0.013 } };

/** Whether hair grows at a place on the head: above the hairline, or in the sideburn (the same strip as in hairFuzz.js). */
function rooted(style, d, margin = 0) {
  const { c, r } = skullOf(style), burn = STYLES[style].sideburn, k = STYLES[style].locks ? skinAlong(d) : 1, y = c[1] + d[1] * r[1] * k, z = c[2] + d[2] * r[2] * k;
  if (y > lineOf(style, d) - margin) return true;
  return burn > 0 && Math.abs(d[0]) > 0.6 && y > burn + 0.012 && z > 0.02 && z < 0.036 + 0.02 * smooth(burn, 1.735, y) + margin;
}
/** Metres above the hairline, on the head's own surface. */
function aboveEdge(style, d) { const { c, r } = skullOf(style); return c[1] + d[1] * r[1] * skinAlong(d) - lineOf(style, d); }
/** Over how many metres lying hair thins out towards its edge: a finger's width at the faded sides, less at the forehead, and uneven, as no hairline is ruled. */
function edgeFade(d) {
  const side = smooth(0.5, 0.8, Math.abs(d[0])) * (1 - smooth(0.4, 0.7, d[1]));
  return (0.012 + 0.008 * side) * (1 + 0.45 * Math.sin(23 * d[0] + 3 * Math.sin(11 * d[0])));
}
const NAPE_END = 1.602; // metres: hair ends above the collar
/** Which way hair lies at a place on the head (a direction in space; the part along the head counts). */
function flowOf(cfg, t, d) {
  const behind = smooth(-0.05, 0.6, -d[2]), low = (1 - smooth(0.15, 0.45, d[1])) * (1 - smooth(0.1, 0.5, d[2]));
  if (cfg.toward) return cfg.comb(t, d, 1); // tied: straight to the tie
  if (cfg.long) { // combed back: over the ears towards the back, and down from there
    const side = Math.max(low, 1 - smooth(0.2, 0.5, d[1])) * (1 - behind), w = cfg.comb(t, d, 1), back = [0.1 * d[0], -0.28 - 0.25 * (1 - smooth(-0.1, 0.3, d[2])), -1], down = [-0.12 * d[0], -0.95, -0.12];
    return [0, 1, 2].map((i) => (w[i] * (1 - side) + back[i] * side) * (1 - behind) + down[i] * behind);
  }
  const down = Math.max(behind, low); // at the back and the sides hair falls down, at the temples it goes back
  return cfg.comb(t, d, 1).map((v, i) => v * (1 - 0.8 * down) + [0, -0.9, -0.3][i] * down);
}
/** The middle lines of the locks: each starts somewhere on the scalp and runs along the head the way the hair is combed. */
function growLocks(style, rand) {
  const cfg = STYLES[style], { c, r } = skullOf(style), out = [], steps = 16;
  for (let tries = 0; out.length < cfg.locks && tries < cfg.locks * 8; tries++) {
    const az = rand() * Math.PI * 2, y = rand() * 1.8 - 0.82, rad = Math.sqrt(1 - y * y), d = [Math.sin(az) * rad, y, Math.cos(az) * rad];
    if (!rooted(style, d, 0.004)) continue;
    const t = { top: smooth(0.15, 0.85, d[1]), front: smooth(0.1, 0.8, d[2]) * smooth(0.0, 0.5, d[1] + 0.2), rand: 0.15 + 0.7 * rand() }, root = cfg.rise?.(d) ?? 0;
    const turn = (rand() - 0.5) * 0.3, phase = rand() * 6.283, h = (cfg.length(t) * (1 + 0.4 * root)) / steps, path = [d];
    let u = d;
    for (let i = 0; i < steps; i++) {
      const up = norm([u[0] / r[0], u[1] / r[1], u[2] / r[2]]), way = norm(flowOf(cfg, { ...t, top: smooth(0.15, 0.85, u[1]) }, u)), across = cross(up, way), w = turn + 0.5 * cfg.wave * Math.sin(phase + (5 * i) / steps);
      const go = [0, 1, 2].map((k) => way[k] + across[k] * w), off = go[0] * up[0] + go[1] * up[1] + go[2] * up[2], along = norm(go.map((v, k) => v - up[k] * off));
      const next = norm([0, 1, 2].map((k) => u[k] + (along[k] * h) / r[k]));
      if (c[1] + next[1] * r[1] * skinAlong(next) < NAPE_END + 0.012 * t.rand) break;
      path.push(u = next);
    }
    if (path.length > 4) out.push({ d, path, high: rand(), tone: rand(), phase });
  }
  return out;
}
const along = (path, s) => { const x = Math.min(path.length - 1.0001, Math.max(0, s) * (path.length - 1)), i = Math.floor(x), f = x - i; const a = path[i], b = path[i + 1], g = 1 - f; return [a[0] * g + b[0] * f, a[1] * g + b[1] * f, a[2] * g + b[2] * f]; };

/**
 * One strand of hair with a given thickness (stand): it rises from the scalp to its own height in the hair and then lies along the head with the lock it
 * belongs to, closer to the lock's middle the further from the root, so the outline of the hair is the measured one and its tips end together, not each by itself.
 */
function lyingStrand(style, d, rand, locks) {
  const cfg = STYLES[style], { c, r } = skullOf(style), n = cfg.segments;
  let lock = locks[0], near = -2;
  for (const l of locks) { const k = l.d[0] * d[0] + l.d[1] * d[1] + l.d[2] * d[2]; if (k > near) { near = k; lock = l; } }
  const root = cfg.rise?.(d) ?? 0, height = Math.sqrt(rand()), reach = 0.72 + 0.28 * rand(), stray = rand() < 0.06 ? 1 : 0, shift = [0, 1, 2].map((k) => d[k] - lock.d[k]), loose = [0, 1, 2].map(() => (rand() - 0.5) * (0.03 + 0.12 * stray));
  const temple = smooth(0.55, 0.85, Math.abs(d[0])) * smooth(-0.35, 0.05, d[2]) * (1 - smooth(0.35, 0.75, d[1]));
  const tone = 1 + (0.25 + 1.3 * (cfg.vary ?? 0)) * (lock.tone ** 1.5 - 0.35), silver = Math.min(1, (cfg.silver ?? 0) * (0.1 + 1.2 * temple) * (0.5 + rand()));
  // swept-up hair parts into a few broad waves above the forehead: each stands up with its light side and falls off into its own shade
  const wave = root * Math.sin(17 * lock.d[0] + 6 * lock.d[1] + 1.4 * Math.sin(7 * lock.d[0] + 1)), bold = 1 + 0.75 * (cfg.vary ?? 0) * wave;
  const pts = [], bright = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, g = along(lock.path, s * reach), together = 1 - 0.7 * smooth(0.1, 1, s) * (1 - stray);
    const u = norm([g[0] + shift[0] * together + loose[0] * s, g[1] + shift[1] * (shift[1] < 0 ? together * (1 - s) : together) + Math.abs(loose[1]) * s, g[2] + shift[2] * together + loose[2] * s]); // the lock ends above the collar: no strand further down than it
    const up = norm([u[0] / r[0], u[1] / r[1], u[2] / r[2]]), rise = cfg.rise?.(u) ?? 0, away = rise ? norm([up[0] * (1 - 0.5 * rise), up[1] * (1 - rise) + rise, up[2] * (1 - rise)]) : up;
    const crest = Math.sin(7 * s + lock.phase) * cfg.wave, skin = skinAlong(u); // the wave: a lock rises and falls along its length
    const stand = 0.0022 + cfg.stand(u) * height * (0.85 + 0.32 * lock.high) * smooth(-0.15, 0.4, s) * (1 + 0.16 * crest) * (1 + 0.3 * wave * smooth(0, 0.3, s)) * (1 - 0.35 * smooth(0.6, 1, s));
    bright.push((1 + (0.3 + 0.5 * root) * crest * s) * tone * bold);
    pts.push([c[0] + u[0] * r[0] * skin + away[0] * stand, c[1] + u[1] * r[1] * skin + away[1] * stand, c[2] + u[2] * r[2] * skin + away[2] * stand]); // combed-up hair stands up from the hairline, not out over the forehead
  }
  return { pts, height, bright, root, silver };
}

/** One strand from a scalp point in direction d: starts along the comb direction, falls with gravity, stays outside the skull. */
function strand(style, d, rand, figure = 'male') {
  const { c, r } = skullOf(style);
  const top = smooth(0.15, 0.85, d[1]), front = smooth(0.1, 0.8, d[2]) * smooth(0.0, 0.5, d[1] + 0.2);
  const cfg = STYLES[style], t = { top, front, rand: rand(), d };
  const hang = cfg.hang, total = cfg.length(t), n = hang ? 70 : cfg.segments, h = hang ? 0.012 : total / n, off = cfg.offset; // long hair: small steps down to the jaw, then hangDown
  const normal = norm([d[0] / r[0], d[1] / r[1], d[2] / r[2]]);
  const start = cfg.start ?? 1.004;
  let p = [c[0] + d[0] * r[0] * start, c[1] + d[1] * r[1] * start, c[2] + d[2] * r[2] * start];
  const side = (d[0] === 0 ? (rand() < 0.5 ? -1 : 1) : Math.sign(d[0])) * (rand() < 0.12 ? -1 : 1); // the part: front strands fall to either side
  const aside = Math.abs(d[0]) > 0.02 ? Math.sign(d[0]) : side; // long hair goes round the face on its own side: never across the eyes
  const behind = cfg.free ? 0 : smooth(-0.1, 0.55, -d[2]), way = cfg.comb(t, d, hang ? aside : side); // on the back of the head hair falls down along it, whichever way the top is combed
  const comb = norm([way[0] * (1 - 0.6 * behind), way[1] * (1 - behind) - 0.9 * behind, way[2] * (1 - behind)]);
  const lift = cfg.lift * (1 - 0.7 * behind);
  let dir = norm(comb.map((v, i) => v * (1 - lift) + normal[i] * lift));
  const own = cfg.clump ? clumpOf(cfg.clump, d) : null, phase = own ? own[0] * 6.283 + 0.7 * rand() : rand() * 6.283, handed = (own ? own[1] : rand()) < 0.5 ? -1 : 1;
  const across = norm(cross(dir, normal).map((v) => v * handed));
  const pts = [p];
  for (let i = 1; i <= n; i++) {
    if (cfg.toward) dir = norm(cfg.toward.map((v, k) => c[k] + v * r[k] * off - p[k])); // tied hair runs to its knot over the head
    // a strand that reaches the face from the hairline goes round the temple instead of hanging in front of the eyes
    if ((!cfg.skull || cfg.aside) && p[2] > 0.03 && p[1] < 1.745 && Math.abs(p[0]) < 0.08) dir = norm(cfg.aside ? [side * 0.8, 0.6, -0.75] : [side * 0.9, 0.05, -0.35]);
    // long hair never falls over the face: from the forehead it goes round to the temple first, and only falls beside the face
    const overFace = hang && p[2] > 0.02 && Math.abs(p[0]) < 0.09 && p[1] < 1.78 && p[1] > 1.56;
    if (overFace) dir = norm([aside, -0.15, -0.1 - 0.3 * smooth(0.05, 0.09, Math.abs(p[0]))]);
    const wave = Math.sin(phase + ((i * h) / cfg.waveLength) * 6.283) * cfg.wave * (overFace ? 0.3 : 1);
    dir = norm([dir[0] + across[0] * wave * 4, dir[1] - (overFace ? 0.2 : 1) * cfg.gravity + across[1] * wave * 4, dir[2] + across[2] * wave * 4]);
    p = [p[0] + dir[0] * h, p[1] + dir[1] * h, p[2] + dir[2] * h];
    // stay outside the skull: pushed out of a slightly bigger ellipsoid, so the hair lies on the head and slides down along it
    const q = [(p[0] - c[0]) / (r[0] * off), (p[1] - c[1]) / (r[1] * off), (p[2] - c[2]) / (r[2] * off)], m = Math.hypot(...q);
    if (m < 1) p = [c[0] + (q[0] / m) * r[0] * off, c[1] + (q[1] / m) * r[1] * off, c[2] + (q[2] / m) * r[2] * off];
    if (cfg.aside && Math.abs(p[0]) > 0.092) p[0] = Math.sign(p[0]) * (0.092 + 0.3 * (Math.abs(p[0]) - 0.092)); // hangs straight down beside the face
    if (hang && p[1] < 1.645 && p[2] > -0.03 && Math.abs(p[0]) < 0.075) p[0] = (Math.sign(p[0]) || side) * 0.075; // not under the jaw: beside it
    if (hang) { // long hair is pulled in beside the face over many steps: it is kept outside the skull after that too, and on it above the ears (not left in the air at the corners of the forehead)
      const q2 = [(p[0] - c[0]) / (r[0] * off), (p[1] - c[1]) / (r[1] * off), (p[2] - c[2]) / (r[2] * off)], m2 = Math.hypot(...q2);
      if (m2 < 1 || (m2 > 1.02 && p[1] > 1.66)) p = [c[0] + (q2[0] / m2) * r[0] * off * (m2 < 1 ? 1 : 1.02), c[1] + (q2[1] / m2) * r[1] * off * (m2 < 1 ? 1 : 1.02), c[2] + (q2[2] / m2) * r[2] * off * (m2 < 1 ? 1 : 1.02)];
    }
    pts.push(p);
    if (hang && p[1] < HANG_FROM) break;
  }
  if (!hang) return pts;
  if (p[1] >= HANG_FROM) return evenly(pts, cfg.segments + 1); // still on the head (a long way round the face): it ends there
  // below the jaw: onto the body, in front of the shoulder (some of the hair at the sides of the face) or behind it
  const forward = rand() < hang.front * smooth(0.25, 0.6, Math.abs(d[0])) * smooth(-0.15, 0.35, d[2]);
  const end = Math.min(hang.tip(t), p[1] - 0.01), below = p[1] > end + 0.02 ? hangDown(p, end, { front: forward, lay: 0.003 + 0.014 * rand() ** 1.5, figure, spread: 0.15 + 0.4 * rand() }) : [];
  return evenly([...pts, ...below], cfg.segments + 1);
}
/** Whether a style hangs past the head onto the body (its lower part then moves with the chest, see withHead). */
export const hangsOf = (style) => !!STYLES[style]?.hang;

/** Metres between the hairs drawn across a ribbon (a ribbon stands for a layer of hairs side by side; real ones are about 0.07 mm thick). */
export const HAIR_GAP = 0.00012;
export const FLYAWAYS = 320; // loose single hairs per head of lying hair
/**
 * Loose hairs: real hair is never as tidy as its locks. Each one starts inside a lock, lies with it for a while and then leaves the surface in a
 * slow arc, up to about 7 mm out, and bends back towards it, so the outline of the hair is broken by single hairs instead of being a clean cut. Much thinner than the
 * ribbons of the locks (one or two hairs, not a tuft), and a little lighter, as hair standing in the light is. Same number of points as a lock's
 * strand, so every strand of the style keeps the same length of arrays.
 */
function addFlyaways(style, cfg, locks, rand, out) {
  const { c, r } = skullOf(style), n = cfg.segments + 1;
  let made = 0;
  for (let tries = 0; made < FLYAWAYS && tries < FLYAWAYS * 4; tries++) {
    const lock = locks[Math.floor(rand() * locks.length)], from = 0.1 + 0.5 * rand(), span = 0.35 + 0.35 * rand(), out1 = 0.0015 + 0.0055 * rand() ** 2;
    const drift = [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((v) => v * 0.05), pts = [];
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1), g = along(lock.path, Math.min(1, from + span * s)), u = norm([0, 1, 2].map((k) => g[k] + drift[k] * s * s));
      const up = norm([u[0] / r[0], u[1] / r[1], u[2] / r[2]]), skin = skinAlong(u);
      const stand = 0.0022 + cfg.stand(u) * 0.9 + out1 * Math.sin(2.5 * s); // out of the lock and back towards it: a hair bends over, one that ends pointing away looks like a bristle
      pts.push([0, 1, 2].map((k) => c[k] + u[k] * r[k] * skin + up[k] * stand));
    }
    if (pts.some((p) => p[1] < (cfg.low ?? NAPE_END + 0.02) || (p[2] > 0.06 && p[1] < 1.745) || (Math.abs(p[0]) > 0.055 && p[1] < 1.71))) continue; // not down the neck, over the face or across the ears
    const first = out.pos.length / 3, id = rand(), g0 = (0.95 + 0.3 * rand()) * (1 + 0.25 * (cfg.vary ?? 0));
    singleHair(style, pts, first, id, g0, 0.00032, out);
    made++;
  }
  return made;
}
/** Adds one hair along the points: a ribbon as thin as one hair can be drawn, `w` its half width at the root (metres). */
function singleHair(style, pts, first, id, g0, w0, out) {
  const { c, r } = skullOf(style), n = pts.length, normalAt = (p) => norm([(p[0] - c[0]) / r[0] ** 2, (p[1] - c[1]) / r[1] ** 2, (p[2] - c[2]) / r[2] ** 2]);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], tangent = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const nn = normalAt(pts[i]), side = norm(cross(tangent, nn)), w = w0 * (1 - 0.6 * (i / (n - 1)));
    out.pos.six(pts[i][0] - side[0] * w, pts[i][1] - side[1] * w, pts[i][2] - side[2] * w, pts[i][0] + side[0] * w, pts[i][1] + side[1] * w, pts[i][2] + side[2] * w);
    out.shade.two(g0, g0); out.normals.six(nn[0], nn[1], nn[2], nn[0], nn[1], nn[2]); out.along.six(tangent[0], tangent[1], tangent[2], tangent[0], tangent[1], tangent[2]);
    const at = 0.35 + 0.65 * (i / (n - 1)); // never the dark root: it starts inside the lock, or stands alone at the hairline
    out.card.six(0.45, at, id, 0.55, at, id); out.silver.two(0, 0); out.hairs.two(1, 1); // across only the middle of the card: one hair, not a tuft
  }
  for (let i = 0; i < n - 1; i++) { const a = first + 2 * i; out.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
}
export const EDGE_HAIRS = 1400; // short fine hairs along the front hairline
/** The fine hairs at the forehead: short, close to the skin, from just below the hairline to where the hair is full, lying the way the hair is combed but less orderly. */
function addEdgeHairs(style, cfg, rand, out) {
  const own = style === 'photo' ? 1 : 1.5; // a built-in style's edge is softer than the one measured in a photo: longer hairs, and easier to see
  const { c, r } = skullOf(style), n = cfg.segments + 1;
  let made = 0;
  for (let tries = 0; made < EDGE_HAIRS && tries < EDGE_HAIRS * 40; tries++) {
    const az = (rand() - 0.5) * 1.7, y = 0.25 + 0.55 * rand(), rad = Math.sqrt(1 - y * y), d = [Math.sin(az) * rad, y, Math.cos(az) * rad], over = aboveEdge(style, d);
    if (Math.abs(d[0] * r[0]) > 0.052 || over < -0.0025 || over > 0.009 || rand() > smooth(-0.004, 0.003, over)) continue;
    const t = { top: smooth(0.15, 0.85, d[1]), front: 1, rand: rand() }, h = (own * (0.006 + 0.01 * rand()) * (0.7 + 0.6 * smooth(-0.002, 0.008, over))) / (n - 1), turn = (rand() - 0.5) * 1.1, bend = (rand() - 0.5) * 0.12, off = 0.0005 + 0.0025 * rand();
    let u = d; const pts = [];
    for (let i = 0; i < n; i++) {
      const skin = skinAlong(u), up = norm([u[0] / r[0], u[1] / r[1], u[2] / r[2]]), stand = 0.0004 + off * Math.sin((1.9 * i) / (n - 1));
      pts.push([0, 1, 2].map((k) => c[k] + u[k] * r[k] * skin + up[k] * stand));
      const way = norm(flowOf(cfg, t, u)), across = cross(up, way), go = [0, 1, 2].map((k) => way[k] + across[k] * (turn + bend * i)), away = go[0] * up[0] + go[1] * up[1] + go[2] * up[2], lie = norm(go.map((v, k) => v - up[k] * away));
      u = norm([0, 1, 2].map((k) => u[k] + (lie[k] * h) / r[k]));
    }
    singleHair(style, pts, out.pos.length / 3, rand(), 0.85 + 0.3 * rand(), 0.00016 * own, out);
    made++;
  }
  return made;
}

/**
 * @returns {{positions: Float32Array, shade: Float32Array, indices: Uint32Array, strands: number}}
 * normals, along (direction of the strand), card (across 0..1, root to tip 0..1, a random number per strand) and hairs (how many hairs across the ribbon there) are for the hair shader
 * shade = per-vertex grey (0.6..1.1): multiply by the hair colour (material colour times vertex colour)
 */
export function buildHair(style, { seed = 7, figure = 'male' } = {}) {
  if (!STYLES[style]) throw new Error(`no procedural hair style ${style}`);
  const cfg = STYLES[style], rand = rng(seed + style.length * 101);
  const [pos, shade, normals, along, card, silver, hairs] = Array.from({ length: 7 }, () => new Floats()), idx = [], locks = cfg.locks ? growLocks(style, rand) : null;
  let count = 0, tries = 0;
  while (count < cfg.strands && tries < cfg.strands * (cfg.where ? 30 : 6)) {
    tries++;
    // a direction on the upper half of the skull, uniform enough over the area
    const az = rand() * Math.PI * 2, y = locks ? rand() * 1.81 - 0.82 : rand() * 1.1 - 0.12; // y: -0.12 (ear height; -0.82: the nape) to 0.98 (crown)
    const rad = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.sin(az) * rad, y, Math.cos(az) * rad];
    const sk = skullOf(style);
    if (cfg.where && !cfg.where(d)) continue;
    if (!rooted(style, d, -(locks ? edgeFade(d) : cfg.fade ?? 0) * rand())) continue; // fade: fewer strands just above the hairline, so it is not a hard edge
    if (!cfg.skull && cfg.higher && Math.abs(d[0]) > 0.6 && d[2] > 0.1 && d[1] < 0.5) continue; // no flaps at the temples
    if (cfg.crown && d[1] < cfg.crown + 0.4 * rand()) continue;
    const loose = !!cfg.extra && count >= cfg.strands - cfg.extras, lying = locks && !loose ? lyingStrand(style, d, rand, locks) : null, pts = lying ? lying.pts : loose ? cfg.extra(rand) : strand(style, d, rand, figure); // the last ones make the tail or the knot
    const base = (lying ? (0.62 + 0.5 * lying.height ** 2) * (0.85 + 0.25 * rand()) * (1 + 0.3 * (cfg.vary ?? 0) * (2 * rand() - 0.7)) : 0.8 + 0.24 * rand()) * (cfg.streaks && rand() < cfg.streaks ? (locks ? 1.6 : 2.4) - (locks ? 0 : lying?.root ?? 0) : 1), n = pts.length;
    const clump = cfg.clump && !lying ? 1 + (cfg.toward ? 0.35 : 0.95) * (clumpOf(cfg.clump, d)[1] - 0.47) : 1;
    const onHead = (p) => norm([(p[0] - sk.c[0]) / sk.r[0] ** 2, (p[1] - sk.c[1]) / sk.r[1] ** 2, (p[2] - sk.c[2]) / sk.r[2] ** 2]);
    // below the head long hair faces away from the body's middle, not from the skull's (that would face down, along the hair)
    const normalAt = cfg.hang ? (p) => { const k = smooth(1.66, 1.56, p[1]), a = onHead(p), b = norm([p[0], 0.1, p[2] + 0.01]); return norm([0, 1, 2].map((i) => a[i] * (1 - k) + b[i] * k)); } : onHead;
    const front = !lying && !loose && !cfg.hang && !cfg.aside && cfg.fuzz ? smooth(0.2, 0.5, d[2]) : 0, thin = 1 - 0.65 * front * (1 - smooth(0.001, 0.016, aboveEdge(style, d))); // at the forehead of a built-in style too
    const first = pos.length / 3, id = rand(), fine = lying ? 0.35 + 0.65 * smooth(0, 1.3 * edgeFade(d), aboveEdge(style, d)) : thin; // the hair at the edge is finer
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const tangent = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const nn = normalAt(pts[i]); // the head's own curve: light rolls over the hair as a whole, not over each ribbon
      const side = norm(cross(tangent, nn));
      const w = (cfg.width ?? 0.0055) * fine * (lying ? (0.7 + 0.3 * smooth(0, 0.25, i / (n - 1))) * (1 - 0.85 * (i / (n - 1)) ** 1.6) : 1 - 0.8 * (i / (n - 1))); // half width, tapering to the tip
      pos.six(pts[i][0] - side[0] * w, pts[i][1] - side[1] * w, pts[i][2] - side[2] * w, pts[i][0] + side[0] * w, pts[i][1] + side[1] * w, pts[i][2] + side[2] * w);
      const g = base * clump * (0.78 + 0.22 * (i / (n - 1))) * (lying?.bright[i] ?? 1) * (1 + 0.5 * (1 - fine)); // thin hair at the edge lets the light through
      shade.two(g, g);
      normals.six(nn[0], nn[1], nn[2], nn[0], nn[1], nn[2]); along.six(tangent[0], tangent[1], tangent[2], tangent[0], tangent[1], tangent[2]);
      const open = Math.max(0.3 * (lying?.root ?? 0), 0.5 * (1 - fine)), at = open + (1 - open) * (i / (n - 1)); // a lifted front and the thin hair at the edge show their roots: not as dark there as in the middle of the hair
      card.six(0, at, id, 1, at, id); silver.two(lying?.silver ?? 0, lying?.silver ?? 0); hairs.two((2 * w) / HAIR_GAP, (2 * w) / HAIR_GAP);
    }
    for (let i = 0; i < n - 1; i++) { const a = first + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    count++;
  }
  if (locks) {
    const out = { pos, shade, idx, normals, along, card, silver, hairs };
    count += addFlyaways(style, cfg, locks, rand, out) + addEdgeHairs(style, cfg, rand, out);
  } else if (cfg.fuzz && !cfg.hang && !cfg.aside && !fuzzOnly(style)) { // short fine hairs before the hairline, or it is as sharp as the edge of a cap
    count += addEdgeHairs(style, { ...cfg, segments: 5 }, rand, { pos, shade, idx, normals, along, card, silver, hairs });
  }
  const positions = pos.done(), head = cfg.hang ? new Float32Array(positions.length / 3).map((_, i) => withHead(positions[3 * i + 1])) : null; // long hair: how much each point goes with the head
  return { positions, shade: shade.done(), indices: new Uint32Array(idx), strands: count, normals: normals.done(), along: along.done(), card: card.done(), silver: silver.done(), hairs: hairs.done(), head };
}

/** A thin dark cap over the scalp above the hairline, so no skin shows between strands. */
export function buildScalp(grow = 1.012, higher = 0, style = '') {
  const { c, r } = skullOf(style), pos = [], idx = [], A = 36, E = 14, e0 = -0.25;
  const d = (a, e) => { const y = Math.sin(e), rad = Math.cos(e); return [Math.sin(a) * rad, y, Math.cos(a) * rad]; };
  for (let j = 0; j <= E; j++) for (let i = 0; i <= A; i++) {
    const v = d((i / A) * Math.PI * 2, e0 + (j / E) * (Math.PI / 2 - e0)), top = c[1] + v[1] * r[1];
    const hl = hairlineY(v) + 0.004 + higher + hairRise(style, v) + browRise(style, v), lowered = Math.max(top, hl) === top ? 1 : 0; // vertices below the hairline are lifted to it, so the cap ends at the hairline
    const y = lowered ? v[1] : Math.min((hl - c[1]) / r[1], 0.97); // never past the top, or the cap pinches into a spike
    const k = Math.sqrt(Math.max(1e-6, 1 - y * y)) / Math.max(1e-6, Math.hypot(v[0], v[2]));
    const x = v[0] * k, z = v[2] * k;
    pos.push(c[0] + x * r[0] * grow, c[1] + y * r[1] * grow, c[2] + z * r[2] * grow);
  }
  for (let j = 0; j < E; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}
