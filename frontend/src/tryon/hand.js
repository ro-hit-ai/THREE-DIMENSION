// Magic Mirror on the hand (step 5): where a ring and a watch go, from what the hand tracker finds in a frame. Maths only, no three.js.
// The hand tracker (MediaPipe Hand Landmarker, src/mirror/tracker.js) gives 21 points of one hand: where each is in the picture (x, y from 0 to
// 1, z its depth against the wrist's, on the same scale as x), and the same points in metres round the hand's middle (its true shape and size).
// From the two, each point's place in the camera's space is found, in centimetres, the camera at 0 looking down -z with the vertical field of
// view the face tracker uses (pose.js FOV_DEGREES), so the hand and the face are drawn by one camera.
//   0 wrist; 1 to 4 thumb; 5 to 8 index; 9 to 12 middle; 13 to 16 ring finger; 17 to 20 little finger (base, middle joint, last joint, tip).
import { FOV_DEGREES } from './pose.js';
import { SOL } from './items.js';

const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const dist = (a, b) => Math.hypot(...sub(a, b));
const xyz = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);

/** Bones of the palm and the fingers' first segments, which hardly bend: their lengths give the hand's distance from the camera. */
const STEADY = [[0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17], [5, 17], [1, 5], [5, 6], [9, 10], [13, 14], [17, 18]];
const PALM = [0, 5, 9, 13, 17];
/** A ring finger's width to the width of the palm across the knuckles (index to little finger, landmarks 5 and 17), in adults. */
export const FINGER_PER_PALM = 0.29;
/** The wrist's width across, and its depth, to the palm's width. */
export const WRIST_PER_PALM = Object.freeze({ across: 0.86, deep: 0.59 });
/** Where the ring sits along the finger's first segment, from the knuckle (13) to the middle joint (14). */
export const RING_AT = 0.3;
/** How far up the arm from the wrist point (0) the watch's middle sits, in palm widths: about 1.5 cm, just above the wrist's joint and its
 * bone, where people wear a watch, and where the arm is still where the hand says (a bent wrist turns the arm away from the hand's line further up). */
export const WATCH_BACK = 0.2;
/** How far from the palm's guess the arm seen in the picture may make the wrist: a measured width outside this is taken for a wrong edge. */
export const WRIST_SEEN = Object.freeze({ least: 0.6, most: 2.2, shift: 0.6 });
/** How far the watch's dial is turned from the back of the hand's way towards the camera (0: none, 1: straight at it). */
export const TURN_TO_SEE = 0.75;

/**
 * Each of the 21 points in the camera's space (centimetres). hand: { image: [21 points {x,y,z}], world: [21 points {x,y,z}, metres] };
 * aspect: the picture's width over its height. Also returns the palm's width across the knuckles (cm, from the true shape).
 */
export function handPoints(hand, aspect, fov = FOV_DEGREES) {
  const T = Math.tan((fov * Math.PI) / 360), across = 2 * T * aspect;
  const q = hand.image.map((p) => { const [x, y, z] = xyz(p); return [(x - 0.5) * across, (0.5 - y) * 2 * T, -z * across]; }); // as seen, in units of depth
  const w = hand.world.map((p) => mul(xyz(p), 100));
  let seen = 0, real = 0;
  for (const [a, b] of STEADY) { seen += dist(q[a], q[b]); real += dist(w[a], w[b]); }
  const far = real / Math.max(1e-9, seen); // the palm's distance from the camera, cm
  const mid = PALM.reduce((s, i) => s + q[i][2], 0) / PALM.length;
  const points = q.map(([u, v, d]) => { const D = far * (1 - (d - mid)); return [u * D, v * D, -D]; });
  return { points, palm: dist(w[5], w[17]), far };
}

/**
 * Whether the hand is a left hand. On the camera's own frames (not mirrored), as Magic Mirror gives them to it, the tracker's "Left" is a left
 * hand: the check with a rendered left hand seen from its back shows it (tools/render-tryon.mjs). mirrored: true where the picture given to it
 * was mirrored first, as a selfie camera's can be.
 */
export const isLeft = (label, mirrored = false) => (label === 'Left') !== mirrored;

/** Out of the back of the hand (unit vector, camera space). For a right hand the knuckles' turn (index, then little finger, about the wrist) points out of the palm. */
export function backOfHand(points, left) {
  const n = unit(cross(sub(points[5], points[0]), sub(points[17], points[0])));
  return left ? n : mul(n, -1);
}

/** A 4x4 (column-major) from axes, a place and a size. */
export function frame(x, y, z, at, size) {
  return [...mul(x, size), 0, ...mul(y, size), 0, ...mul(z, size), 0, ...at, 1];
}

/**
 * Where Sol goes: its 4x4 from the ring's own centimetres (items.js SOL) into the camera's, sized to the finger. Also the finger's radius (cm).
 * The band sits on the ring finger's first segment, its stone on the back of the hand.
 */
export function ringFrame(points, palm, left) {
  const a = points[13], b = points[14], y = unit(sub(b, a)), back = backOfHand(points, left);
  const z = unit(sub(back, mul(y, dot(back, y)))), x = cross(y, z);
  const radius = Math.min(1.1, Math.max(0.62, (FINGER_PER_PALM * palm) / 2)); // the finger's half width there: an 18 mm ring on a 6.2 cm palm
  return { matrix: frame(x, y, z, add(a, mul(sub(b, a), RING_AT)), radius / SOL.inner), radius };
}

/**
 * Where Tide goes: its 4x4 from the watch's own centimetres (items.js TIDE) into the camera's, at its true size (a watch is 38 mm on any
 * wrist), and the wrist's half width and half depth, which its strap is fitted to (pieces.js makeWatch fit). The arm is taken to go on
 * straight from the hand (from the knuckles' middle through the wrist). 12 o'clock points across the wrist towards the little finger, so
 * the crown (3 o'clock) is towards the hand on a left wrist and towards the elbow on a right one, as people wear them.
 */
export function watchFrame(points, palm, left, seen = null) {
  const { x: x0, y, z, at: at0 } = wristAxes(points, palm, left);
  let x = x0, at = at0, across = (WRIST_PER_PALM.across * palm) / 2, fitted = false;
  const k = WRIST_PER_PALM.deep / WRIST_PER_PALM.across;
  if (seen && seen.a > 0 && seen.b > 0 && seen.u) {
    // the arm's two edges in the picture, along u: an oval round the arm's middle shows half its width as sqrt((across x.u)^2 + (deep z.u)^2)
    const u = unit(seen.u), half = (seen.a + seen.b) / 2, shift = (seen.a - seen.b) / 2;
    const wide = half / Math.max(0.3, Math.hypot(dot(x, u), k * dot(z, u)));
    if (wide > across * WRIST_SEEN.least && wide < across * WRIST_SEEN.most && Math.abs(shift) < across * WRIST_SEEN.shift) { across = wide; at = add(at, mul(u, shift)); fitted = true; }
  }
  if (left) x = mul(x, -1); // turned half round about z: 12 o'clock towards the little finger there too
  return { matrix: frame(x, left ? mul(y, -1) : y, z, at, 1), wrist: { across, deep: across * k }, fitted };
}

/** The wrist's axes and middle, before any fitting to the arm seen: y along the arm towards the fingers, z out of its back, x across. */
export function wristAxes(points, palm, left) {
  const knuckles = mul(add(points[5], points[17]), 0.5), y = unit(sub(add(knuckles, points[9]), mul(points[0], 2))), back = backOfHand(points, left);
  const at = add(points[0], mul(y, -WATCH_BACK * palm)), flat = (v) => unit(sub(v, mul(y, dot(v, y)))); // square to the arm
  // out of the back of the wrist: the back of the hand's way, turned part of the way to the camera, as people turn a wrist to see a watch
  // (and as the hand's back is not quite the arm's: a turn of the wrist moves the case off the arm's top, which the picture cannot show)
  const z = flat(add(mul(flat(back), 1 - TURN_TO_SEE), mul(flat(mul(at, -1)), TURN_TO_SEE)));
  return { x: cross(y, z), y, z, at };
}

/**
 * Where to look for the arm's edges in the picture, square to the arm through the watch's place. aspect: the picture's width over its height.
 * Returns { centre: [x, y] (0..1 from the left and the top), dir: [dx, dy] (a unit step in the picture, x and y in picture heights, y down),
 * expect: the arm's half width the palm suggests (picture heights), perHeight: centimetres for a picture height there, u: dir in the camera's space }.
 */
export function wristLine(points, palm, left, aspect, fov = FOV_DEGREES) {
  const { y, at } = wristAxes(points, palm, left), T = Math.tan((fov * Math.PI) / 360);
  const seenAt = (p) => [(p[0] / -p[2]) / (2 * T), -(p[1] / -p[2]) / (2 * T)]; // in picture heights, y down
  const c = seenAt(at), up = seenAt(add(at, y)), along = unit([up[0] - c[0], up[1] - c[1], 0]), dir = [-along[1], along[0]];
  const perHeight = 2 * T * -at[2];
  return { centre: [c[0] / aspect + 0.5, c[1] + 0.5], dir, expect: ((WRIST_PER_PALM.across * palm) / 2) / perHeight, perHeight, u: [dir[0], -dir[1], 0] };
}

/**
 * The arm's edges either side of `centre` along `dir`, in a small picture (RGBA `px`, `w` by `h`; centre and expect in its pixels): how far
 * each edge is (+dir as a, -dir as b), from where its colour stops being the arm's (taken from the middle of the line). Five lines a little
 * apart along the arm, each side's middle value; a side with no edge found within reach is null.
 */
export function armEdges(px, w, h, centre, dir, expect) {
  const at = (x, y) => { const i = 4 * (Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))); return [px[i], px[i + 1], px[i + 2]]; };
  const along = [-dir[1], dir[0]], found = { a: [], b: [] };
  for (const o of [-0.3, -0.15, 0, 0.15, 0.3]) {
    const c = [centre[0] + along[0] * o * expect, centre[1] + along[1] * o * expect], pick = (t) => at(c[0] + dir[0] * t, c[1] + dir[1] * t);
    const ref = [0, 1, 2].map((k) => { const v = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].map((t) => pick(t * expect)[k]).sort((p, q) => p - q); return v[3]; });
    const sum = ref[0] + ref[1] + ref[2] + 1, chroma = [ref[0] / sum, ref[1] / sum];
    const isArm = ([r, g, b]) => { const s = r + g + b + 1; return Math.hypot(r / s - chroma[0], g / s - chroma[1]) < 0.075 && s / sum > 0.3 && s / sum < 2.1; }; // the arm's own colour, in its light or its shade
    for (const [side, sign] of [['a', 1], ['b', -1]]) {
      let off = 0;
      for (let t = Math.round(0.3 * expect); t <= (WRIST_SEEN.most + 0.4) * expect; t++) {
        off = isArm(pick(sign * t)) ? 0 : off + 1;
        if (off === 3) { found[side].push(t - 2.5); break; }
      }
    }
  }
  const mid = (v) => (v.length ? [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)] : null);
  return { a: mid(found.a), b: mid(found.b) };
}

/** The hours, minutes and seconds hands' turns (radians, clockwise from 12) at a time. */
export function handsAt(date = new Date()) {
  const s = date.getSeconds() + date.getMilliseconds() / 1000, m = date.getMinutes() + s / 60, h = (date.getHours() % 12) + m / 60;
  return { hour: (h / 12) * 2 * Math.PI, minute: (m / 60) * 2 * Math.PI, second: (Math.floor(s) / 60) * 2 * Math.PI }; // the seconds hand ticks
}

/** A segment of the hand (two landmarks) as a 4x4 for a unit cylinder along y (radius 1, height 1, centred): for what hides the ring. */
export function segment(points, i, j, radius, { from = 0, to = 1 } = {}) {
  const a = add(points[i], mul(sub(points[j], points[i]), from)), b = add(points[i], mul(sub(points[j], points[i]), to));
  const y = sub(b, a), len = Math.hypot(...y) || 1e-6, yu = mul(y, 1 / len);
  const x = unit(cross(yu, Math.abs(yu[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), z = cross(x, yu);
  return [...mul(x, radius), 0, ...y, 0, ...mul(z, radius), 0, ...mul(add(a, b), 0.5), 1];
}
