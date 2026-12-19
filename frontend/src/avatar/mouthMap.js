// What the realistic head needs to open the photo's mouth in the texture: where the mouth is in the head texture, and how thick the lips are.
// Pure maths, no DOM, no three.js. "photo" coordinates are fractions of the face picture (x right, y DOWN, eyes level); "uv" are head-texture coordinates.

/** Least-squares affine map photo -> uv from vertex pairs [[px, py, u, v], ...]. Returns [a, b, c, d, e, f]: u = a*px + b*py + c, v = d*px + e*py + f. Null if degenerate. */
export function fitAffine(pairs) {
  if (pairs.length < 4) return null;
  // normal equations for [px py 1]
  let sxx = 0, sxy = 0, sx = 0, syy = 0, sy = 0, n = pairs.length;
  const t = [0, 0, 0, 0, 0, 0]; // sums of u*px, u*py, u, v*px, v*py, v
  for (const [x, y, u, v] of pairs) {
    sxx += x * x; sxy += x * y; sx += x; syy += y * y; sy += y;
    t[0] += u * x; t[1] += u * y; t[2] += u; t[3] += v * x; t[4] += v * y; t[5] += v;
  }
  const M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]];
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  if (!Number.isFinite(D) || Math.abs(D) < 1e-12) return null;
  const solve = (r) => [0, 1, 2].map((k) => det(M.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)))) / D);
  return [...solve([t[0], t[1], t[2]]), ...solve([t[3], t[4], t[5]])];
}

/** Robust affine fit (RANSAC, fixed seed): vertices inside the mouth, seams and stray patches do not belong to the same flat piece of face. Then a least squares fit on the inliers. */
export function fitAffineRobust(pairs, tries = 400) {
  if (pairs.length < 6) return fitAffine(pairs);
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n; };
  const resid = (A, q) => Math.hypot(A[0] * q[0] + A[1] * q[1] + A[2] - q[2], A[3] * q[0] + A[4] * q[1] + A[5] - q[3]);
  // tolerance: a small part of the spread of the texture coordinates
  const us = pairs.map((q) => q[2]).sort((x, y) => x - y), spread = us[Math.floor(us.length * 0.9)] - us[Math.floor(us.length * 0.1)];
  const tol = Math.max(spread * 0.04, 1e-4);
  let best = null, bestN = 0;
  for (let t = 0; t < tries; t++) {
    const A = fitAffine([pairs[rnd(pairs.length)], pairs[rnd(pairs.length)], pairs[rnd(pairs.length)], pairs[rnd(pairs.length)]]);
    if (!A) continue;
    let n = 0;
    for (const q of pairs) if (resid(A, q) < tol) n++;
    if (n > bestN) { bestN = n; best = A; }
  }
  if (!best) return fitAffine(pairs);
  const inl = pairs.filter((q) => resid(best, q) < tol);
  return (inl.length >= 6 && fitAffine(inl)) || best;
}

/** The inverse of an affine map from fitAffine (uv -> photo), same layout. Null if it cannot be inverted. */
export function invertAffine([a, b, c, d, e, f]) {
  const det = a * e - b * d;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const ia = e / det, ib = -b / det, id = -d / det, ie = a / det;
  return [ia, ib, -(ia * c + ib * f), id, ie, -(id * c + ie * f)];
}
export const applyAffine = ([a, b, c, d, e, f], x, y) => [a * x + b * y + c, d * x + e * y + f];

const OPEN_WIDTH = 1.1; // the shader's mouth width, as a share of the lips' own: the gap then ends just inside the corners
/**
 * The measured line between the lips (backend mouth.py: 11 points from corner to corner, in eye distances from the middle of the eyes) as places in the
 * face picture, or null when it is missing or odd. `right`, `left`: the corners; `mid`: the line in the middle; `tilt`, `bend`: the line is
 * mid + tilt * a + bend * a * a, with a and the result in `width`s.
 */
export function placeLips(lips, { right_eye: re, left_eye: le }) {
  const line = lips?.line;
  if (!Array.isArray(line) || line.length < 5 || !line.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return null;
  const e = Math.hypot(le[0] - re[0], le[1] - re[1]), width = (line.at(-1)[0] - line[0][0]) * OPEN_WIDTH;
  if (!(e > 0) || !(width > 0.3 && width < 1.7)) return null;
  const cx = (line[0][0] + line.at(-1)[0]) / 2, cy = line[line.length >> 1][1];
  const s = { a2: 0, a3: 0, a4: 0, a1: 0, y: 0, ya: 0, ya2: 0, n: line.length }; // least squares: y = c0 + c1 a + c2 a^2
  for (const [x, y] of line) { const a = (x - cx) / width, b = (y - cy) / width; s.a1 += a; s.a2 += a * a; s.a3 += a ** 3; s.a4 += a ** 4; s.y += b; s.ya += a * b; s.ya2 += a * a * b; }
  const det = (a, b, c, d, f, g, h, i, j) => a * (f * j - g * i) - b * (d * j - g * h) + c * (d * i - f * h);
  const D = det(s.n, s.a1, s.a2, s.a1, s.a2, s.a3, s.a2, s.a3, s.a4);
  if (!(Math.abs(D) > 1e-9)) return null;
  const c0 = det(s.y, s.a1, s.a2, s.ya, s.a2, s.a3, s.ya2, s.a3, s.a4) / D, c1 = det(s.n, s.y, s.a2, s.a1, s.ya, s.a3, s.a2, s.ya2, s.a4) / D, c2 = det(s.n, s.a1, s.y, s.a1, s.a2, s.ya, s.a2, s.a3, s.ya2) / D;
  const limit = (v, m) => Math.max(-m, Math.min(m, v));
  const at = (x, y) => [(re[0] + le[0]) / 2 + x * e, (re[1] + le[1]) / 2 + y * e];
  const thick = (v, d, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v / width)) : d);
  return { right: at(...line[0]), left: at(...line.at(-1)), mid: at(cx, cy + c0 * width), width: width * e, tilt: limit(c1, 0.35), bend: limit(c2, 0.6),
    upper: thick(lips.upper, 0.16, 0.05, 0.42), lower: thick(lips.lower, 0.2, 0.05, 0.42) };
}

const LIP_STEP = 0.02, LIP_MIN = 0.05, LIP_MAX = 0.42;
export const DEFAULT_LIPS = { upper: 0.16, lower: 0.2, confident: false };

/**
 * How thick the lips are, in mouth widths, from their colour: lips are redder than the skin around them. Walks up and down from the
 * mouth line through three columns near the middle. Not confident (shipped averages are used) if either lip is missing, too thin or too thick,
 * or the colour contrast is weak.
 * @param px RGBA bytes, first row = top. @param skin [r, g, b] 0..255 plain skin.
 */
export function measureLips(px, size, { mouth_right: mr, mouth_left: ml }, skin) {
  const W = Math.hypot(ml[0] - mr[0], ml[1] - mr[1]);
  if (!(W > 0.02)) return DEFAULT_LIPS;
  const cx = (mr[0] + ml[0]) / 2, cy = (mr[1] + ml[1]) / 2;
  const redness = (r, g, b) => (r - g) / Math.max(r, 1) + 0.0 * b;
  const base = redness(...skin);
  const at = (x, y) => {
    const c = Math.round(x * size), r = Math.round(y * size);
    if (c < 1 || r < 1 || c > size - 2 || r > size - 2) return null;
    let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = 4 * ((r + j) * size + c + i); s += redness(px[k], px[k + 1], px[k + 2]) - base; n++; }
    return s / n;
  };
  const upper = [], lower = [], contrast = [];
  for (const dx of [-0.12, 0, 0.12]) {
    const col = (dir) => {
      let run = 0, peak = -1, started = false;
      for (let t = 0.0; t < 0.6; t += LIP_STEP) {
        const q = at(cx + dx * W, cy + dir * t * W);
        if (q === null) return null;
        const lip = q > 0.035;
        if (lip) { run = t + LIP_STEP; started = true; peak = Math.max(peak, q); } else if (started && t > run + 0.07) break;
      }
      return started ? { thick: run, peak } : { thick: 0, peak: 0 };
    };
    const u = col(-1), l = col(1);
    if (u && l) { upper.push(u.thick); lower.push(l.thick); contrast.push(Math.min(u.peak, l.peak)); }
  }
  if (!upper.length) return DEFAULT_LIPS;
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const U = med(upper), L = med(lower), Q = med(contrast);
  const ok = U >= LIP_MIN && U <= LIP_MAX && L >= LIP_MIN && L <= LIP_MAX && Q > 0.05;
  return ok ? { upper: U, lower: L, confident: true } : DEFAULT_LIPS;
}
