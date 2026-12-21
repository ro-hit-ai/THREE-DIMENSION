// The face's own nose, lips and chin on the realistic head.
// From the front photo (backend app/profile.py, measurements.features): how wide the nose is, where it ends, where the lips begin and end.
// From the optional side photo: how far nose, lips and chin stand out. A front photo does not show that: moving the nose or chin of a head by 8 mm changes
// what the landmark model reads from the front by about 1 mm, so without a side photo the depth stays the model's. Pure maths.
const EYE = 0.065, EYE_Y = 1.6845; // metres between the eyes, height of the eye line on the model
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The same points on the shipped head, from the front (metres), read by the same landmark model from a picture of it. */
export const FEATURE_POINTS = { nose_right: [-0.0196, 1.6438], nose_left: [0.0196, 1.6438], nose_base: [0, 1.6387], lip_top: [0, 1.6239], lip_bottom: [0, 1.6079] };
const MOUTH_Y = 1.6173, CHIN = [0, 1.5706, 0.1177];
const REACH = 0.009, WING = 0.005; // most a point may move (metres)
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

/**
 * @param points where the photo fit puts eyes, nose and mouth on the head (faceShape in maleRig.js)
 * @param lm the detector's points, as fractions of the face picture
 * @returns {{head: object, photo: object}|null} where the points go on the head (the same on both sides) and where they are in the picture
 */
export function placeFeatures(features, points, { right_eye: re, left_eye: le }) {
  const f = features;
  if (!f || !Object.keys(FEATURE_POINTS).every((n) => isPoint(f[n]))) return null;
  const e = Math.hypot(le[0] - re[0], le[1] - re[1]);
  if (!(e > 0)) return null;
  const row = (n) => clamp(EYE_Y - f[n][1] * EYE, FEATURE_POINTS[n][1] - REACH, FEATURE_POINTS[n][1] + REACH), mouth = points.mouth_left[1];
  const half = clamp(((f.nose_left[0] - f.nose_right[0]) / 2) * EYE, FEATURE_POINTS.nose_left[0] - WING, FEATURE_POINTS.nose_left[0] + WING), wing = (row('nose_right') + row('nose_left')) / 2;
  const head = { nose_right: [-half, wing], nose_left: [half, wing], nose_base: [0, row('nose_base')], lip_top: [0, row('lip_top')], lip_bottom: [0, row('lip_bottom')] };
  // in order from top to bottom with room between them, or the skin would fold
  const down = [points.nose[1], head.nose_base[1], head.lip_top[1], mouth, head.lip_bottom[1]], room = [0.005, 0.006, 0.002, 0.003];
  if (room.some((r, i) => down[i] - down[i + 1] < r) || wing < head.nose_base[1] - 0.002) return null;
  const at = ([x, y]) => [(re[0] + le[0]) / 2 + x * e, (re[1] + le[1]) / 2 + y * e];
  return { head, photo: Object.fromEntries(Object.keys(head).map((n) => [n, at(f[n])])) };
}

/** The outline of a head in profile: for each row (eye distances below the eye line) how far the middle of the face reaches forward (metres). */
export function middleLine(positions, index, rows) {
  const out = rows.map(() => -Infinity), x0 = 1e-6;
  for (let i = 0; i < index.length; i += 3) {
    const cut = [];
    for (let a = 0; a < 3; a++) {
      const p = 3 * index[i + a], q = 3 * index[i + ((a + 1) % 3)], xp = positions[p], xq = positions[q];
      if ((xp <= x0) === (xq <= x0)) continue;
      const t = (x0 - xp) / (xq - xp);
      cut.push([(EYE_Y - positions[p + 1] - (positions[q + 1] - positions[p + 1]) * t) / EYE, positions[p + 2] + (positions[q + 2] - positions[p + 2]) * t]);
    }
    if (cut.length < 2) continue;
    const [a, b] = cut[0][0] <= cut[1][0] ? cut : [cut[1], cut[0]];
    for (let k = 0; k < rows.length; k++) if (rows[k] >= a[0] && rows[k] <= b[0]) out[k] = Math.max(out[k], b[0] === a[0] ? Math.max(a[1], b[1]) : a[1] + ((b[1] - a[1]) * (rows[k] - a[0])) / (b[0] - a[0]));
  }
  return out;
}

const lerp = (xs, ys, x) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys.at(-1);
};
const ROWS = Array.from({ length: 41 }, (_, i) => -0.1 + 0.05 * i); // to 1.9, past every chin
export const NOSE_LIMIT = 0.012, CHIN_LIMIT = 0.01; // most the nose, and the lips and chin, may come forward or go back (metres)

/**
 * What to do to the head so that its middle line becomes the measured one.
 * @param profile {rows, depth} from the side photo (eye distances, depth in front of the bridge of the nose)
 * @param positions, index the head as it is without this (photo fit and outline already in it)
 * @param pairs [[row on the person, row on the head], ...] for features known in both; null: the same rows
 * @returns {{rows:number[], push:number[], chin:number}|null}
 */
export function planProfile(profile, positions, index, pairs = null) {
  const { rows, depth } = profile ?? {};
  if (!Array.isArray(rows) || !Array.isArray(depth) || rows.length !== depth.length || rows.length < 20 || ![...rows, ...depth].every(Number.isFinite)) return null;
  if (rows.some((r, i) => i && r <= rows[i - 1]) || rows[0] > 0 || rows.at(-1) < 1.7) return null;
  let known = [[-1, -1], [0, 0], ...(pairs ?? []), [3, 3]].sort((a, b) => a[1] - b[1]);
  if (known.some((p, i) => i && (p[0] - known[i - 1][0] < 0.03 || p[1] - known[i - 1][1] < 0.03))) known = [[-1, -1], [3, 3]];
  const own = middleLine(positions, index, ROWS);
  if (!own.every(Number.isFinite)) return null;
  const chin = known.at(-2)[1] > 1.3 ? known.at(-2)[1] : 1.75;
  const bridge = Math.min(...own.filter((_, i) => ROWS[i] <= 0.151));
  let push = ROWS.map((r, i) => {
    const want = lerp(rows, depth, lerp(known.map((p) => p[1]), known.map((p) => p[0]), r)) * EYE, limit = r < 0.75 ? NOSE_LIMIT : CHIN_LIMIT;
    return clamp(want - (own[i] - bridge), -limit, limit) * smooth(0, 0.2, r);
  });
  const last = ROWS.findLastIndex((r) => r <= chin - 0.12); // the lowest place that still faces forward; the chin's underside goes with it
  push = push.map((v, i) => (i > last ? push[last] : v));
  push = push.map((v, i) => (push[Math.max(0, i - 1)] + 2 * v + push[Math.min(push.length - 1, i + 1)]) / 4);
  return { rows: ROWS, push, chin };
}

/** How far a point of the head moves forward (metres): all of it in the middle, less towards the cheeks; nothing at the eyes, the neck and the back. */
export function profileOffset(plan, x, y, z) {
  const r = (EYE_Y - y) / EYE, ax = Math.abs(x);
  if (r <= 0 || r > plan.chin + 0.5 || z < 0.03) return 0;
  const low = smooth(0.66, 0.86, r); // the nose is narrow and ends at the lip; lips and chin move with the front of the jaw
  const near = 0.005 + 0.004 * smooth(0.1, 0.5, r), nose = 1 - smooth(near, near + 0.017, ax), jaw = 1 - smooth(0.014, 0.05, ax);
  return lerp(plan.rows, plan.push, r) * (nose * (1 - low) + jaw * low) * smooth(0.03, 0.08, z) * (1 - smooth(plan.chin, plan.chin + 0.5, r));
}

/** Rows of the features on the person and on the head, for planProfile. `moved` gives the place of the chin after the fits. */
export function featurePairs(features, points, placed, shipped, moved) {
  const row = (y) => (EYE_Y - y) / EYE, out = [];
  if (placed) for (const n of ['nose_base', 'lip_top', 'lip_bottom']) out.push([features[n][1], row(placed.head[n][1])]);
  if (isPoint(features?.mouth)) out.push([features.mouth[1], row(points?.mouth_left?.[1] ?? MOUTH_Y)]);
  if (isPoint(features?.chin)) {
    let best = -1, near = Infinity;
    for (let i = 0; i < shipped.length; i += 3) { const d = Math.hypot(shipped[i] - CHIN[0], shipped[i + 1] - CHIN[1], shipped[i + 2] - CHIN[2]); if (d < near) { near = d; best = i; } }
    if (near < 0.01) out.push([features.chin[1], row(CHIN[1] + moved[best + 1] - shipped[best + 1])]);
  }
  return out;
}
