// Magic Mirror's maths, without three.js or the page (testable in node): where the face is, smoothed so that glasses and earrings sit still on a
// face that sits still and follow it at once when it moves; how the room is lit, read from the camera picture; and how a drop earring swings.
//
// Coordinates. The face tracker (src/mirror/tracker.js) gives a 4x4 transform, column-major, that carries MediaPipe's canonical face
// (faceCanon.js: centimetres, x the face's own left, y up, z out of the face) into the camera's space: x to the right of the picture, y up,
// z towards the camera, the camera at 0 looking down -z with a vertical field of view of 63 degrees. Items are made in the canonical face's
// coordinates, so the transform puts them on the face at its size, and a camera with the same field of view draws them where the face is.
import { oneEuro } from '../avatar/mirror.js';

export const FOV_DEGREES = 63; // MediaPipe's face geometry assumes this camera; drawing with the same one puts things back where the face is seen

/** Where a picture of aspect `image` shows in a screen of aspect `screen` when it fills it (cover): the part seen, 0..1 from the left and the top. Centred, or moved down by `lower` (0..1) where the picture is cut at the top and bottom. */
export function coverCrop(image, screen, lower = 0) {
  if (screen > image) { const h = image / screen, top = ((1 - h) / 2) * (1 + Math.max(-1, Math.min(1, lower))); return [0, top, 1, top + h]; } // lower: 1 shows the bottom of the picture (for necklaces)
  const w = screen / image; return [(1 - w) / 2, 0, (1 + w) / 2, 1];
}

/** A 4x4 column-major matrix taken apart: t (translation), q (rotation quaternion x y z w), s (uniform scale). */
export function decompose(m) {
  const t = [m[12], m[13], m[14]];
  const cols = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]];
  const scales = cols.map((c) => Math.hypot(...c));
  const s = (scales[0] + scales[1] + scales[2]) / 3;
  const r = cols.map((c, i) => c.map((v) => v / (scales[i] || 1))); // r[col][row]
  const [m00, m10, m20] = r[0], [m01, m11, m21] = r[1], [m02, m12, m22] = r[2];
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const k = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * k, (m02 - m20) * k, (m10 - m01) * k, 0.25 / k]; } else if (m00 > m11 && m00 > m22) { const k = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * k, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k]; } else if (m11 > m22) { const k = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / k, 0.25 * k, (m12 + m21) / k, (m02 - m20) / k]; } else { const k = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / k, (m12 + m21) / k, 0.25 * k, (m10 - m01) / k]; }
  return { t, q: normalise(q), s };
}

/** The other way: t, q, s to a 4x4 column-major matrix. */
export function compose({ t, q, s }) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * s, 2 * (xy + wz) * s, 2 * (xz - wy) * s, 0,
    2 * (xy - wz) * s, (1 - 2 * (xx + zz)) * s, 2 * (yz + wx) * s, 0,
    2 * (xz + wy) * s, 2 * (yz - wx) * s, (1 - 2 * (xx + yy)) * s, 0,
    t[0], t[1], t[2], 1,
  ];
}

const normalise = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

/** Spherical interpolation from no turn (0) to the quaternion q (1). */
export function partTurn(q, k) {
  const w = Math.min(1, Math.abs(q[3])), sign = q[3] < 0 ? -1 : 1, angle = 2 * Math.acos(w);
  if (angle < 1e-6) return [0, 0, 0, 1];
  const axis = normalise(q.slice(0, 3).map((c) => c * sign)), half = (angle * k) / 2;
  return [...axis.map((c) => c * Math.sin(half)), Math.cos(half)];
}

// where the head turns on the neck (the top of the spine, behind the jaw), canonical centimetres
export const NECK_PIVOT = Object.freeze([0, -6.5, -3.8]);
/**
 * The neck and chest's place, from the face's (the tracker sees only the face): the neck stays where the head sits on it and turns only a
 * share of the way when the head turns (shoulders rarely follow a head turn far). Things worn on the neck are made in the canonical face's
 * coordinates as if the head were straight on it; this matrix carries them into the camera's space.
 */
export function bodyMatrix(m, share = 0.3) {
  const d = decompose(m), pivot = apply(m, NECK_PIVOT), q = partTurn(d.q, share);
  const r = compose({ t: [0, 0, 0], q, s: d.s }), p = apply(r, NECK_PIVOT);
  return compose({ t: pivot.map((c, i) => c - p[i]), q, s: d.s });
}

/** A point in the canonical face's coordinates, carried into the camera's space by a column-major matrix. */
export function apply(m, [x, y, z]) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

/**
 * Where a point in the camera's space is seen in the picture, as the tracker's landmarks give it: 0..1 from the left and from the top.
 * aspect: the picture's width over its height.
 */
export function project([x, y, z], aspect, fov = FOV_DEGREES) {
  const f = 1 / Math.tan((fov * Math.PI) / 360); // over half the height
  return [0.5 + (0.5 * f * x) / (-z * aspect), 0.5 - (0.5 * f * y) / -z];
}

/**
 * The face's place, smoothed (One Euro filters, as mirror mode): still when the face is still, little lag when it moves.
 * update(matrix, dt) -> the smoothed matrix; null in, null out, and the next face starts afresh.
 * The tracker is sure where the face is in the picture and how big it looks there, and unsure how far away it is: from one frame to the next its
 * depth and its size wobble together. So the place is smoothed as the picture sees it (where the face is across the picture, how large it looks)
 * and the depth on its own, much more, and then put together again: the wobble in depth no longer shows as glasses that grow and shrink.
 * The turn is a quaternion kept on one side (q and -q are the same turn), smoothed and made whole again.
 */
export function createPoseFilter({ across = { minCutoff: 0.8, beta: 20 }, looks = { minCutoff: 0.5, beta: 25 }, depth = { minCutoff: 0.25, beta: 0.02 }, turn = { minCutoff: 1.0, beta: 2.5 } } = {}) {
  let fu, fv, fa, fz, fq, lastQ;
  const fresh = () => { fu = oneEuro(across); fv = oneEuro(across); fa = oneEuro(looks); fz = oneEuro(depth); fq = [0, 1, 2, 3].map(() => oneEuro(turn)); lastQ = null; };
  fresh();
  return {
    update(m, dt) {
      if (!m) { fresh(); return null; }
      const d = decompose(m), far = Math.max(1, -d.t[2]);
      if (lastQ && d.q.reduce((a, c, i) => a + c * lastQ[i], 0) < 0) d.q = d.q.map((c) => -c);
      const u = fu.filter(d.t[0] / far, dt), v = fv.filter(d.t[1] / far, dt), a = fa.filter(d.s / far, dt), z = fz.filter(far, dt);
      const q = normalise(d.q.map((c, i) => fq[i].filter(c, dt)));
      lastQ = q;
      return compose({ t: [u * z, v * z, -z], q, s: a * z });
    },
    reset: fresh,
  };
}

/**
 * Where light glints off a cut stone's facets, as the camera sees it: a facet glints when it mirrors a lamp straight into the camera.
 * centres, normals: the facets' in the stone's own coordinates; m: the stone's 4x4 (column-major) into the camera's space (the camera at 0);
 * lights: [{ dir (towards the lamp, unit), power }]. Returns the `most` brightest facets facing the camera: [{ at, strength }], brightest first.
 */
export function facetGlints(centres, normals, m, lights, { sharp = 80, most = 3 } = {}) {
  const out = [];
  for (let i = 0; i < centres.length; i++) {
    const p = apply(m, centres[i]), n0 = normals[i];
    const n = normalise([m[0] * n0[0] + m[4] * n0[1] + m[8] * n0[2], m[1] * n0[0] + m[5] * n0[1] + m[9] * n0[2], m[2] * n0[0] + m[6] * n0[1] + m[10] * n0[2]]);
    const view = normalise(p.map((c) => -c)), nv = n[0] * view[0] + n[1] * view[1] + n[2] * view[2];
    if (nv <= 0.05) continue; // turned away
    const r = n.map((c, k) => 2 * nv * c - view[k]);
    let strength = 0;
    for (const { dir, power } of lights) strength += power * Math.max(0, r[0] * dir[0] + r[1] * dir[1] + r[2] * dir[2]) ** sharp;
    if (strength > 0.02) out.push({ at: p, strength });
  }
  return out.sort((a, b) => b.strength - a.strength).slice(0, most);
}

/**
 * The room the pieces reflect, as an equirectangular picture (w x h, linear RGBA floats, row 0 at the bottom, three.js's layout: direction
 * x = cos(lat) cos(lon), z = cos(lat) sin(lon)). From a small sRGB picture of the camera (rgba, pw x ph): behind the person (-z) the room as the
 * camera sees it, in front of them the same mirrored, light from above and a darker floor; and lamps: [{ dir, power, colour, width }] as soft
 * bright patches (values above 1: the shine of a real lamp).
 */
export function roomMap(rgba, pw, ph, lamps, w = 128, h = 64) {
  const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  const out = new Float32Array(w * h * 4);
  const pick = (x, y, k) => rgba[4 * (Math.min(ph - 1, Math.max(0, y)) * pw + Math.min(pw - 1, Math.max(0, x))) + k];
  for (let j = 0; j < h; j++) {
    const lat = ((j + 0.5) / h - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    const shade = 1 + 0.35 * Math.max(0, sl) - 0.45 * Math.max(0, -sl); // light from above, a darker floor
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w - 0.5) * 2 * Math.PI, d = [cl * Math.cos(lon), sl, cl * Math.sin(lon)];
      // where in the picture this direction falls (the picture spans about a quarter turn each way; beyond, its edge goes on)
      const fx = 0.5 + Math.atan2(d[0], Math.abs(d[2])) / Math.PI, fy = 0.5 - lat / Math.PI;
      const x = fx * (pw - 1), y = fy * (ph - 1), x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, o = 4 * (j * w + i);
      for (let k = 0; k < 3; k++) {
        const v = (lin[pick(x0, y0, k)] * (1 - tx) + lin[pick(x0 + 1, y0, k)] * tx) * (1 - ty) + (lin[pick(x0, y0 + 1, k)] * (1 - tx) + lin[pick(x0 + 1, y0 + 1, k)] * tx) * ty;
        out[o + k] = v * shade;
      }
      for (const l of lamps) {
        const c = d[0] * l.dir[0] + d[1] * l.dir[1] + d[2] * l.dir[2], a = Math.acos(Math.max(-1, Math.min(1, c))) / (l.width ?? 0.3);
        if (a < 3) { const g = l.power * Math.exp(-a * a); for (let k = 0; k < 3; k++) out[o + k] += g * (l.colour?.[k] ?? 1); }
      }
      out[o + 3] = 1;
    }
  }
  return out;
}

/** The jitter of a point drawn on the face: the root mean square of its moves from frame to frame, in pixels ([[x, y], ...]). */
export function jitter(points) {
  if (points.length < 3) return null;
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += (points[i][0] - points[i - 1][0]) ** 2 + (points[i][1] - points[i - 1][1]) ** 2;
  return Math.sqrt(sum / (points.length - 1));
}

/**
 * The light in the room, from what the camera sees of the face. samples: mean linear colours [r, g, b] (0..1) of the face's own left and right
 * cheek, the forehead, the chin, and the whole picture. Returns the light for the items:
 *  key: direction the main light comes from, in the face's coordinates (x the face's own left, y up, z out of the face), unit length
 *  keyPower, around: how strong the main light and the even light are; tint: their colour (the room's, softened so white metal stays white)
 *  exposure: for the environment map's reflections, so shine in a dim room is dim too
 */
export function lightFrom({ left, right, top, bottom, all }) {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const L = lum(left), R = lum(right), T = lum(top), B = lum(bottom), mean = (L + R + T + B) / 4 || 1e-4;
  const side = Math.max(-1, Math.min(1, (L - R) / mean)), up = Math.max(-1, Math.min(1, (T - B) / mean));
  const key = normalise([side * 0.9, 0.45 + up * 0.6, 1.6]); // a camera is mostly lit from the screen in front: the lamp stays well in front, so shadows fall close
  const contrast = Math.min(1, Math.hypot(L - R, T - B) / mean); // a face lit from one side has strong shading: a strong key and little even light
  const overall = Math.max(0.03, lum(all) * 0.4 + mean * 0.6);
  const exposure = Math.max(0.35, Math.min(1.6, overall / 0.22));
  const face = [0, 1, 2].map((k) => (left[k] + right[k] + top[k] + bottom[k]) / 4);
  const grey = (face[0] + face[1] + face[2]) / 3 || 1e-4;
  // skin is reddish in every light: the room's colour is how the face differs from ordinary skin, kept to a third
  const SKIN = [1.32, 0.95, 0.73];
  const tint = normalise(face.map((c, k) => 1 + (((c / grey) / SKIN[k]) - 1) * 0.33)).map((c) => Math.min(1, c * Math.sqrt(3)));
  return { key, keyPower: exposure * (1.2 + 1.6 * contrast), around: exposure * (0.85 - 0.45 * contrast), tint, exposure };
}

/** Mean linear colours of the regions lightFrom needs, from RGBA pixels (sRGB) and the tracker's landmarks (0..1). */
export function faceSamples(rgba, w, h, landmarks) {
  const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const near = (ids, radius) => {
    const sum = [0, 0, 0]; let n = 0;
    for (const id of ids) {
      const p = landmarks[id]; if (!p) continue;
      const cx = p.x * w, cy = p.y * h;
      for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(h - 1, Math.ceil(cy + radius)); y++) for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(w - 1, Math.ceil(cx + radius)); x++) {
        const k = 4 * (y * w + x); sum[0] += lin(rgba[k]); sum[1] += lin(rgba[k + 1]); sum[2] += lin(rgba[k + 2]); n++;
      }
    }
    return n ? sum.map((v) => v / n) : [0.2, 0.2, 0.2];
  };
  const width = landmarks[454] && landmarks[234] ? Math.abs(landmarks[454].x - landmarks[234].x) * w : w / 4, r = Math.max(1, width * 0.06);
  const all = [0, 0, 0]; let n = 0;
  for (let k = 0; k < rgba.length; k += 4 * 7) { all[0] += lin(rgba[k]); all[1] += lin(rgba[k + 1]); all[2] += lin(rgba[k + 2]); n++; }
  // the person's own left cheek is landmark 425 side (at the right of the picture); the canonical face's +x is that side too
  return { left: near([425, 411, 280], r), right: near([205, 187, 50], r), top: near([151, 108, 337], r), bottom: near([175, 199, 18], r), all: all.map((v) => v / Math.max(1, n)) };
}

/**
 * A drop earring's swing: a weight on a short link under the stud, pulled down by gravity, pushed about when the head moves, slowed by friction.
 * Lengths in centimetres, the camera's space (y up). step(pivot, dt, length?) -> where the weight hangs now (the length follows the face's size).
 */
export function createSwing({ length = 1.6, damping = 4.2, gravity = [0, -981, 0], most = 1.1 } = {}) {
  let bob = null, vel = [0, 0, 0], was = null;
  const down = normalise(gravity);
  return {
    step(pivot, dt, len = length) {
      length = len;
      if (!bob || !(dt > 0) || dt > 0.5) { bob = [pivot[0], pivot[1] - length, pivot[2]]; vel = [0, 0, 0]; was = pivot.slice(); return bob.slice(); }
      if (dt > 0.15) { // frames far apart (a slow computer): the head's jump between them is not a fling; the stone moves with the stud and calms down
        bob = bob.map((b, k) => b + pivot[k] - was[k]); vel = vel.map((c) => c * 0.3); was = pivot.slice(); dt = 1 / 30;
      }
      const h = Math.min(dt, 1 / 15), steps = Math.ceil(h / (1 / 240)), sub = h / steps;
      for (let i = 1; i <= steps; i++) {
        const at = was.map((p, k) => p + (pivot[k] - p) * (i / steps)), before = bob.slice(); // the stud moves smoothly through the frame
        for (let k = 0; k < 3; k++) { vel[k] = (vel[k] + gravity[k] * sub) * Math.max(0, 1 - damping * sub); bob[k] += vel[k] * sub; }
        // back onto its link, and never further out from straight down than `most` radians (it would be inside the neck)
        let d = bob.map((v, k) => v - at[k]); const len = Math.hypot(...d) || 1;
        d = d.map((v) => v / len);
        const cos = d[0] * down[0] + d[1] * down[1] + d[2] * down[2];
        if (cos < Math.cos(most)) {
          const side = normalise(d.map((v, k) => v - cos * down[k])), c = Math.cos(most), s = Math.sin(most);
          d = down.map((g, k) => g * c + side[k] * s);
        }
        bob = at.map((p, k) => p + d[k] * length);
        vel = bob.map((v, k) => (v - before[k]) / sub);
      }
      was = pivot.slice();
      return bob.slice();
    },
    reset() { bob = null; vel = [0, 0, 0]; was = null; },
  };
}
