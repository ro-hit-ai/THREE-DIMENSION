// Mirror mode: the avatar copies the face in front of the webcam. Pure logic (no DOM, no three.js): it turns what the face tracker reads
// (MediaPipe Face Landmarker: 52 blendshape scores and the face's 4x4 transform, see src/mirror/tracker.js) into head turns, blinks, eyes,
// mouth and smile for the avatar (index.js setMirror). Nothing here keeps or sends pictures; it only ever sees numbers.
//
// Sides. The tracker's transform uses the camera's axes: x to the right of the picture, y up, z towards the camera. A face looking into the
// camera has its own left at +x, as the avatar on the stage does (it faces +z, the viewer; +x is its left). So the transform already speaks
// the avatar's language. `mirrored` (the default) shows the person as a mirror would: they turn to their left, the avatar turns to its right,
// which is the same side of the screen; their left eye closes, the avatar's right eye closes.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(v, 0, 1);
/** 0 below a, 1 above b, straight in between. */
export const ramp = (a, b, v) => clamp01((v - a) / (b - a));

// MediaPipe names its blendshapes after ARKit's. Its "Left" is the person's own left eye (the one on the right of the camera picture), as the
// bodies' morph eyeBlinkLeft is the avatar's own left; tools/render-mirror.mjs checks this on every run by closing one eye of a rendered face.
export const TRACKER_LEFT_IS_OWN_LEFT = true;

// How far the avatar turns, in radians: a little short of the person at the extremes, as the neck of the model stretches badly past these.
const LIMIT = { yaw: 0.75, pitch: 0.5, roll: 0.45 };
const NECK_SHARE = 0.35; // of the turn, the rest is the head: a neck that does nothing looks stiff
const LOST_FADE = 0.35; // seconds to ease back to the avatar's own life when the face is lost
const CENTRE_SECONDS = 0.6; // how long the face is averaged to learn where "straight ahead" is (a webcam sits above or below the screen)

/**
 * Head angles from the tracker's 4x4 face transform (column-major, as MediaPipe gives it), in the avatar's joint convention:
 * yaw + = turned to the face's own left, pitch + = down (as the 'nod' gesture), roll + = top of the head towards the face's own right.
 */
export function headAngles(m) {
  if (!m || m.length < 16) return null;
  const f = [m[8], m[9], m[10]], u = [m[4], m[5], m[6]]; // where the face's forward (+z) and up (+y) point, in the camera's axes
  const nf = Math.hypot(...f), nu = Math.hypot(...u);
  if (!(nf > 1e-6) || !(nu > 1e-6)) return null;
  for (let i = 0; i < 3; i++) { f[i] /= nf; u[i] /= nu; }
  const yaw = Math.atan2(f[0], f[2]), up = Math.atan2(f[1], Math.hypot(f[0], f[2]));
  // the roll is read from the up vector once the yaw and the pitch are taken back out (turn by -yaw about y, then by `up` about x)
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ux = cy * u[0] - sy * u[2], uz1 = sy * u[0] + cy * u[2];
  const cp = Math.cos(up), sp = Math.sin(up);
  const uy = cp * u[1] - sp * uz1;
  return { yaw, pitch: -up, roll: -Math.atan2(ux, uy) };
}

/** Scores by name from MediaPipe's result ({ categories: [{ categoryName, score }] }) or a plain { name: score }. */
export function scoresOf(blend) {
  if (!blend) return null;
  if (Array.isArray(blend.categories)) return Object.fromEntries(blend.categories.map((c) => [c.categoryName, c.score]));
  return blend;
}

/**
 * One Euro filter (Casiez, Roussel and Vogel, 2012): smooth when the value rests (no jitter), quick when it moves (little lag).
 * minCutoff in Hz, beta: how much faster it gets with speed.
 */
export function oneEuro({ minCutoff = 1.5, beta = 0.5, dCutoff = 1 } = {}) {
  let x = null, dx = 0;
  const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
  return {
    filter(v, dt) {
      if (x === null || !(dt > 0)) { x = v; dx = 0; return v; }
      const d = (v - x) / dt;
      dx += alpha(dCutoff, dt) * (d - dx);
      x += alpha(minCutoff + beta * Math.abs(dx), dt) * (v - x);
      return x;
    },
    reset() { x = null; dx = 0; },
    get value() { return x; },
  };
}

// what each of the avatar's morphs is read from, on the person's side of the face ('L' / 'R' are filled in per side)
const PAIRS = ['eyeBlink', 'mouthSmile', 'mouthStretch'];
const SINGLE = ['jawOpen', 'mouthPucker', 'mouthFunnel'];

/**
 * The avatar's own face from the tracker's scores. Blinks: the tracker seldom reports a shut eye near 1 (a rendered face with its lids fully shut
 * read 0.35-0.4) and an open eye is 0.05-0.15, so the lid follows a ramp up from the person's own open value. Smiles and the jaw lose the person's
 * resting value.
 * @param s scores by name; @param rest the resting scores (learnt while centring), @param mirrored see the top of the file
 */
export function faceFromScores(s, rest = {}, mirrored = true) {
  const own = (base, side) => { // the person's own side -> the tracker's name
    const left = side === 'L' ? TRACKER_LEFT_IS_OWN_LEFT : !TRACKER_LEFT_IS_OWN_LEFT;
    return `${base}${left ? 'Left' : 'Right'}`;
  };
  const v = (name) => s[name] ?? 0;
  const less = (name, k = 1) => clamp01((v(name) - k * (rest[name] ?? 0)) / Math.max(0.2, 1 - k * (rest[name] ?? 0)));
  const out = {};
  for (const base of PAIRS) for (const side of ['L', 'R']) {
    // the avatar's left copies the person's left, or their right in a mirror
    const avatarSide = mirrored ? (side === 'L' ? 'Right' : 'Left') : (side === 'L' ? 'Left' : 'Right');
    const name = own(base, side);
    const r = rest[name] ?? 0.1;
    out[`${base}${avatarSide}`] = base === 'eyeBlink' ? ramp(r + 0.1, Math.max(0.4, r + 0.28), v(name)) // shut well before the score reaches 1
      : base === 'mouthSmile' ? ramp(0.8 * (rest[name] ?? 0) + 0.03, 0.6, v(name)) // a broad smile scores about 0.6 and up
        : less(name, 0.8);
  }
  out.jawOpen = ramp(0.04 + 0.6 * (rest.jawOpen ?? 0), 0.6, v('jawOpen'));
  out.mouthPucker = ramp(0.25, 0.9, v('mouthPucker'));
  out.mouthFunnel = ramp(0.15, 0.8, v('mouthFunnel'));
  // the brows (moved by the face's bones, faceBones.js): each side up on its own, both down together, and wide eyes
  const above = (name, full) => ramp((rest[name] ?? 0) + 0.08, Math.max(full, (rest[name] ?? 0) + 0.3), v(name)), both = (base, full) => (above(`${base}Left`, full) + above(`${base}Right`, full)) / 2;
  for (const side of ['L', 'R']) out[`browUp${mirrored ? (side === 'L' ? 'Right' : 'Left') : (side === 'L' ? 'Left' : 'Right')}`] = Math.max(above(own('browOuterUp', side), 0.7), 0.9 * above('browInnerUp', 0.75));
  out.browDown = both('browDown', 0.55) * (1 - Math.max(out.browUpLeft, out.browUpRight));
  out.eyeWide = both('eyeWide', 0.45);
  // a closed mouth reads as no gap even when the jaw drops a little (mouthClose = lips pressed while the jaw is open)
  out.jawOpen *= 1 - 0.8 * clamp01(v('mouthClose') * 2.5);
  return out;
}

/** Where the eyes look, against the head, as [yaw, pitch] in the avatar's convention (pitch + = down), from the eye-look scores. */
export function gazeFromScores(s, mirrored = true) {
  const v = (n) => s[n] ?? 0;
  const L = TRACKER_LEFT_IS_OWN_LEFT ? 'Left' : 'Right', R = TRACKER_LEFT_IS_OWN_LEFT ? 'Right' : 'Left';
  // looking to the person's own left: the left eye looks out, the right eye looks in
  const toOwnLeft = ((v(`eyeLookOut${L}`) - v(`eyeLookIn${L}`)) + (v(`eyeLookIn${R}`) - v(`eyeLookOut${R}`))) / 2;
  const down = ((v(`eyeLookDown${L}`) - v(`eyeLookUp${L}`)) + (v(`eyeLookDown${R}`) - v(`eyeLookUp${R}`))) / 2;
  const yaw = 0.45 * toOwnLeft * (mirrored ? -1 : 1);
  return [clamp(yaw, -0.25, 0.25), clamp(0.35 * down, -0.2, 0.2)];
}

/**
 * Follows a face over time. update(frame, dt) with frame = { scores, matrix } from the tracker, or null when no face was found;
 * returns the state for avatar.setMirror: { strength 0..1, head {yaw, pitch, roll}, face {morph: weight}, gaze [yaw, pitch], open, widthFactor, found }.
 */
export function createMirror({ mirrored = true } = {}) {
  const filt = {
    yaw: oneEuro({ minCutoff: 1.2, beta: 0.8 }), pitch: oneEuro({ minCutoff: 1.2, beta: 0.8 }), roll: oneEuro({ minCutoff: 1.2, beta: 0.8 }),
    gaze0: oneEuro({ minCutoff: 2, beta: 1.5 }), gaze1: oneEuro({ minCutoff: 2, beta: 1.5 }),
  };
  const faceFilt = {}; // per morph; blinks stay quick
  let strength = 0, centre = { yaw: 0, pitch: 0, roll: 0 }, rest = {}, learning = null, last = null, seen = 0;
  const startCentring = () => { learning = { t: 0, n: 0, yaw: 0, pitch: 0, roll: 0, scores: {} }; };
  startCentring();

  function update(frame, dt) {
    dt = clamp(dt || 1 / 30, 1 / 240, 0.25);
    const s = scoresOf(frame?.scores), a = headAngles(frame?.matrix);
    if (!s || !a) {
      strength = Math.max(0, strength - dt / LOST_FADE);
      if (last) last = { ...last, strength, found: false };
      return last ?? { strength: 0, found: false, head: { yaw: 0, pitch: 0, roll: 0 }, face: {}, gaze: [0, 0], open: 0, widthFactor: 1 };
    }
    seen++;
    if (learning) { // average the first part of a second: that is "straight ahead" and "at rest" for this person and this camera
      learning.t += dt; learning.n++;
      for (const k of ['yaw', 'pitch', 'roll']) learning[k] += a[k];
      for (const [k, x] of Object.entries(s)) learning.scores[k] = (learning.scores[k] ?? 0) + x;
      if (learning.t >= CENTRE_SECONDS) {
        const n = learning.n;
        centre = { yaw: learning.yaw / n, pitch: learning.pitch / n, roll: learning.roll / n };
        // only a face that is fairly still and straight is taken as resting: a wide smile while centring is not the person's rest
        rest = Object.fromEntries(Object.entries(learning.scores).map(([k, x]) => [k, Math.min(x / n, 0.35)]));
        learning = null;
        for (const k of ['yaw', 'pitch', 'roll']) filt[k].reset(); // start from straight ahead, with no memory of the uncentred angles
      }
    }
    strength = Math.min(1, strength + dt / LOST_FADE);
    const sign = mirrored ? -1 : 1;
    // while "straight ahead" is still being learnt the head waits there (the lids, eyes and mouth already follow)
    const head = learning ? { yaw: 0, pitch: 0, roll: 0 } : {
      yaw: clamp(filt.yaw.filter((a.yaw - centre.yaw) * sign, dt), -LIMIT.yaw, LIMIT.yaw),
      pitch: clamp(filt.pitch.filter(a.pitch - centre.pitch, dt), -LIMIT.pitch, LIMIT.pitch),
      roll: clamp(filt.roll.filter((a.roll - centre.roll) * sign, dt), -LIMIT.roll, LIMIT.roll),
    };
    const raw = faceFromScores(s, rest, mirrored), face = {};
    for (const [k, x] of Object.entries(raw)) {
      faceFilt[k] ??= k.startsWith('eyeBlink') ? oneEuro({ minCutoff: 6, beta: 5 }) : oneEuro({ minCutoff: 3, beta: 2 });
      face[k] = clamp01(faceFilt[k].filter(x, dt));
    }
    const g = gazeFromScores(s, mirrored);
    const gaze = [filt.gaze0.filter(g[0], dt), filt.gaze1.filter(g[1], dt)];
    // the same face as the app's own mouth signal, for faces whose mouth is drawn on the photo (open 0..1, wider for a smile or "ee", narrower for "oo")
    const smile = (face.mouthSmileLeft + face.mouthSmileRight) / 2, stretch = (face.mouthStretchLeft + face.mouthStretchRight) / 2;
    const open = clamp01(face.jawOpen * 1.25);
    const widthFactor = clamp(1 + 0.18 * Math.max(smile, stretch) - 0.32 * Math.max(face.mouthPucker, face.mouthFunnel), 0.68, 1.2);
    last = { strength, found: true, head, face, gaze, open, widthFactor, centring: !!learning };
    return last;
  }

  return {
    update,
    /** Learn "straight ahead" again from the next part of a second (the person moved, or the camera did). */
    recentre() { startCentring(); },
    get mirrored() { return mirrored; },
    get framesSeen() { return seen; },
  };
}

/** The mirror's head turn shared between the neck and the head, as joint rotations [x, y, z] (x = pitch, y = yaw, z = roll). */
export function mirrorJoints(head, k = 1) {
  const part = (share) => [head.pitch * share * k, head.yaw * share * k, head.roll * share * k];
  return { neck: part(NECK_SHARE), head: part(1 - NECK_SHARE) };
}
