// A 3D face model fitted to the photo: the realistic head takes the shape of the person's face instead of the stretched shipped head.
//
// The model is ICT-FaceKit's (USC ICT, MIT licence): 100 identity shapes learned from light-stage scans (the first 50 are used), and expression
// shapes. tools/build-face-model.py put them on the shipped head's vertices and on the 468 points that MediaPipe's landmark model gives
// (public/models/face-model/, see docs/FACE_MODEL.md). Here, with the 468 points measured in the photo (measurements.face_mesh):
//   1. fitFace finds the pose of the face and the identity and expression weights whose points match the photo's (regularised least squares:
//      a face the model finds unlikely costs more, so noise and a few bad points cannot make a strange head);
//   2. shapeDeltas turns the identity weights into how far each vertex of the shipped head (or its hair) moves. The expression is only used
//      to read the photo (a smile must not end up as wide cheeks); it is not put on the avatar.
// Known from a front photo: width and height of everything, and some depth (the landmark model guesses depth from shading and shape).
// Not known: the back of the head; the model fills it in with what goes with the face. All pure maths, no three.js.

export const POINTS = 468;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// MediaPipe points on the outline of the face: where the outline is depends on the view, so they count half
const OUTLINE = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// the inner edges of the lips follow the mouth's opening more than the face: half too
const INNER_LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 95, 88, 178, 87, 14, 317, 402, 318, 324];

export const FIT = {
  iterations: 10,
  depth: 0.35, // how much the photo's depth counts against its width and height (the landmark model only guesses depth)
  identityPrior: 0.3, // larger: closer to an average face. In the units of the fit (cm^2 per point and axis, summed weight)
  expressionPrior: 0.15,
  maxRms: 0.06, // eye distances: a fit whose points are further from the photo's on average is not used
  maxTurn: 0.3, // radians (17 degrees) the head may be turned or tilted up or down in the photo
  maxRoll: 0.35,
  maxWeight: 3.5, // most any identity weight may be (standard deviations of the people the model was made from)
};

/**
 * What the fit reads from pictures of the shipped head itself: the mean identity weights of seven renders of it (camera at 0.6, 0.9 and 1.4 m, turned 7
 * degrees each way, a little above and below). They are not the head's own weights (c0): the landmark model leans towards an average face and guesses
 * the depth, so the head came back with the hairline 16 mm lower and the underside of the chin 12 mm higher, nearly the same in every picture. Any
 * photo is read with the same error, and every avatar got a low forehead and a short, forward jaw. Measured against this reading instead of c0, the
 * error cancels out: a picture of the shipped head changes nothing. Read again when the landmark model, the head or FIT changes.
 */
export const SHIPPED_READING = Float64Array.from([
  0.03, -0.45, 0.87, 0.03, 0.99, -0.47, -2.03, 2.39, -0.69, 0, -0.48, 0.21, 2.85, 0.05, 0.82, -1.03, -0.45,
  -1.37, -0.8, 0.58, -0.13, 1.27, -1.2, -0.13, -0.17, -0.03, 0.56, -0.71, 0.04, 1.14, -1.06, 0.29, -0.65, 0.12,
  0.61, -0.29, 0.07, -0.06, -0.52, 0.43, 0.49, 0.21, 0.36, -0.04, 0.01, 0.04, -0.02, -0.62, 0.3, -0.22,
]);

/** Reads the model the build tool wrote: header (face-model.json) and data (face-model.bin, an ArrayBuffer). */
export function parseFaceModel(header, buffer) {
  const blocks = Object.fromEntries(header.blocks.map((b) => {
    let a;
    if (b.type === 'f32') a = new Float32Array(buffer, b.offset, b.length / 4);
    else if (b.type === 'u16') a = new Uint16Array(buffer, b.offset, b.length / 2);
    else { const q = new Int16Array(buffer, b.offset, b.length / 2); a = new Float32Array(q.length); for (let i = 0; i < q.length; i++) a[i] = q[i] * b.scale; }
    return [b.name, a];
  }));
  const K = header.identities, E = header.expressions.length, L = header.landmarks;
  if (blocks.lmMean.length !== L * 3 || blocks.lmId.length !== K * L * 3 || blocks.headId.length !== K * header.head * 3) throw new Error('the face model file does not match its header');
  return { K, E, L, head: header.head, hair: header.hair, c0: Float64Array.from(header.c0), headEyes: header.headEyes, eyeFronts: header.eyeFronts, expressions: header.expressions, ...blocks };
}

/** Fetches and reads the model (browser). Resolves to null when it cannot be had: the head then keeps the older fit. */
export async function loadFaceModel(base = './models/face-model/') {
  try {
    const [h, b] = await Promise.all([fetch(`${base}face-model.json`), fetch(`${base}face-model.bin`)]);
    if (!h.ok || !b.ok) return null;
    return parseFaceModel(await h.json(), await b.arrayBuffer());
  } catch { return null; }
}

/**
 * The photo's points (measurements.face_mesh: 468 [x, y, z] in eye distances from the middle between the eyes, x to the right of the picture,
 * y down, z away from the camera) in the model's axes (y up, z towards the camera). null when unusable.
 */
export function meshPoints(faceMesh) {
  if (!Array.isArray(faceMesh) || faceMesh.length < POINTS) return null;
  const out = new Float64Array(POINTS * 3);
  for (let i = 0; i < POINTS; i++) {
    const p = faceMesh[i];
    if (!Array.isArray(p) || p.length < 3 || !p.every(Number.isFinite)) return null;
    out[3 * i] = p[0]; out[3 * i + 1] = -p[1]; out[3 * i + 2] = -p[2];
  }
  return out;
}

const pointWeights = (() => {
  const w = new Float64Array(POINTS).fill(1);
  for (const i of [...OUTLINE, ...INNER_LIPS]) w[i] = 0.5;
  return w;
})();

/** Rotation (3x3, row-major), scale and shift taking `src` to `dst` best (weighted; Umeyama 1991). Points are flat xyz arrays. */
export function similarity(src, dst, w) {
  const n = w.length; let W = 0;
  const ms = [0, 0, 0], md = [0, 0, 0];
  for (let i = 0; i < n; i++) { W += w[i]; for (let a = 0; a < 3; a++) { ms[a] += w[i] * src[3 * i + a]; md[a] += w[i] * dst[3 * i + a]; } }
  for (let a = 0; a < 3; a++) { ms[a] /= W; md[a] /= W; }
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let vs = 0;
  for (let i = 0; i < n; i++) {
    const s = [0, 1, 2].map((a) => src[3 * i + a] - ms[a]), d = [0, 1, 2].map((a) => dst[3 * i + a] - md[a]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r][c] += w[i] * d[r] * s[c] / W;
    vs += w[i] * (s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) / W;
  }
  const { U, S, V } = svd3(C);
  const det = det3(mul3(U, transpose3(V)));
  const D = [1, 1, det < 0 ? -1 : 1];
  const R = mul3(mul3(U, diag3(D)), transpose3(V));
  const scale = (S[0] * D[0] + S[1] * D[1] + S[2] * D[2]) / vs;
  const t = [0, 1, 2].map((r) => md[r] - scale * (R[r][0] * ms[0] + R[r][1] * ms[1] + R[r][2] * ms[2]));
  return { R, s: scale, t };
}

/**
 * Fits the model to the photo's points. Returns pose, weights and how well it fits, or null when there is nothing to fit.
 * @param points meshPoints(...) of the photo
 */
export function fitFace(model, points, opts = {}) {
  const o = { ...FIT, ...opts };
  const { K, E, L, lmMean, lmId, lmEx } = model;
  if (!points || points.length !== L * 3) return null;
  const n = K + E, id = new Float64Array(K), ex = new Float64Array(E), M = new Float64Array(L * 3);
  const w = pointWeights, wz = o.depth;
  let pose = null;
  const shape = () => {
    for (let j = 0; j < L * 3; j++) {
      let v = lmMean[j];
      for (let k = 0; k < K; k++) v += id[k] * lmId[k * L * 3 + j];
      for (let e = 0; e < E; e++) v += ex[e] * lmEx[e * L * 3 + j];
      M[j] = v;
    }
  };
  let sumW = 0; for (let i = 0; i < L; i++) sumW += w[i];
  const basis = (c, j) => (c < K ? lmId[c * L * 3 + j] : lmEx[(c - K) * L * 3 + j]);
  for (let it = 0; it < o.iterations; it++) {
    shape();
    pose = similarity(M, points, w);
    // the photo's points taken back into the model's space
    const q = new Float64Array(L * 3), { R, s, t } = pose;
    for (let i = 0; i < L; i++) {
      const d = [0, 1, 2].map((a) => points[3 * i + a] - t[a]);
      for (let a = 0; a < 3; a++) q[3 * i + a] = (R[0][a] * d[0] + R[1][a] * d[1] + R[2][a] * d[2]) / s;
    }
    // normal equations for all weights: sum over points and axes of w (basis . x - (q - mean))^2 + priors
    const A = Array.from({ length: n }, () => new Float64Array(n)), b = new Float64Array(n);
    for (let j = 0; j < L * 3; j++) {
      const wj = w[(j / 3) | 0] * (j % 3 === 2 ? wz : 1), r = q[j] - lmMean[j];
      const col = new Float64Array(n);
      for (let c = 0; c < n; c++) col[c] = basis(c, j);
      for (let c = 0; c < n; c++) {
        if (col[c] === 0) continue;
        const wc = wj * col[c];
        b[c] += wc * r;
        const Ac = A[c];
        for (let d = c; d < n; d++) Ac[d] += wc * col[d];
      }
    }
    for (let c = 0; c < n; c++) for (let d = 0; d < c; d++) A[c][d] = A[d][c];
    const prior = (c) => (c < K ? o.identityPrior : o.expressionPrior) * sumW / POINTS;
    for (let c = 0; c < n; c++) A[c][c] += prior(c);
    let x = solveSym(A, b);
    // expressions are 0..1: clamp, then solve the identity again with the expression fixed
    for (let e = 0; e < E; e++) ex[e] = Math.max(0, Math.min(1, x[K + e]));
    const A2 = Array.from({ length: K }, (_, c) => A[c].slice(0, K)), b2 = b.slice(0, K);
    for (let c = 0; c < K; c++) for (let e = 0; e < E; e++) b2[c] -= A[c][K + e] * ex[e];
    x = solveSym(A2, b2);
    for (let k = 0; k < K; k++) id[k] = x[k];
  }
  shape();
  pose = similarity(M, points, w);
  // how far the fitted points are from the photo's, across the picture (x and y), in eye distances
  let err = 0;
  for (let i = 0; i < L; i++) {
    const m = [0, 1, 2].map((a) => M[3 * i + a]), { R, s, t } = pose;
    const px = s * (R[0][0] * m[0] + R[0][1] * m[1] + R[0][2] * m[2]) + t[0] - points[3 * i];
    const py = s * (R[1][0] * m[0] + R[1][1] * m[1] + R[1][2] * m[2]) + t[1] - points[3 * i + 1];
    err += w[i] * (px * px + py * py);
  }
  const R = pose.R;
  return {
    id, ex, pose, rms: Math.sqrt(err / sumW),
    yaw: Math.atan2(R[0][2], R[2][2]), pitch: Math.asin(Math.max(-1, Math.min(1, -R[1][2]))), roll: Math.atan2(R[1][0], R[1][1]),
  };
}

/**
 * The 468 points of a face made by the model itself (identity weights `id`, expression weights `ex`), as the backend would report them for a
 * photo of it seen from the front (measurements.face_mesh: eye distances from between the eyes, y down, z away from the camera). Used to test
 * the fit and to render computer-made faces; never a real person.
 */
export function syntheticMesh(model, id, ex = null) {
  const { K, E, L, lmMean, lmId, lmEx } = model, P = new Float64Array(L * 3);
  for (let j = 0; j < L * 3; j++) {
    let v = lmMean[j];
    for (let k = 0; k < K; k++) v += (id?.[k] ?? 0) * lmId[k * L * 3 + j];
    for (let e = 0; e < E; e++) v += (ex?.[e] ?? 0) * lmEx[e * L * 3 + j];
    P[j] = v;
  }
  const at = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], mid = (a, b) => at(a).map((v, k) => (v + at(b)[k]) / 2);
  const r = mid(33, 133), l = mid(362, 263), c = r.map((v, k) => (v + l[k]) / 2), e = Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]);
  return Array.from({ length: L }, (_, i) => [(P[3 * i] - c[0]) / e, -(P[3 * i + 1] - c[1]) / e, -(P[3 * i + 2] - c[2]) / e]);
}

/** Whether a fit may shape the head; the reason is shown in the panel. */
export function checkFit(fit, o = FIT) {
  if (!fit) return { ok: false, reason: 'no 3D points from the photo' };
  if (!(fit.rms <= o.maxRms)) return { ok: false, reason: `the model could not follow the photo's points closely enough (${fit.rms.toFixed(3)} eye distances off on average)` };
  if (Math.abs(fit.yaw) > o.maxTurn) return { ok: false, reason: 'the head is turned to the side in the photo' };
  if (Math.abs(fit.pitch) > o.maxTurn) return { ok: false, reason: 'the head is tilted up or down in the photo' };
  if (Math.abs(fit.roll) > o.maxRoll) return { ok: false, reason: 'the head is tilted sideways in the photo' };
  if (!fit.id.every(Number.isFinite)) return { ok: false, reason: 'the fit failed' };
  return { ok: true, reason: null };
}

/** Identity weights as used on the head: clamped, so a stray fit cannot make a monster. */
export const usedWeights = (fit, o = FIT) => Float64Array.from(fit.id, (v) => Math.max(-o.maxWeight, Math.min(o.maxWeight, v)));

const HEAD = { eyeRigid: [0.02, 0.042], chinNeck: [1.49, 1.55], sideNeck: [1.565, 1.605], front: [-0.05, 0.03], backNeck: [1.53, 1.6] };
/**
 * How much of the model's change a point takes, per axis. A front photo shows the face; the back of the head and of the neck it does not
 * show, and there the model only guesses (and its guesses there are large: a whole neck tipped back). So behind the ears the head only
 * follows the width of the face (as the outline fit did) and keeps its own height and depth; the back of the neck keeps its place.
 * Around the eyes nothing moves (the lids must stay round the eyeballs), and the neck keeps its width and stays joined to the body.
 */
export function reach([x, y, z], eyes = null) {
  const front = smooth(HEAD.front[0], HEAD.front[1], z);
  const chin = smooth(0.04, 0.08, z); // under the chin the throat follows the chin; beside and behind it the neck keeps its width
  let all = smooth(HEAD.sideNeck[0] + (HEAD.chinNeck[0] - HEAD.sideNeck[0]) * chin, HEAD.sideNeck[1] + (HEAD.chinNeck[1] - HEAD.sideNeck[1]) * chin, y);
  if (eyes) all *= smooth(HEAD.eyeRigid[0], HEAD.eyeRigid[1], Math.min(...eyes.map((q) => Math.hypot(x - q[0], y - q[1], z - q[2]))));
  const across = front + (1 - front) * smooth(HEAD.backNeck[0], HEAD.backNeck[1], y);
  return [all * across, all * front, all * front];
}

/**
 * How far each vertex of the shipped head (part 'head') or its hair (part 'hair') moves for identity weights `id` (metres, flat xyz).
 * The change is measured against `from`: the shipped head's own weights (c0), or for weights read from a photo SHIPPED_READING, what the same
 * reading gives for the shipped head. Weights equal to it change nothing. Then:
 *  - it is scaled and shifted so the eyes stay where they are (the eyeballs are separate and the photo is fitted to them): everything is in
 *    eye distances, as in the rest of the photo fit;
 *  - it is only taken where the photo can tell (reach);
 *  - it is made symmetric (a slightly turned head or uneven light in the photo must not bend the face).
 */
export function shapeDeltas(model, id, part, positions, { symmetric = true, from = model.c0 } = {}) {
  const { K, eyes, headEyes, eyeFronts } = model;
  const basis = part === 'hair' ? model.hairId : model.headId, mirror = part === 'hair' ? model.hairMirror : model.headMirror;
  const N = positions.length / 3;
  const dc = Float64Array.from({ length: K }, (_, k) => id[k] - from[k]);
  // the fronts of the eyes of the reshaped head, and the scale and shift that put them back
  const e = [0, 1].map((side) => [0, 1, 2].map((a) => { let v = eyeFronts[side][a]; for (let k = 0; k < K; k++) v += dc[k] * eyes[(k * 2 + side) * 3 + a]; return v; }));
  const want = eyeFronts, apart = (p) => Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]);
  const k = apart(want) / apart(e), mid = [0, 1, 2].map((a) => (e[0][a] + e[1][a]) / 2), wantMid = [0, 1, 2].map((a) => (want[0][a] + want[1][a]) / 2);
  const out = new Float32Array(positions.length), all = Float64Array.from(positions); // one shape after the other over the whole head: the numbers of a shape lie side by side
  for (let c = 0; c < K; c++) { const d = dc[c], at = 3 * c * N; if (d) for (let i = 0; i < all.length; i++) all[i] += d * basis[at + i]; }
  for (let i = 0; i < N; i++) {
    const p = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
    const w = reach(p, part === 'hair' ? null : headEyes);
    for (let a = 0; a < 3; a++) out[3 * i + a] = (wantMid[a] + k * (all[3 * i + a] - mid[a]) - p[a]) * w[a];
  }
  if (!symmetric) return out;
  const sym = new Float32Array(out.length);
  for (let i = 0; i < N; i++) {
    const j = mirror[i];
    sym[3 * i] = (out[3 * i] - out[3 * j]) / 2; sym[3 * i + 1] = (out[3 * i + 1] + out[3 * j + 1]) / 2; sym[3 * i + 2] = (out[3 * i + 2] + out[3 * j + 2]) / 2;
  }
  return sym;
}

/** Half width of a head at the temples (above the eyes), for the hair that is scaled as a whole. */
export function templeHalf(positions, deltas = null) {
  let most = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1] + (deltas ? deltas[i + 1] : 0);
    if (Math.abs(y - 1.6975) < 0.006 && positions[i + 2] > -0.02) most = Math.max(most, Math.abs(positions[i] + (deltas ? deltas[i] : 0)));
  }
  return most;
}

/**
 * The line the panel shows about the head's shape, so a fallback is never silent. `outline` is headFit.js's outlineStatus, `state` what the
 * realistic body did with the face model (avatar.faceShape()), or null when it was not asked (no photo face, another body).
 */
export function shapeStatus(outline, state) {
  if (state?.used) return { used: true, text: 'Face shape: fitted to your photo with a 3D face model.' };
  if (!state) return outline;
  return { used: outline.used, text: `${outline.text} 3D face model: not used (${state.reason ?? 'unknown'}).` };
}

// --- small linear algebra ---
function solveSym(A, b) { // Cholesky; A is symmetric positive definite (the priors make it so)
  const n = b.length, Lm = A.map((r) => Float64Array.from(r));
  for (let j = 0; j < n; j++) {
    let d = Lm[j][j];
    for (let k = 0; k < j; k++) d -= Lm[j][k] * Lm[j][k];
    d = Math.sqrt(Math.max(d, 1e-12)); Lm[j][j] = d;
    for (let i = j + 1; i < n; i++) { let v = Lm[i][j]; for (let k = 0; k < j; k++) v -= Lm[i][k] * Lm[j][k]; Lm[i][j] = v / d; }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let v = b[i]; for (let k = 0; k < i; k++) v -= Lm[i][k] * y[k]; y[i] = v / Lm[i][i]; }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let v = y[i]; for (let k = i + 1; k < n; k++) v -= Lm[k][i] * x[k]; x[i] = v / Lm[i][i]; }
  return x;
}
const transpose3 = (M) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => M[c][r]));
const mul3 = (A, B) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => A[r][0] * B[0][c] + A[r][1] * B[1][c] + A[r][2] * B[2][c]));
const diag3 = (d) => [[d[0], 0, 0], [0, d[1], 0], [0, 0, d[2]]];
const det3 = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
/** SVD of a 3x3 matrix through the eigenvectors of A^T A (Jacobi); enough for the rotation of a point fit. */
function svd3(A) {
  const AtA = mul3(transpose3(A), A);
  const { vectors: V, values } = jacobi3(AtA);
  const order = [0, 1, 2].sort((a, b) => values[b] - values[a]);
  const Vs = [0, 1, 2].map((r) => order.map((c) => V[r][c]));
  const S = order.map((c) => Math.sqrt(Math.max(values[c], 0)));
  const AV = mul3(A, Vs);
  const U = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let c = 0; c < 3; c++) {
    if (S[c] > 1e-12 * Math.max(S[0], 1e-300)) for (let r = 0; r < 3; r++) U[r][c] = AV[r][c] / S[c];
  }
  // a rank-deficient matrix: complete U to an orthonormal basis
  const col = (c) => [U[0][c], U[1][c], U[2][c]], norm = (v) => Math.hypot(...v);
  if (norm(col(2)) < 0.5) {
    const a = col(0), b = norm(col(1)) < 0.5 ? (Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]) : col(1);
    let c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nc = norm(c); c = c.map((v) => v / nc);
    if (norm(col(1)) < 0.5) { const b2 = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]]; for (let r = 0; r < 3; r++) U[r][1] = b2[r]; }
    for (let r = 0; r < 3; r++) U[r][2] = c[r];
  }
  return { U, S, V: Vs };
}
function jacobi3(S) {
  const A = S.map((r) => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += A[p][q] * A[p][q];
    if (off < 1e-30) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  return { vectors: V, values: [A[0][0], A[1][1], A[2][2]] };
}
