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
/** How far up the arm from the wrist point (0) the watch's middle sits, in palm widths: just above the wrist's joint, where the arm is
 * still where the hand says (a bent wrist turns the arm away from the hand's line further up). */
export const WATCH_BACK = 0.08;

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
export function watchFrame(points, palm, left) {
  const knuckles = mul(add(points[5], points[17]), 0.5), y = unit(sub(add(knuckles, points[9]), mul(points[0], 2))), back = backOfHand(points, left);
  const z = unit(sub(back, mul(y, dot(back, y))));
  let x = cross(y, z); // towards the little finger on a right hand, the thumb on a left one
  const at = add(points[0], mul(y, -WATCH_BACK * palm));
  if (left) x = mul(x, -1); // turned half round about z: 12 o'clock towards the little finger there too
  return { matrix: frame(x, left ? mul(y, -1) : y, z, at, 1), wrist: { across: (WRIST_PER_PALM.across * palm) / 2, deep: (WRIST_PER_PALM.deep * palm) / 2 } };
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
