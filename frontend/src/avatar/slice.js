/**
 * How far a surface reaches from the upright axis in `count` directions at height y (the first is +z, then towards +x): the last crossing within `far`, 0 for none.
 * The same as sending a ray in every direction, but each triangle is looked at once: with rays a skirt took seconds, and everybody in a skirt who came into view held the page up.
 */
export function reachAround(position, index, y, count = 48, far = 0.27) {
  const out = new Array(count).fill(0), p = position.array, ids = index.array, step = (2 * Math.PI) / count, turns = (a) => (a < 0 ? a + 2 * Math.PI : a);
  for (let t = 0; t < ids.length; t += 3) {
    const a = 3 * ids[t], b = 3 * ids[t + 1], c = 3 * ids[t + 2], ya = p[a + 1] - y, yb = p[b + 1] - y, yc = p[c + 1] - y;
    if ((ya > 0 && yb > 0 && yc > 0) || (ya < 0 && yb < 0 && yc < 0)) continue;
    let n = 0, x1 = 0, z1 = 0, x2 = 0, z2 = 0; // where the triangle's edges go through this height
    for (const [i, j, yi, yj] of [[a, b, ya, yb], [b, c, yb, yc], [c, a, yc, ya]]) {
      if (yi === yj || (yi > 0 && yj > 0) || (yi < 0 && yj < 0)) continue;
      const k = yi / (yi - yj), x = p[i] + (p[j] - p[i]) * k, z = p[i + 2] + (p[j + 2] - p[i + 2]) * k;
      if (!n) { x1 = x; z1 = z; n = 1; } else if (n === 1 || Math.hypot(x - x1, z - z1) > Math.hypot(x2 - x1, z2 - z1)) { x2 = x; z2 = z; n = 2; }
    }
    if (n < 2) continue;
    let from = turns(Math.atan2(x1, z1)), to = turns(Math.atan2(x2, z2)); if (from > to) [from, to] = [to, from];
    if (to - from > Math.PI) { const f = from; from = to; to = f + 2 * Math.PI; } // it goes through the first direction
    const dx = x2 - x1, dz = z2 - z1;
    for (let i = Math.ceil(from / step - 1e-9); i * step <= to + 1e-9; i++) {
      const s = Math.sin(i * step), c_ = Math.cos(i * step), d = dx * c_ - dz * s; if (Math.abs(d) < 1e-12) continue;
      const k = (z1 * s - x1 * c_) / d, r = (x1 + dx * k) * s + (z1 + dz * k) * c_, at = i % count;
      if (k >= -1e-6 && k <= 1 + 1e-6 && r > 0 && r <= far && r > out[at]) out[at] = r;
    }
  }
  return out;
}

/** Where a ray (from, dir: unit length) meets the surface: how far along it, the nearest or the last one within `far`, or -1. Both sides count. As three's Raycaster, without an object for every corner of every triangle. */
export function alongRay(position, index, from, dir, far, last = false) {
  const p = position.array, ids = index.array, { x: ox, y: oy, z: oz } = from, { x: dx, y: dy, z: dz } = dir; let best = -1;
  for (let t = 0; t < ids.length; t += 3) {
    const a = 3 * ids[t], b = 3 * ids[t + 1], c = 3 * ids[t + 2], ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (det === 0) continue;
    const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue;
    const r = (vx * qx + vy * qy + vz * qz) / det; if (r < 0 || r > far) continue;
    if (best < 0 || (last ? r > best : r < best)) best = r;
  }
  return best;
}
