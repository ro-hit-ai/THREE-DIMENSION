// Makes the realistic head as wide and as long as the person's face, from the measured outline of the face (half widths in eye distances at
// fixed rows below the eye line, and the chin; see backend/app/ovals.py). Pure maths plus one morph target; hair uses the same morph.
//
// Known from a front photo: width at each height, length to the chin. Not known: depth, so depth is left as the model has it.
// Guards: the per-row scale is clamped to +-20 %, smoothed, and symmetric by construction (it only depends on |x|); the eyes, the nose bridge
// and the middle of the face do not move (the eyeballs are separate meshes and the photo's eyes are fitted to them); ears and hair follow the
// side of the face (same function), and the neck is untouched.
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const OVAL_ROWS = [-0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4]; // eye distances below the eye line (the same rows as the backend)
// The base head's own outline, measured with the same landmark model on a render of the unchanged head (so photo and head are read alike).
export const MODEL_OVAL = { half: [0.995, 1.011, 1.009, 0.998, 0.98, 0.948, 0.896, 0.795, 0.607], chin: 1.624 };
export const FIT_LIMIT = 0.2; // most a row may be made wider or narrower
export const CHIN_LIMIT = 0.25; // most the chin may move, in eye distances (about 1.6 cm)
const EYE = 0.065, EYE_Y = 1.6845; // metres between the eyes, height of the eye line on the model
const X0_EYES = 0.058, X0_CHEEK = 0.02; // the width change starts this far from the middle: beyond the eye corners near the eyes

const SHORTEN_ROWS = 0.015; // the reference render of the head had the default 'Shorten chin' (1 mm = 0.015 eye distances) on it

/**
 * How far below the eye line the bottom of the chin is (eye distances), found the same way on any version of the head: the lowest point of the middle line
 * between the mouth and the neck that is still 7 cm in front of the head's origin (the chin's front slopes back under the chin, so a fixed depth
 * picks the same place however the chin was moved). Only differences between two heads are used.
 */
export function chinRow(positions) {
  let low = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    if (Math.abs(positions[i]) < 0.009 && positions[i + 1] > 1.46 && positions[i + 1] < 1.6 && positions[i + 2] >= 0.07 && positions[i + 1] < low) low = positions[i + 1];
  }
  return Number.isFinite(low) ? (EYE_Y - low) / EYE : null;
}

/**
 * @param chinLift how many eye distances lower the head's chin already is than the shipped head's (the photo fit of nose and mouth moves it a little);
 *                 the fit plans the chin from where it is, not from where the shipped head had it
 * @returns {{scale:number[], chin:number, temple:number}|null} null when the reading is unusable (then nothing changes)
 */
export function planFit(oval, chinLift = 0) {
  if (!oval || !Array.isArray(oval.half) || oval.half.length !== OVAL_ROWS.length || !Number.isFinite(oval.chin)) return null;
  const raw = oval.half.map((h, i) => (Number.isFinite(h) && h > 0.3 ? h / MODEL_OVAL.half[i] : null));
  if (raw.slice(0, 8).some((v) => v === null)) return null;
  if (raw[8] === null) raw[8] = raw[7]; // past the chin: carry on with the row above
  let s = raw.map((v) => clamp(v, 1 - FIT_LIMIT, 1 + FIT_LIMIT));
  s = s.map((v, i) => (s[Math.max(0, i - 1)] + 2 * v + s[Math.min(s.length - 1, i + 1)]) / 4); // smooth along the face
  s = s.map((v) => clamp(v, 1 - FIT_LIMIT, 1 + FIT_LIMIT));
  return { scale: s, chin: clamp(oval.chin - (MODEL_OVAL.chin + SHORTEN_ROWS) - (Number.isFinite(chinLift) ? chinLift : 0), -CHIN_LIMIT, CHIN_LIMIT), temple: s[0] };
}

const lerpRows = (arr, r) => {
  if (r <= OVAL_ROWS[0]) return arr[0];
  for (let i = 1; i < OVAL_ROWS.length; i++) if (r <= OVAL_ROWS[i]) { const t = (r - OVAL_ROWS[i - 1]) / (OVAL_ROWS[i] - OVAL_ROWS[i - 1]); return arr[i - 1] + (arr[i] - arr[i - 1]) * t; }
  return arr.at(-1);
};
/** The scale at a row (eye distances below the eye line); it fades to nothing under the chin, so the neck keeps its width. */
export const scaleAt = (plan, r) => 1 + (lerpRows(plan.scale, r) - 1) * (1 - smooth(1.7, 2.4, r));

/** How far a vertex of the shipped head moves (metres). x is mirrored, so the result is symmetric. */
export function fitOffset(plan, x, y, z) {
  const r = (EYE_Y - y) / EYE, ax = Math.abs(x);
  const s = scaleAt(plan, r);
  const half = lerpRows(MODEL_OVAL.half, r) * EYE; // the head's own half width at this row
  const x0 = X0_CHEEK + (X0_EYES - X0_CHEEK) * (1 - smooth(0.35, 0.9, r)); // keep the eyes and the middle of the face where they are
  const span = Math.max(half - x0, 0.012);
  let dx = 0;
  if (ax > x0) {
    dx = (ax - x0) * ((s - 1) * half) / span;
    const most = Math.abs(s - 1) * half; // ears and hair do not move further than the side of the face itself
    dx = clamp(dx, -most, most);
  }
  const lower = smooth(1.15, 1.6, r) * (1 - smooth(2.15, 2.5, r)) * smooth(-0.02, 0.04, z); // chin and jaw, front of the head only
  return { dx: Math.sign(x) * dx + 0, dy: -plan.chin * EYE * lower + 0 }; // + 0: no negative zero
}

/** Per-vertex offsets of the fit morph at weight 1, as a flat xyz array. */
export function fitDeltas(positions, plan) {
  const out = new Float32Array(positions.length);
  if (!plan) return out;
  for (let i = 0; i < positions.length; i += 3) {
    const { dx, dy } = fitOffset(plan, positions[i], positions[i + 1], positions[i + 2]);
    out[i] = dx; out[i + 1] = dy;
  }
  return out;
}

/**
 * The line the panel shows, so a silent fallback is obvious. `measurements` is what the backend sent with the spec.
 * @returns {{used: boolean, text: string}}
 */
export function outlineStatus(measurements) {
  const m = measurements ?? {};
  if (m.face_oval && planFit(m.face_oval)) return { used: true, text: 'Face outline: used. The head is as wide and as long as the face in your photo.' };
  const why = m.face_oval ? 'the outline could not be applied' : (m.face_oval_reason ?? 'the backend did not report one (it may be out of date)');
  return { used: false, text: `Face outline: not available (${why}). The head width is estimated from the landmarks.` };
}

export const FIT_MORPH = 'shape_fit';
/** Adds the (empty) fit morph to a mesh; setFit fills it. */
export function addFitMorph(mesh, THREE) {
  const geo = mesh.geometry;
  geo.morphAttributes.position ??= [];
  mesh.morphTargetDictionary ??= {};
  mesh.morphTargetInfluences ??= [];
  geo.morphTargetsRelative = true;
  if (FIT_MORPH in mesh.morphTargetDictionary) return;
  const base = geo.attributes.position.array;
  geo.morphAttributes.position.push(new THREE.Float32BufferAttribute(new Float32Array(base.length), 3));
  if (geo.morphAttributes.normal) geo.morphAttributes.normal.push(new THREE.Float32BufferAttribute(new Float32Array(base.length), 3));
  mesh.morphTargetDictionary[FIT_MORPH] = mesh.morphTargetInfluences.length;
  mesh.morphTargetInfluences.push(0);
}
/** Fills the fit morph from a plan (or empties it for null) and sets its weight. Offsets come from the shipped positions, not the photo-fitted ones. */
export function setFit(mesh, plan, shipped) {
  const i = mesh.morphTargetDictionary?.[FIT_MORPH];
  if (i === undefined) return;
  const target = mesh.geometry.morphAttributes.position[i];
  target.array.set(fitDeltas(shipped ?? mesh.geometry.attributes.position.array, plan));
  target.needsUpdate = true;
  // three.js copies morph targets to the graphics card only once, so a shape set after the first frame would never show. Dropping the copies
  // (the data itself stays) makes it send them again; geometries that share vertex data with this one have to let go of theirs too.
  for (const g of [mesh.geometry, ...(mesh.geometry.userData?.sharedWith ?? [])]) g.dispose?.();
  mesh.morphTargetInfluences[i] = plan ? 1 : 0;
}
