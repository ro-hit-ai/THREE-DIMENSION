// AvatarSpec on the client: defaults, ranges and the pure mapping from spec to colours and proportions.
// Ranges and defaults mirror backend/app/spec.py - keep them in sync.

export const HAIR_STYLES = ['short', 'buzz', 'long', 'bun', 'bald', 'wavy', 'quiff'];

export const SPEC_RANGES = {
  face_ratio: { min: 0.6, max: 1.1, step: 0.01, label: 'Face width' },
  eye_spacing: { min: 0.3, max: 0.6, step: 0.01, label: 'Eye spacing' },
  mouth_width: { min: 0.25, max: 0.6, step: 0.01, label: 'Mouth width' },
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
  build: 1.0,
  height: 1.0,
  shirt_color: '#3b6ea5',
  trouser_color: '#34405a',
});

const HEX = /^#[0-9a-fA-F]{6}$/;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Fill missing/invalid fields with defaults and clamp numbers into range. Never throws. */
export function normalizeSpec(spec = {}) {
  const out = { ...DEFAULT_SPEC };
  for (const k of ['skin_tone', 'hair_color', 'shirt_color', 'trouser_color']) {
    if (typeof spec[k] === 'string' && HEX.test(spec[k])) out[k] = spec[k].toLowerCase();
  }
  if (HAIR_STYLES.includes(spec.hair_style)) out.hair_style = spec.hair_style;
  for (const [k, r] of Object.entries(SPEC_RANGES)) {
    const v = Number(spec[k]);
    if (Number.isFinite(v) && spec[k] !== null && spec[k] !== '') out[k] = clamp(v, r.min, r.max);
  }
  return out;
}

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
