// Ready faces: people to start from, without a photo. Each is the shipped head in another shape (the face model of faceModel.js, plus what it leaves
// alone: eyes, lips, nose, jaw), with brows, lips and eyes painted to match, and a skin, hair and beard to begin with that can all be changed afterwards.
// None of them is a real person: the shapes are drawn by chance from the face model and then chosen and adjusted by eye.
// Everything is in the man's measures (metres, y up, face towards +z); femaleFace.js brings her head into them.

import { DEFAULT_SPEC, FEMALE_HAIR } from './spec.js';
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blob = (dx, dy, rx, ry) => Math.exp(-((dx / rx) ** 2 + (dy / ry) ** 2));
const EYE = [0.0325, 1.6845], MOUTH_Y = 1.6173;

/** The face model's weights for a number: always the same face for the same number. size: how far from the average (0.9: clearly somebody else). */
export function weightsOf(seed, size = 0.9, count = 50) {
  let s = (seed * 7919) | 0;
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: count }, () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.2832 * next()) * size);
}

/** What the features can do, each about -1..1. Offsets in metres for a point of the head. `ball`: the point is on an eyeball. */
export const FEATURES = {
  // larger eyes: ball and lids together, so the lids stay round the ball
  eyes: (x, y, z, { eye, ball }) => { const d = [x - eye[0], y - eye[1], z - eye[2]], k = 0.14 * (ball ? 1 : 1 - smooth(0.021, 0.04, Math.hypot(...d))); return d.map((v) => v * k); },
  // the outer corners of the eyes up (almond) or down
  tilt: (x, y, z, { ball }) => { const ax = Math.abs(x); return ball ? null : [0, 0.0022 * ((ax - EYE[0]) / 0.014) * blob(ax - EYE[0], y - EYE[1], 0.022, 0.016) * smooth(0.04, 0.07, z), 0]; },
  brows: (x, y, z) => [0, 0.004 * blob(Math.abs(x) - 0.034, y - 1.7065, 0.03, 0.011) * smooth(0.05, 0.08, z), 0],
  // fuller lips: higher and further out, the line between them stays
  lips: (x, y, z) => { const w = blob(x, y - MOUTH_Y, 0.024, 0.013) * smooth(0.07, 0.1, z); return [0, (y - MOUTH_Y) * 0.34 * w, 0.0022 * w]; },
  // the corners of the mouth, a trace of a smile in the resting face
  corners: (x, y, z) => { const w = blob(Math.abs(x) - 0.026, y - MOUTH_Y, 0.011, 0.012) * smooth(0.06, 0.09, z); return [Math.sign(x) * 0.0008 * w, 0.0026 * w, -0.0004 * w]; },
  mouth: (x, y, z) => [x * 0.13 * blob(x, y - MOUTH_Y, 0.045, 0.02) * smooth(0.05, 0.08, z), 0, 0],
  // the nose: its width, its length (tip up), and how high the bridge stands
  nose: (x, y, z) => [x * 0.24 * blob(x, y - 1.652, 0.024, 0.026) * smooth(0.075, 0.1, z), 0, 0],
  tip: (x, y, z) => { const w = blob(x, y - 1.648, 0.013, 0.012) * smooth(0.1, 0.118, z); return [0, 0.0035 * w, -0.0004 * w]; },
  bridge: (x, y, z) => [0, 0, 0.0036 * blob(x, y - 1.676, 0.009, 0.016) * smooth(0.075, 0.095, z)],
  // the bones: cheekbones, the corner of the jaw, the chin, and the hollow under the cheekbone
  cheeks: (x, y, z) => { const w = blob(Math.abs(x) - 0.053, y - 1.656, 0.017, 0.014) * smooth(0.02, 0.05, z); return [Math.sign(x) * 0.0032 * w, 0, 0.0024 * w]; },
  hollow: (x, y, z) => { const w = blob(Math.abs(x) - 0.052, y - 1.622, 0.016, 0.018) * smooth(0.02, 0.05, z); return [-Math.sign(x) * 0.0036 * w, 0, -0.0014 * w]; },
  jaw: (x, y, z) => { const w = blob(Math.abs(x) - 0.056, y - 1.583, 0.018, 0.018) * smooth(-0.02, 0.02, z); return [Math.sign(x) * 0.0052 * w, -0.001 * w, 0]; },
  chin: (x, y, z) => { const w = blob(x, y - 1.563, 0.022, 0.014) * smooth(0.05, 0.08, z); return [x * 0.12 * w, -0.0028 * w, 0.0026 * w]; },
  // the whole face wider or narrower, and longer or shorter below the nose; the ears and the back of the head stay
  width: (x, y, z) => [x * 0.09 * smooth(1.53, 1.62, y) * (1 - smooth(1.7, 1.75, y)) * smooth(-0.02, 0.05, z) * smooth(0.03, 0.058, Math.abs(x)), 0, 0],
  long: (x, y, z) => [0, -0.0075 * smooth(1.625, 1.565, y) * smooth(1.515, 1.55, y) * smooth(0.0, 0.05, z), 0],
  // the slope of the brows: up towards the temples, or flat and level
  arch: (x, y, z) => { const ax = Math.abs(x); return [0, 0.0034 * Math.max(-1, Math.min(1, (ax - 0.03) / 0.016)) * blob(ax - 0.034, y - 1.7065, 0.03, 0.01) * smooth(0.05, 0.08, z), 0]; },
  // larger eyes without a ridge on the cheek: the skin round them gives way softly, and hardly forwards
  open: (x, y, z, { eye, ball }) => { const d = [x - eye[0], y - eye[1], z - eye[2]], r = Math.hypot(...d), k = 0.14 * (ball ? 1 : (1 - smooth(0.019, 0.052, r)) * smooth(0, 0.018, Math.abs(x))); return [d[0] * k, d[1] * k, d[2] * k * (ball ? 1 : 1 - 0.75 * smooth(0.017, 0.026, r))]; },
  // eyes further apart (ball and lids together) or closer
  gap: (x, y, z, { eye, ball }) => [Math.sign(x) * 0.0021 * (ball ? 1 : (1 - smooth(0.02, 0.042, Math.hypot(x - eye[0], y - eye[1], z - eye[2]))) * smooth(0.006, 0.016, Math.abs(x))), 0, 0],
  // everything below the eyes lower or higher: a long face or a short one, nose and mouth with it
  tall: (x, y, z) => [0, -0.0075 * smooth(1.676, 1.612, y) * smooth(1.54, 1.578, y) * smooth(-0.03, 0.045, z), 0],
  // a longer nose: tip and wings lower
  noseLong: (x, y, z) => [0, -0.0042 * blob(x, y - 1.649, 0.021, 0.015) * smooth(0.082, 0.102, z), 0],
  bridgeWide: (x, y, z) => [x * 0.3 * blob(x, y - 1.678, 0.016, 0.02) * smooth(0.075, 0.095, z), 0, 0],
  // the ridge under the brows, further out
  ridge: (x, y, z) => [0, -0.0008 * blob(Math.abs(x) - 0.028, y - 1.704, 0.024, 0.009) * smooth(0.06, 0.085, z), 0.0034 * blob(Math.abs(x) - 0.028, y - 1.704, 0.024, 0.009) * smooth(0.06, 0.085, z)],
  // a square, wide chin or a pointed one; and one that stands forward
  chinWide: (x, y, z) => [x * 0.42 * blob(Math.abs(x) - 0.018, y - 1.566, 0.022, 0.018) * smooth(0.035, 0.07, z), 0, 0],
  jut: (x, y, z) => [0, 0, 0.0045 * blob(x, y - 1.568, 0.026, 0.016) * smooth(0.045, 0.08, z)],
  // weight in the lower cheeks and under the chin
  full: (x, y, z) => { const w = blob(Math.abs(x) - 0.05, y - 1.606, 0.026, 0.03) * smooth(-0.05, 0.05, z), u = blob(x, y - 1.545, 0.04, 0.014) * smooth(0.02, 0.06, z); return [Math.sign(x) * 0.0062 * w, -0.0035 * u, 0.0034 * w]; },
  // a narrower lower face, from the cheeks to the chin
  taper: (x, y, z) => [-x * 0.13 * smooth(1.65, 1.565, y) * smooth(1.5, 1.55, y) * smooth(-0.01, 0.04, z), 0, 0],
};

/** Offsets of all points for a face's features. @param eyes the middles of both eyeballs ([right, left]) @param isBall whether point i is on an eyeball */
export function featureDeltas(positions, features, eyes, isBall) {
  const out = new Float32Array(positions.length), used = Object.entries(features ?? {}).filter(([k, v]) => FEATURES[k] && v);
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]], on = { eye: eyes[x < 0 ? 0 : 1], ball: isBall(i / 3) };
    if (y < 1.5) continue;
    for (const [k, amount] of used) { const d = on.ball && !['eyes', 'open', 'gap'].includes(k) ? null : FEATURES[k](x, y, z, on); if (d) for (let c = 0; c < 3; c++) out[i + c] += amount * d[c]; }
  }
  return out;
}

/** Brows, lips, eye colour and a lash line, painted into the head's picture (both heads' pictures have the same layout). */
const worked = new WeakMap();
/** What was worked out for a ready face, once for everybody who wears it on this page (it takes tens of milliseconds). key: the body and where its eyes are. Not to be changed by who gets it. */
export function onceFor(face, key, make) {
  if (!worked.has(face)) worked.set(face, new Map());
  const kept = worked.get(face); if (!kept.has(key)) kept.set(key, make());
  return kept.get(key);
}

export const PAINT_UNIFORMS = () => ({ paintOn: { value: 0 }, browPaint: { value: [0, 0, 0, 0] }, browShape: { value: [0, 0] }, lipPaint: { value: [0, 0, 0, 0] }, irisPaint: { value: [0, 0, 0, 0] }, facePaint: { value: [0, 0, 0] } });
export const PAINT_GLSL = /* glsl */`
  uniform float paintOn; uniform vec4 browPaint, lipPaint, irisPaint; uniform vec2 browShape; uniform vec3 facePaint; // facePaint: lash line, warmth on the cheeks, how far the shade round the eyes is lifted
  float paintGrey(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }
  float browDark(vec2 p) { return clamp(1.0 - paintGrey(texture2D(skin, p).rgb) / max(paintGrey(texture2D(skin, p, 6.0).rgb), 0.02), 0.0, 1.0); }
  vec3 paintFace(vec2 p, vec3 c) {
    vec2 at = vec2(abs(p.x - 0.5), p.y);
    // the shade the picture has round the eyes: with real light on top it looks tired
    vec2 e = (at - vec2(0.0714, 0.7164)) / vec2(0.0235, 0.0105); float ring = length(e), socket = smoothstep(1.15, 1.6, ring) * (1.0 - smoothstep(0.6, 1.0, length((at - vec2(0.066, 0.717)) / vec2(0.06, 0.04))));
    c = mix(c, c * clamp(paintGrey(tone) * 0.92 / max(paintGrey(c), 0.02), 1.0, 1.9), facePaint.z * socket * (1.0 - smoothstep(0.735, 0.748, at.y)));
    // brows: the picture's own hairs, thicker or darker
    float zone = smoothstep(0.012, 0.03, at.x) * (1.0 - smoothstep(0.112, 0.128, at.x)) * smoothstep(0.728, 0.738, at.y) * (1.0 - smoothstep(0.766, 0.776, at.y));
    if (zone > 0.0 && browPaint.a > 0.0) {
      float d = browDark(p), t = 0.0042 * max(browShape.x, 0.0);
      d = max(d, 0.92 * max(browDark(p + vec2(0.0, t)), browDark(p - vec2(0.0, t)))); d = max(d, 0.85 * max(browDark(p + vec2(t * 0.8, 0.5 * t)), browDark(p - vec2(t * 0.8, 0.5 * t))));
      c = mix(c, browPaint.rgb * (0.75 + 0.5 * hash(floor(p * vec2(1500.0, 700.0)))), clamp((d - 0.12) * 2.1, 0.0, 1.0) * zone * browPaint.a);
    }
    // some years: the fold from the nose to the corner of the mouth, two lines on the forehead, one between the brows, a shade under the eyes
    if (browShape.y > 0.0) {
      float t = clamp((0.648 - at.y) / 0.05, 0.0, 1.0), fold = exp(-pow((at.x - (0.041 + 0.024 * t)) / 0.0042, 2.0)) * smoothstep(0.655, 0.635, at.y) * smoothstep(0.588, 0.606, at.y);
      float wave = 0.0022 * cos(at.x * 38.0), row = exp(-pow((at.y - 0.795 - wave) / 0.0021, 2.0)) + 0.8 * exp(-pow((at.y - 0.814 - wave) / 0.0021, 2.0)); row *= 1.0 - smoothstep(0.05, 0.095, at.x);
      float frown = exp(-pow((at.x - 0.0125) / 0.0018, 2.0)) * smoothstep(0.732, 0.74, at.y) * (1.0 - smoothstep(0.752, 0.762, at.y));
      float bag = exp(-pow((length((at - vec2(0.0714, 0.7164)) / vec2(0.034, 0.0235)) - 1.0) / 0.13, 2.0)) * smoothstep(0.712, 0.702, at.y);
      c *= mix(vec3(1.0), vec3(0.66, 0.56, 0.52), clamp(browShape.y * (0.62 * fold + 0.42 * row + 0.4 * frown + 0.36 * bag), 0.0, 0.9));
    }
    // lips: redder than the skin around them in the picture
    float mouth = 1.0 - smoothstep(0.85, 1.15, length((at - vec2(0.0, 0.5945)) / vec2(0.053, 0.0235)));
    if (mouth > 0.0) {
      vec3 s = texture2D(skin, p, 1.0).rgb, r = texture2D(skin, vec2(0.5 + sign(p.x - 0.5) * 0.09, 0.6), 5.0).rgb;
      float lip = mouth * smoothstep(1.1, 1.3, (s.r / max(s.g, 0.01)) / (r.r / max(r.g, 0.01)));
      c = mix(c, lipPaint.rgb * clamp(paintGrey(s) / 0.24, 0.35, 1.5), lip * lipPaint.a);
    }
    // the iris: its own fibres in another colour; pupil and glint stay
    float iris = distance(p, vec2(0.2629, 0.0683)) / 0.0172;
    if (iris < 1.15) { float g = paintGrey(texture2D(skin, p).rgb); c = mix(c, irisPaint.rgb * clamp(g / 0.085, 0.12, 2.2), irisPaint.a * (1.0 - smoothstep(0.92, 1.08, iris)) * smoothstep(0.26, 0.4, iris) * (1.0 - smoothstep(0.3, 0.5, g))); }
    // the lash line along the upper lid, a little longer at the outer corner
    float line = smoothstep(0.92, 1.02, ring) * (1.0 - smoothstep(1.12, 1.34, ring)) * smoothstep(-0.15, 0.3, e.y);
    c = mix(c, vec3(0.012, 0.008, 0.007), 0.85 * facePaint.x * line);
    c *= mix(vec3(1.0), vec3(1.08, 0.88, 0.86), facePaint.y * (1.0 - smoothstep(0.2, 1.0, length((at - vec2(0.125, 0.655)) / vec2(0.05, 0.035)))));
    return c;
  }`;

const rgb = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const paintOf = ({ brow = ['#2a1c14', 0.6, 0.3], lip = ['#a8605a', 0.3], iris = ['#4a2c18', 0.9], line = 0, blush = 0, rest = 0.6, age = 0 }) => ({
  browPaint: [...rgb(brow[0]), brow[1]], browShape: [brow[2], age], lipPaint: [...rgb(lip[0]), lip[1]], irisPaint: [...rgb(iris[0]), iris[1]], facePaint: [line, blush, rest],
});

// [id, name, number of the bones, how much of them, features, paint, what to begin with]
const HIS = [
  ['arjun', 'Arjun', 13, 0.65, { eyes: 1.5, tilt: 0.3, lips: 0.75, corners: 0.8, nose: -0.35, bridge: 0.7, cheeks: 0.7, hollow: 0.42, jaw: -0.17, chin: 0.5, taper: 0.8, width: -0.1, long: 0.15, arch: 0.1 }, { brow: ['#15100d', 0.8, 0.25], lip: ['#95554a', 0.5], iris: ['#3a2213', 0.95], line: 0.35, blush: 0.45 }, { skin_tone: '#b98058', hair_color: '#17110e', hair_style: 'swept', facial_hair: 'stubble' }],
  ['kabir', 'Kabir', 21, 0.9, { eyes: 1.2, tilt: -0.1, lips: 0.85, corners: 0.7, nose: 0.25, bridge: 0.9, cheeks: 0.5, hollow: 0.56, jaw: 0.3, chin: 0.7, taper: 0.8, width: 0.35, long: 0.5, arch: -0.5 }, { brow: ['#120d0b', 0.85, 0.45], lip: ['#8a4d42', 0.5], iris: ['#2c190e', 0.95], line: 0.35, blush: 0.45 }, { skin_tone: '#9c6a48', hair_color: '#120d0b', hair_style: 'swept', facial_hair: 'beard' }],
  ['leo', 'Leo', 4, 0.75, { eyes: 1.35, tilt: 0.2, lips: 0.55, corners: 0.9, nose: -0.75, bridge: 0.5, cheeks: 0.6, hollow: 0.35, jaw: -0.15, chin: 0.4, taper: 0.8, width: -0.55, long: 0.4, arch: 0.2, tip: 0.5 }, { brow: ['#4a3322', 0.55, 0.1], lip: ['#b06a62', 0.35], iris: ['#5b7c93', 0.95], line: 0.35, blush: 0.45 }, { skin_tone: '#e2b594', hair_color: '#6b4a2e', hair_style: 'sidepart', facial_hair: 'none' }],
  ['mateo', 'Mateo', 10, 0.85, { eyes: 1.6, tilt: 0.1, lips: 1.25, corners: 0.9, nose: 0.1, bridge: 0.6, cheeks: 0.9, hollow: 0.28, jaw: -0.23, chin: 0, taper: 0.8, width: 0.45, long: -0.5, arch: 0.3 }, { brow: ['#22160f', 0.75, 0.2], lip: ['#a45f55', 0.45], iris: ['#6b4a22', 0.9], line: 0.35, blush: 0.45 }, { skin_tone: '#cf9a72', hair_color: '#2a1b13', hair_style: 'curlytop', facial_hair: 'stubble' }],
  ['idris', 'Idris', 17, 0.85, { eyes: 1.4, tilt: 0.3, lips: 1.75, corners: 0.8, nose: 0.85, bridge: 0.1, cheeks: 0.9, hollow: 0.35, jaw: 0.3, chin: 0.4, taper: 0.8, width: 0.3, long: 0.4, arch: 0.1 }, { brow: ['#0c0908', 0.8, 0.15], lip: ['#6d3b36', 0.6], iris: ['#24140c', 0.95], line: 0.35, blush: 0.45 }, { skin_tone: '#6b4430', hair_color: '#0f0b09', hair_style: 'cropped', facial_hair: 'none' }],
  ['kenji', 'Kenji', 5, 0.65, { eyes: 1.1, tilt: 0.9, lips: 0.65, corners: 0.8, nose: 0.05, bridge: -0.3, cheeks: 1.2, hollow: 0.14, jaw: -0.2, taper: 0.9, width: 0.25, long: -0.4, arch: -0.4 }, { brow: ['#14100e', 0.7, 0.1], lip: ['#ab6a60', 0.4], iris: ['#2a1a11', 0.95], line: 0.35, blush: 0.45 }, { skin_tone: '#e3b88f', hair_color: '#120f0e', hair_style: 'sidepart', facial_hair: 'none' }],
];
const HER = [
  ['meera', 'Meera', 13, 0.55, { eyes: 1.65, tilt: 0.7, brows: 0.3, lips: 1.25, corners: 0.8, nose: -0.4, bridge: 0.5, cheeks: 0.7, hollow: 0.25, taper: 0.85, width: -0.1, long: 0.1, arch: 0.3 }, { brow: ['#17100d', 0.9, 0.6], lip: ['#a2403f', 0.65], iris: ['#3a2213', 0.95], line: 0.9, blush: 0.8 }, { skin_tone: '#c08a62', hair_color: '#16100e', hair_style: 'longwavy' }],
  ['ananya', 'Ananya', 0, 0.7, { eyes: 1.6, tilt: 0.4, brows: 0.5, lips: 1.45, corners: 0.9, nose: 0.2, bridge: 0.3, cheeks: 0.9, hollow: 0.15, taper: 0.55, width: 0.5, long: -0.5, arch: 0.1 }, { brow: ['#120c0a', 0.95, 0.7], lip: ['#8c3338', 0.7], iris: ['#2c190e', 0.95], line: 1, blush: 0.7 }, { skin_tone: '#9a6748', hair_color: '#100b0a', hair_style: 'long' }],
  ['sofia', 'Sofia', 14, 0.78, { eyes: 1.65, tilt: 0.5, brows: 0.3, lips: 1.75, corners: 0.9, nose: -0.55, bridge: 0.4, cheeks: 0.8, hollow: 0.25, taper: 0.85, width: -0.5, long: 0.45, arch: 0.4, tip: 0.3 }, { brow: ['#3a2417', 0.8, 0.5], lip: ['#b8505a', 0.6], iris: ['#5c6b3a', 0.95], line: 0.7, blush: 0.8 }, { skin_tone: '#dda57e', hair_color: '#4a2e1d', hair_style: 'longwavy' }],
  ['elena', 'Elena', 19, 0.7, { eyes: 1.5, tilt: 0.3, brows: 0.5, lips: 0.65, corners: 0.9, nose: -0.8, bridge: 0.7, cheeks: 0.8, hollow: 0.2, taper: 0.75, width: -0.5, long: 0.7, arch: -0.1, tip: -0.2 }, { brow: ['#6b4a30', 0.75, 0.4], lip: ['#c0606a', 0.5], iris: ['#5b7c93', 0.95], line: 0.5, blush: 0.8 }, { skin_tone: '#ecc3a4', hair_color: '#a87f52', hair_style: 'bob' }],
  ['amara', 'Amara', 20, 0.7, { eyes: 1.65, tilt: 0.6, brows: 0.4, lips: 2.2, corners: 0.8, nose: 0.8, bridge: -0.1, cheeks: 1.35, hollow: 0.25, taper: 0.75, width: 0.5, long: 0.2, arch: 0.35 }, { brow: ['#0c0807', 0.95, 0.5], lip: ['#7a2c34', 0.75], iris: ['#24140c', 0.95], line: 0.9, blush: 0.6 }, { skin_tone: '#744a34', hair_color: '#0f0b0a', hair_style: 'curly' }],
  ['yuna', 'Yuna', 21, 0.65, { eyes: 1.35, tilt: 1, brows: 0.2, lips: 0.85, corners: 0.8, nose: -0.1, bridge: -0.4, cheeks: 0.6, hollow: 0.05, taper: 1.4, width: 0.45, long: -0.7, arch: -0.4, tip: 0.6 }, { brow: ['#1d1512', 0.8, 0.5], lip: ['#c2525a', 0.6], iris: ['#2a1a11', 0.95], line: 0.7, blush: 0.9 }, { skin_tone: '#ecc49e', hair_color: '#14100f', hair_style: 'long' }],
];
// The same people told apart by their big shapes, also with equal skin and hair: what is said here counts instead of the row above.
// [how much of the bones, features, brow thickness, age]. The rows above stay as they were: TOLD_APART = false brings every face back as it was.
export const TOLD_APART = true;
const APART = {
  arjun: [0.65, { eyes: 0, open: 1.4, tall: 0.25, noseLong: 0.4, bridge: 1, jaw: 0.1, chinWide: 0.2, brows: 0.1 }, 0.35, 0],
  kabir: [0.7, { eyes: 0, open: 0.6, gap: -0.35, tall: 0.45, jaw: 0.9, chinWide: 1.1, jut: 0.5, taper: 0, width: 0.45, full: 0.25, hollow: 0.1, long: 0.2, ridge: 1, brows: -0.6, bridge: 1.2, bridgeWide: 0.7, nose: 0.6, noseLong: 0.7, lips: 0.3, mouth: 0.5 }, 1, 0.8],
  leo: [0.55, { eyes: 0, open: 1.2, gap: -0.25, tall: 1.1, long: 0.6, width: -0.55, jaw: -0.2, chinWide: -0.3, jut: 0.3, taper: 0.8, hollow: 0.5, cheeks: 0.5, nose: -1, noseLong: 1, bridge: 1.1, tip: 0, lips: 0, mouth: -0.3, brows: 0.7 }, 0, 0],
  mateo: [0.6, { eyes: 0, open: 1.8, gap: 0.6, tall: -0.8, long: -0.8, width: 0.6, full: 0.7, jaw: 0, chinWide: 0, taper: 0.35, hollow: 0, cheeks: 0.6, nose: 0.5, noseLong: -0.6, bridge: 0, tip: 0.3, lips: 1.2, mouth: 0.35, brows: 0.6 }, 0.5, 0],
  idris: [0.85, { eyes: 0, open: 1.3, gap: 0.4, tall: 1, long: 0.6, width: 0, jaw: 0.5, chinWide: 0.5, jut: 0.5, taper: 0.5, cheeks: 1.6, hollow: 0.9, nose: 1.4, bridge: -0.3, lips: 2, mouth: 0.8, brows: 0.3 }, 0.1, 0],
  kenji: [0.45, { eyes: 0, open: 0.8, tilt: 1.2, gap: 0.9, tall: -0.3, long: -0.2, width: 0.45, jaw: -0.2, chinWide: -0.6, taper: 1.1, cheeks: 1.1, nose: -0.2, noseLong: -0.4, bridge: -0.7, lips: 0.2, mouth: -0.6, brows: 0.2, arch: -0.9 }, 0, 0],
  meera: [0.55, { eyes: 0, open: 1.6, tall: 0.6, long: 0.3, gap: -0.1, bridge: 1.1, noseLong: 0.8, nose: -0.6, lips: 0.6, jaw: -0.3, arch: 0, brows: -0.3, taper: 0.9, cheeks: 0.3 }, 0.95, 0],
  ananya: [0.55, { eyes: 0, open: 1.8, gap: 0.6, tall: -0.75, long: 0.15, width: 0.6, full: 0.6, taper: 0.4, hollow: 0, nose: 0.5, noseLong: -0.5, bridge: 0, lips: 1.4, mouth: 0.3, brows: 0.5 }, 1, 0],
  sofia: [0.6, { eyes: 0, open: 1.6, tilt: 1.1, gap: 0.6, tall: -0.65, long: 0.1, width: 0.5, cheeks: 1.5, hollow: 0.6, jaw: -0.5, chinWide: -0.9, jut: 0.4, taper: 1.3, nose: -0.6, noseLong: -0.7, bridge: 0.2, lips: 2.3, mouth: 0.4, arch: 1.1, brows: 0.8 }, 0, 0],
  elena: [0.6, { eyes: 0, open: 1.2, tilt: -0.4, gap: -0.4, tall: 0.75, long: 0.6, width: -0.6, jaw: 0, taper: 0.6, cheeks: 0.7, hollow: 0.35, nose: -0.6, noseLong: 0.8, bridge: 1, tip: -0.1, lips: 0.2, mouth: 0.1, brows: 0.3 }, 0.2, 0.4],
  amara: [0.7, { eyes: 0, open: 1.5, gap: 0.6, tall: 0.4, width: 0.6, jaw: 1.2, chinWide: 0.7, taper: 0, cheeks: 1.5, hollow: 0.3, nose: 1.3, bridge: -0.5, lips: 2.1, mouth: 0.8, brows: 0.7 }, 0.45, 0],
  yuna: [0.6, { eyes: 0, open: 1.2, tilt: 1.3, gap: 0.9, tall: -0.75, long: -0.5, width: 0.2, jaw: -0.3, chinWide: -0.5, taper: 1.3, cheeks: 0.5, full: 0.4, nose: -0.6, noseLong: -0.8, bridge: -0.9, lips: 0.7, mouth: -0.9, brows: 0, arch: -0.9 }, 0.9, 0],
};
const made = (list) => list.map(([id, name, seed, size, features, paint, start]) => {
  const now = TOLD_APART ? APART[id] : null, drawn = now ? { ...paint, brow: [paint.brow[0], paint.brow[1], now[2]], age: now[3], ...now[4] } : paint;
  return { id, name, weights: weightsOf(seed, now?.[0] ?? size), features: { ...features, ...now?.[1] }, paint: paintOf(drawn), start };
});
export const FACES = { male: made(HIS), female: made(HER) };
/** The ready face with this id on this body, or null (as shipped). */
export const faceOf = (kind, id) => FACES[kind]?.find((f) => f.id === id) ?? null;

/** What a new visitor starts with, and what "standard" means for a body: its first ready face. */
export const standardSpec = (kind) => { const f = (FACES[kind] ?? [])[0]; return { ...DEFAULT_SPEC, ...(kind === 'female' && { hair_color: FEMALE_HAIR }), ...(f && { ready_face: f.id, ...f.start }) }; };
/** The spec for the other body: a ready face becomes the one at the same place there. Its hair and skin come with it, unless they were changed by hand. */
export function faceOnBody(spec, kind) {
  const from = kind === 'female' ? 'male' : 'female', i = FACES[from].findIndex((f) => f.id === spec.ready_face), out = { ...spec };
  if (i < 0 || !FACES[kind]) return out;
  const was = FACES[from][i], now = FACES[kind][i] ?? FACES[kind][0];
  out.ready_face = now.id;
  for (const k of Object.keys(now.start)) if (spec[k] === was.start[k]) out[k] = now.start[k];
  return out;
}
/** The skin and hair a face starts with; '' is the classic one, as the head was before there were ready faces. */
export const startOf = (kind, id) => faceOf(kind, id)?.start ?? { skin_tone: DEFAULT_SPEC.skin_tone, hair_color: kind === 'female' ? FEMALE_HAIR : DEFAULT_SPEC.hair_color, hair_style: kind === 'female' ? 'ponytail' : 'short', ...(kind === 'male' && { facial_hair: 'none' }) };
