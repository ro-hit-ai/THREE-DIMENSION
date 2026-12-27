// Poses of an animal of light: what its own way of moving gives (story/holo/), taken down as numbers, and mixed with a pose of the pet. No three.js here.
export const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const bump = (a, b, v) => (v <= a || v >= b ? 0 : Math.sin((Math.PI * (v - a)) / (b - a)) ** 2);
const to = (a, b, k) => a + (b - a) * k, FOOT = { x: 0, y: 0, z: 0, bend: 0 };

/**
 * A pose: raise [y, z] of the whole body, b: bone -> [x, y, z] turned, f: leg -> { x, y, z, bend, toe }, size: bone -> how big; up, turn, tumble: of the animal as a whole.
 * onto (p, k): p on its way there; what p does not say stays.
 */
export function createBlend() {
  const now = { raise: [0, 0], b: {}, size: {}, f: {}, up: 0, turn: 0, tumble: 0 };
  return {
    now,
    /** What the animal does by itself. */
    take(move, at) {
      Object.assign(now, { raise: [0, 0], b: {}, size: {}, up: 0, turn: 0, tumble: 0 });
      now.f = move({ set: (n, x, y = 0, z = 0) => { now.b[n] = [x, y, z]; }, size: (n, s) => { now.size[n] = s; }, raise: (y, z = 0) => { now.raise = [y, z]; } }, at) ?? {};
    },
    onto(p, k) {
      if (!p || k <= 0) return;
      if (p.raise) now.raise = now.raise.map((v, i) => to(v, p.raise[i], k));
      for (const [n, r] of Object.entries(p.b ?? {})) now.b[n] = (now.b[n] ?? [0, 0, 0]).map((v, i) => to(v, r[i], k));
      for (const [n, r] of Object.entries(p.f ?? {})) { const o = { ...FOOT, ...now.f[n] }; o.toe ??= o.bend * 0.6; now.f[n] = Object.fromEntries(Object.keys(o).map((q) => [q, to(o[q], r[q] ?? 0, k)])); }
      for (const n of ['up', 'turn', 'tumble']) if (p[n]) now[n] = to(now[n], p[n], n === 'turn' || n === 'tumble' ? 1 : k); // a whole turn ends where it began, so it is not mixed
    },
    put(pose) { for (const [n, r] of Object.entries(now.b)) pose.set(n, ...r); for (const [n, s] of Object.entries(now.size)) pose.size(n, s); pose.raise(...now.raise); return now.f; },
  };
}
