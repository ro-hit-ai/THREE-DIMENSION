// A drawn test head in the .gshead layout, made in code: an egg-shaped head with a painted face, a neck and the same shapes a
// real head file has (jaw open, lips wide and round, smile, blink, eyes). Used by the tests, the test page and as a sample, so
// the viewer can be checked without a GPU and without anyone's photo or video. It does not look like a real person on purpose.
// Pure: no DOM, no three.js.
import { faceFrames } from './deform.js';

function rng(seed) { // mulberry32: the same head every time
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;

const HEAD = { cy: 0.09, rx: 0.075, ry: 0.11, rz: 0.095 };
const MOUTH_Y = 0.045, EYE_Y = 0.105, EYE_X = 0.031;

/** The painted colour (sRGB 0..1) at a point on the surface. */
export function paint(x, y, z) {
  const n = 0.015 * Math.sin(x * 900) * Math.sin(y * 700); // a little variation, so it is not flat
  let c = [0.86 + n, 0.67 + n, 0.56 + n]; // skin
  const front = z > 0.035;
  if (y > 0.155 - 0.03 * Math.max(0, z / HEAD.rz) || (z < -0.01 && y > 0.06)) c = [0.2, 0.14, 0.1]; // hair on top and at the back
  if (!front) return c;
  for (const sx of [-1, 1]) {
    const ex = sx * EYE_X;
    if (Math.abs(x - ex) < 0.016 && Math.abs(y - 0.123) < 0.0028) c = [0.25, 0.18, 0.13]; // brow
    const e = ell(x, y, ex, EYE_Y, 0.012, 0.0065);
    if (e < 1) {
      c = [0.93, 0.92, 0.9]; // white
      const r = Math.hypot(x - ex, y - EYE_Y);
      if (r < 0.0048) c = [0.33, 0.22, 0.13]; // iris
      if (r < 0.002) c = [0.04, 0.04, 0.05]; // pupil
    } else if (e < 1.35) c = [0.55, 0.38, 0.32]; // lid line
  }
  if (Math.hypot(x, y - 0.072) < 0.012) c = c.map((v) => v * 0.93); // under the nose
  for (const sx of [-1, 1]) if (Math.hypot(x - sx * 0.007, y - 0.066) < 0.0028) c = [0.35, 0.22, 0.2]; // nostrils
  const m = ell(x, y, 0, MOUTH_Y, 0.023, 0.008);
  if (m < 1) c = [0.72, 0.36, 0.36]; // lips
  if (m < 1 && Math.abs(y - MOUTH_Y) < 0.0011) c = [0.25, 0.08, 0.08]; // where the lips meet
  return c;
}

/** The mesh: rings of an egg from the crown down, then a short neck. Returns { vertices, faces, rows, cols }. */
export function buildMesh({ rows = 46, cols = 64 } = {}) {
  const pts = [];
  const headRows = rows - 6;
  const thetaMax = 0.8 * Math.PI;
  const ring = [];
  for (let j = 0; j <= rows; j++) {
    let r, y;
    if (j <= headRows) {
      const th = 0.02 + (j / headRows) * (thetaMax - 0.02);
      r = Math.sin(th); y = HEAD.cy + Math.cos(th) * HEAD.ry;
      ring.push({ r, y, k: 1 });
    } else {
      const last = ring[headRows], t = (j - headRows) / (rows - headRows);
      ring.push({ r: last.r * (1 - t) + 0.62 * t, y: last.y - 0.1 * t, k: 1 - t }); // narrows to the neck
    }
  }
  for (const { r, y } of ring) {
    for (let i = 0; i < cols; i++) {
      const phi = (i / cols) * Math.PI * 2;
      let x = Math.sin(phi) * r * HEAD.rx, z = Math.cos(phi) * r * HEAD.rz;
      // a nose, a chin and cheeks, so the head is not a plain egg from the side
      z += 0.017 * Math.exp(-((x / 0.011) ** 2 + ((y - 0.08) / 0.02) ** 2)) * (z > 0 ? 1 : 0);
      z += 0.006 * Math.exp(-((x / 0.025) ** 2 + ((y - 0.02) / 0.015) ** 2)) * (z > 0 ? 1 : 0);
      z -= 0.004 * Math.exp(-(((Math.abs(x) - EYE_X) / 0.012) ** 2 + ((y - EYE_Y) / 0.008) ** 2)) * (z > 0 ? 1 : 0);
      pts.push(x, y, z);
    }
  }
  const faces = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = (j + 1) * cols + i, d = (j + 1) * cols + ((i + 1) % cols);
      faces.push(a, c, b, b, c, d);
    }
  }
  return { vertices: Float32Array.from(pts), faces: Uint32Array.from(faces), rows, cols };
}

/** How far every vertex moves at full strength of each shape. */
export function buildShapes(vertices) {
  const V = vertices.length / 3;
  const shapes = {};
  for (const n of ['jawOpen', 'lipsWide', 'lipsRound', 'lipsSmile', 'blink', 'gazeYaw', 'gazePitch']) shapes[n] = new Float32Array(V * 3);
  const jaw = { y: 0.068, z: -0.01, angle: 0.25 };
  for (let v = 0; v < V; v++) {
    const x = vertices[3 * v], y = vertices[3 * v + 1], z = vertices[3 * v + 2];
    if (z <= 0) continue;
    const o = 3 * v;
    // jaw: the part below the lips turns down around a hinge in front of the ears
    const below = 1 - smooth(MOUTH_Y - 0.0012, MOUTH_Y + 0.0008, y);
    const front = smooth(0.0, 0.05, z);
    if (below * front > 0 && y > -0.03) {
      const k = below * front * smooth(-0.03, -0.005, y);
      const dy = y - jaw.y, dz = z - jaw.z, a = jaw.angle;
      shapes.jawOpen[o + 1] = k * (dy * Math.cos(a) - dz * Math.sin(a) - dy); // the chin goes down and a little back
      shapes.jawOpen[o + 2] = k * (dy * Math.sin(a) + dz * Math.cos(a) - dz);
    }
    // lips: the area around the mouth
    const m = Math.exp(-((x / 0.03) ** 2 + ((y - MOUTH_Y) / 0.014) ** 2));
    const side = Math.sign(x) * Math.min(1, Math.abs(x) / 0.02);
    shapes.lipsWide[o] = 0.006 * side * m;
    shapes.lipsWide[o + 1] = 0.001 * m * Math.abs(side);
    shapes.lipsRound[o] = -0.007 * side * m;
    shapes.lipsRound[o + 2] = 0.004 * m * (1 - Math.abs(side));
    shapes.lipsSmile[o] = 0.003 * side * m;
    shapes.lipsSmile[o + 1] = 0.004 * m * Math.abs(side);
    // eyes: the upper lid comes down; the eye area moves a little for a glance
    for (const sx of [-1, 1]) {
      const e = Math.exp(-(((x - sx * EYE_X) / 0.013) ** 2 + ((y - EYE_Y) / 0.012) ** 2));
      if (y > EYE_Y - 0.002) shapes.blink[o + 1] += -0.75 * Math.max(0, y - (EYE_Y - 0.004)) * e;
      const iris = Math.exp(-(((x - sx * EYE_X) / 0.007) ** 2 + ((y - EYE_Y) / 0.005) ** 2));
      shapes.gazeYaw[o] += 0.0035 * iris;
      shapes.gazePitch[o + 1] += -0.0025 * iris;
    }
  }
  return shapes;
}

/** The whole test head, as parseHead returns it. `splats` is about how many splats to make. */
export function syntheticHead({ splats: target = 40000, seed = 7 } = {}) {
  const { vertices, faces } = buildMesh();
  const F = faces.length / 3;
  const frames = faceFrames(vertices, faces);
  const random = rng(seed);
  const area = new Float32Array(F);
  let total = 0;
  for (let f = 0; f < F; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => faces[3 * f + k] * 3);
    const ux = vertices[b] - vertices[a], uy = vertices[b + 1] - vertices[a + 1], uz = vertices[b + 2] - vertices[a + 2];
    const wx = vertices[c] - vertices[a], wy = vertices[c + 1] - vertices[a + 1], wz = vertices[c + 2] - vertices[a + 2];
    area[f] = 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
    total += area[f];
  }
  const position = [], scale = [], rotation = [], color = [], binding = [];
  for (let f = 0; f < F; f++) {
    const n = Math.max(1, Math.round((area[f] / total) * target));
    const o = 12 * f, s2 = frames[o] ** 2 + frames[o + 1] ** 2 + frames[o + 2] ** 2; // s^2 (column 0 of M has length s)
    if (!(s2 > 0)) continue;
    const s = Math.sqrt(s2);
    const size = Math.sqrt(area[f] / n) * 1.3 / s; // in units of the triangle's size; neighbours overlap, so the far side never shows through
    for (let k = 0; k < n; k++) {
      let u = random(), v = random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const [a, b, c] = [0, 1, 2].map((q) => faces[3 * f + q] * 3);
      const p = [0, 1, 2].map((q) => vertices[a + q] * (1 - u - v) + vertices[b + q] * u + vertices[c + q] * v);
      const d = [p[0] - frames[o + 9], p[1] - frames[o + 10], p[2] - frames[o + 11]];
      for (let col = 0; col < 3; col++) position.push((frames[o + 3 * col] * d[0] + frames[o + 3 * col + 1] * d[1] + frames[o + 3 * col + 2] * d[2]) / s2);
      scale.push(size, size * 0.15, size); // flat along the normal (the frame's second axis)
      rotation.push(1, 0, 0, 0);
      const rgb = paint(p[0], p[1], p[2]);
      color.push(...rgb.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255)), 250);
      binding.push(f);
    }
  }
  const shapes = buildShapes(vertices);
  const N = binding.length;
  return {
    header: {
      format: 'gshead', version: 1, units: 'metres', up: '+y', front: '+z', pivot: [0, 0, 0],
      counts: { vertices: vertices.length / 3, faces: F, splats: N }, shapes: Object.keys(shapes),
      angles: { jawOpen: 0.25, gazeYaw: 0.2, gazePitch: 0.2 },
      source: { method: 'synthetic test head (drawn in code, not a person)' },
    },
    vertices, faces, shapes,
    splats: {
      position: Float32Array.from(position), scale: Float32Array.from(scale), rotation: Float32Array.from(rotation),
      color: Uint8Array.from(color), binding: Uint32Array.from(binding),
    },
  };
}
