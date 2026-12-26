// The four cars (car.js makes them): our own shapes, no brand's; keep it so, their fronts, badges and names are protected (no upright grille, no seven slots). All are built round the same two seats, so the people, the driver's hands and the windscreen are
// where they were; what differs is the skin, how high it stands (lift), the wheels, the colours inside, and what is put on (trim).
// In metres. The heights here are those of a car that is not lifted: the ground is at y = -lift.
import { pipe, smooth } from './kit.js';

const hump = (z, at, w) => Math.exp(-(((z - at) / w) ** 2));
/**
 * half: of its width; nose, tail; front, rear: the axles; r: of the wheels, arch: of the holes for them; sill: its lower edge
 * round: how long the rounding of the ends is, soft: how much of the height goes there (1 all, 0 none), taper: how much narrower they get
 * belt(z), ridge(z): height of the shoulder and of the middle; between the seats and the windscreen (-0.72 to 0.64) the shoulder is at about 0.79
 */
export const SHAPES = {
  classic: {
    half: 0.84, nose: 1.86, tail: -1.86, front: 1.18, rear: -1.14, r: 0.31, arch: 0.375, track: 0.71, sill: 0.2, lift: 0, round: 0.5, soft: 1, taper: 0.2, glass: 0, spokes: 8, rim: 0.19,
    belt: (z) => 0.79 + 0.035 * smooth(-0.5, -1.2, z) - 0.03 * smooth(0.7, 1.7, z), ridge: (z) => (z > 0 ? 0.9 - 0.1 * smooth(0.64, 1.7, z) : 0.88 - 0.06 * smooth(-0.8, -1.7, z)),
    walls: '#ead9bf', seats: '#b97a4c', seam: '#8a5530', metal: '#aeb2bd', band: true, trim: classic,
  },
  sport: {
    half: 0.92, nose: 2.08, tail: -1.98, front: 1.3, rear: -1.26, r: 0.33, arch: 0.385, track: 0.77, sill: 0.17, lift: 0, round: 0.42, soft: 0.55, taper: 0.12, glass: -0.03, spokes: 5, rim: 0.245,
    belt: (z) => 0.79 + 0.055 * hump(z, 1.26, 0.36) + 0.085 * hump(z, -1.3, 0.42) - 0.21 * smooth(1.45, 2.08, z), ridge: (z) => (z > 0 ? 0.89 - 0.3 * smooth(0.6, 2.1, z) : 0.88 - 0.05 * smooth(-0.8, -1.5, z)),
    walls: '#2b2a31', seats: '#2f2d35', seam: '#d6463c', metal: '#4a4b55', band: false, trim: sport,
  },
  luxury: {
    half: 0.92, nose: 2.32, tail: -2.24, front: 1.46, rear: -1.34, r: 0.345, arch: 0.4, track: 0.77, sill: 0.2, lift: 0, round: 0.34, soft: 0.45, taper: 0.1, glass: 0.02, spokes: 14, rim: 0.25,
    belt: (z) => 0.79 + 0.055 * smooth(0.6, 1.3, z) + 0.05 * smooth(-0.6, -1.2, z) - 0.05 * smooth(-1.6, -2.24, z), ridge: (z) => (z > 0 ? 0.92 - 0.03 * smooth(0.64, 2.2, z) : 0.88 - 0.07 * smooth(-1.1, -2.2, z)),
    walls: '#f3ead9', seats: '#efe2cb', seam: '#c9b08a', metal: '#c3c6cf', band: true, trim: luxury,
  },
  offroad: {
    half: 0.87, nose: 1.86, tail: -1.72, front: 1.22, rear: -1.16, r: 0.42, arch: 0.47, track: 0.76, sill: 0.24, lift: 0.27, round: 0.12, soft: 0.22, taper: 0.03, glass: 0.05, spokes: 6, rim: 0.23, knobs: true,
    belt: (z) => 0.79 + 0.035 * smooth(0.6, 0.8, z) + 0.02 * smooth(-0.7, -0.8, z), ridge: (z) => (z > 0 ? 0.91 - 0.03 * smooth(0.64, 1.8, z) : 0.85),
    walls: '#4a4740', seats: '#6b6250', seam: '#3d382e', metal: '#565860', band: false, trim: offroad,
  },
};

/** T: { kit, paint, chrome, cushion, body, m, dark } of car.js. at each side s = -1, 1; then nose and tail. */
function classic(T) {
  const { kit, chrome, cushion, body, m, dark } = T;
  for (const s of [-1, 1]) {
    line(T, s, 0.655, 0.008); arches(T, s, 0.011); mirror(T, s);
    chrome(kit.ring(0.092, 0.016, 28), { at: [s * 0.42, 0.55, 1.862] }); kit.add(kit.ball(0.088, 18), '#fff0cf', { at: [s * 0.42, 0.55, 1.86], size: [1, 1, 0.4], glow: 1.12 });
    chrome(kit.ring(0.056, 0.011, 22), { at: [s * 0.43, 0.55, -1.862] }); kit.add(kit.ball(0.053, 14), '#e0242c', { at: [s * 0.43, 0.55, -1.86], size: [1, 1, 0.5], glow: 1.1 });
  }
  for (const [z, d] of [[1.87, 1], [-1.87, -1]]) chrome(pipe([[-0.74, 0.4, z - d * 0.2], [-0.6, 0.4, z - d * 0.03], [0, 0.4, z + d * 0.005], [0.6, 0.4, z - d * 0.03], [0.74, 0.4, z - d * 0.2]], 0.036, 10, 32));
  kit.add(cushion(0.58, 0.13, 0.06, 0.028), dark, { at: [0, 0.55, 1.85], floor: false }); for (const y of [0.52, 0.55, 0.58]) chrome(kit.box(0.54, 0.008, 0.012), { at: [0, y, 1.882] }); chrome(cushion(0.64, 0.02, 0.03, 0.009), { at: [0, 0.622, 1.87] }); plate(T, 0.55, -1.868);
  chrome(pipe([0.7, 1.1, 1.5, 1.72].map((z) => [0, body.ridge(z) + 0.004, z]), 0.007, 6, 16)); void m;
}
/** Low and wide: thin lamps, air for the engine, a wing, two pipes. */
function sport(T) {
  const { kit, paint, chrome, cushion, body, m, dark } = T, N = m.nose, B = m.tail;
  for (const s of [-1, 1]) {
    mirror(T, s, true); arches(T, s, 0.014, dark);
    kit.add(pipe([[s * 0.36, 0.565, N - 0.005], [s * 0.56, 0.585, N - 0.04], [s * 0.735, 0.615, N - 0.19]], 0.017, 8, 16), '#f4f8ff', { floor: false, glow: 1.15 });
    kit.add(cushion(0.3, 0.13, 0.05, 0.02), '#101015', { at: [s * 0.52, 0.36, N - 0.015], turn: [0, s * 0.12, 0], floor: false });
    // the air for the engine: a dark opening behind the door, with a blade
    kit.add(cushion(0.03, 0.24, 0.11, 0.013), '#101015', { at: [s * (body.at(-0.66, 0.5) - 0.006), 0.5, -0.66], turn: [-0.4, 0, 0], floor: false }); for (const k of [-0.05, 0.03]) paint(cushion(0.03, 0.014, 0.12, 0.006), { at: [s * (body.at(-0.66, 0.5) + 0.004), 0.5 + k, -0.66 - k * 0.4] });
    kit.add(cushion(0.05, 0.06, 1.55, 0.02), '#101015', { at: [s * 0.885, 0.17, 0.02], floor: false });
    for (const k of [0.13, 0.29]) { chrome(kit.tube(0.05, 0.05, 0.12, 20), { at: [s * k, 0.3, B - 0.03], turn: [Math.PI / 2, 0, 0] }); kit.add(kit.tube(0.04, 0.04, 0.125, 18), '#0b0b0e', { at: [s * k, 0.3, B - 0.032], turn: [Math.PI / 2, 0, 0], floor: false }); }
    // behind each head
    paint(kit.ball(0.2, 20), { at: [s * 0.36, 0.86, -0.95], size: [0.85, 0.62, 1.5] }); chrome(pipe([[s * 0.36 - 0.17, 0.86, -0.77], [s * 0.36 - 0.15, 1.04, -0.78], [s * 0.36, 1.09, -0.78], [s * 0.36 + 0.15, 1.04, -0.78], [s * 0.36 + 0.17, 0.86, -0.77]], 0.017, 8, 24));
    kit.add(kit.box(0.03, 0.17, 0.12), dark, { at: [s * 0.52, 0.93, B + 0.2], floor: false }); paint(cushion(0.03, 0.12, 0.26, 0.012), { at: [s * 0.83, 1.02, B + 0.17] });
  }
  paint(cushion(1.66, 0.028, 0.25, 0.012), { at: [0, 1.02, B + 0.17], turn: [0.1, 0, 0] });
  kit.add(cushion(0.5, 0.12, 0.05, 0.02), '#101015', { at: [0, 0.35, N], floor: false }).add(cushion(1.5, 0.025, 0.3, 0.01), '#101015', { at: [0, 0.2, N - 0.13], floor: false });
  // the lamp behind goes from side to side; under it all is dark, with fins
  kit.add(cushion(1.5, 0.15, 0.03, 0.012), '#101015', { at: [0, 0.6, B - 0.002], floor: false }).add(cushion(1.42, 0.028, 0.03, 0.01), '#ff2a34', { at: [0, 0.62, B - 0.018], floor: false, glow: 1.25 });
  kit.add(cushion(1.36, 0.2, 0.06, 0.02), '#101015', { at: [0, 0.3, B + 0.0], floor: false }); for (const x of [-0.45, 0, 0.45]) kit.add(kit.box(0.014, 0.13, 0.16), '#1a1a20', { at: [x, 0.24, B - 0.02], floor: false }); plate(T, 0.46, B - 0.016);
}
/** Long and quiet: lamps and grille in one line, chrome from end to end, tall lamps behind. */
function luxury(T) {
  const { kit, chrome, cushion, body, m, dark } = T, N = m.nose, B = m.tail;
  for (const s of [-1, 1]) {
    line(T, s, 0.7, 0.009); line(T, s, 0.3, 0.012, 1.02, -0.9); arches(T, s, 0.012); mirror(T, s);
    kit.add(cushion(0.25, 0.07, 0.04, 0.03), '#fff3d8', { at: [s * 0.53, 0.64, N + 0.012], floor: false, glow: 1.12 });
    chrome(cushion(0.1, 0.23, 0.03, 0.013), { at: [s * 0.63, 0.61, B] }); kit.add(cushion(0.068, 0.195, 0.035, 0.013), '#e0242c', { at: [s * 0.63, 0.61, B - 0.008], floor: false, glow: 1.15 });
    chrome(cushion(0.16, 0.05, 0.05, 0.02), { at: [s * 0.5, 0.315, B + 0.005] });
  }
  for (const [z, d] of [[N + 0.02, 1], [B - 0.02, -1]]) chrome(pipe([[-0.88, 0.4, z - d * 0.28], [-0.74, 0.4, z - d * 0.05], [0, 0.4, z + d * 0.01], [0.74, 0.4, z - d * 0.05], [0.88, 0.4, z - d * 0.28]], 0.034, 10, 32));
  kit.add(cushion(1.36, 0.17, 0.05, 0.02), dark, { at: [0, 0.64, N - 0.004], floor: false }); for (const y of [0.6, 0.64, 0.68]) chrome(cushion(0.72, 0.012, 0.02, 0.005), { at: [0, y, N + 0.024] });
  for (const y of [0.55, 0.73]) chrome(cushion(1.38, 0.016, 0.03, 0.007), { at: [0, y, N + 0.02] }); chrome(kit.box(0.016, 0.17, 0.02), { at: [0, 0.64, N + 0.03] }); chrome(cushion(1.1, 0.02, 0.025, 0.009), { at: [0, 0.7, B - 0.004] }); plate(T, 0.6, B - 0.008);
  chrome(pipe([0.8, 1.3, 1.8, 2.2].map((z) => [0, body.ridge(z) + 0.004, z]), 0.008, 6, 20)); chrome(pipe([-0.85, -1.3, -1.8, -2.1].map((z) => [0, body.ridge(z) + 0.004, z]), 0.006, 6, 20));
  kit.add(cushion(1.5, 0.035, 0.21, 0.015), '#7a4526', { at: [0, 0.875, 0.55], floor: false }).add(cushion(1.44, 0.09, 0.02, 0.008), '#7a4526', { at: [0, 0.71, 0.44], floor: false }); // wood
  kit.add(cushion(1.5, 0.09, 0.3, 0.04), '#efe2cb', { at: [0, 0.86, -0.86], floor: false }); // the hood lies folded behind the seats
}
/** High and square: wide dark arches, a bar over the seats with lamps, the spare wheel behind. */
function offroad(T) {
  const { kit, paint, chrome, cushion, body, m, dark } = T, N = m.nose, B = m.tail, black = '#1b1b20', axle = m.r - m.lift;
  for (const s of [-1, 1]) {
    mirror(T, s, true);
    for (const z of [m.front, m.rear]) kit.add(pipe([[-0.98, -0.12], [-0.86, 0.3], [-0.55, 0.62], [0, 0.72], [0.55, 0.62], [0.86, 0.3], [0.98, -0.12]].map(([k, y]) => [s * 0.9, axle + 0.04 + y * 0.72, z + k * (m.arch + 0.03)]), 0.055, 10, 32), black, { floor: false });
    kit.add(cushion(0.16, 0.05, 1.3, 0.02), black, { at: [s * 0.93, 0.13, 0.02], floor: false });
    chrome(kit.ring(0.1, 0.014, 26), { at: [s * 0.56, 0.62, N + 0.004] }); kit.add(kit.ball(0.095, 18), '#fff3d8', { at: [s * 0.56, 0.62, N], size: [1, 1, 0.35], glow: 1.12 });
    kit.add(cushion(0.1, 0.17, 0.04, 0.012), '#e0242c', { at: [s * 0.74, 0.62, B - 0.008], floor: false, glow: 1.1 });
    // the bar over the seats
    kit.add(pipe([[s * 0.74, 0.76, -0.8], [s * 0.73, 1.52, -0.8], [s * 0.64, 1.64, -0.8], [0, 1.66, -0.8]], 0.032, 10, 28), black, { floor: false }).add(pipe([[s * 0.73, 1.4, -0.8], [s * 0.74, 0.84, -1.5]], 0.026, 8, 4), black, { floor: false });
    for (const x of [0.17, 0.46]) { kit.add(kit.tube(0.075, 0.075, 0.07, 20), black, { at: [s * x, 1.745, -0.79], turn: [Math.PI / 2, 0, 0], floor: false }).add(kit.tube(0.064, 0.064, 0.075, 20), '#fff3d8', { at: [s * x, 1.745, -0.785], turn: [Math.PI / 2, 0, 0], floor: false, glow: 1.1 }); }
    kit.add(pipe([[s * 0.3, 0.2, N + 0.07], [s * 0.3, 0.56, N + 0.1], [s * 0.22, 0.74, N + 0.08], [0, 0.76, N + 0.08]], 0.026, 8, 20), black, { floor: false });
    kit.add(cushion(0.07, 0.03, 0.2, 0.012), '#d6463c', { at: [s * 0.62, 0.24, B - 0.1], floor: false }); paint(cushion(0.14, 0.03, 0.72, 0.012), { at: [s * 0.78, body.belt(1.2) + 0.012, 1.22] });
  }
  for (const [z, w] of [[N + 0.06, 1.7], [B - 0.06, 1.66]]) kit.add(cushion(w, 0.16, 0.15, 0.03), black, { at: [0, 0.25, z], floor: false });
  kit.add(cushion(0.86, 0.2, 0.04, 0.015), black, { at: [0, 0.62, N + 0.004], floor: false }); for (const y of [0.585, 0.655]) paint(cushion(0.8, 0.03, 0.03, 0.01), { at: [0, y, N + 0.022] });
  const tyre = kit.turned([[0.2, -0.09], [0.33, -0.1], [0.385, -0.075], [0.385, 0.075], [0.33, 0.1], [0.2, 0.09]], 32); kit.add(tyre, '#25242c', { at: [0, 0.66, B - 0.14], turn: [Math.PI / 2, 0, 0], floor: false }); paint(kit.tube(0.215, 0.215, 0.17, 28), { at: [0, 0.66, B - 0.15], turn: [Math.PI / 2, 0, 0] }); chrome(kit.ball(0.05, 14), { at: [0, 0.66, B - 0.235], size: [1, 1, 0.5] });
  kit.add(cushion(1.2, 0.17, 1.9, 0.03), '#121217', { at: [0, 0.12, 0], floor: false }); for (const z of [m.front, m.rear]) kit.add(kit.tube(0.045, 0.045, 1.4, 12), dark, { at: [0, axle, z], turn: [0, 0, Math.PI / 2], floor: false }); // from the side one looks under it
  plate(T, 0.4, B - 0.004, 0.55);
}

const line = ({ chrome, body, m }, s, y, r, a = m.nose, b = m.tail) => chrome(pipe(body.stations(b, a).filter((z, i, all) => i % 3 === 0 || i === all.length - 1).filter((z) => Math.abs(z - m.front) > m.arch + 0.02 && Math.abs(z - m.rear) > m.arch + 0.02 || y > m.r - m.lift + m.arch).filter((z) => z < 0.64 && z > -0.72 || y > 0.68).map((z) => [s * (body.at(z, y) + 0.004), y, z]), r, 6, 40));
const arches = ({ kit, chrome, body, m }, s, r, colour = null) => { for (const w of [m.front, m.rear]) { const g = pipe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI, z = w + m.arch * Math.cos(a); return [s * (body.wide(z) - 0.012), m.r - m.lift + m.arch * Math.sin(a), z]; }), r, 6, 28); if (colour) kit.add(g, colour, { floor: false }); else chrome(g); } };
function mirror({ kit, chrome, paint, cushion, m }, s, square = false) {
  const w = m.half - 0.84; chrome(pipe([[s * (0.79 + w), 0.78, 0.5], [s * (0.86 + w), 0.87, 0.48]], 0.009, 6, 4));
  if (square) paint(cushion(0.13, 0.09, 0.07, 0.025), { at: [s * (0.89 + w), 0.9, 0.475] }); else chrome(kit.ball(0.07, 16), { at: [s * (0.885 + w), 0.9, 0.475], size: [1, 0.72, 0.45] });
}
const plate = ({ kit, cushion }, y, z, x = 0) => kit.add(cushion(x ? 0.3 : 0.42, 0.1, 0.014, 0.006), '#f3efe2', { at: [x, y, z], floor: false });
