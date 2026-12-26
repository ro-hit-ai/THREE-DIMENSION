// The photo's face on the female head. Everything about a photo face (where the photo lies, how the head takes the person's shape, the shaders) is
// written in the measures of the man's head: metres, eyes 6.5 cm apart at 1.6845 m. Her head comes from the same family (the same layout of the face,
// eyes and mouth in mesh and picture), so instead of a second copy of all that, her head is brought into his measures (toMale), the same code runs there,
// and what it moves is brought back. What is really different about her is here: her outline, nose and mouth, her reading by the face model, and that
// her hair is painted on her head. How the numbers were measured: docs/FEMALE_BODY.md.
import { refineFaceModel } from './refine.js';
import * as THREE from 'three';
import { featureDeltas, onceFor } from './faces.js';
import { movedNormals } from './female.js';
import { refineEyesIn } from './findEyes.js';
import { IRIS_RADIUS, eyeballRadius, inEyeUv, irisLift } from './eyes.js';
import { colorGains, hexToRgb } from './faceCanvas.js';
import { AVERAGE_OUTLINE, fitOutline, withFaceEdge, measureHardLight, measureSideLight, measureOutline } from './faceOutline.js';
import { FEATURE_POINTS, featurePairs, placeFeatures, planProfile, profileOffset } from './faceProfile.js';
import { addFitMorph, chinRow, chinZone, fitDeltas, moveWithSkin, photoLift, planFit, setFitDeltas, skinMoves, trimToOutline } from './headFit.js';
import { checkFit, fitFace, meshPoints, shapeDeltas, usedWeights } from './faceModel.js';
import { tintHex, validGains } from './colourCast.js';
import { measureLips, placeLips } from './mouthMap.js';
import { EYE_MAGNIFY, FACE_POINTS, addEyes, browsOf, createHeadPainter, eyeUniforms, faceShape, mouthFromPhoto, readPhoto, reshape } from './maleRig.js';
import { darkHairShine } from './surface.js';
import { LANDMARK_NAMES, thinPlateWarp } from './warp.js';

const EYES_BETWEEN = FACE_POINTS.left_eye[0] * 2, EYE_Y = FACE_POINTS.left_eye[1];
/** Her head in the man's measures: larger by the distance between the eyes, her eyes on his. z: so that brow, nose and chin lie where his do. */
export const FRAME = { scale: 1.068, y: 1.6111, z: 0.0445, zMale: 0.119 };
const { scale: K } = FRAME;
export const toMale = (x, y, z) => [x * K, (y - FRAME.y) * K + EYE_Y, (z - FRAME.z) * K + FRAME.zMale];
/** Flat xyz positions of her head in the man's measures. */
export function allToMale(p) {
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) out.set(toMale(p[i], p[i + 1], p[i + 2]), i);
  return out;
}

// Her own face in the man's measures: both heads read by the same landmark model from the same seven views, the difference added to his numbers.
export const HER_POINTS = { ...FACE_POINTS, nose: [0, 1.6508], mouth_right: [-0.0233, 1.6172], mouth_left: [0.0233, 1.6172] };
export const HER_FEATURES = { nose_right: [-0.01805, 1.6427], nose_left: [0.01805, 1.6427], nose_base: [0, 1.638], lip_top: [0, 1.6234], lip_bottom: [0, 1.6077] };
export const HER_OVAL = { half: [1.043, 1.056, 1.048, 1.023, 0.984, 0.935, 0.874, 0.772, 0.602], chin: 1.672 }; // as MODEL_OVAL in headFit.js
const HAIRLINE = 1.2; // where her hair starts in the middle of the forehead, in eye distances above the eyes (the photo ends at her painted hair anyway)
const ROWS = [[-1.2, 0.9], [-0.6, 1.02], [0, 1.07], [0.5, 1.055], [0.95, 0.915], [1.3, 0.735], [1.55, 0.53], [1.75, 0.3]];
/** Half width of her face seen from the front (eye distances), by eye distances below the eyes: as modelHalfWidth in faceOutline.js. */
export function herHalfWidth(y) {
  if (y <= ROWS[0][0]) return ROWS[0][1];
  for (let i = 1; i < ROWS.length; i++) if (y <= ROWS[i][0]) { const [a, p] = ROWS[i - 1], [b, q] = ROWS[i]; return p + ((q - p) * (y - a)) / (b - a); }
  return ROWS.at(-1)[1];
}
/** What the face model reads from pictures of her own head (the mean of seven views), as SHIPPED_READING is for the man: a picture of her changes nothing. */
export const HER_READING = Float64Array.from([
  0.28, -0.19, 0.79, -0.56, 0.89, 0.34, -1.97, 2.28, -0.96, 0.04, -0.41, -0.21, 2.42, -0.06, 0.69, -0.83, -0.51,
  -1.53, -1.21, 0.39, -0.17, 1.2, -1.07, 0.01, 0.03, -0.06, 0.75, -0.64, 0.06, 1.06, -0.86, 0.09, -0.62, 0.03,
  0.61, -0.11, -0.13, 0.02, -0.23, 0.47, 0.25, 0.28, 0.18, -0.1, 0.13, -0.03, -0.09, -0.38, 0.14, -0.06,
]);

// ---- the face model on her vertices ----
/** Reads face-map.bin (tools/make-female-face-map.mjs): for each vertex of her head the triangle of the man's head it lies in, how much of each corner, and its mirror image. */
export function parseFaceMap(buffer) {
  const n = new Uint32Array(buffer, 0, 1)[0];
  if (buffer.byteLength !== 4 + n * 20) throw new Error('the face map does not match its size');
  return { count: n, weights: new Float32Array(buffer, 4, n * 3), corners: new Uint16Array(buffer, 4 + n * 12, n * 3), mirror: new Uint16Array(buffer, 4 + n * 18, n) };
}
export async function loadFaceMap(url) {
  try { const r = await fetch(url); return r.ok ? parseFaceMap(await r.arrayBuffer()) : null; } catch { return null; }
}
/** The face model with its shapes on her vertices instead of the man's. */
export function faceModelForHer(model, map) {
  if (!model || !map) return null;
  const { K: shapes, head: N } = model, headId = new Float32Array(shapes * map.count * 3);
  for (let k = 0; k < shapes; k++) for (let i = 0; i < map.count; i++) for (let c = 0; c < 3; c++) {
    const w = map.weights[3 * i + c], from = 3 * (k * N + map.corners[3 * i + c]), to = 3 * (k * map.count + i);
    if (w) for (let a = 0; a < 3; a++) headId[to + a] += w * model.headId[from + a];
  }
  return { ...model, head: map.count, headId, headMirror: map.mirror };
}

// Dark tied-back hair in the stylized look: a soft light on the crown and a band across the tail, both in streaks along the strands. The hair runs to the
// tie at the back of the head, so there a streak is a direction seen from the tie; the tail hangs down from it, darker towards its tip. Places in the man's measures.
const TAIL = '(1.0 - smoothstep(-0.135, -0.115, vHeadP.z))', ON_HAIR = '(isEye ? 0.0 : 1.0 - bare)';
const TIED_SHINE = darkHairShine({ how: 'round', share: `${ON_HAIR} * (1.0 - ${TAIL})`, vary: '(0.45 + 1.1 * smoothstep(0.3, 0.75, reliefNoise(vec2(atan(vHeadP.x, vHeadP.y - 1.77) * 14.0, vHeadP.z * 9.0))))', most: 0.075 })
  + darkHairShine({ how: 'along', way: 'mat3(vEyeX, vEyeY, vEyeZ) * vec3(0.0, -1.0, -0.15)', share: `${ON_HAIR} * ${TAIL}`, vary: '(0.35 + 1.3 * smoothstep(0.3, 0.75, reliefNoise(vec2(vHeadP.x * 260.0, vHeadP.y * 7.0)))) * mix(0.15, 1.0, smoothstep(1.55, 1.67, vHeadP.y))', most: 0.17 });
const HAIR_AT = 'texture2D(skinMask, vMapUv).b';
/** @param hairGain uniform: what her painted hair is multiplied by @param shipped her skin colour in the picture @returns null without a renderer (tests): the shape still follows the photo */
export function createFemaleFace({ head, hair, model, textures, renderer, faceModel = null, faceMap = null, shipped, hairGain, roughness }) {
  const geometry = head.geometry, own = geometry.attributes.position.array.slice(), male = allToMale(own);
  const hairOwn = hair.geometry.attributes.position.array.slice(), hairMale = allToMale(hairOwn), hairUv = hair.geometry.attributes.uv;
  const at = new THREE.BufferAttribute(male.slice(), 3); // her head with the photo's proportions, in the man's measures
  const shapes = refineFaceModel(faceModelForHer(faceModel, faceMap), faceMap?.plan, head.geometry.attributes.position.array);
  addFitMorph(head, THREE); addFitMorph(hair, THREE);

  const eyes = eyeUniforms(FRAME.y - (0.8 * EYES_BETWEEN) / K);
  model.updateMatrixWorld(true);
  for (const [bone, key] of [['Bip01_REye', 'eyeCentreR'], ['Bip01_LEye', 'eyeCentreL']]) {
    const b = model.getObjectByName(bone);
    if (b) eyes[key].value.copy(head.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
  }
  const radii = [eyes.eyeCentreR.value, eyes.eyeCentreL.value].map((c) => eyeballRadius(own, geometry.attributes.uv.array, c.toArray()));
  eyes.eyeRadius.value = Math.min(...radii) > 0 ? (radii[0] + radii[1]) / 2 : 0;

  let painter = null;
  if (renderer && textures) {
    painter = createHeadPainter(renderer, head, textures, {
      position: at, shipped, uniforms: { hairGain },
      skin: /* glsl */`
        uniform vec3 hairGain;
        float ownHair(vec2 p) { return texture2D(mask, p).b; }
        vec3 skinAt(vec2 p) { vec3 c = texture2D(skin, p).rgb, m = texture2D(mask, p).rgb; return mix(toTone(c, tone, shipped, clamp(m.r / max(1.0 - m.b, 0.05), 0.0, 1.0)), c * hairGain, m.b); }`, // what is not hair at the hairline is skin: all of it takes the tone, or the picture's own pale skin shows there
    });
    head.material = new THREE.MeshStandardMaterial({ name: 'head', map: painter.texture, roughness });
    const f = (v) => v.toFixed(5);
    addEyes(head.material, painter, Object.assign(eyes, { skinMask: { value: textures.mask } }), {
      headAt: `vec3(position.x, position.y - ${f(FRAME.y)}, position.z - ${f(FRAME.z)}) * ${f(K)} + vec3(0.0, ${f(EYE_Y)}, ${f(FRAME.zMale)})`, hair: HAIR_AT, uniforms: 'uniform sampler2D skinMask;', calm: TIED_SHINE, lipShine: 0.9,
    });
    head.material.customProgramCacheKey = () => 'female-head-photo';
  }

  let photo = null, state = null, look = { tone: new THREE.Vector3(1, 1, 1), skin: '#ffffff' };
  /** Fits the 3D face model to the photo's points: how far her vertices move, in the man's measures. */
  function fitModel(faceMesh, oval) {
    if (!shapes) return { reason: 'the face model file could not be loaded' };
    const points = meshPoints(faceMesh);
    if (!points) return { reason: faceMesh ? 'the 3D points from the photo could not be read' : 'the photo has no 3D points: measure it again with the face outline set up' };
    const fit = fitFace(shapes, points), check = checkFit(fit);
    if (!check.ok) return { reason: check.reason };
    const moved = shapeDeltas(shapes, usedWeights(fit), 'head', male, { from: HER_READING }), trim = trimToOutline(male, moved, geometry.index.array, oval);
    if (trim) for (let i = 0; i < moved.length; i++) moved[i] += trim[i];
    return { moved, fit };
  }
  /** Puts the shape on the meshes: `now` = where the photo fit put each vertex, `more` = what the fit moves it by (both in the man's measures; null: as shipped). */
  function place(now, more, lashes = null) {
    const position = geometry.attributes.position;
    for (let i = 0; i < own.length; i++) position.array[i] = now ? own[i] + (now[i] - male[i]) / K : own[i];
    position.needsUpdate = true;
    if (!more) { setFitDeltas(head, null); setFitDeltas(hair, null); return; }
    setFitDeltas(head, more.map((v) => v / K));
    const total = Float32Array.from(male, (v, i) => now[i] - v + more[i]), moved = moveWithSkin(hairMale, skinMoves(male, total));
    // the lashes (a corner of the hair's picture) stay with the eyes, which do not move
    setFitDeltas(hair, Float32Array.from(moved, (v, i) => (isLash(hairUv, (i / 3) | 0) ? (lashes?.[i] ?? 0) / K : (v - hairMale[i]) / K)));
  }
  function repaint() {
    if (!painter) return;
    // as on the man (maleRig.js): the colour cast correction first, then what is left towards the skin swatch; sRGB gains, hence the power
    const cast = validGains(photo?.cast) ? photo.cast : [1, 1, 1], skinC = photo?.skinMedian ? tintHex(photo.skinMedian, cast) : null;
    const rest = skinC ? colorGains(hexToRgb(skinC), hexToRgb(look.skin), photo.match ?? 1).map((g) => g ** 2.2) : [1, 1, 1];
    const c = skinC && new THREE.Color(skinC);
    painter.paint({ makeup: ready?.paint, tone: look.tone, photo: photo?.texture ?? null, gain: rest.map((g, i) => g * cast[i]), photoSkin: c && new THREE.Vector3(c.r, c.g, c.b),
      facialPhoto: { none: 0, moustache: 1, beard: 2 }[photo?.baseline?.facial_hair] ?? 0, hardLight: photo?.hardLight ?? 0, sideLight: photo?.sideLight ?? 0 });
    eyes.eyePhoto.value = photo?.texture ?? null;
    eyes.eyesOn.value = photo ? 1 : 0;
    eyes.eyeSide.value = photo?.sideLight ?? 0;
    const bright = rest[0] * 0.3 + rest[1] * 0.5 + rest[2] * 0.2; // eyes keep their own colour: only the brightness follows the skin
    eyes.eyeGain.value.set(bright * cast[0], bright * cast[1], bright * cast[2]);
  }
  /** A ready face, as on the man (setReadyFace in maleRig.js). */
  let ready = null;
  const ownNormals = geometry.attributes.normal.array.slice();
  function setReady(face) { ready = face && shapes ? face : null; if (!photo) setPhoto(null); }
  function setPhoto(opts) {
    photo = opts?.texture && opts?.landmarks ? { ...opts } : null;
    state = null;
    eyes.mouthOn.value = 0; eyes.irisUnit.value = 0;
    at.array.set(male);
    if (photo) try { wear(opts); } catch { photo = state = null; at.array.set(male); eyes.mouthOn.value = 0; eyes.irisUnit.value = 0; } // unusable landmarks: her own face
    if (!photo) {
      const balls = [eyes.eyeCentreR.value, eyes.eyeCentreL.value].map((c) => toMale(c.x, c.y, c.z));
      const its = ready && onceFor(ready, `female ${male.length} ${balls}`, () => {
        const more = shapeDeltas(shapes, shapes.c0.map((v, k) => v + (ready.weights?.[k] ?? 0)), 'head', male), uv = geometry.attributes.uv;
        featureDeltas(male, ready.features, balls, (i) => inEyeUv(uv.getX(i), uv.getY(i))).forEach((v, i) => { more[i] += v; });
        return { more, lashes: featureDeltas(hairMale, ready.features, balls, () => false), normals: movedNormals(male, male.map((v, i) => v + more[i]), geometry.index.array, ownNormals) };
      });
      place(its ? male : null, its?.more ?? null, its?.lashes ?? null);
      geometry.attributes.normal.array.set(its?.normals ?? ownNormals);
    } else geometry.attributes.normal.array.set(ownNormals);
    geometry.attributes.normal.needsUpdate = true;
    at.needsUpdate = true;
    repaint();
  }
  function wear(opts) {
    const placed = placeLips(opts.lips, photo.landmarks);
    const landmarks = { ...refineEyesIn(photo.texture.image, photo.landmarks, opts.features), ...(placed && { mouth_right: placed.right, mouth_left: placed.left }) };
    const points = faceShape(landmarks, HER_POINTS), apart = Math.hypot(landmarks.left_eye[0] - landmarks.right_eye[0], landmarks.left_eye[1] - landmarks.right_eye[1]);
    const lift = landmarks.iris && eyes.eyeRadius.value ? apart * irisLift(landmarks.iris * (1 + EYE_MAGNIFY), (eyes.eyeRadius.value * K) / EYES_BETWEEN) : 0;
    const aimed = { ...landmarks, right_eye: [landmarks.right_eye[0], landmarks.right_eye[1] + lift], left_eye: [landmarks.left_eye[0], landmarks.left_eye[1] + lift] };
    const features = placeFeatures(opts.features, points, photo.landmarks, HER_FEATURES), names = [...LANDMARK_NAMES, ...Object.keys(features?.head ?? {})];
    if (features) { Object.assign(points, features.head); Object.assign(aimed, features.photo); }
    const warp = thinPlateWarp(names.map((n) => points[n]), names.map((n) => aimed[n]));
    reshape(at.array, male, points, HER_POINTS, HER_FEATURES);
    const now = at.array, shaped = fitModel(opts.faceMesh, opts.fit);
    state = shaped.moved ? { used: true, fit: shaped.fit } : { used: false, reason: shaped.reason };
    // without the face model the measured outline does what it can; the chin is planned from where the photo fit left it
    const plan = shaped.moved || !opts.fit ? null : planFit(opts.fit, (chinRow(now) ?? 0) - (chinRow(male) ?? 0), HER_OVAL);
    const more = shaped.moved ? Float32Array.from(now, (v, i) => male[i] + shaped.moved[i] - v) : fitDeltas(male, plan);
    if (opts.profile) {
      const there = now.map((v, i) => v + more[i]), side = planProfile(opts.profile, there, geometry.index.array, featurePairs(opts.features, points, features, male, there));
      if (side) for (let i = 0; i < more.length; i += 3) more[i + 2] += profileOffset(side, there[i], there[i + 1], there[i + 2]);
    }
    place(now, more);
    if (!painter) return;
    const shown = shaped.moved ? Float32Array.from({ length: at.count }, (_, i) => more[3 * i + 1] * chinZone(male[3 * i], male[3 * i + 1], male[3 * i + 2])) : photoLift(male, plan);
    let outline = AVERAGE_OUTLINE, lips = null;
    if (photo.skinMedian) {
      const { pixels, size } = readPhoto(renderer, photo.texture), skin = hexToRgb(photo.skinMedian);
      outline = measureOutline(pixels, size, landmarks, skin);
      photo.hardLight = measureHardLight(pixels, size, landmarks); photo.sideLight = measureSideLight(pixels, size, landmarks);
      lips = measureLips(pixels, size, landmarks, skin);
    }
    painter.aim({ ...fitOutline(warp, withFaceEdge(outline, opts.faceMesh), { between: EYES_BETWEEN, y: EYE_Y }, landmarks, HAIRLINE, herHalfWidth), eyeCentres: [aimed.right_eye, aimed.left_eye], brows: browsOf(opts.faceMesh, landmarks) }, (x, y, z, i) => shown[i]);
    mouthFromPhoto(eyes, geometry, at, landmarks, lips, placed);
    eyes.irisR.value.set(...landmarks.right_eye); eyes.irisL.value.set(...landmarks.left_eye);
    eyes.irisSize.value = landmarks.iris ?? IRIS_RADIUS;
    eyes.irisUnit.value = apart;
  }
  // the browser may drop all graphics memory: normal textures come back by themselves, the painted one has to be painted again
  if (painter) renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(repaint));

  return {
    eyes, painter, setPhoto, setReady, get photo() { return photo; }, faceShape: () => state,
    /** tone: linear RGB; skin: the same as hex */
    setLook(tone, skin) { look = { tone: tone.clone(), skin }; repaint(); },
    setMatch(v) { if (photo) { photo.match = v; repaint(); } },
    setCast(gains) { if (photo) { photo.cast = gains; repaint(); } },
  };
}
/** Lashes share a mesh and a picture with the loose hair. */
export const isLash = (uv, i) => uv.getX(i) > 0.74 && uv.getY(i) < 0.15;
