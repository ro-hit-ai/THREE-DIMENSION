// Moving the splats with the mesh. Pure maths on typed arrays: no DOM, no three.js.
//
// Every splat belongs to one triangle and is stored in that triangle's own frame (the binding used by "rigged" Gaussian heads):
//   a0 = direction of the first edge (v1 - v0)
//   a1 = the triangle's normal, normalize(a0 x (v2 - v0))
//   a2 = a0 x a1 (in the triangle's plane)
//   size s = (|v1 - v0| + |a2 . (v2 - v0)|) / 2,   centre c = (v0 + v1 + v2) / 3
// With M = s * [a0 a1 a2] (columns), a splat at p in its triangle's frame sits at M p + c, and its covariance C becomes M C M^T.
// So when the mouth opens and a triangle stretches or turns, its splats stretch and turn with it.

const EPS = 1e-20;

/** base + sum(weight * shape), into `out` (a Float32Array as long as base). Shapes with no weight, or weight 0, are skipped. */
export function blendVertices(base, shapes, weights, out = new Float32Array(base.length)) {
  out.set(base);
  for (const name in weights) {
    const w = weights[name], d = shapes[name];
    if (!d || !w) continue;
    for (let i = 0; i < out.length; i++) out[i] += w * d[i];
  }
  return out;
}

/**
 * One frame per triangle: 12 numbers, the columns of M (3 x 3) then the centre. `out` is a Float32Array of length faces.length * 4.
 * A collapsed triangle gets a zero frame, which shrinks its splats to nothing instead of producing NaN.
 */
export function faceFrames(verts, faces, out = new Float32Array((faces.length / 3) * 12)) {
  const F = faces.length / 3;
  for (let f = 0; f < F; f++) {
    const i0 = faces[3 * f] * 3, i1 = faces[3 * f + 1] * 3, i2 = faces[3 * f + 2] * 3;
    const x0 = verts[i0], y0 = verts[i0 + 1], z0 = verts[i0 + 2];
    const ex = verts[i1] - x0, ey = verts[i1 + 1] - y0, ez = verts[i1 + 2] - z0; // v1 - v0
    const gx = verts[i2] - x0, gy = verts[i2 + 1] - y0, gz = verts[i2 + 2] - z0; // v2 - v0
    const el = Math.sqrt(ex * ex + ey * ey + ez * ez);
    let a0x = 0, a0y = 0, a0z = 0;
    if (el > EPS) { a0x = ex / el; a0y = ey / el; a0z = ez / el; }
    let nx = a0y * gz - a0z * gy, ny = a0z * gx - a0x * gz, nz = a0x * gy - a0y * gx; // a0 x (v2 - v0)
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nl > EPS) { nx /= nl; ny /= nl; nz /= nl; } else { nx = ny = nz = 0; }
    let bx = a0y * nz - a0z * ny, by = a0z * nx - a0x * nz, bz = a0x * ny - a0y * nx; // a0 x a1
    const bl = Math.sqrt(bx * bx + by * by + bz * bz);
    if (bl > EPS) { bx /= bl; by /= bl; bz /= bl; } else { bx = by = bz = 0; }
    const s = (el + Math.abs(bx * gx + by * gy + bz * gz)) / 2;
    const o = 12 * f;
    out[o] = s * a0x; out[o + 1] = s * a0y; out[o + 2] = s * a0z;
    out[o + 3] = s * nx; out[o + 4] = s * ny; out[o + 5] = s * nz;
    out[o + 6] = s * bx; out[o + 7] = s * by; out[o + 8] = s * bz;
    out[o + 9] = (x0 + verts[i1] + verts[i2]) / 3;
    out[o + 10] = (y0 + verts[i1 + 1] + verts[i2 + 1]) / 3;
    out[o + 11] = (z0 + verts[i1 + 2] + verts[i2 + 2]) / 3;
  }
  return out;
}

/**
 * The covariance of each splat in its triangle's frame, R diag(scale^2) R^T, as 6 numbers: xx, xy, xz, yy, yz, zz.
 * rotation: quaternions w x y z (normalised here). Computed once when a head is loaded.
 */
export function localCovariances(scale, rotation, out = new Float32Array((scale.length / 3) * 6)) {
  const N = scale.length / 3;
  for (let i = 0; i < N; i++) {
    let w = rotation[4 * i], x = rotation[4 * i + 1], y = rotation[4 * i + 2], z = rotation[4 * i + 3];
    const l = Math.hypot(w, x, y, z) || 1;
    w /= l; x /= l; y /= l; z /= l;
    // rotation matrix (row-major r[row][col])
    const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - w * z), r02 = 2 * (x * z + w * y);
    const r10 = 2 * (x * y + w * z), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - w * x);
    const r20 = 2 * (x * z - w * y), r21 = 2 * (y * z + w * x), r22 = 1 - 2 * (x * x + y * y);
    const s0 = scale[3 * i] ** 2, s1 = scale[3 * i + 1] ** 2, s2 = scale[3 * i + 2] ** 2;
    const o = 6 * i;
    out[o] = r00 * r00 * s0 + r01 * r01 * s1 + r02 * r02 * s2;
    out[o + 1] = r00 * r10 * s0 + r01 * r11 * s1 + r02 * r12 * s2;
    out[o + 2] = r00 * r20 * s0 + r01 * r21 * s1 + r02 * r22 * s2;
    out[o + 3] = r10 * r10 * s0 + r11 * r11 * s1 + r12 * r12 * s2;
    out[o + 4] = r10 * r20 * s0 + r11 * r21 * s1 + r12 * r22 * s2;
    out[o + 5] = r20 * r20 * s0 + r21 * r21 * s1 + r22 * r22 * s2;
  }
  return out;
}

/** Where each splat's centre is, in the head's own space: M p + c of its triangle. `out` has length N * 3. */
export function splatCenters(frames, position, binding, out = new Float32Array(position.length)) {
  const N = binding.length;
  for (let i = 0; i < N; i++) {
    const f = 12 * binding[i];
    const px = position[3 * i], py = position[3 * i + 1], pz = position[3 * i + 2];
    out[3 * i] = frames[f] * px + frames[f + 3] * py + frames[f + 6] * pz + frames[f + 9];
    out[3 * i + 1] = frames[f + 1] * px + frames[f + 4] * py + frames[f + 7] * pz + frames[f + 10];
    out[3 * i + 2] = frames[f + 2] * px + frames[f + 5] * py + frames[f + 8] * pz + frames[f + 11];
  }
  return out;
}

/** The covariance of splat i in the head's space, M C M^T, as 6 numbers (as localCovariances). The shader does the same on the GPU. */
export function splatCovariance(frames, cov, binding, i) {
  const f = 12 * binding[i];
  // M as rows: M[r][c] = frames[f + 3c + r]
  const M = [0, 1, 2].map((r) => [0, 1, 2].map((c) => frames[f + 3 * c + r]));
  const o = 6 * i;
  const C = [[cov[o], cov[o + 1], cov[o + 2]], [cov[o + 1], cov[o + 3], cov[o + 4]], [cov[o + 2], cov[o + 4], cov[o + 5]]];
  const MC = M.map((row) => [0, 1, 2].map((c) => row[0] * C[0][c] + row[1] * C[1][c] + row[2] * C[2][c]));
  const R = MC.map((row) => [0, 1, 2].map((c) => row[0] * M[c][0] + row[1] * M[c][1] + row[2] * M[c][2]));
  return [R[0][0], R[0][1], R[0][2], R[1][1], R[1][2], R[2][2]];
}

/** Axis-aligned bounds of a set of points (x, y, z repeated): { min: [x, y, z], max: [x, y, z] }. */
export function bounds(points) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = points[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  return { min, max };
}
