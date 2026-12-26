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
// The base head's own outline as the same landmark model reads it. Two readings were taken: the bare head (half: 0.995, 1.011, 1.009, 0.998, 0.98,
// 0.948, 0.896, 0.795, 0.607, chin 1.624) and the head with one photo painted on it (1.09, 1.107, 1.103, 1.088, 1.062, 1.027, 0.982, 0.904, 0.785,
// chin 1.82). With the first every face came out too wide; with the second, faces came out clearly thinner than the photo (a typical face 5 to 8 %
// narrower, most at the jaw), and that second reading depends on the one photo it was taken with. The reference is the middle of the two.
export const MODEL_OVAL = { half: [1.043, 1.059, 1.056, 1.043, 1.021, 0.988, 0.939, 0.85, 0.696], chin: 1.722 };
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
 * @param own the head's own outline, when it is not the man's
 * @returns {{scale:number[], chin:number, temple:number, own:object}|null} null when the reading is unusable (then nothing changes)
 */
export function planFit(oval, chinLift = 0, own = MODEL_OVAL) {
  if (!oval || !Array.isArray(oval.half) || oval.half.length !== OVAL_ROWS.length || !Number.isFinite(oval.chin)) return null;
  const raw = oval.half.map((h, i) => (Number.isFinite(h) && h > 0.3 ? h / own.half[i] : null));
  if (raw.slice(0, 8).some((v) => v === null)) return null;
  if (raw[8] === null) raw[8] = raw[7]; // past the chin: carry on with the row above
  let s = raw.map((v) => clamp(v, 1 - FIT_LIMIT, 1 + FIT_LIMIT));
  s = s.map((v, i) => (s[Math.max(0, i - 1)] + 2 * v + s[Math.min(s.length - 1, i + 1)]) / 4); // smooth along the face
  s = s.map((v) => clamp(v, 1 - FIT_LIMIT, 1 + FIT_LIMIT));
  return { scale: s, chin: clamp(oval.chin - (own.chin + SHORTEN_ROWS) - (Number.isFinite(chinLift) ? chinLift : 0), -CHIN_LIMIT, CHIN_LIMIT), temple: s[0], own };
}

const lerpRows = (arr, r) => {
  if (r <= OVAL_ROWS[0]) return arr[0];
  for (let i = 1; i < OVAL_ROWS.length; i++) if (r <= OVAL_ROWS[i]) { const t = (r - OVAL_ROWS[i - 1]) / (OVAL_ROWS[i] - OVAL_ROWS[i - 1]); return arr[i - 1] + (arr[i] - arr[i - 1]) * t; }
  return arr.at(-1);
};
/** The scale at a row (eye distances below the eye line); it fades to nothing under the chin, so the neck keeps its width. */
export const scaleAt = (plan, r) => 1 + (lerpRows(plan.scale, r) - 1) * (1 - smooth(1.7, 2.4, r));

/** How much a vertex belongs to the chin and jaw (front of the head only): where the photo is looked up where the vertex is shown (photoLift). */
export function chinZone(x, y, z) {
  const r = (EYE_Y - y) / EYE;
  return smooth(1.15, 1.6, r) * (1 - smooth(2.15, 2.5, r)) * smooth(-0.02, 0.04, z);
}

/** How far a vertex of the shipped head moves (metres). x is mirrored, so the result is symmetric. */
export function fitOffset(plan, x, y, z) {
  const r = (EYE_Y - y) / EYE, ax = Math.abs(x);
  const s = scaleAt(plan, r);
  const half = lerpRows((plan.own ?? MODEL_OVAL).half, r) * EYE; // the head's own half width at this row
  const x0 = X0_CHEEK + (X0_EYES - X0_CHEEK) * (1 - smooth(0.35, 0.9, r)); // keep the eyes and the middle of the face where they are
  const span = Math.max(half - x0, 0.012);
  let dx = 0;
  if (ax > x0) {
    dx = (ax - x0) * ((s - 1) * half) / span;
    const most = Math.abs(s - 1) * half; // ears and hair do not move further than the side of the face itself
    dx = clamp(dx, -most, most);
  }
  const lower = chinZone(x, y, z); // chin and jaw, front of the head only
  return { dx: Math.sign(x) * dx + 0, dy: -plan.chin * EYE * lower + 0 }; // + 0: no negative zero
}

// The shipped ears: rows of top and lobe (eye distances below the eye line), how far they stand off the head, and where they grow out of it (metres).
export const MODEL_EARS = { top: -0.1, bottom: 0.85, out: 0.14, from: 0.074 };
export const PLAIN_EARS = { top: -0.1, bottom: 0.8, out: 0.085 }; // a photo in which the ears cannot be read (hair over them): they hardly show, so they lie close
const EAR_SHIFT = 0.25; // most the ears move up or down: a head held a little down or up in the photo moves them too, and that is not their place

/** What to do with the ears for what the backend measured (ears.py); anything unusable gives the plain ears. */
export function planEars(ears) {
  const e = ears && ['top', 'bottom', 'out'].every((k) => Number.isFinite(ears[k])) && ears.bottom > ears.top ? ears : PLAIN_EARS;
  const tall = MODEL_EARS.bottom - MODEL_EARS.top;
  return {
    tall: clamp((e.bottom - e.top) / tall, 0.75, 1.2), out: clamp(e.out / MODEL_EARS.out, 0.45, 1.7),
    shift: clamp((e.top + e.bottom - MODEL_EARS.top - MODEL_EARS.bottom) / 2, -EAR_SHIFT, EAR_SHIFT),
  };
}

/** How far a vertex moves for the ears (metres): nothing outside them, fading out over the skin around them. */
export function earOffset(plan, x, y, z) {
  const ax = Math.abs(x), r = (EYE_Y - y) / EYE, mid = (MODEL_EARS.top + MODEL_EARS.bottom) / 2, half = (MODEL_EARS.bottom - MODEL_EARS.top) / 2;
  const beyond = Math.max(Math.abs(r - mid) - half, 0), near = (1 - smooth(0, 0.45, beyond)) * smooth(-0.05, -0.025, z) * (1 - smooth(0.03, 0.055, z));
  if (near <= 0) return { dx: 0, dy: 0 };
  const inside = clamp(r - mid, -half, half);
  const row = smooth(0, 0.12, half + 0.06 - Math.abs(r - mid)); // the head above and below the ear is as wide as the ear is out: it must stay
  return {
    dx: Math.sign(x) * Math.max(ax - MODEL_EARS.from, 0) * (plan.out - 1) * near * row + 0,
    dy: -(plan.shift + inside * (plan.tall - 1)) * EYE * near * smooth(0.064, 0.074, ax) + 0,
  };
}

/** Per-vertex offsets of the fit morph at weight 1, as a flat xyz array. `forward`: how far each vertex comes forward (faceProfile.js), or null. */
export function fitDeltas(positions, plan, ears = null, forward = null) {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const p = [positions[i], positions[i + 1], positions[i + 2]];
    for (const d of [plan && fitOffset(plan, ...p), ears && earOffset(ears, ...p)]) if (d) { out[i] += d.dx; out[i + 1] += d.dy; }
    if (forward) out[i + 2] = forward[i / 3];
  }
  return out;
}

/**
 * How far up or down each vertex ends up through the fit (metres, one per vertex), so the photo can be looked up where the vertex is shown.
 * The photo is laid on the head by its eyes, nose and mouth, so its chin already sits as far below the eyes as in the photo. Looked up at the
 * vertex's place before the fit, the fit's chin move would then carry the photo's chin with it a second time: a short chin came out shorter
 * still, a long one longer.
 */
export function photoLift(positions, plan) {
  const out = new Float32Array(positions.length / 3);
  if (!plan) return out;
  for (let i = 0; i < out.length; i++) out[i] = fitOffset(plan, positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]).dy;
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

// ---- the face model's head (faceModel.js), held to the measured outline ----
// The model finds the face from points all over it, and at the edge of the face those are the least certain: a face it makes can be right in
// front and still bulge at the jaw corners below the ears. The outline of the face in the photo is measured there, so it has the last word.
const PHOTO_DISTANCE = 0.65, EYE_Z = 0.11; // metres: a photo taken at arm's length (as for the hair, hairStyles.js), the front of the eyes
const TRIM = 0.15; // most a row is made narrower; never wider: how close the camera was is not known, and from further away a face looks wider
const TRIM_ROWS = Array.from({ length: 17 }, (_, i) => -0.2 + 0.1 * i);
const besideFace = (z) => smooth(-0.05, -0.02, z); // not the back of the head, nor the neck behind the jaw

/** What can be the edge of the face seen from the front: beside the ears only what is in front of them, below them back to the corner of the jaw. */
const onOutline = (y, z) => z > (y > EYE_Y - (MODEL_EARS.bottom + 0.05) * EYE ? 0.03 : -0.025);

/** Half widths (eye distances) of the face as a camera at arm's length sees them, one per row below the eye line; the ears are left out. */
export function seenWidths(positions, index, shipped = positions, rows = TRIM_ROWS) {
  const out = new Float64Array(rows.length), p = [];
  for (let i = 0; i < positions.length; i += 3) { const k = PHOTO_DISTANCE / (PHOTO_DISTANCE + EYE_Z - positions[i + 2]); p.push([Math.abs(positions[i]) * k / EYE, (EYE_Y - positions[i + 1]) * k / EYE]); }
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]];
    if (v.some((i) => !onOutline(shipped[3 * i + 1], shipped[3 * i + 2]))) continue;
    for (let e = 0; e < 3; e++) {
      const a = p[v[e]], b = p[v[(e + 1) % 3]];
      rows.forEach((r, i) => { if ((a[1] - r) * (b[1] - r) < 0) out[i] = Math.max(out[i], a[0] + ((b[0] - a[0]) * (r - a[1])) / (b[1] - a[1])); });
    }
  }
  return out;
}

/**
 * How far each vertex of the face model's head has to move sideways (metres) so that its outline narrows towards the chin as the one measured in the photo does.
 * `deltas`: the model's offsets from the shipped head; `oval`: measurements.face_oval. null when there is no usable outline.
 */
export function trimToOutline(shipped, deltas, index, oval) {
  if (!planFit(oval)) return null;
  const now = shipped.map((v, i) => v + deltas[i]), own = seenWidths(now, index, shipped);
  const want = oval.half.map((v, i) => v ?? oval.half[i - 1]);
  // what counts is how the face narrows from the cheekbones to the chin: a head that is a little narrower than the photo at the cheekbones
  // (the camera was closer or further away than assumed) is as much narrower below them, or the jaw would stand out
  const upper = TRIM_ROWS.map((r, i) => (r > -0.05 && r < 0.65 && own[i] > 0.3 ? own[i] / lerpRows(want, r) : null)).filter((v) => v !== null);
  const size = upper.length ? clamp(upper.reduce((a, b) => a + b, 0) / upper.length, 0.9, 1) : 1;
  let s = TRIM_ROWS.map((r, i) => (own[i] > 0.3 ? clamp((size * lerpRows(want, r)) / own[i], 1 - TRIM, 1) : 1));
  s = s.map((v, i) => (s[Math.max(0, i - 1)] + 2 * v + s[Math.min(s.length - 1, i + 1)]) / 4);
  const at = (list, r) => { const x = clamp((r - TRIM_ROWS[0]) / 0.1, 0, list.length - 1.0001), i = Math.floor(x); return list[i] + (list[i + 1] - list[i]) * (x - i); };
  const out = new Float32Array(shipped.length);
  for (let i = 0; i < out.length; i += 3) {
    const x = now[i], ax = Math.abs(x), r = (EYE_Y - now[i + 1]) / EYE, half = at(own, r) * EYE;
    const x0 = X0_CHEEK + (X0_EYES - X0_CHEEK) * (1 - smooth(0.35, 0.9, r)); // the eyes and the middle of the face stay, as in fitOffset
    if (ax <= x0) continue;
    const change = (at(s, r) - 1) * half * smooth(-0.6, -0.2, r) * (1 - smooth(1.5, 2.1, r)) * besideFace(shipped[i + 2]); // fades out over the temples and under the chin
    out[i] = Math.sign(x) * change * Math.min(1, (ax - x0) / Math.max(half - x0, 0.012));
  }
  return out;
}

// ---- hair that is built outside the head's mesh (hairStyles.js) goes with the reshaped head ----
const CROWN = [0, 1.7, 0.01], STEP = Math.PI / 24, EL0 = -Math.PI / 3, ELS = 21, AZS = 48; // directions from the middle of the skull, every 7.5 degrees, from 60 below it
/**
 * How far the skin moves in every direction from the middle of the skull: the mean of the head's vertices near that direction, ears left out.
 * Strands lie on the shipped head's skin; moved by this they lie on the reshaped one (a head that grew would swallow them, one that shrank would shed them).
 */
export function skinMoves(shipped, deltas) {
  const dirs = [], grid = new Float32Array(ELS * AZS * 3), all = [0, 0, 0];
  for (let i = 0; i < shipped.length; i += 3) {
    const x = shipped[i], y = shipped[i + 1], z = shipped[i + 2], v = [x - CROWN[0], y - CROWN[1], z - CROWN[2]], l = Math.hypot(...v);
    if (y < 1.58 || l < 0.07 || (Math.abs(x) > MODEL_EARS.from && y < 1.7 && z > -0.05 && z < 0.045)) continue; // the neck, the inside of the mouth, the ears
    dirs.push(v[0] / l, v[1] / l, v[2] / l, deltas[i], deltas[i + 1], deltas[i + 2]);
    for (let k = 0; k < 3; k++) all[k] += deltas[i + k];
  }
  const n = dirs.length, each = Float64Array.from(dirs), least = 1e-12; // plain numbers in a row: this runs over a thousand directions for everybody who comes into view
  for (let e = 0; e < ELS; e++) for (let a = 0; a < AZS; a++) {
    const el = EL0 + e * STEP, az = a * STEP * 2, d = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], g = 3 * (e * AZS + a);
    const [dx, dy, dz] = d; let sum = (least * n) / 6, mx = least * all[0], my = least * all[1], mz = least * all[2]; // everything counts for next to nothing, so there is always something to divide by
    for (let i = 0; i < n; i += 6) {
      const near = each[i] * dx + each[i + 1] * dy + each[i + 2] * dz - 1; if (near < -0.3) continue; // further off than 45 degrees it counts for nothing: not worked out
      const w = Math.exp(near * 90); sum += w; mx += w * each[i + 3]; my += w * each[i + 4]; mz += w * each[i + 5];
    }
    grid[g] = mx / sum; grid[g + 1] = my / sum; grid[g + 2] = mz / sum;
  }
  return grid;
}
/** Points on or above the shipped head's skin (flat xyz), moved with it. */
export function moveWithSkin(points, grid) {
  const out = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    const v = [points[i] - CROWN[0], points[i + 1] - CROWN[1], points[i + 2] - CROWN[2]], l = Math.hypot(...v) || 1;
    const e = clamp((Math.asin(clamp(v[1] / l, -1, 1)) - EL0) / STEP, 0, ELS - 1.0001), a = ((Math.atan2(v[0], v[2]) / (STEP * 2)) + AZS) % AZS, e0 = Math.floor(e), a0 = Math.floor(a) % AZS, u = e - e0, t = a - Math.floor(a), a1 = (a0 + 1) % AZS;
    for (let k = 0; k < 3; k++) {
      const at = (r, c) => grid[3 * (r * AZS + c) + k];
      out[i + k] = points[i + k] + (at(e0, a0) * (1 - t) + at(e0, a1) * t) * (1 - u) + (at(e0 + 1, a0) * (1 - t) + at(e0 + 1, a1) * t) * u;
    }
  }
  return out;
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
export function setFit(mesh, plan, shipped, ears = null, forward = null) {
  setFitDeltas(mesh, plan || ears || forward ? fitDeltas(shipped ?? mesh.geometry.attributes.position.array, plan, ears, forward) : null);
}
/** Fills the fit morph with given offsets (metres, flat xyz, one per vertex), or empties it for null. The face model (faceModel.js) uses this. */
export function setFitDeltas(mesh, deltas) {
  const i = mesh.morphTargetDictionary?.[FIT_MORPH];
  if (i === undefined) return;
  const target = mesh.geometry.morphAttributes.position[i];
  if (deltas) target.array.set(deltas); else target.array.fill(0);
  target.needsUpdate = true;
  // three.js copies morph targets to the graphics card only once, so a shape set after the first frame would never show. Dropping the copies
  // (the data itself stays) makes it send them again; geometries that share vertex data with this one have to let go of theirs too.
  for (const g of [mesh.geometry, ...(mesh.geometry.userData?.sharedWith ?? [])]) g.dispose?.();
  mesh.morphTargetInfluences[i] = deltas ? 1 : 0;
}
