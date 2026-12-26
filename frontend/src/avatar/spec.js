// AvatarSpec on the client: defaults, ranges and the pure mapping from spec to colours and proportions.
// Ranges and defaults mirror backend/app/spec.py - keep them in sync.

export const HAIR_STYLES = ['short', 'buzz', 'long', 'bun', 'bald', 'wavy', 'quiff', 'swept', 'cropped', 'afro', 'curly', 'spiky', 'mohawk', 'bob', 'ponytail', 'topknot', 'longwavy', 'sidepart', 'curlytop', 'photo']; // photo: built from the hair measured in the photo
export const FACIAL_HAIR = ['none', 'stubble', 'moustache', 'beard'];
/** The realistic body's shape: as shipped (a man), or a woman made from him (female.js). Chosen by the user, never guessed from the photo. */
export const FIGURES = ['male', 'female'];

/** Ready faces (faces.js); '' = the head as shipped. A face of the other body changes nothing. */
export const READY_FACES = ['', 'arjun', 'kabir', 'leo', 'mateo', 'idris', 'kenji', 'meera', 'ananya', 'sofia', 'elena', 'amara', 'yuna'];
/** Body shapes (build.js). */
export const BODY_SHAPES = { male: ['standard', 'slim', 'athletic', 'strong', 'full'], female: ['standard', 'slim', 'athletic', 'curvy', 'full'] };
const ALL_SHAPES = [...new Set([...BODY_SHAPES.male, ...BODY_SHAPES.female])];

export const SPEC_RANGES = {
  face_ratio: { min: 0.6, max: 1.1, step: 0.01, label: 'Face width' },
  eye_spacing: { min: 0.3, max: 0.6, step: 0.01, label: 'Eye spacing' },
  mouth_width: { min: 0.25, max: 0.6, step: 0.01, label: 'Mouth width' },
  jaw_width: { min: 0.8, max: 1.2, step: 0.01, label: 'Jaw width' },
  chin: { min: 0.8, max: 1.2, step: 0.01, label: 'Chin' },
  nose_width: { min: 0.8, max: 1.2, step: 0.01, label: 'Nose width' },
  chin_shorten: { min: 0, max: 0.5, step: 0.05, label: 'Shorten chin (cm)' },
  colour_cast: { min: 0, max: 1, step: 0.05, label: 'Colour cast' },
  build: { min: 0.85, max: 1.15, step: 0.01, label: 'Build' },
  height: { min: 0.85, max: 1.15, step: 0.01, label: 'Height' },
};

export const DEFAULT_SPEC = Object.freeze({
  skin_tone: '#e0b08c',
  hair_color: '#2b1f1a',
  hair_style: 'short',
  face_ratio: 0.82,
  eye_spacing: 0.44,
  mouth_width: 0.38,
  jaw_width: 1.0,
  chin: 1.0,
  nose_width: 1.0,
  chin_shorten: 0.1,
  colour_cast: 0.5,
  facial_hair: 'none',
  figure: 'male',
  ready_face: '',
  body_shape: 'standard',
  build: 1.0,
  height: 1.0,
  shirt_color: '#3b6ea5',
  trouser_color: '#34405a',
});

/** The hair colour the female body comes with (the mean of her picture): her standard, as DEFAULT_SPEC.hair_color is the man's. */
export const FEMALE_HAIR = '#9a7550';

const HEX = /^#[0-9a-fA-F]{6}$/;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Fill missing/invalid fields with defaults and clamp numbers into range. Never throws. */
export function normalizeSpec(spec = {}) {
  const out = { ...DEFAULT_SPEC };
  for (const k of ['skin_tone', 'hair_color', 'shirt_color', 'trouser_color']) {
    if (typeof spec[k] === 'string' && HEX.test(spec[k])) out[k] = spec[k].toLowerCase();
  }
  if (HAIR_STYLES.includes(spec.hair_style)) out.hair_style = spec.hair_style;
  if (FACIAL_HAIR.includes(spec.facial_hair)) out.facial_hair = spec.facial_hair;
  if (FIGURES.includes(spec.figure)) out.figure = spec.figure;
  if (READY_FACES.includes(spec.ready_face)) out.ready_face = spec.ready_face;
  if (ALL_SHAPES.includes(spec.body_shape)) out.body_shape = spec.body_shape;
  for (const [k, r] of Object.entries(SPEC_RANGES)) {
    const v = Number(spec[k]);
    if (Number.isFinite(v) && spec[k] !== null && spec[k] !== '') out[k] = clamp(v, r.min, r.max);
  }
  return out;
}

/** Hair styles the realistic body can show (the others need the stylised body), and the facial hair choices. */
export const MALE_HAIR_STYLES = ['photo', 'short', 'sidepart', 'swept', 'quiff', 'curlytop', 'wavy', 'cropped', 'afro', 'curly', 'spiky', 'mohawk', 'bob', 'long', 'longwavy', 'ponytail', 'topknot', 'bald'];
/** Character > Female: 'ponytail' is her own tied-back hair; the others are built in code (femaleRig.js). */
/** Not offered in the lists any more; whoever wears one keeps it, and it can still be asked for in words. */
export const UNLISTED_HAIR = ['spiky', 'mohawk', 'topknot'];
export const FEMALE_HAIR_STYLES = ['ponytail', 'long', 'longwavy', 'bob', 'curly', 'afro'];

const factor = (v, base, lo, hi) => clamp(v / base, lo, hi);
/**
 * Head-shape morph weights from the spec. Each morph target moves vertices by a fixed amount at weight 1 (see headShape.js);
 * the weight is how far the spec is from the average face, so 0 = the head as shipped. `base.mouth_width` is what the head
 * already has (the photo fit moves the mouth itself, so only the difference is a morph).
 */
export function shapeWeights(spec, base = {}) {
  const s = normalizeSpec(spec);
  const widthF = clamp((s.face_ratio / DEFAULT_SPEC.face_ratio) ** 0.7, 0.88, 1.14);
  const eyesF = factor(s.eye_spacing, DEFAULT_SPEC.eye_spacing, 0.88, 1.12);
  const mouthF = factor(s.mouth_width / (base.mouth_width ?? DEFAULT_SPEC.mouth_width), 1, 0.8, 1.25);
  return {
    shape_width: (widthF - 1) / SHAPE_REACH.shape_width,
    shape_jaw: (s.jaw_width - 1) / SHAPE_REACH.shape_jaw,
    shape_chin: (s.chin - 1) / SHAPE_REACH.shape_chin,
    shape_eyes: (eyesF - 1) / SHAPE_REACH.shape_eyes,
    shape_mouth: (mouthF - 1) / SHAPE_REACH.shape_mouth,
    shape_nose: (s.nose_width - 1) / SHAPE_REACH.shape_nose,
  };
}
/** How much each morph target changes its feature at weight 1 (a share of the feature's size). */
export const SHAPE_REACH = { shape_width: 0.15, shape_jaw: 0.2, shape_chin: 0.2, shape_eyes: 0.12, shape_mouth: 0.25, shape_nose: 0.2, shape_full: 1 };
/**
 * How full the face is, from how round it is in the photo: width / height of the face from the landmarks (measurements.face_ratio_raw).
 * The shipped head is a lean face; a typical face (0.82) gets some fullness, a round one (0.86 and up) a lot, a long narrow one none.
 */
export const fullnessOf = (ratio) => (Number.isFinite(ratio) ? Math.max(0, Math.min(1.2, 0.45 + (ratio - 0.82) * 12)) : 0);

export const SKIN_ROOM = 60; // how far (0..255 colour distance) the body's skin may go from the skin in the photo
/**
 * The skin to show while the photo's face is on: the picked colour, or the nearest step towards it that still fits the
 * photo. A far-off colour would give a face on a body that cannot belong together, and darken or bleach the photo.
 */
export function skinNearPhoto(picked, photoSkin) {
  if (!HEX.test(picked) || !HEX.test(photoSkin ?? '')) return picked;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = rgb(photoSkin), b = rgb(picked), far = Math.hypot(...b.map((v, i) => v - a[i]));
  if (far <= SKIN_ROOM) return picked;
  return `#${a.map((v, i) => Math.round(v + ((b[i] - v) * SKIN_ROOM) / far).toString(16).padStart(2, '0')).join('')}`;
}

/** Colours as CSS hex strings (sRGB), straight from the spec. */
export function specToColors(spec) {
  const s = normalizeSpec(spec);
  return { skin: s.skin_tone, hair: s.hair_color, shirt: s.shirt_color, trousers: s.trouser_color };
}

export const HEAD_HEIGHT = 0.25; // metres, fixed; face_ratio sets the width

/** Head and body proportions in metres / multipliers. */
export function specToProportions(spec) {
  const s = normalizeSpec(spec);
  const headWidth = HEAD_HEIGHT * s.face_ratio;
  return {
    headWidth,
    headHeight: HEAD_HEIGHT,
    eyeX: (s.eye_spacing * headWidth) / 2, // each eye sits this far from the centre line
    mouthWidth: s.mouth_width * headWidth,
    build: s.build, // thickness of torso and limbs
    scale: s.height, // whole body
  };
}
