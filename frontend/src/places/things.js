// Things that stand in more than one place. kit: see kit.js; r: random numbers.
import { pipe, strip } from './kit.js';

/** Floorboards, going on at the picture's edges. hue, strong, light: their colour, as in hsl(). */
export const boards = (hue = 27, strong = 38, light = 41) => (g, w, h, r) => {
  const n = 22, d = h / n;
  for (let i = 0; i < n; i++) for (let k0 = 0, x0 = r() * w * 0.5, cut = w * (0.35 + 0.3 * r()); k0 < 2; k0++) for (const [x, l, c] of [[x0 + (k0 ? cut : 0), k0 ? w - cut : cut, `hsl(${hue + 5 * r()},${strong + 8 * r()}%,${light + 9 * r()}%)`]].flatMap(([a, b, c]) => [[a, b, c], [a - w, b, c]])) { // two boards to a row, going on at the other side
    g.fillStyle = c; g.fillRect(x, i * d, l, d);
    for (let k = 0; k < 9; k++) { const y = i * d + r() * d; g.strokeStyle = `rgba(58,30,12,${0.05 + 0.13 * r()})`; g.lineWidth = 0.6 + 1.4 * r(); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + 5 * (r() - 0.5), x + l * 0.7, y + 5 * (r() - 0.5), x + l, y); g.stroke(); }
    g.fillStyle = 'rgba(30,14,6,0.55)'; g.fillRect(x, i * d, 2, d);
  }
  for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(30,14,6,0.55)'; g.fillRect(0, i * d, w, 2); g.fillStyle = 'rgba(255,226,180,0.12)'; g.fillRect(0, i * d + 2, w, 1.5); }
};

/** A bistro chair; turn 0 looks away from the viewer's side. */
export function chair(kit, x, z, turn) {
  const inside = { at: [x, 0, z], turn: [0, turn, 0] }, c = '#5e3a22';
  kit.under(x, z, 0.75, 0.75, 0.5).add(kit.tube(0.2, 0.19, 0.035, 20), '#a87143', { at: [0, 0.455, 0], inside });
  for (const [lx, lz] of [[-0.14, -0.13], [0.14, -0.13]]) kit.add(kit.tube(0.013, 0.016, 0.46, 8), c, { at: [lx * 1.1, 0.23, lz * 1.1], turn: [0.09, 0, Math.sign(lx) * 0.08], inside });
  for (const s of [-1, 1]) kit.add(pipe([[s * 0.18, 0, 0.19], [s * 0.165, 0.45, 0.15], [s * 0.16, 0.72, 0.19], [s * 0.1, 0.885, 0.215], [0, 0.915, 0.22]], 0.014, 8, 16), c, { inside }).add(pipe([[s * 0.06, 0.46, 0.16], [s * 0.075, 0.68, 0.18], [s * 0.03, 0.9, 0.215]], 0.009, 6, 8), c, { inside });
}
/** A candle in its holder, lit. */
export function candle(kit, x, y, z) {
  kit.add(kit.turned([[0.001, 0], [0.05, 0], [0.046, 0.012], [0.02, 0.02], [0.02, 0.04], [0.001, 0.04]], 16), '#c79a4b', { at: [x, y, z] }).add(kit.tube(0.014, 0.014, 0.13, 10), '#fff1d6', { at: [x, y + 0.102, z], glow: 0.95 })
    .add(kit.ball(0.011, 8), '#ffdf94', { at: [x, y + 0.185, z], size: [1, 2.1, 1], glow: 2.2 }).halo([x, y + 0.187, z], 0.62, '#ff9a3c', 0.62);
}
export function wineGlass(kit, x, y, z) {
  kit.add(kit.turned([[0.001, 0], [0.03, 0], [0.004, 0.008], [0.004, 0.075], [0.03, 0.1], [0.035, 0.13], [0.03, 0.165]], 14), '#7c1f2c', { at: [x, y, z], tint: (c, p) => { if (p.y < y + 0.087 || p.y > y + 0.137) c.set('#d8c8b8'); } });
}
/** A plant with broad leaves in a clay pot. */
export function plant(kit, r, x, y, z, size, leaves) {
  kit.add(kit.turned([[0.001, 0], [0.13, 0], [0.18, 0.3], [0.165, 0.3], [0.15, 0.25], [0.001, 0.25]], 20), '#c8694a', { at: [x, y, z], size, tint: (c, p) => { if (p.y > y + 0.24 * size && Math.hypot(p.x - x, p.z - z) < 0.12 * size) c.set('#3d2a1e'); } });
  for (let k = 0; k < leaves; k++) {
    const a = k * 2.4 + r(), d = 0.35 + 0.35 * r(), h = 0.55 + 0.75 * r(), points = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [d * t * Math.cos(a), 0.26 + h * (1.55 * t - 0.72 * t * t), d * t * Math.sin(a)]; });
    kit.add(strip(points, (t) => (t < 0.35 ? 0.012 : 0.24 * Math.sin(Math.PI * Math.min(1, (t - 0.3) / 0.7)) + 0.004), [-Math.sin(a), 0, Math.cos(a)]), ['#3c7a45', '#4f9150', '#2d6440'][k % 3], { at: [x, y, z], size, thin: true });
  }
}
