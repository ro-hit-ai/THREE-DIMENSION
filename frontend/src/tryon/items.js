// Magic Mirror's pieces, our own designs, as plain arrays (no three.js, testable in node). Everything is in the canonical face's centimetres
// (faceCanon.js: x the face's own left, y up, z out of the face; the eyes at y 2.6, the nose tip at z 7.6), so the tracker's transform
// puts it on any face at that face's size.
//   Aurel: thin metal glasses, a soft panto lens under a straight brow bar, a keyhole bridge, nose pads on little arms, temples to the ears.
//   Mira: drop earrings, a round stud with a pear-cut stone hanging under it on a short link; the stone swings (pose.js createSwing).
//   Lyra: a fine cable chain round the base of the neck, 45 cm, with an oval stone in a bezel hanging at its lowest point. The neck is not
//   tracked: it is placed from the face (pose.js bodyMatrix), in these same coordinates as if the head were straight on it.
//   Sol: a ring, a slim rounded band with one round stone held up in four claws. In the finger's own centimetres (hand.js ringFrame): y along
//   the finger towards its tip, z out of the back of the hand, the finger's middle at the origin.
//   Tide: a watch, a round 38 mm case on a leather strap that goes round the wrist. In the wrist's own centimetres (hand.js watchFrame): y along
//   the arm towards the fingers, z out of the back of the wrist, x across it; 12 o'clock at +x.

export const CATALOG = Object.freeze({
  glasses: Object.freeze([
    { id: 'aurel-gold', name: 'Aurel', finish: 'Gold, clear lenses', metal: 'gold', lens: 'clear' },
    { id: 'aurel-silver', name: 'Aurel', finish: 'Silver, clear lenses', metal: 'silver', lens: 'clear' },
    { id: 'aurel-black', name: 'Aurel', finish: 'Matte black, clear lenses', metal: 'black', lens: 'clear' },
    { id: 'aurel-sun', name: 'Aurel Sun', finish: 'Gold, brown gradient', metal: 'gold', lens: 'sun' },
  ]),
  earrings: Object.freeze([
    { id: 'mira-emerald', name: 'Mira', finish: 'Gold and emerald', metal: 'gold', stone: 'emerald' },
    { id: 'mira-ruby', name: 'Mira', finish: 'Gold and ruby', metal: 'rose', stone: 'ruby' },
    { id: 'mira-sapphire', name: 'Mira', finish: 'Silver and sapphire', metal: 'silver', stone: 'sapphire' },
  ]),
  necklaces: Object.freeze([
    { id: 'lyra-emerald', name: 'Lyra', finish: 'Gold chain, emerald', metal: 'gold', stone: 'emerald' },
    { id: 'lyra-ruby', name: 'Lyra', finish: 'Rose gold, ruby', metal: 'rose', stone: 'ruby' },
    { id: 'lyra-sapphire', name: 'Lyra', finish: 'Silver chain, sapphire', metal: 'silver', stone: 'sapphire' },
  ]),
  rings: Object.freeze([
    { id: 'sol-diamond', name: 'Sol', finish: 'Gold and diamond', metal: 'gold', stone: 'diamond' },
    { id: 'sol-ruby', name: 'Sol', finish: 'Rose gold and ruby', metal: 'rose', stone: 'ruby' },
    { id: 'sol-sapphire', name: 'Sol', finish: 'Silver and sapphire', metal: 'silver', stone: 'sapphire' },
  ]),
  watches: Object.freeze([
    { id: 'tide-navy', name: 'Tide', finish: 'Steel, navy dial, brown leather', metal: 'silver', dial: 'navy', strap: 'brown' },
    { id: 'tide-cream', name: 'Tide', finish: 'Gold, cream dial, tan leather', metal: 'gold', dial: 'cream', strap: 'tan' },
    { id: 'tide-black', name: 'Tide', finish: 'Black, black dial and strap', metal: 'black', dial: 'black', strap: 'black' },
  ]),
});
export const KINDS = Object.freeze(['glasses', 'earrings', 'necklaces', 'rings', 'watches']);
/** The kinds worn on the hand: they need the hand tracker (hand.js). */
export const HAND_KINDS = Object.freeze(['rings', 'watches']);
export const findItem = (id) => KINDS.flatMap((k) => CATALOG[k].map((i) => ({ ...i, kind: k }))).find((i) => i.id === id) ?? null;

// ---- the shapes ----

export const AUREL = Object.freeze({
  lensX: 3.42, lensY: 2.42, halfW: 2.38, halfH: 1.92, // a 48 mm lens, 20 mm bridge, centred a little below the pupils (they are at y 2.6)
  frontZ: 5.78, curve: 0.027, // the front bends back towards the temples: z = frontZ - curve x^2
  wire: 0.062, browBar: 0.055, bridge: 0.068, temple: 0.07,
});
export const MIRA = Object.freeze({
  lobe: [7.95, -1.8, -3.8], // where the ear lobe is pierced, the face's own left side (ears are not tracked: from the face's edge, landmarks 234 and 93)
  stud: 0.23, link: 1.7, // the stone's middle hangs this far under the stud
  stoneLength: 1.5, stoneWidth: 0.95, stoneDepth: 0.56,
});

export const LYRA = Object.freeze({
  neck: { x: 0, z: -3.0, rx: 5.65, rz: 5.0, top: -6, bottom: -26 }, // the neck, an oval column behind the chin (chin landmark 152 at y -9.4, z 4.3)
  back: -12.8, sides: -15.6, front: -18.6, drop: 3.4, // heights of the chain: behind the neck, at the sides, at the hollow of the throat, and its fall below that onto the chest
  around: 6.05, ahead: 5.7, chest: 1.5, // half width at the sides, how far forward from the neck's middle, how far the chest pushes the front out
  link: 0.13, wire: 0.021, // a link's length, and the thickness of its wire: a 1.3 mm cable chain
  stoneLength: 1.45, stoneWidth: 1.1, stoneDepth: 0.6,
});

export const SOL = Object.freeze({
  inner: 0.9, // the band's inner radius on a middling finger (an 18 mm ring); hand.js scales it to the finger seen
  width: 0.24, thick: 0.17, // the band: 2.4 mm wide, 1.7 mm thick, rounded
  stone: 0.62, stoneDepth: 0.42, // a 6.2 mm round stone
  lift: 0.2, // how far the stone's girdle stands above the band's top
  claw: 0.032,
});

export const TIDE = Object.freeze({
  ax: 2.85, az: 1.95, // the wrist the watch is made on, an oval: half its width across, half its depth; a 57 mm wide adult wrist, which a 38 mm
  // case covers two thirds of. On a wrist seen (hand.js) the whole watch is sized to its width, as the camera's centimetres are only a guess
  case: 1.9, caseDepth: 0.62, bezel: 0.13, // a 38 mm case, 6.2 mm deep from the strap up, with a polished bezel
  strapWidth: 1.9, strapThick: 0.26, // a 19 mm leather strap
  lugs: 0.55, // how far the lugs reach out of the case along the arm, each side
  crystal: 0.06,
});

const lerp = (a, b, t) => a + (b - a) * t;
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, s) => a.map((v) => v * s);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

/** A round tube along a path (parallel-transported rings, so it does not twist). radius: number or (i) => number. Returns { position, index }. */
export function tube(points, radius, { closed = false, sides = 10, caps = true } = {}) {
  const n = points.length, position = [], index = [], r = typeof radius === 'function' ? radius : () => radius;
  const along = (i) => unit(sub(points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]));
  let t = along(0), side = unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  for (let i = 0; i < n; i++) {
    const ti = along(i);
    side = unit(sub(side, mul(ti, dot(side, ti)))); // carried along without turning about the path
    const up = cross(ti, side);
    for (let k = 0; k < sides; k++) { const a = (k / sides) * 2 * Math.PI; position.push(...add(points[i], add(mul(side, Math.cos(a) * r(i)), mul(up, Math.sin(a) * r(i))))); }
    t = ti;
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < sides; k++) {
    const p = i * sides, q = ((i + 1) % n) * sides, l = (k + 1) % sides;
    index.push(p + k, p + l, q + k, p + l, q + l, q + k);
  }
  if (!closed && caps) for (const [i, flip] of [[0, true], [n - 1, false]]) {
    const c = position.length / 3; position.push(...points[i]);
    for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); index.push(...(flip ? [c, b, a] : [c, a, b])); }
  }
  return { position, index };
}

/** Joins parts made of the same stuff into one. */
export function merge(parts) {
  const out = { position: [], index: [] };
  for (const p of parts) { const base = out.position.length / 3; out.position.push(...p.position); for (const i of p.index) out.index.push(i + base); }
  return out;
}
const mirrorX = (p) => { const position = p.position.slice(); for (let i = 0; i < position.length; i += 3) position[i] = -position[i]; const index = []; for (let i = 0; i < p.index.length; i += 3) index.push(p.index[i], p.index[i + 2], p.index[i + 1]); return { position, index }; };
const both = (p) => merge([p, mirrorX(p)]);

/** Aurel's lens outline for the lens on the face's own left (+x), `n` points round it, counter-clockwise seen from the front, at the front's depth. */
export function aurelLens(n = 72, d = AUREL) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    const p = s > 0 ? 3.1 : 2.25; // flatter along the top, rounder underneath: a soft panto
    let u = d.halfW * Math.sign(c) * Math.abs(c) ** (2 / p), v = d.halfH * Math.sign(s) * Math.abs(s) ** (2 / p);
    if (c < 0 && s < 0) u *= 1 - 0.16 * (-s); // cut in at the bottom by the nose
    if (s > 0) v += 0.12 * d.halfH * Math.max(0, c) * s; // the top rises a little towards the temple
    const x = d.lensX + u, y = d.lensY + v;
    out.push([x, y, d.frontZ - d.curve * x * x]);
  }
  return out;
}

/** Aurel in parts by stuff: metal (front: rims, bridges, hinges; temples; and both together), lens, tip (the ear ends), pad (nose pads). Both sides. */
export function buildAurel(d = AUREL) {
  const z = (x) => d.frontZ - d.curve * x * x, rim = aurelLens(72, d);
  const at = (pred) => rim.reduce((b, p) => (pred(p) > pred(b) ? p : b), rim[0]);
  const top = (p) => p[1] - 0.6 * Math.abs(p[0] - (d.lensX - 0.35 * d.halfW)); // the top of the rim on the nose side of the lens
  const outer = at((p) => p[0] - 2 * Math.abs(p[1] - (d.lensY + 0.62 * d.halfH)));
  const inner = at((p) => -p[0] - 1.5 * Math.abs(p[1] - (d.lensY + 0.45 * d.halfH)));
  const metal = [tube(rim, d.wire, { closed: true, sides: 8 })];

  // the keyhole bridge: an arch over the nose from rim to rim (made for one side, then mirrored, so it meets itself at x 0)
  const arch = []; for (let i = 0; i <= 10; i++) { const u = i / 10, x = lerp(inner[0], 0, u); arch.push([x, lerp(inner[1], 3.92, Math.sin(u * Math.PI / 2)), z(x) + 0.06 * u]); }
  metal.push(tube(arch, d.bridge, { sides: 8, caps: false }));
  // the brow bar: straight across, just above the lenses, from rim to rim
  const tp = at(top), brow = []; for (let i = 0; i <= 12; i++) { const x = lerp(0, tp[0] + 0.25, i / 12); brow.push([x, lerp(tp[1] + 0.2, tp[1] + 0.02, (i / 12) ** 2), z(x) + 0.05]); }
  metal.push(tube(brow, d.browBar, { sides: 8, caps: false }));
  // the end piece: from the rim's outer edge back to the hinge, and the hinge's barrel
  const hinge = [outer[0] + 0.72, outer[1] + 0.02, z(outer[0]) - 0.3];
  metal.push(tube(smooth([outer, [outer[0] + 0.4, outer[1] + 0.05, outer[2] - 0.06], hinge], 2), 0.075, { sides: 8 }));
  metal.push(tube([[hinge[0] + 0.02, hinge[1] + 0.2, hinge[2] - 0.05], [hinge[0] + 0.02, hinge[1] - 0.2, hinge[2] - 0.05]], 0.095, { sides: 10 }));
  // the temple: back along the side of the head (wider than the face's edge there: 7.2 at z 0, 7.7 at z -2), over the ear, and down behind it
  const temple = [hinge, [hinge[0] + 0.2, hinge[1] - 0.03, hinge[2] - 1.2], [7.42, hinge[1] - 0.12, 1.2], [7.78, hinge[1] - 0.25, -0.6], [7.98, hinge[1] - 0.4, -2.4], [8.02, hinge[1] - 0.5, -3.6]];
  const temples = [tube(smooth(temple, 4), d.temple, { sides: 8 })];
  const tipPath = smooth([[8.02, hinge[1] - 0.5, -3.6], [7.98, hinge[1] - 0.65, -4.5], [7.8, hinge[1] - 1.35, -5.2], [7.55, hinge[1] - 2.3, -5.5]], 4);
  const tip = tube(tipPath, (i) => lerp(0.085, 0.11, i / (tipPath.length - 1)), { sides: 10 });
  // nose pads: little arms from the bridge down to clear pads lying on the sides of the nose (landmark 351 at x 0.56, y 2.31, z 5.57)
  const padAt = [0.95, 2.52, 5.06], padN = unit([0.88, 0.05, 0.47]); // on the nose's side there (it slopes 2 in 1), a millimetre off it
  metal.push(tube(smooth([[inner[0] + 0.05, inner[1] - 0.15, z(inner[0]) - 0.02], [inner[0] - 0.05, 2.95, z(inner[0]) - 0.3], add(add(padAt, mul(padN, 0.1)), [0, 0.18, 0])], 3), 0.03, { sides: 6 }));
  const pad = ellipsoid(padAt, [0.19, 0.36, 0.07], padN, 12, 8);
  // the lens: a fan inside the rim, bulging a little forwards
  const mid = [0, 1].map((k) => rim.reduce((a, p) => a + p[k], 0) / rim.length);
  const lens = { position: [mid[0], mid[1], z(mid[0]) + 0.05, ...rim.flatMap((p) => [p[0], p[1], p[2] + 0.005])], index: [] };
  for (let i = 0; i < rim.length; i++) lens.index.push(0, 1 + i, 1 + ((i + 1) % rim.length));
  const front = both(merge(metal)), side = both(merge(temples));
  return { front, temples: side, metal: merge([front, side]), lens: both(lens), tip: both(tip), pad: both(pad), hinge, padAt, padN };
}

/** A path made rounder: each corner replaced by `k` points of a smooth curve through the middles (Chaikin-like, ends kept). */
export function smooth(points, k = 3) {
  let p = points;
  for (let r = 0; r < Math.ceil(Math.log2(k + 1)); r++) {
    const next = [p[0]];
    for (let i = 0; i < p.length - 1; i++) { next.push(add(mul(p[i], 0.75), mul(p[i + 1], 0.25)), add(mul(p[i], 0.25), mul(p[i + 1], 0.75))); }
    next.push(p[p.length - 1]); p = next;
  }
  return p;
}

/** An ellipsoid with radii r = [across, along, thin], its thin axis along `normal`, its long axis as near to up as the normal lets it. */
export function ellipsoid(centre, r, normal, around = 12, rings = 8) {
  const n = unit(normal), u = unit(sub([0, 1, 0], mul(n, dot([0, 1, 0], n)))), s = cross(u, n), position = [], index = [];
  for (let j = 0; j <= rings; j++) {
    const phi = (j / rings) * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
    for (let i = 0; i < around; i++) { const th = (i / around) * 2 * Math.PI; position.push(...add(centre, add(add(mul(s, r[0] * sp * Math.cos(th)), mul(u, r[1] * cp)), mul(n, r[2] * sp * Math.sin(th))))); }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < around; i++) { const a = j * around + i, b = j * around + ((i + 1) % around); index.push(a, a + around, b, b, a + around, b + around); }
  return { position, index };
}

/**
 * Mira, one earring, in its own coordinates: the stud's middle at 0, the stone hanging down -y, its face towards +z. Parts: metal, stone
 * (cut in flat facets: every triangle has its own corners, for sharp sparkle).
 * The stud and the stone are separate, so the stone can swing: { stud: {metal}, drop: {metal, stone}, pivot } with the drop hung from `pivot`
 * (its coordinates: pivot at 0).
 */
export function buildMira(d = MIRA) {
  const stud = merge([ellipsoid([0, 0, 0], [d.stud, d.stud, d.stud], [0, 0, 1], 16, 10), tube(ring([0, 0, -0.02], d.stud * 1.12, 20), 0.03, { closed: true, sides: 6 })]);
  const pivot = [0, -d.stud + 0.02, 0]; // the link hangs from the stud's underside
  // the link: a small ring through the stud's loop, then the stone's cap
  const top = -d.link + d.stoneLength / 2; // the stone's pointed top, under the pivot
  const link = tube(ring([0, -0.16, 0], 0.13, 14, 'yz'), 0.028, { closed: true, sides: 6 });
  const outline = pear(d.stoneLength, d.stoneWidth, 16).map(([x, y]) => [x, y - d.link, 0]); // the girdle, centred under the pivot
  const bezel = tube(outline.map(([x, y]) => [x * 1.04, (y + d.link) * 1.04 - d.link, 0]), 0.045, { closed: true, sides: 6 });
  const cap = merge([ellipsoid([0, top + 0.06, 0], [0.09, 0.14, 0.09], [0, 0, 1], 10, 6), tube([[0, -0.29, 0], [0, top + 0.12, 0]], 0.035, { sides: 6 })]);
  return { stud: { metal: stud }, drop: { metal: merge([link, bezel, cap]), stone: gem(outline, d.stoneDepth) }, pivot };
}

/** A circle of points in the plane given ('xy' faces +z, 'yz' faces +x). */
function ring(c, r, n, plane = 'xy') {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, u = Math.cos(a) * r, v = Math.sin(a) * r; return plane === 'xy' ? [c[0] + u, c[1] + v, c[2]] : [c[0], c[1] + v, c[2] + u]; });
}

/** A pear's outline, its point up at +length/2, round end down; counter-clockwise from the front. */
export function pear(length, width, n = 16) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    const narrow = 0.5 + 0.5 * s; // 1 at the point, 0 at the round end
    out.push([c * (1 - 0.72 * narrow ** 1.6), s * (length / 2) - 0.08 * length * (1 - narrow)]);
  }
  const widest = Math.max(...out.map((p) => Math.abs(p[0])));
  return out.map(([x, y]) => [(x / widest) * (width / 2), y]);
}

/** A cut stone round a girdle outline: a table and crown facets in front, pavilion facets to a point behind. Flat facets. */
export function gem(outline, depth) {
  const n = outline.length, mid = [0, 1].map((k) => outline.reduce((a, p) => a + p[k], 0) / n);
  const table = outline.map((p) => [mid[0] + (p[0] - mid[0]) * 0.55, mid[1] + (p[1] - mid[1]) * 0.55, depth * 0.36]);
  const girdle = outline.map((p) => [p[0], p[1], 0]), back = [mid[0], mid[1], -depth * 0.64];
  const tris = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tris.push([girdle[i], girdle[j], table[j]], [girdle[i], table[j], table[i]]); // crown
    tris.push([[mid[0], mid[1], depth * 0.36], table[i], table[j]]); // table
    tris.push([girdle[j], girdle[i], back]); // pavilion
  }
  return { position: tris.flat(2), index: tris.flatMap((_, i) => [3 * i, 3 * i + 1, 3 * i + 2]), flat: true };
}

/** Lyra's chain as a closed path round the neck, `n` points from the front (the lowest point) round by the face's own left. */
export function lyraPath(n = 240, d = LYRA) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), f = Math.max(0, c), b = Math.max(0, -c);
    const y = d.sides + (d.front - d.sides) * f + (d.back - d.sides) * b - d.drop * f ** 4; // up behind, down in front, and a fall in the middle
    out.push([d.around * s * (1 + 0.12 * f), y, d.neck.z + d.ahead * c * (c > 0 ? 1 : 0.98) + d.chest * f ** 3]);
  }
  return out;
}
export const pathLength = (p, closed = true) => p.reduce((sum, q, i) => (i || closed ? sum + Math.hypot(...q.map((v, k) => v - p[(i - 1 + p.length) % p.length][k])) : sum), 0);

/**
 * Lyra's pieces: the chain's links (centres, along and across directions, for an instanced ring each), the path, and the pendant (its own
 * coordinates: the bail's top at 0, hanging down -y, its face towards +z): metal (bail and bezel) and stone (facets).
 */
export function buildLyra(d = LYRA) {
  const path = lyraPath(480, d), total = pathLength(path), links = [];
  let at = 0, k = 0;
  const point = (len) => { // the point `len` along the path, and the direction there
    let acc = 0;
    for (let i = 0; i < path.length; i++) {
      const p = path[i], q = path[(i + 1) % path.length], l = Math.hypot(...q.map((v, j) => v - p[j]));
      if (acc + l >= len) { const t = (len - acc) / l; return { at: p.map((v, j) => v + (q[j] - v) * t), along: unit(sub(q, p)) }; }
      acc += l;
    }
    return { at: path[0], along: unit(sub(path[1], path[0])) };
  };
  for (; at < total; at += d.link, k++) {
    const { at: c, along } = point(at), outward = unit([c[0], 0, c[2] - d.neck.z]);
    links.push({ at: c, along, across: k % 2 ? outward : unit(cross(along, outward)) }); // each link turned a quarter from the one before
  }
  const outline = ring2(d.stoneWidth / 2, d.stoneLength / 2, 18).map(([x, y]) => [x, y - 0.32 - d.stoneLength / 2, 0]);
  const bezel = tube(outline.map(([x, y]) => [x * 1.06, (y + 0.32 + d.stoneLength / 2) * 1.06 - 0.32 - d.stoneLength / 2, -0.04]), 0.05, { closed: true, sides: 6 });
  const bail = tube(ring([0, -0.13, 0], 0.13, 14, 'yz'), 0.03, { closed: true, sides: 6 });
  const cup = ellipsoid([0, -0.32 - d.stoneLength / 2, -0.18], [d.stoneWidth * 0.52, d.stoneLength * 0.52, 0.16], [0, 0, 1], 18, 8); // the setting's back
  return { path, links, length: total, pendant: { metal: merge([bezel, bail, cup]), stone: gem(outline, d.stoneDepth) }, hang: point(0).at };
}
/** An oval of points, counter-clockwise from the front. */
function ring2(rx, ry, n) { return Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + (i / n) * 2 * Math.PI; return [Math.cos(a) * rx, Math.sin(a) * ry]; }); }

/** Whether a point (Lyra's coordinates) is inside the neck that hides the back of the chain. */
export function insideNeck([x, y, z], d = LYRA) { return y < d.neck.top && y > d.neck.bottom && (x / d.neck.rx) ** 2 + ((z - d.neck.z) / d.neck.rz) ** 2 < 1; }

// ---- what hides them: the parts of the person that come in front ----

/**
 * The head behind the tracked face, as depth only: an egg wide at the ears, kept a little inside the real head so the temples and earrings on the
 * near side are never cut. Centimetres, the canonical face's coordinates.
 */
export const HEAD = Object.freeze({ centre: [0, 1.4, -4.45], radii: [7.45, 10.6, 8.1] }); // the neck is LYRA.neck: it turns with the body, not the head
export function insideHead([x, y, z], h = HEAD) {
  const [cx, cy, cz] = h.centre, [rx, ry, rz] = h.radii;
  return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 < 1;
}

// ---- Sol and Tide, worn on the hand ----

/**
 * A rounded band round the y axis: inner radius r, `width` along y, `thick` outwards; its section a rectangle with round ends (comfort fit).
 * Returns { position, index }.
 */
export function band(r, width, thick, { around = 72, section = 14 } = {}) {
  const profile = [];
  for (let k = 0; k < section; k++) { // round the section, counter-clockwise in (out, along)
    const a = (k / section) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    profile.push([thick / 2 + (thick / 2) * Math.sign(c) * Math.abs(c) ** 0.6, (width / 2) * Math.sign(s) * Math.abs(s) ** 0.45]);
  }
  const position = [], index = [];
  for (let i = 0; i < around; i++) {
    const a = (i / around) * 2 * Math.PI, ox = Math.sin(a), oz = Math.cos(a);
    for (const [out, along] of profile) position.push(ox * (r + out), along, oz * (r + out));
  }
  for (let i = 0; i < around; i++) for (let k = 0; k < section; k++) {
    const p = i * section, q = ((i + 1) % around) * section, l = (k + 1) % section;
    index.push(p + k, q + k, p + l, p + l, q + k, q + l);
  }
  return { position, index };
}

/** Sol in parts by stuff: metal (band, basket, claws) and the stone, its table facing +z (the back of the hand). */
export function buildSol(d = SOL) {
  const top = d.inner + d.thick, girdle = top + d.lift + d.stoneDepth * 0.64; // the stone's widest round, above the band
  const outline = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * Math.PI; return [Math.cos(a) * d.stone / 2, Math.sin(a) * d.stone / 2]; });
  const stone = gem(outline, d.stoneDepth);
  const lifted = { ...stone, position: stone.position.map((v, i) => (i % 3 === 2 ? v + girdle : v)) };
  const basket = tube(ring([0, 0, girdle - 0.05], d.stone * 0.4, 20), 0.03, { closed: true, sides: 6 });
  const claws = [0, 1, 2, 3].map((k) => {
    const a = Math.PI / 4 + (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), r = d.stone / 2;
    return tube(smooth([[c * 0.16, s * 0.16, top - 0.03], [c * r * 0.82, s * r * 0.82, girdle - 0.12], [c * (r + 0.02), s * (r + 0.02), girdle + 0.05], [c * r * 0.86, s * r * 0.86, girdle + 0.11]], 3), d.claw, { sides: 6 });
  });
  return { metal: merge([band(d.inner, d.width, d.thick), basket, ...claws]), stone: lifted, girdle };
}

/** Where Tide's spring bars are, that the strap's two ends are wrapped round: out from the case at 12 and 6 o'clock (+x and -x), the lugs
 * curving down to them from the case's side, level with the case's back, over the side of the wrist (a 47 mm lug to lug). */
export const tidePin = (deep = TIDE.az, d = TIDE) => ({ x: d.case + 0.34, z: deep + d.strapThick * 0.6 - 0.15 });

/**
 * Where Tide's strap runs, in the wrist's centimetres, round a wrist of half width `across` and half depth `deep` (an oval across x and z):
 * from under the case at +x, past the spring bar there, down onto the side of the wrist, all the way round under it, and up past the bar
 * at -x to under the case again. The case covers the top.
 * Its middle runs `off` out from the skin. `n` points round the wrist.
 */
export function tidePath(n = 64, d = TIDE, { across = d.ax, deep = d.az } = {}, off = d.strapThick / 2) {
  const pin = tidePin(deep, d), a = across + off, b = deep + off;
  const leave = Math.max(0.5, Math.asin(Math.min(0.97, pin.x / a))); // where the strap meets the wrist, from the top: at the pins' width, or a little out
  const round = [];
  for (let i = 0; i <= n; i++) { const t = leave + (2 * Math.PI - 2 * leave) * (i / n); round.push([Math.sin(t) * a, 0, Math.cos(t) * b]); }
  const top = [pin.x, 0, pin.z], down = [Math.sin(leave) * a * 1.02, 0, Math.cos(leave) * b + 0.35 * (pin.z - Math.cos(leave) * b)]; // from the pin it bends down to the skin
  const under = [d.case - 0.12, 0, pin.z]; // its ends go in under the case, past the bars, so no gap shows between the two
  return [under, ...smooth([top, down, ...round, [-down[0], 0, down[2]], [-pin.x, 0, pin.z]], 1), [-under[0], 0, under[2]]];
}

/** Tide's strap: a flat ribbon `strapWidth` wide along the arm (y) and `strapThick` thick, along tidePath, joined to both lug pins. */
export function tideStrap(d = TIDE, n = 64, wrist = {}) {
  const path = tidePath(n, d, wrist), position = [], index = [], h = d.strapWidth / 2, t = d.strapThick / 2, m = path.length;
  path.forEach((p, i) => {
    const q = path[Math.min(m - 1, i + 1)], r = path[Math.max(0, i - 1)], along = unit(sub(q, r));
    let o = [along[2], 0, -along[0]]; if (o[0] * p[0] + o[2] * p[2] < 0) o = mul(o, -1); // out from the wrist, square to the strap
    for (const [w, out] of [[-h, -t], [h, -t], [h, t], [-h, t]]) position.push(p[0] + o[0] * out, w, p[2] + o[2] * out);
  });
  for (let i = 0; i < m - 1; i++) for (let k = 0; k < 4; k++) { const p = 4 * i, q = 4 * (i + 1), l = (k + 1) % 4; index.push(p + k, p + l, q + k, p + l, q + l, q + k); }
  for (const [i, flip] of [[0, true], [m - 1, false]]) { const p = 4 * i; index.push(...(flip ? [p, p + 2, p + 1, p, p + 3, p + 2] : [p, p + 1, p + 2, p, p + 2, p + 3])); }
  return { position, index };
}

/** Where the dial's middle is (the face of the dial, under the crystal), in the wrist's centimetres, on a wrist `deep` half deep. */
export const tideDial = (d = TIDE, deep = d.az) => [0, 0, deep + d.strapThick + d.caseDepth * 0.78];
/** Is a point inside the wrist (and the arm behind it), as the watch is made on: an oval column along y. */
export const insideWrist = ([x, , z], d = TIDE) => (x / d.ax) ** 2 + (z / d.az) ** 2 < 1;
