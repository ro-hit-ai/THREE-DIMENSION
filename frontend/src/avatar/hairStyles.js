// Hair styles for the realistic head that the shipped hair mesh does not have: medium wavy and swept-up.
// Hair is built in code as many thin tapered ribbons (strands) grown from the scalp, bent by gravity and a wave, and kept
// outside the skull so none goes through the head. Pure maths on arrays; the same style and seed always give the same hair.
// Model coordinates: metres, y up, face towards +z. The skull is approximated by an ellipsoid.

export const SKULL = { c: [0, 1.7, -0.015], r: [0.088, 0.122, 0.115] };
// The head's own top, measured on the male head (above 1.70 m): further forward and smaller at the back than SKULL. Close-cut hair
// has to sit right on it (SKULL buries it at the front and floats it 2-4 cm off the back); the longer styles keep SKULL.
export const HEAD_TOP = { c: [0, 1.7, 0.025], r: [0.084, 0.111, 0.109] };
/** The fuzz of a style (hairFuzz.js), or null. Lengths in metres. */
export const fuzzOf = (style) => (STYLES[style]?.fuzz ? { higher: 0, width: 1, ...STYLES[style].fuzz } : null);
/** Only fuzz, no strands on top. */
export const fuzzOnly = (style) => style === 'cropped';
export const skullOf = (style) => STYLES[style]?.skull ?? SKULL;

// a small seeded random generator (mulberry32), so hair never changes between runs
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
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
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, recede: 0.008, fade: 0.008, sideRise: 0.06, width: 0.0042, crown: 0.3, tint: 0.8, // strands only on the top; sides and back are fuzz
    fuzz: { top: 0.009, sides: 0.004, front: 0, recede: 0.008, sideRise: 0.016, soft: 0.01, comb: [0, 0.1, 0.4] },
    strands: 6500, segments: 6, higher: 0.004,
    length: (t) => 0.006 + (0.009 + 0.011 * t.rand) * t.top + 0.004 * t.front * t.top,
    lift: 0.2, gravity: 0.14, wave: 0.006, waveLength: 0.04, offset: 1.03,
    comb: (t, d, side) => (t.top > 0.3 ? [side * (0.4 * t.rand - 0.15), 0.1 + 0.35 * t.front, 0.8 - 0.3 * t.front] : [d[0] * 0.1, -0.5, -0.3]),
  },
  // medium wavy: hangs to about ear height, parted so the front falls to the side, a wave across each strand
  wavy: {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, width: 0.006,
    fuzz: { top: 0.007, sides: 0.006, front: 0, recede: 0, sideRise: 0.012, soft: 0.006, comb: [0, -0.8, -0.3] },
    strands: 4500, segments: 9, length: (t) => (0.05 + 0.035 * t.rand) * (1 - 0.2 * t.front), lift: 0.12, gravity: 0.32, wave: 0.014, waveLength: 0.05, offset: 1.035,
    comb: (t, d, side) => (t.front > 0.3 ? [side * 0.25, 0.1, -0.9] : [d[0] * 0.1, -0.7, -0.5]),
  },
  // swept up: short and flat at the sides and back, a full top lifted at the front and combed up and back
  quiff: {
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, recede: 0.008, fade: 0.006, sideRise: 0.05, width: 0.0065,
    fuzz: { top: 0.006, sides: 0.0035, front: 0, recede: 0.008, sideRise: 0.016, soft: 0.009, comb: [0, 0.2, -0.8] },
    strands: 5200, segments: 8, higher: 0.006,
    length: (t) => 0.014 + 0.03 * t.front * t.top ** 0.7 * (0.85 + 0.3 * t.rand) + 0.034 * t.top,
    lift: 0.4, gravity: 0.16, wave: 0.004, waveLength: 0.05, offset: 1.03,
    comb: (t, d, side) => (t.top > 0.35 ? [side * 0.03, 0.3 + 0.5 * t.front, -0.85 + 0.3 * t.front] : [d[0] * 0.1, -0.1, -0.9]),
  },
  // cropped: close-cut all over, short strands standing off the scalp, a receding hairline with the corners of the forehead cut back
  cropped: {
    strands: 11000, segments: 3, tint: 1.6, // tint: the strands are lighter than the colour of the head's own painted hair, which shows at the hairline, so the two meet
    fuzz: { top: 0.0085, sides: 0.0025, front: 0.002, recede: 0.016, sideRise: 0.016, soft: 0.011, comb: [0, -0.15, 0.5] }, // drawn as fuzz on the head itself (hairFuzz.js); the strands below are for rigs without it
    scalp: 1.0, skull: HEAD_TOP, start: 1.02, capGrow: 1.015, higher: 0.0, fade: 0.01, sideRise: 0.04, recede: 0.035, width: 0.0045,
    length: (t) => 0.007 + 0.006 * t.top + 0.004 * t.rand,
    lift: 0.1, gravity: 0.12, wave: 0, waveLength: 0.05, offset: 1.03,
    comb: (t, d) => [d[0] * 0.2, 0.15, 0.3 * d[2] - 0.3], // lying back along the head, so the front does not stand out like a visor
  },
  // swept back: short, tapered sides combed back over the ears, a longer top and front all combed back from a high hairline
  swept: {
    fuzz: { top: 0.006, sides: 0.0045, front: 0, recede: 0.008, sideRise: 0.016, soft: 0.009, comb: [0, -0.1, -0.9] }, // short sides and the ground under the strands
    skull: HEAD_TOP, start: 1.01, capGrow: 1.015, scalp: 0.9, recede: 0.02,
    strands: 5200, segments: 8, higher: 0.005, fade: 0.006, sideRise: 0.05, width: 0.0078, streaks: 0.22, // fewer, wider strands so the combing shows; a share of them lighter (grey streaks)
    length: (t) => 0.018 + 0.057 * t.top + 0.05 * t.front * t.top ** 0.7 * (0.85 + 0.3 * t.rand),
    lift: 0.25, gravity: 0.2, wave: 0.005, waveLength: 0.05, offset: 1.03,
    comb: (t, d, side) => (t.top > 0.35 ? [side * 0.05, 0.1 + 0.35 * t.front, -0.95] : [d[0] * 0.1, -0.1, -0.9]), // the sides go back over the ears, not down
  },
};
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
  return (c.sideRise ?? 0) * smooth(0.45, 0.95, x) + (c.recede ?? 0) * smooth(0.25, 0.5, x) * (1 - smooth(0.7, 0.95, x)) * smooth(0.1, 0.5, d[2]); // recede: the corners of the forehead
};
export const PROCEDURAL_STYLES = Object.keys(STYLES);

/** One strand from a scalp point in direction d: starts along the comb direction, falls with gravity, stays outside the skull. */
function strand(style, d, rand) {
  const { c, r } = skullOf(style);
  const top = smooth(0.15, 0.85, d[1]), front = smooth(0.1, 0.8, d[2]) * smooth(0.0, 0.5, d[1] + 0.2);
  const cfg = STYLES[style], t = { top, front, rand: rand() };
  const total = cfg.length(t), n = cfg.segments, h = total / n, off = cfg.offset;
  const normal = norm([d[0] / r[0], d[1] / r[1], d[2] / r[2]]);
  const start = cfg.start ?? 1.004;
  let p = [c[0] + d[0] * r[0] * start, c[1] + d[1] * r[1] * start, c[2] + d[2] * r[2] * start];
  const side = (d[0] === 0 ? (rand() < 0.5 ? -1 : 1) : Math.sign(d[0])) * (rand() < 0.12 ? -1 : 1); // the part: front strands fall to either side
  const behind = smooth(-0.1, 0.55, -d[2]), way = cfg.comb(t, d, side); // on the back of the head hair falls down along it, whichever way the top is combed
  const comb = norm([way[0] * (1 - 0.6 * behind), way[1] * (1 - behind) - 0.9 * behind, way[2] * (1 - behind)]);
  const lift = cfg.lift * (1 - 0.7 * behind);
  let dir = norm(comb.map((v, i) => v * (1 - lift) + normal[i] * lift));
  const phase = rand() * 6.283, handed = rand() < 0.5 ? -1 : 1;
  const across = norm(cross(dir, normal).map((v) => v * handed));
  const pts = [p];
  for (let i = 1; i <= n; i++) {
    // a strand that reaches the face from the hairline goes round the temple instead of hanging in front of the eyes
    if (!cfg.skull && p[2] > 0.03 && p[1] < 1.745 && Math.abs(p[0]) < 0.08) dir = norm([side * 0.9, 0.05, -0.35]);
    const wave = Math.sin(phase + ((i * h) / cfg.waveLength) * 6.283) * cfg.wave;
    dir = norm([dir[0] + across[0] * wave * 4, dir[1] - cfg.gravity + across[1] * wave * 4, dir[2] + across[2] * wave * 4]);
    p = [p[0] + dir[0] * h, p[1] + dir[1] * h, p[2] + dir[2] * h];
    // stay outside the skull: pushed out of a slightly bigger ellipsoid, so the hair lies on the head and slides down along it
    const q = [(p[0] - c[0]) / (r[0] * off), (p[1] - c[1]) / (r[1] * off), (p[2] - c[2]) / (r[2] * off)], m = Math.hypot(...q);
    if (m < 1) p = [c[0] + (q[0] / m) * r[0] * off, c[1] + (q[1] / m) * r[1] * off, c[2] + (q[2] / m) * r[2] * off];
    pts.push(p);
  }
  return pts;
}

/**
 * @returns {{positions: Float32Array, shade: Float32Array, indices: Uint32Array, strands: number}}
 * normals, along (direction of the strand) and card (across 0..1, root to tip 0..1, a random number per strand) are for the hair shader
 * shade = per-vertex grey (0.6..1.1): multiply by the hair colour (material colour times vertex colour)
 */
export function buildHair(style, { seed = 7 } = {}) {
  if (!STYLES[style]) throw new Error(`no procedural hair style ${style}`);
  const cfg = STYLES[style], rand = rng(seed + style.length * 101);
  const pos = [], shade = [], idx = [], normals = [], along = [], card = [];
  let count = 0, tries = 0;
  while (count < cfg.strands && tries < cfg.strands * 6) {
    tries++;
    // a direction on the upper half of the skull, uniform enough over the area
    const az = rand() * Math.PI * 2, y = rand() * 1.1 - 0.12; // y: -0.12 (nape/ear height) to 0.98 (crown)
    const rad = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.sin(az) * rad, y, Math.cos(az) * rad];
    const sk = skullOf(style), worldY = sk.c[1] + d[1] * sk.r[1];
    if (worldY < hairlineY(d) + (cfg.higher ?? 0) + hairRise(style, d) + (cfg.fade ?? 0) * rand()) continue; // fade: fewer strands just above the hairline, so it is not a hard edge
    if (!cfg.skull && cfg.higher && Math.abs(d[0]) > 0.6 && d[2] > 0.1 && d[1] < 0.5) continue; // no flaps at the temples
    if (cfg.crown && d[1] < cfg.crown + 0.4 * rand()) continue;
    const pts = strand(style, d, rand);
    const base = (0.72 + 0.4 * rand()) * (cfg.streaks && rand() < cfg.streaks ? 2.4 : 1), n = pts.length;
    const normalAt = (p) => norm([(p[0] - sk.c[0]) / sk.r[0] ** 2, (p[1] - sk.c[1]) / sk.r[1] ** 2, (p[2] - sk.c[2]) / sk.r[2] ** 2]);
    const first = pos.length / 3, id = rand();
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const tangent = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const side = norm(cross(tangent, normalAt(pts[i])));
      const w = (cfg.width ?? 0.0055) * (1 - 0.8 * (i / (n - 1))); // half width, tapering to the tip
      pos.push(pts[i][0] - side[0] * w, pts[i][1] - side[1] * w, pts[i][2] - side[2] * w, pts[i][0] + side[0] * w, pts[i][1] + side[1] * w, pts[i][2] + side[2] * w);
      const g = base * (0.78 + 0.22 * (i / (n - 1)));
      shade.push(g, g);
      const nn = normalAt(pts[i]); // the head's own curve: light rolls over the hair as a whole, not over each ribbon
      normals.push(...nn, ...nn); along.push(...tangent, ...tangent); card.push(0, i / (n - 1), id, 1, i / (n - 1), id);
    }
    for (let i = 0; i < n - 1; i++) { const a = first + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    count++;
  }
  return { positions: new Float32Array(pos), shade: new Float32Array(shade), indices: new Uint32Array(idx), strands: count, normals: new Float32Array(normals), along: new Float32Array(along), card: new Float32Array(card) };
}

/** A thin dark cap over the scalp above the hairline, so no skin shows between strands. */
export function buildScalp(grow = 1.012, higher = 0, style = '') {
  const { c, r } = skullOf(style), pos = [], idx = [], A = 36, E = 14, e0 = -0.25;
  const d = (a, e) => { const y = Math.sin(e), rad = Math.cos(e); return [Math.sin(a) * rad, y, Math.cos(a) * rad]; };
  for (let j = 0; j <= E; j++) for (let i = 0; i <= A; i++) {
    const v = d((i / A) * Math.PI * 2, e0 + (j / E) * (Math.PI / 2 - e0)), top = c[1] + v[1] * r[1];
    const hl = hairlineY(v) + 0.004 + higher + hairRise(style, v), lowered = Math.max(top, hl) === top ? 1 : 0; // vertices below the hairline are lifted to it, so the cap ends at the hairline
    const y = lowered ? v[1] : Math.min((hl - c[1]) / r[1], 0.97); // never past the top, or the cap pinches into a spike
    const k = Math.sqrt(Math.max(1e-6, 1 - y * y)) / Math.max(1e-6, Math.hypot(v[0], v[2]));
    const x = v[0] * k, z = v[2] * k;
    pos.push(c[0] + x * r[0] * grow, c[1] + y * r[1] * grow, c[2] + z * r[2] * grow);
  }
  for (let j = 0; j < E; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}
