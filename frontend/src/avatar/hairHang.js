// Long hair below the head: where it lies on the neck, the shoulders, the chest and the back of the realistic body, in its rest pose.
// The body is stood in for by a stack of rounded cross-sections measured on the shipped body (Rocketbox Male_Adult_08, arms left out), and for a
// woman the same with her shape (female.js). Pure maths. Model coordinates: metres, y up, face towards +z.
import { BUST, NECK_SLIM, SHOULDER_IN } from './female.js';
import { HER_BODY } from './herBody.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// height, half width, middle (z), half depth: the outline of the body seen from above at that height (collar and shoulders; the arms hang further out)
const ROWS = [
  [1.1, 0.165, 0.008, 0.14], [1.2, 0.17, 0.008, 0.138], [1.28, 0.19, 0.0, 0.136], [1.36, 0.205, -0.004, 0.13], [1.44, 0.215, -0.012, 0.116],
  [1.49, 0.2, -0.015, 0.09], [1.51, 0.16, -0.015, 0.08], [1.53, 0.1, -0.012, 0.072], [1.56, 0.068, -0.008, 0.066], [1.62, 0.062, -0.005, 0.062],
];
export const HANG_FROM = 1.6; // metres: below this the hair lies on the body, not the head
const P = 2.6; // how square the cross-section is (2: an ellipse)

/** The body's outline at a height: { hx, zc, hz } (metres), for a man or a woman. */
export function rowAt(y, figure = 'male') {
  const k = ROWS.findIndex((r) => r[0] >= y), a = ROWS[Math.max(0, k - 1)], b = ROWS[k < 0 ? ROWS.length - 1 : k];
  const t = b[0] === a[0] ? 0 : Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), mix = (i) => a[i] + (b[i] - a[i]) * t;
  let hx = mix(1), hz = mix(3);
  if (figure === 'female') {
    hx -= SHOULDER_IN * smooth(1.34, 1.43, y) * smooth(0.09, 0.2, hx); // narrower shoulders
    const slim = 1 - NECK_SLIM * smooth(1.47, 1.52, y) * smooth(0.12, 0.09, hx); // a slimmer neck and collar
    hx *= slim; hz *= slim;
  }
  return { hx, zc: mix(2), hz };
}

/** Character > Female in the man's rest pose (womanFit.js): her front and back read from the table that tools/measure-her-body.py made. */
function herSurface(x, y) {
  const { y: Y, x: X, front, back } = HER_BODY, u = Math.abs(x);
  if (u > X.at(-1)) return null;
  const row = (j) => { // front and back across one height, or null beside her
    const i = Math.min(X.length - 2, Math.floor(u / (X[1] - X[0]))), t = (u - X[i]) / (X[1] - X[0]), f = [front[j][i], front[j][i + 1]], b = [back[j][i], back[j][i + 1]];
    if (f[0] === null) return null;
    if (f[1] === null) return t < 0.5 ? { front: f[0], back: b[0] } : null;
    return { front: f[0] + (f[1] - f[0]) * t, back: b[0] + (b[1] - b[0]) * t };
  };
  const j = Math.max(0, Math.min(Y.length - 2, Math.floor((y - Y[0]) / (Y[1] - Y[0])))), t = Math.max(0, Math.min(1, (y - Y[j]) / (Y[1] - Y[0]))), a = row(j), b = row(j + 1);
  if (!a || !b) return a ?? b;
  return { front: a.front + (b.front - a.front) * t, back: a.back + (b.back - a.back) * t };
}

/** How far in front of (front) and behind (back) the body's surface is at x, y; null where x is beside the body. figure 'her': Character > Female. */
export function surfaceAt(x, y, figure = 'male') {
  if (figure === 'her') return herSurface(x, y);
  const { hx, zc, hz } = rowAt(y, figure), u = Math.abs(x) / hx;
  if (u >= 1) return null;
  const depth = hz * (1 - u ** P) ** (1 / P);
  const bust = figure === 'female' ? BUST * Math.exp(-(((Math.abs(x) - 0.088) / 0.055) ** 2 + ((y - 1.29) / 0.05) ** 2)) : 0;
  return { front: zc + depth + bust, back: zc - depth };
}

/**
 * The rest of a strand from where it leaves the head (`from`, below HANG_FROM) down to `tipY`: it falls straight, lies on the body in front or
 * behind (`front`), `lay` metres off it, and keeps clear of the arms. Points about every `step` metres, smoothed so it bends over the shoulder.
 */
export function hangDown(from, tipY, { front = false, lay = 0.006, figure = 'male', spread = 0.3, step = 0.006 } = {}) {
  const pts = [], body = [], side = Math.sign(from[0]) || 1; // body: its surface at each point, worked out once
  let z = from[2];
  for (let y = from[1] - step; y > tipY; y -= step) {
    const x = side * Math.min(Math.abs(from[0]) * (1 + spread * smooth(1.58, 1.44, y)), 0.17); // hair spreads over the shoulders, not further down; the arms start beside the chest
    const ahead = surfaceAt(x, y - 0.05, figure); // hair that will lie on the chest or the back below leans that way already
    if (ahead) z += ((front ? ahead.front + lay : ahead.back - lay) - z) * (front ? 0.08 : 0.15) * (front ? z < ahead.front + lay : z > ahead.back - lay);
    const s = surfaceAt(x, y, figure);
    if (s) z = front ? Math.max(z, s.front + lay) : Math.min(z, s.back - lay);
    pts.push([x, y, z]); body.push(s);
  }
  for (let pass = 0; pass < 4; pass++) for (let i = 1; i < pts.length - 1; i++) { // smoothed, but never into the body
    const p = pts[i], k = (pts[i - 1][2] + pts[i + 1][2]) / 2, s = body[i];
    p[2] = s ? (front ? Math.max(k, s.front + lay) : Math.min(k, s.back - lay)) : k;
  }
  return pts;
}

/** The same number of points again, evenly along the line. */
export function evenly(pts, count) {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const total = len.at(-1), out = [];
  for (let k = 0, j = 0; k < count; k++) {
    const want = (total * k) / (count - 1);
    while (j < pts.length - 2 && len[j + 1] < want) j++;
    const f = len[j + 1] > len[j] ? Math.min(1, (want - len[j]) / (len[j + 1] - len[j])) : 0;
    out.push([0, 1, 2].map((c) => pts[j][c] + (pts[j + 1][c] - pts[j][c]) * f));
  }
  return out;
}

/** How much a point of long hair goes with the head (1) or with the chest (0) when the avatar moves. */
export const withHead = (y) => smooth(1.52, 1.62, y);
