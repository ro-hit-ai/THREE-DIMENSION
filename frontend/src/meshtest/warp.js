// Five-landmark warp (thin-plate spline). Pure maths, no DOM, no three.js.

export const LANDMARK_NAMES = ['right_eye', 'left_eye', 'nose', 'mouth_right', 'mouth_left'];

const U = (r2) => (r2 > 1e-12 ? 0.5 * r2 * Math.log(r2) : 0);

/** Solves A x = b for several right-hand sides (Gauss-Jordan with pivoting). Changes its inputs. */
function solve(A, b) {
  const n = A.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) throw new Error('The landmarks are degenerate (on one line).');
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      for (let k = 0; k < b[r].length; k++) b[r][k] -= f * b[c][k];
    }
  }
  return b.map((row, i) => row.map((v) => v / A[i][i]));
}

/** A smooth map that takes every from[i] = [x, y] exactly to to[i] = [x, y]. */
export function thinPlateWarp(from, to) {
  // normalise the input so the solve is well conditioned whatever the units are
  const n = from.length;
  const cx = from.reduce((s, p) => s + p[0], 0) / n, cy = from.reduce((s, p) => s + p[1], 0) / n;
  const k = 1 / (Math.max(...from.map((p) => Math.hypot(p[0] - cx, p[1] - cy))) || 1);
  const P = from.map(([x, y]) => [(x - cx) * k, (y - cy) * k]);
  const A = [], b = [];
  for (let i = 0; i < n; i++) {
    A.push([...P.map((q) => U((P[i][0] - q[0]) ** 2 + (P[i][1] - q[1]) ** 2)), 1, P[i][0], P[i][1]]);
    b.push([...to[i]]);
  }
  for (const f of [() => 1, (p) => p[0], (p) => p[1]]) { A.push([...P.map(f), 0, 0, 0]); b.push([0, 0]); }
  const w = solve(A, b);
  return (x, y) => {
    const px = (x - cx) * k, py = (y - cy) * k;
    const out = [0, 0];
    for (let c = 0; c < 2; c++) {
      let v = w[n][c] + w[n + 1][c] * px + w[n + 2][c] * py;
      for (let i = 0; i < n; i++) v += w[i][c] * U((px - P[i][0]) ** 2 + (py - P[i][1]) ** 2);
      out[c] = v;
    }
    return out;
  };
}
