// From what the avatar is doing (mouth opening and shape from the speech, blinks, where the eyes look) to the strengths of the
// head file's shapes. Pure: no DOM, no three.js.

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const clampPm1 = (v) => Math.max(-1, Math.min(1, v));

// Angles (radians) the exporter turns the jaw and the eyes by for a full-strength shape, when the file does not say.
export const DEFAULT_ANGLES = { jawOpen: 0.25, gazeYaw: 0.2, gazePitch: 0.2 };

/**
 * @param e { open 0..1, widthFactor (about 0.68 round .. 1.18 wide, 1 = at rest), blink 0..1, gaze [yaw, pitch] radians
 *   (pitch > 0 looks down, the same sense as the head joints), talk 0..1 }
 * @param angles header.angles of the file, if any
 * @returns { jawOpen, lipsWide, lipsRound, lipsSmile, blink, gazeYaw, gazePitch }
 */
export function expressionWeights(e = {}, angles = {}) {
  const a = { ...DEFAULT_ANGLES, ...angles };
  const open = clamp01(e.open ?? 0);
  const width = Number.isFinite(e.widthFactor) ? e.widthFactor : 1;
  const [yaw = 0, pitch = 0] = Array.isArray(e.gaze) ? e.gaze : [];
  return {
    jawOpen: open,
    lipsWide: clamp01((width - 1) / 0.18),
    lipsRound: clamp01((1 - width) / 0.32),
    lipsSmile: 0.25 * clamp01(e.talk ?? 0), // a hint of a smile while talking, as on the other bodies
    blink: clamp01(e.blink ?? 0),
    gazeYaw: clampPm1(yaw / a.gazeYaw),
    gazePitch: clampPm1(pitch / a.gazePitch),
  };
}

/** True when two weight sets differ enough to be worth moving the mesh for (saves work while the face is still). */
export function weightsDiffer(a, b, tolerance = 0.002) {
  if (!a || !b) return true;
  for (const k in a) if (Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > tolerance) return true;
  for (const k in b) if (!(k in a) && Math.abs(b[k]) > tolerance) return true;
  return false;
}
