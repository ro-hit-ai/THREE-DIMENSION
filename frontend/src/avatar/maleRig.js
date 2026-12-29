// The realistic male body: Microsoft Rocketbox "Male_Adult_08" (MIT licence, see public/models/male08/LICENSE.md),
// converted by tools/convert-rocketbox.mjs. Same interface as styledRig.js, so gestures, blinking and lip sync are unchanged.
//
//   const assets = await loadMaleBody();                       // files in public/models/male08
//   const avatar = createAvatar(buildMaleRig(assets, { renderer }));
//
// Skin tone: a mask says where skin is in the textures; those parts are multiplied towards the wanted tone.
// Photo face: the head's nose and mouth move to the proportions of the photo (faceShape), then the picture is drawn from
// the front into a copy of the head texture, matched on five points (warp.js) and on the outline of the face and the
// hairline (faceOutline.js), so it covers the face from ear to ear and from hair to chin. The eyeballs show the photo's own eyes. A
// second, small texture has plain lids; it takes over while the eyes close, so a closed lid never shows an open eye.
// Head shape: six morph targets (face width, jaw, chin, eye spacing, mouth width, nose width; headShape.js) are driven by the spec.
// Hair: the shipped short hair (tinted to the wanted colour), medium wavy and swept-up built in code (hairStyles.js), or none.
// Facial hair (moustache, beard) is painted into the head texture. Clothes and body build are fixed as shipped.
// Figure: a man as shipped, or a woman made from him (female.js): her shape on the body and the head, her arms' bones moved in with it, and his
// shade of beard and short hair taken off the head's skin. Long hair (hairStyles.js, `hang`) lies on the body below the head and moves with the chest there.
import { refineEyesIn } from './findEyes.js';
import { createEyeTurner } from './eyeBones.js';
import { EYE_GLSL, IRIS_RADIUS, eyeballRadius, inEyeUv, irisLift, lidFollow } from './eyes.js';
import * as THREE from 'three';
import { applyMirror } from './faceMorphs.js';
import { colorGains, hexToRgb } from './faceCanvas.js';
import { AVERAGE_OUTLINE, fitOutline, withFaceEdge, measureHardLight, measureSideLight, measureOutline, modelHalfWidth } from './faceOutline.js';
import { morphWeights } from './faceMorphs.js';
import { createFaceBones, expressionOffsets, squintLid } from './faceBones.js';
import { createFingers } from './fingers.js';
import { BIPED, createRetarget, proxyJoints } from './retarget.js';
import { DEFAULT_SPEC, SHAPE_REACH, fullnessOf, normalizeSpec, shapeWeights } from './spec.js';
import { LENGTH_REACH, addShapeMorphs } from './headShape.js';
import { bodyDress } from './cloth.js';
import { LAYERS, createOutfit, planShades, printTexture } from './outfit.js';
import { DEFAULT_LOOK, WARDROBE, normalizeLook } from './wardrobe.js';
import { buildGlasses, planGlasses, sideFinder } from './glasses.js';
import { BRIDGE_Y, mirrorGlasses, mirrorItem } from './mirrorWear.js';
import { FEATURE_POINTS, featurePairs, placeFeatures, planProfile, profileOffset } from './faceProfile.js';
import { addFitMorph, chinRow, chinZone, earOffset, fitDeltas, photoLift, planEars, planFit, setFit, setFitDeltas, moveWithSkin, skinMoves, trimToOutline } from './headFit.js';
import { SHIPPED_READING, checkFit, fitFace, loadFaceModel, meshPoints, shapeDeltas, usedWeights } from './faceModel.js';
import { fitAffineRobust, invertAffine, measureLips, placeLips } from './mouthMap.js';
import { tintHex, validGains } from './colourCast.js';
import { hairFor, kindOf } from './hairAhead.js';
import { buildScalp, curveOf, hairHigher, hairTint, capGrow, scalpDarkness, fuzzOf, fuzzOnly, hangsOf, setPhotoStyle, PROCEDURAL_STYLES } from './hairStyles.js';
import { withHead } from './hairHang.js';
import { hairOver } from './hairOver.js';
import { FEMALE_FACE, movedNormals, planFemaleBody } from './female.js';
import { LOCKS } from './curls.js';
import { HIS_HAIR } from './herHair.js';
import { BEARD_GLSL, HAIR_BLEND, buildFuzz } from './hairFuzz.js';
import { HAIR_LIGHT, FALL_LIGHT, darkHairShine, RELIEF_GLSL, SKIN_DETAIL_GLSL, SKIN_LIGHT_GLSL, SKIN_OIL_GLSL, reliefFragment, skinScatter } from './surface.js';
import { refineFaceModel, roundBody } from './refine.js';
import { createBuild } from './build.js';
import { PAINT_GLSL, PAINT_UNIFORMS, faceOf, featureDeltas, onceFor } from './faces.js';
import { LANDMARK_NAMES, thinPlateWarp } from './warp.js';

export const MODEL_URL = '/models/male08/';
export const FACE_MODEL_URL = '/models/face-model/'; // the 3D face model fitted to the photo (faceModel.js)
// Average skin colour in the shipped textures (printed by tools/convert-rocketbox-textures.py).
const HEAD_SKIN = '#b27c5d', BODY_SKIN = '#ba846d';
// The five points on this face, from the front, in metres (measured on the model; its right is -x).
export const FACE_POINTS = {
  right_eye: [-0.0325, 1.6845], left_eye: [0.0325, 1.6845], nose: [0, 1.6517], mouth_right: [-0.0246, 1.6173], mouth_left: [0.0246, 1.6173],
};
const FACE_BOX = { u0: 0.2, u1: 0.8, v0: 0.3, v1: 0.95 }; // the front of the face in the head texture
const EYES_BETWEEN = FACE_POINTS.left_eye[0] * 2, EYE_Y = FACE_POINTS.left_eye[1];
const HAIR_DARK = [0.1, 0.28]; // photo brightness (share of the skin's, linear light) from which a dark pixel above the eyes is hair and from which it is skin
const PHOTO_LIGHT = 0.1; // share of the photo that shows without scene light (0.3 made the face paler than the neck next to it)
const PHOTO_SHARP_BIAS = 0.5, PHOTO_SHARPEN = 0.3; // see the main photo lookup in the painter shader
const CHEEK_END = [0.56, 0.94]; // vEdge range over which the photo fades out on the cheeks and jaw (the grey block on the cheek in side views was the photo stretched there)
const STUBBLE_STRENGTH = 0.75; // share of the facial hair strokes that stubble uses (see growStubble in the painter shader)
const EYE_LIGHT = 0.04, EYE_CONTRAST = 1.0; // the eyeball is the one place where the photo's own brightness must show: whites that read grey make the eyes look dead
/** The shipped head has the edge of its painted hair modelled as a step across the forehead, 3 to 6 mm deep. Its lower row of points comes forward, so a high hairline or a bald head shows a round forehead. */
export function smoothForehead(geometry) {
  if (geometry.userData.forehead) return; geometry.userData.forehead = true; // once: it is done before the edges are split (loadMaleBody) and asked for again when the body is built
  const { position, normal } = geometry.attributes, moved = [];
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    if (z > 0.09 && x < 0.045 && y > 1.7505 && y < 1.7585) position.setZ(i, z + (x < 0.02 ? 0.0055 : x < 0.035 ? 0.006 : 0.0025));
    if (z > 0.08 && x < 0.05 && y > 1.735 && y < 1.785) moved.push(i);
  }
  const round = geometry.clone(); round.computeVertexNormals();
  for (const i of moved) { // both halves of the head meet at x = 0
    const n = new THREE.Vector3().fromBufferAttribute(round.attributes.normal, i); if (Math.abs(position.getX(i)) < 1e-4) n.x = 0; n.normalize(); normal.setXYZ(i, n.x, n.y, n.z);
  }
  position.needsUpdate = normal.needsUpdate = true;
}
export const NECK_LIGHT = 0.14; // the same for the bare skin of the body, so the neck under a lit face is not a dark band
const JAW = 0.6; // jawOpen = 1 drops this chin 1.9 cm

const linear = (hex) => new THREE.Color(hex); // three.js converts sRGB hex to linear
const vec = (hex) => { const c = linear(hex); return new THREE.Vector3(c.r, c.g, c.b); };
/**
 * Moves shipped skin to the wanted tone. Lighter tones keep less of the texture's contrast, and a pixel that would get
 * too bright is dimmed as a whole: cutting off only its red would turn pale skin green.
 */
export const SKIN_GLSL = /* glsl */`
  vec3 toTone(vec3 c, vec3 tone, vec3 shipped, float amount) {
    float lighter = clamp(dot(tone, vec3(0.33)) / dot(shipped, vec3(0.33)) - 1.0, 0.0, 1.0);
    vec3 t = tone * pow(c / shipped, vec3(1.0 - 0.45 * lighter));
    t /= max(1.0, max(t.r, max(t.g, t.b)) / 0.95);
    return mix(c, t, amount);
  }`;

// "Think" with the hand under the chin. The shared gesture is made for the simple body; here it folded the arm into the chest.
const THINK_ARM = { shoulder: [-0.56, 0.67, 0], elbow: [-2.19, 0, 0], wrist: [-0.2, 0, 0] }; // worked out from this body's arm lengths
export const THINK = {
  think(t, ctx) {
    const tilt = Math.sin((Math.PI * 2 * t) / 3) * (ctx.reduced ? 0.3 : 1);
    return {
      rot: {
        shoulder_r: THINK_ARM.shoulder, elbow_r: THINK_ARM.elbow, wrist_r: THINK_ARM.wrist,
        spine: [0.04, 0.04, 0], neck: [0.04, 0, 0.03], head: [0.06, 0.1 + 0.04 * tilt, 0.05 + 0.03 * tilt],
      },
    };
  },
};

export async function loadMaleBody(url = MODEL_URL, faceUrl = FACE_MODEL_URL) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new THREE.TextureLoader();
  const texture = async (name, color = true) => {
    const t = await loader.loadAsync(url + name);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.name = name;
    t.anisotropy = 4;
    return t;
  };
  const [gltf, head, body, hair, mask, faceModel] = await Promise.all([
    new GLTFLoader().loadAsync(`${url}male08.glb`), texture('head.webp'), texture('body.webp'), texture('hair.webp'), texture('skin-mask.png', false),
    loadFaceModel(faceUrl), // null when it cannot be had: the head keeps the outline fit
  ]);
  const plan = roundBody(gltf.scene, smoothForehead);
  return { model: gltf.scene, textures: { head, body, hair, mask }, faceModel: refineFaceModel(faceModel, plan, gltf.scene.getObjectByName('head').geometry.attributes.position.array) };
}

/**
 * Where nose and mouth go so the head has the proportions of the photo. Eyes stay put. Sides are kept equal (a slightly
 * turned head in the photo must not bend the face) and the change is limited, so odd landmarks cannot distort the head.
 */
export function faceShape(lm, own = FACE_POINTS) {
  const [re, le] = [lm.right_eye, lm.left_eye], apart = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const k = EYES_BETWEEN / apart, eyeV = (re[1] + le[1]) / 2; // metres per picture unit
  const near = (v, want, by) => Math.max(want - by, Math.min(want + by, v));
  const noseY = near(EYE_Y - (lm.nose[1] - eyeV) * k, own.nose[1], 0.009);
  const mouthY = near(EYE_Y - ((lm.mouth_right[1] + lm.mouth_left[1]) / 2 - eyeV) * k, own.mouth_left[1], 0.009);
  const half = near((Math.abs(lm.mouth_left[0] - lm.mouth_right[0]) / 2) * k, own.mouth_left[0], 0.006);
  if (![noseY, mouthY, half].every(Number.isFinite)) throw new Error('unusable landmarks');
  return { right_eye: own.right_eye, left_eye: own.left_eye, nose: [0, noseY], mouth_right: [-half, mouthY], mouth_left: [half, mouthY] };
}

/** Whether a vertex of the head belongs to an eyeball: their place in the texture. */
const onEyeball = (uv, i) => uv.getX(i) > 0.19 && uv.getX(i) < 0.36 && uv.getY(i) < 0.17;
/**
 * Where a point of an eyeball looks sideways in the photo: straight from the iris, at the photo's own scale. The warp that lays the photo on the face squeezes the picture
 * beside the far eye of a turned head, and its iris came out as wide as the eye. x: metres from the middle of the face.
 */
export function eyeballU(x, eyeCentres, unit) {
  const c = eyeCentres?.[x < 0 ? 0 : 1];
  return c ? c[0] + ((x - (Math.sign(x) * EYES_BETWEEN) / 2) / EYES_BETWEEN) * unit : null;
}
export const EYE_MAGNIFY = 0.1, EYE_REACH = [0.2, 0.6]; // the eyes show this much larger than in the photo, fading out over EYE_REACH (in eye distances)
/** Where in the photo a point near an eye is looked up: pulled towards the eye's centre, so the eye comes out larger on the face. */
export function magnifyEyes(u, v, centres, unit, gain = EYE_MAGNIFY) {
  if (!centres || !(unit > 0)) return [u, v];
  for (const c of centres) {
    const d = Math.hypot(u - c[0], v - c[1]) / unit, t = Math.max(0, Math.min(1, (d - EYE_REACH[0]) / (EYE_REACH[1] - EYE_REACH[0])));
    const w = 1 - t * t * (3 - 2 * t);
    if (w > 0) { const k = 1 / (1 + gain * w); return [c[0] + (u - c[0]) * k, c[1] + (v - c[1]) * k]; }
  }
  return [u, v];
}
/** Speech opens the mouth only a little most of the time (the envelope sits around 0.2-0.5): a curve so that it still shows as a gap with teeth. */
export const mouthSpeech = (open) => { const o = Math.max(0, Math.min(1, open)); return Math.min(1, 1.5 * o ** 0.6); };
/** How much of the asked width the photo's lips take on: the whole of it would pull the skin round them out of shape. */
export const mouthWidth = (f) => 1 + (Math.max(0.6, Math.min(1.25, f)) - 1) * (f < 1 ? 0.85 : 0.5);
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Moves the front of the face from the shipped proportions to `points`, fading to nothing towards ears, neck and skull. `own`, `features`: where they are on this head. */
export function reshape(positions, original, points, own = FACE_POINTS, features = FEATURE_POINTS) {
  const names = points && [...LANDMARK_NAMES, ...Object.keys(features).filter((n) => points[n])];
  const move = points && thinPlateWarp(names.map((n) => own[n] ?? features[n]), names.map((n) => points[n]));
  for (let i = 0; i < original.length; i += 3) {
    const x = original[i], y = original[i + 1], z = original[i + 2];
    let dx = 0, dy = 0;
    if (move) {
      const w = (1 - ramp(0.6, 1, Math.hypot(x / 0.072, (y - 1.635) / 0.09))) * ramp(0.02, 0.075, z);
      if (w > 0) { const [a, b] = move(x, y); dx = (a - x) * w; dy = (b - y) * w; }
    }
    positions[i] = x + dx; positions[i + 1] = y + dy; positions[i + 2] = z;
  }
}

const vertexShader = /* glsl */`
  attribute vec2 photoUv, photoTwin; attribute float photoEdge; varying vec2 vPhoto, vTwin, vTex, vAt; varying vec3 vN; varying float vEdge, vDepth;
  void main() { vEdge = photoEdge; vDepth = position.z; vAt = position.xy; vPhoto = photoUv; vTwin = photoTwin; vTex = uv; vN = normal; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const NEAR_FROM = '0.40'; // where the tone match to the head's skin starts (vEdge); earlier on a photo with strong light falloff
const JAW_EDGE_FROM = 0.55, JAW_EDGE_LIFT = 0.85; // see the jaw-edge lift in the painter shader
const SIDE_EDGE_FROM = 0.78, SIDE_EDGE_LIFT = 1, SIDE_EDGE_SKIN = 0.95; // the same for the temple: brow tail and eye-corner lines near the outline (see the painter shader)
// The man's own skin, from his head picture. A head with a picture of its own (femaleFace.js) brings its own skinAt and ownHair.
const MALE_SKIN_GLSL = /* glsl */`
  // The shipped head has brown hair painted on its scalp: it takes the chosen hair colour, and a bald head has skin there.
  // Under a person's photo and hair the sides of the shipped head must not bring its own man along: his sideburns, cropped hair, the hair on his neck and the shade of his
  // beard. Beside the face everything is plain skin in one tone with the pores of his cheek; on the jaw and neck his skin stays, without its shade.
  vec3 cleanAt(vec2 p, vec3 c) {
    vec2 at = vec2(abs(p.x - 0.5), 1.0 - p.y);
    float ear = 1.0 - smoothstep(0.8, 1.15, length((at - vec2(0.262, 0.36)) / vec2(0.036, 0.066)));
    float other = 1.0 - smoothstep(0.58, 0.66, at.y); // further down the picture: mouth, eyes, and the end of the neck
    vec2 tile = abs(fract(at / 0.09) * 2.0 - 1.0) * 0.045, patchAt = vec2(0.405 - tile.x, 1.0 - (0.325 + tile.y)); // a clean piece of cheek, mirrored on
    vec3 pores = texture2D(skin, patchAt).rgb / max(texture2D(skin, patchAt, 2.5).rgb, vec3(0.02));
    vec3 own = c / max(toTone(texture2D(skin, p, 5.5).rgb, tone, shipped, 1.0), vec3(0.02)); // his skin without its shade
    float beside = smoothstep(0.135, 0.165, at.x) * (1.0 - ear), below = smoothstep(0.43, 0.47, at.y) * (1.0 - ear);
    // a woman: his shade of beard and stubble on the front of the lower face goes too (the lips stay)
    float lips = 1.0 - smoothstep(0.8, 1.25, length((at - vec2(0.0, 0.402)) / vec2(0.062, 0.02)));
    float front = female ? (1.0 - smoothstep(0.12, 0.16, at.x)) * smoothstep(0.345, 0.375, at.y) * (1.0 - lips) * (1.0 - ear) : 0.0;
    beside = max(beside, front);
    vec3 flat_ = tone * clamp(mix(own, mix(vec3(1.0), pores, 0.7), beside), vec3(0.8), vec3(1.15));
    return mix(c, flat_, max(beside, below) * other);
  }
  vec3 skinAt(vec2 p) {
    vec3 c = toTone(texture2D(skin, p).rgb, tone, shipped, texture2D(mask, p).r);
    if (clean) c = cleanAt(p, c);
    vec2 at = vec2(abs(p.x - 0.5), 1.0 - p.y); // the places below are those of the shipped head picture: from the middle, from the top
    float ear = 1.0 - smoothstep(0.8, 1.15, length((at - vec2(0.262, 0.36)) / vec2(0.036, 0.066)));
    c = mix(c, tone * dot(c, vec3(0.33)) / max(dot(tone, vec3(0.33)), 1e-4), 0.75 * ear); // the shipped ears are much redder than the rest of the head
    if (clean && !(bald && female && !usePhoto)) return c; // a woman without a photo: the hair painted on the top of his head goes, or a bald head keeps a patch of it
    float scalp = max(smoothstep(bald ? 0.132 : 0.155, bald ? 0.15 : 0.17, at.x), 1.0 - smoothstep(0.15, 0.165, at.y)) * (1.0 - smoothstep(0.52, 0.55, at.y));
    scalp *= smoothstep(0.85, 1.15, length((at - vec2(0.262, 0.36)) / vec2(0.036, 0.066))); // not the ears
    float hair = scalp * (1.0 - smoothstep(bald ? 0.5 : 0.24, bald ? 0.93 : 0.62, dot(texture2D(skin, p, bald ? 4.5 : 3.0).rgb, vec3(0.33)) / dot(shipped, vec3(0.33))));
    if (bald) { // the colour of his own forehead, going over into his skin without an edge
      vec3 brow = toTone(texture2D(skin, vec2(0.5, 0.79), 5.0).rgb, tone, shipped, 1.0), beside = toTone(texture2D(skin, vec2(0.5 + sign(p.x - 0.5) * 0.1, 0.77), 5.0).rgb, tone, shipped, 1.0);
      float edge = max(smoothstep(0.105, 0.15, at.x), 1.0 - smoothstep(0.15, 0.19, at.y)) * (1.0 - smoothstep(0.50, 0.57, at.y)) * smoothstep(0.85, 1.15, length((at - vec2(0.262, 0.36)) / vec2(0.036, 0.066)));
      return mix(c, mix(brow, beside, smoothstep(0.03, 0.12, at.x)) * (0.97 + 0.05 * hash(floor(p * 1500.0))), edge);
    }
    return mix(c, texture2D(skin, p).rgb * clamp(hairTone / vec3(0.024, 0.0137, 0.0103), 0.12, 5.0), hair); // from the picture itself: on light skin the toned colour made this hair pale
  }
  float ownHair(vec2 p) { return 0.0; } // where the photo must not go: his hair is an object of its own
`;
const fragmentShader = (ownSkin) => /* glsl */`
  uniform sampler2D skin, mask, photo; uniform vec3 tone, shipped, gain, photoSkin, hairTone; uniform vec4 box; uniform vec2 eye; uniform float top, facial, facialPhoto, eyeV, eyeUnit, chin; uniform vec3 browLine[10]; uniform bool browsKnown, usePhoto, plainLids, facePass, bald, clean, female; uniform float hardLight;
  varying vec2 vPhoto, vTwin, vTex, vAt; varying vec3 vN; varying float vEdge, vDepth; // vTwin: the same place on the other half of the face
  ${SKIN_GLSL}
  ${BEARD_GLSL}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  ${ownSkin}
  ${PAINT_GLSL}
  // Where moustache and beard grow, in eye distances from the middle (x) and down from the eyes (y). 0..1, soft edges, the lips left free.
  float moustacheZone(vec2 at) {
    return smoothstep(0.55, 0.68, at.y) * (1.0 - smoothstep(0.86, 0.98, at.y)) * (1.0 - smoothstep(0.36, 0.52, at.x));
  }
  float beardZone(vec2 at) {
    // a full beard: the moustache, the chin and the jaw, rising along the cheeks to a sideburn in front of the ear; the lips left free
    float cheekTop = mix(1.0, 0.66, smoothstep(0.35, 0.9, at.x));
    float jaw = smoothstep(cheekTop, cheekTop + 0.25, at.y) * (1.0 - smoothstep(1.62, 1.85, at.y)) * (1.0 - smoothstep(0.95, 1.1, at.x));
    float lips = 1.0 - smoothstep(0.0, 1.0, length((at - vec2(0.0, 1.06)) / vec2(0.42, 0.12)));
    return clamp(max(jaw, moustacheZone(at)), 0.0, 1.0) * (1.0 - lips);
  }
  // The moustache that is painted when the photo has none: from the middle outwards and down, thinner at the ends, with a small gap under the nose.
  float moustacheShape(vec2 at) {
    float mid = 0.845 + 0.02 * (1.0 - smoothstep(0.0, 0.1, at.x)) + 0.21 * smoothstep(0.16, 0.6, at.x), half_ = mix(0.085, 0.035, smoothstep(0.12, 0.58, at.x)) * mix(0.72, 1.0, smoothstep(0.0, 0.09, at.x));
    return (1.0 - smoothstep(half_ * 0.55, half_ * 1.35, abs(at.y - mid))) * (1.0 - smoothstep(0.46, 0.6, at.x)) * mix(0.7, 0.92, smoothstep(0.0, 0.12, at.x));
  }
  // A full beard with it: beside the mouth it goes down into the jaw, and under the lip there is a little skin on each side of the middle.
  float beardShape(vec2 at) {
    float low = 1.24 - 0.02 * at.x + 0.1 * smoothstep(0.1, 0.24, at.x) * (1.0 - smoothstep(0.3, 0.42, at.x)), cheek = mix(low, 0.68, smoothstep(0.42, 1.0, at.x));
    float jaw = smoothstep(cheek - 0.06, cheek + 0.2, at.y) * (1.0 - smoothstep(1.62, 1.85, at.y)) * (1.0 - smoothstep(0.95, 1.1, at.x));
    float beside = smoothstep(0.4, 0.5, at.x) * (1.0 - smoothstep(0.56, 0.68, at.x)) * smoothstep(0.92, 1.04, at.y) * (1.0 - smoothstep(1.3, 1.5, at.y)) * 0.85;
    float lips = 1.0 - smoothstep(0.6, 1.0, length((at - vec2(0.0, 1.06)) / vec2(0.43, 0.125)));
    return clamp(max(max(jaw, beside), moustacheShape(at)), 0.0, 1.0) * (1.0 - lips);
  }
  // One layer of short painted hairs growing along way: how much hair is here, 0..1. thick: how many of them there are.
  float beardHairs(vec2 uv, vec2 way, float seed, float thick) {
    vec2 q = vec2(dot(uv, vec2(way.y, -way.x)) * 620.0, dot(uv, way) * 120.0);
    float col = floor(q.x); q.y += 7.0 * hash(vec2(col, seed));
    vec2 id = vec2(col, floor(q.y)); float r = hash(id + seed), along = fract(q.y);
    float off = abs(fract(q.x) - 0.5 - 0.25 * (hash(id + seed + 5.0) - 0.5));
    return step(r, thick) * (1.0 - smoothstep(0.18, 0.46, off)) * smoothstep(0.0, 0.2, along) * (1.0 - smoothstep(0.55, 1.0, along));
  }
  // stubble: from below the nose over the cheeks, jaw and chin, the lips left free
  float stubbleZone(vec2 at) {
    float lips = 1.0 - smoothstep(0.0, 1.0, length((at - vec2(0.0, 1.06)) / vec2(0.42, 0.12)));
    return smoothstep(0.5, 0.8, at.y) * (1.0 - smoothstep(1.75, 1.95, at.y)) * (1.0 - smoothstep(0.45, 0.98, at.x + 0.12 * max(at.y - 1.0, 0.0))) * (1.0 - lips);
  }
  uniform float sideLight, beardDensity;
  float borrowed = 0.0; // share taken from the other half of the face, see below
  vec3 photoAt(float blur) { return mix(texture2D(photo, vec2(vPhoto.x, 1.0 - vPhoto.y), blur).rgb, texture2D(photo, vec2(vTwin.x, 1.0 - vTwin.y), blur).rgb, borrowed); }
  void main() {
    vec3 base = skinAt(vTex);
    if (paintOn > 0.0 && !usePhoto) base = paintFace(vTex, base);
    float shown = 0.0; // how much photo is here, kept in the alpha channel for the light below
    vec2 atFace = vec2(abs(vAt.x), eye.y - vAt.y) / (2.0 * eye.x);
    float frontOnly = smoothstep(0.0, 0.03, vDepth) * smoothstep(-0.2, 0.1, normalize(vN).z);
    float beardSide = smoothstep(0.0, 0.03, vDepth) * smoothstep(-0.75, -0.25, normalize(vN).z);
    float growMoustache = (facial > 0.8 && facial > facialPhoto ? moustacheShape(atFace) : 0.0), growBeard = (facial > 1.5 ? mix(smoothstep(-0.005, 0.007, beardInside(vec3(abs(vAt.x), vAt.y, vDepth))), (facialPhoto > 1.5 ? beardZone(atFace) : beardShape(atFace)), smoothstep(0.085, 0.105, vDepth)) * beardSide : 0.0); // a beard goes round the jaw, so it is not cut off at the front like the rest
    float growStubble = (facial > 0.4 && facial < 0.8 && facialPhoto < 0.5) ? stubbleZone(atFace) * ${STUBBLE_STRENGTH.toFixed(2)} : 0.0; // stubble: thin strokes over the whole lower face
    float grow = max(max(growMoustache, growStubble) * frontOnly, growBeard);
    if (facePass && !usePhoto && grow < 0.01) discard; // the face pass without a photo only adds facial hair; the plain pass paints everything
    if (usePhoto) {
      if (vTex.x < box.x || vTex.x > box.y || vTex.y < box.z || vTex.y > box.w) discard;
      if (vPhoto.x < 0.0 || vPhoto.x > 1.0 || vPhoto.y < 0.0 || vPhoto.y > 1.0) discard;
      vec2 pq = vec2(vPhoto.x, 1.0 - vPhoto.y);
      // A lamp from the side leaves a hard shadow beside the nose and the mouth, too dark to be lifted: it only turned into a stain. A face is nearly the same on both
      // sides, so where the shaded half is much darker than the same place on the lit half, the lit half is shown. Around the eye (with its brow) only when the light is really hard; the same goes for the eyeball (addEyes).
      if (sideLight != 0.0 && vTwin.x > 0.0 && vTwin.x < 1.0 && vTwin.y > 0.0 && vTwin.y < 1.0) {
        float down = (eye.y - vAt.y) / (2.0 * eye.x), own = dot(photoAt(3.5), vec3(0.33)), twin = dot(texture2D(photo, vec2(vTwin.x, 1.0 - vTwin.y), 3.5).rgb, vec3(0.33));
        borrowed = smoothstep(0.1, 0.4, abs(sideLight)) * smoothstep(0.0, 0.06, vAt.x * sign(sideLight) / (2.0 * eye.x)) * (1.0 - smoothstep(0.5, 0.8, own / max(twin, 0.005)))
          * max(smoothstep(0.55, 0.85, abs(sideLight)), max(smoothstep(0.16, 0.28, down), 1.0 - smoothstep(-0.65, -0.52, down)));
      }
      vec4 p = vec4(photoAt(-${PHOTO_SHARP_BIAS.toFixed(2)}), 1.0); // the photo is drawn smaller than it is: a plain lookup blurs brows and lashes
      p.rgb = clamp(p.rgb + (p.rgb - photoAt(1.5)) * ${PHOTO_SHARPEN.toFixed(2)}, 0.0, 1.0); // a little unsharp mask on top
      // place on the face in eye distances: x from the middle, y down from the eyes
      vec2 at = vec2(abs(vAt.x), eye.y - vAt.y) / (2.0 * eye.x);
      float facing = normalize(vN).z;
      float keepBeard = (facialPhoto > 1.5 && facial >= facialPhoto) ? beardZone(at) : 0.0; // a beard the photo has and the choice keeps: grey hairs are not the wall behind, its dark edge is not a seam
      float inBeard = keepBeard * (1.0 - smoothstep(0.8, 0.95, vEdge));
      // the whole face: to its outline, up to the hairline, down under the chin; a soft end everywhere
      // (how far back it goes is a depth in metres: the cheeks to just before the ears, at the chin only the chin, not the neck)
      float back = mix(0.015, 0.085, smoothstep(1.2, 1.7, at.y));
      // no hair of the photo above the forehead (bald, or a cut with its own high hairline): the end of the photo is in plain sight, so it fades over most of the forehead
      float openTop = bald && !clean ? 1.0 : 0.0, fadeTop = mix(0.12, 0.55, openTop);
      float cover = smoothstep(back, back + mix(0.045, 0.02, smoothstep(1.2, 1.7, at.y)), vDepth) * smoothstep(0.05, 0.45, facing) * (1.0 - smoothstep(top - fadeTop, top - 0.05 * openTop, -at.y));
      // nothing past the outline of the face (it would only repeat the edge colour as streaks over the side of the head),
      // and nothing on the underside of the chin (that is where the photo shows collar, shirt or background)
      cover *= (1.0 - smoothstep(0.97, 1.1, vEdge)) * (1.0 - smoothstep(1.85, 2.1, at.y));
      cover *= 1.0 - smoothstep(${CHEEK_END[0].toFixed(2)}, ${CHEEK_END[1].toFixed(2)}, vEdge - 0.14 * keepBeard + 0.24 * (1.0 - keepBeard) * smoothstep(0.9, 1.25, at.y)) * smoothstep(0.35, 0.65, at.y); // the cheeks end earlier (a beard a little later): near their outline the photo is only a stretched smear;
      // along the jaw of a face without a beard earlier still: there the photo holds the jaw's own edge and the wall behind it, which look like scratches
      // below the chin of the PERSON (found in the photo) there is neck, collar or shirt: the model's longer chin gets plain skin there
      float downPhoto = (vPhoto.y - eyeV) / max(eyeUnit, 0.01);
      cover *= 1.0 - smoothstep(chin - 0.12, chin + 0.02, downPhoto);
      // near the outline a pixel may still be what is behind the person: skin is warm; pale, grey, green or blue is not skin
      // (judged on a blurred copy, so the cut is soft)
      float light = dot(p.rgb, vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01);
      vec3 b = photoAt(4.0);
      float blurLight = dot(b, vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01);
      float warm = smoothstep(0.22, 0.45, (b.r - b.b) / max(b.r, 0.001)) * smoothstep(0.0, 0.12, (b.r - b.g) / max(b.r, 0.001));
      float behind = smoothstep(0.35, 0.6, blurLight) * (1.0 - warm * (1.0 - smoothstep(1.7, 2.4, blurLight)));
      cover *= 1.0 - (1.0 - inBeard) * behind * max(smoothstep(0.75, 0.9, vEdge), smoothstep(1.5, 1.8, at.y));
      // a bright, colourless pixel near the side or low on the face is the sky or wall behind the person (backlit photos halo into the beard edge)
      float colourless = 1.0 - smoothstep(0.16, 0.34, (p.r - p.b) / max(p.r, 0.001));
      cover *= 1.0 - (1.0 - inBeard) * colourless * smoothstep(mix(0.15, 0.45, keepBeard), mix(0.4, 0.8, keepBeard), light) * max(smoothstep(0.45, 0.75, vEdge), smoothstep(0.9, 1.3, at.y));
      // Dark is beard, sideburns and lashes below the eye line. Above it only a brow is wanted, not hair: a brow has skin
      // above it, hair has more hair (look a fifth of an eye distance higher; eyes are 0.345 apart in the crop).
      vec4 above = texture2D(photo, vec2(vPhoto.x, 1.0 - (vPhoto.y - 0.07)));
      float brows = smoothstep(0.35, 0.6, dot(above.rgb, vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01))
        * smoothstep(-0.62, -0.5, at.y - 0.12 * smoothstep(0.6, 1.0, at.x)) * (1.0 - smoothstep(0.85, 0.97, vEdge)); // up to the tail of the brow
      // The skin above a brow may lie in shade, or hair may hang beside it, and then the brow itself was taken for hair. Where the landmark model found
      // the brows they always stay, and so does what lies below them: the shade of the eye socket is no hair either (cut out, it looked like a crease).
      float browHere = 0.0; // on a brow itself
      if (browsKnown) for (int i = 0; i < 9; i++) {
        vec3 A = browLine[i], B = browLine[i + 1];
        float t = clamp(dot(vPhoto - A.xy, B.xy - A.xy) / max(dot(B.xy - A.xy, B.xy - A.xy), 1e-8), 0.0, 1.0);
        if (i != 4) browHere = max(browHere, 1.0 - smoothstep(0.03, 0.09, (distance(vPhoto, mix(A.xy, B.xy, t)) - mix(A.z, B.z, t)) / max(eyeUnit, 0.01))); // 4: between the brows
        float across = clamp((vPhoto.x - A.x) / max(B.x - A.x, 1e-5), 0.0, 1.0); // straight above this point: the points run from left to right
        vec2 off = (vPhoto - mix(A.xy, B.xy, across)) / max(eyeUnit, 0.01);
        brows = max(brows, smoothstep(0.0, 0.05, off.y) * (1.0 - smoothstep(0.03, 0.12, abs(off.x))));
      }
      brows = max(brows, browHere);
      float darkWanted = max(1.0 - smoothstep(0.1, 0.2, -at.y), brows);
      // facial hair the photo shows is removed where the choice does not have it
      // the photo is shown as it is; hair is only lifted out where the choice is LESS than what the photo has
      float dropMoustache = (facial < 0.8 && facialPhoto > 0.5) ? 1.0 : 0.0, dropBeard = (facial < 1.5 && facialPhoto > 1.5) ? 1.0 : 0.0;
      float unwanted = max(moustacheZone(at) * dropMoustache, beardZone(at) * dropBeard);
      float unwantedHere = unwanted;
      vec3 plain = photoSkin * mix(1.0, 0.8, smoothstep(0.3, 0.9, -at.y)); // the forehead is usually a little darker than the cheeks
      // Above the eye line, dark hair (fringe, sideburns) becomes plain skin. Shaded skin (forehead under the hair) is much brighter than hair, so the cut is
      // low: only pixels well under the skin's brightness count as hair (0.35..0.65 turned half of a shaded forehead into flat patches).
      float edgeNear = smoothstep(0.8, 0.95, vEdge) * (1.0 - hardLight); // near the outline hair and shadow are really there: the strict cut stays
      // (judged on a slightly blurred copy: pore by pore, a shaded temple broke up into light and dark speckles)
      float softLight = dot(photoAt(3.5), vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01);
      // the edge of a lock of hair: its blur is half skin and passed as skin, which left a thin dark line like a scratch. Beside hair each pixel is judged by itself as well
      float wideLight = dot(photoAt(5.0), vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01);
      softLight = min(softLight, mix(softLight, 0.45 * light, 1.0 - smoothstep(0.45, 0.8, wideLight)));
      p.rgb = mix(plain, p.rgb, mix(darkWanted, 1.0, smoothstep(mix(${HAIR_DARK[0].toFixed(2)}, 0.35, edgeNear) * (1.0 - 0.8 * hardLight), mix(${HAIR_DARK[1].toFixed(2)}, 0.65, edgeNear) * (1.0 - 0.75 * hardLight), softLight))); // unwanted hair becomes plain skin
      // a single strand of hair across the forehead: a thin line much darker than the skin around it. Above the brows nothing thin and dark belongs to the face
      if (browsKnown) {
        vec3 around = photoAt(4.0);
        float strandHere = (1.0 - smoothstep(0.7, 0.92, dot(p.rgb, vec3(0.33)) / max(dot(around, vec3(0.33)), 0.01))) * (1.0 - brows) * smoothstep(0.2, 0.3, -at.y);
        p.rgb = mix(p.rgb, max(around, 0.6 * plain), strandHere);
      }
      // facial hair the choice does not have: only what is really dark goes (a shadow under the chin is not hair)
      p.rgb = mix(p.rgb, photoSkin * 0.9, unwantedHere * (1.0 - smoothstep(0.3, 0.55, light)));
      // the picture brings its own brows: cover the shipped ones with skin from the forehead above them
      vec2 toEye = vec2(abs(vAt.x), vAt.y) - eye;
      float brow = 1.0 - smoothstep(0.7, 1.0, length((toEye - vec2(0.003, 0.0175)) / vec2(0.034, 0.013)));
      base = mix(base, skinAt(vTex + vec2(0.0, 0.055)), brow * step(0.0, normalize(vN).z));
      if (plainLids) cover *= smoothstep(0.8, 1.35, length(toEye / vec2(0.02, 0.0095)));
      // A thin dark line along the jaw (the beard edge, a jaw shadow) lands on the model's own jaw ridge and reads as a scratch or seam. At the lower outline only,
      // dark detail is lifted towards the local skin colour (never above the skin's own brightness, never lowered), so the soft beard stays but the thin edge goes.
      float jawEdge = (1.0 - keepBeard) * smoothstep(${JAW_EDGE_FROM.toFixed(2)}, ${(JAW_EDGE_FROM + 0.2).toFixed(2)}, vEdge) * smoothstep(0.8, 1.15, at.y);
      jawEdge = max(jawEdge, facialPhoto < 1.5 ? smoothstep(1.42, 1.62, at.y) : 0.0); // and round the chin, where a shadow or a collar leaves dark spots
      vec3 localSkin = min(photoAt(3.0), photoSkin);
      p.rgb = mix(p.rgb, max(p.rgb, localSkin), jawEdge * ${JAW_EDGE_LIFT.toFixed(2)});
      // The same at the temple (from the brows down to the cheeks): the tail of the brow and the lines at the corner of the eye run to the outline of the patch, and where the head
      // turns away they are dragged into a long dark streak in 3/4 and side views. Near the outline only, dark detail goes to the local skin colour; the middle of the face is untouched.
      float eyeHere = browsKnown ? 1.0 - smoothstep(0.34, 0.5, length((vec2(abs(vPhoto.x - 0.5 * (browLine[4].x + browLine[5].x)), vPhoto.y - eyeV) / max(eyeUnit, 0.01) - vec2(0.5, 0.0)) * vec2(1.0, 1.6))) : 0.0;
      float sideEdge = (1.0 - keepBeard) * smoothstep(${SIDE_EDGE_FROM.toFixed(2)}, ${(SIDE_EDGE_FROM + 0.24).toFixed(2)}, vEdge) * smoothstep(-0.75, -0.55, at.y) * (1.0 - smoothstep(0.85, 1.15, at.y));
      sideEdge *= 1.0 - 0.85 * max(browHere, eyeHere); // a brow and the lashes end by themselves: cut off here they end in a block
      p.rgb = mix(p.rgb, max(p.rgb, photoSkin * ${SIDE_EDGE_SKIN.toFixed(2)}), sideEdge * ${SIDE_EDGE_LIFT.toFixed(2)}); // up to the skin itself, not to the blur (which still holds the dark brow)
      // Tone match at the edges: the photo's average colour (a wide blur) is moved to the head's own skin tone as the patch ends, so a forehead in
      // shade or a sunlit cheek does not end in a lighter or darker band; the detail (brows, lashes, beard, pores) stays. Centre of the face: untouched.
      vec3 wide = max(photoAt(5.0), vec3(0.02));
      float upper = smoothstep(0.42, 0.62, -at.y); // the forehead above the brows: no detail to protect there, so shade is evened out more locally and further in
      wide = mix(wide, max(b, vec3(0.02)), upper);
      float nearEnd = max(smoothstep(mix(${NEAR_FROM}, 0.12, smoothstep(0.1, 0.4, -at.y)), mix(0.97, 0.62, upper), vEdge), max(smoothstep(1.2, 1.85, at.y), 1.0 - smoothstep(back, back + 0.07, vDepth)));
      nearEnd = max(nearEnd, smoothstep(top - 0.7, top - mix(0.1, 0.4, openTop), -at.y)); // the top of the forehead: its shade (hairline shadow, light falling off) fades to the head's skin too
      nearEnd = max(nearEnd, smoothstep(chin - 0.55, chin - 0.05, downPhoto)); // the shadow and stubble on the jaw line fade to the neck's tone as the photo ends
      // the whole face: part of the light the photo was taken in is evened out, because the scene brings its own (least at the eyes, whose sockets are dark in any light)
      nearEnd = max(nearEnd, 0.4 * (1.0 - 0.7 * (1.0 - smoothstep(0.2, 0.5, abs(at.y)))));
      // hard light: forehead, temple and cheek that the lamp hardly reached. Wherever on the face it is, that shade goes; it would end as a dark ring where the photo ends
      float shadeZone = max(smoothstep(0.38, 0.52, -at.y), smoothstep(0.5, 0.75, vEdge) * (1.0 - smoothstep(0.7, 0.95, at.y)));
      nearEnd = max(nearEnd, shadeZone * (1.0 - smoothstep(0.35, 0.75, blurLight)));
      // A lamp close in front (hardLight, measured from the photo): the plain skin of forehead, temples and cheeks is brought to one brightness all over, keeping
      // its pores and lines, because any part left as it was ends as a patch. Eyes, brows, nose, mouth and beard keep the photo's light.
      float plainSkin = max(smoothstep(0.42, 0.6, -at.y), smoothstep(0.12, 0.4, at.y) * smoothstep(0.3, 0.6, at.x)), side = smoothstep(0.72, 0.9, at.x);
      plainSkin = hardLight * max(plainSkin, side);
      wide = mix(wide, max(photoAt(5.5), vec3(0.006)), plainSkin);
      nearEnd = max(nearEnd, plainSkin);
      cover *= mix(1.0, smoothstep(0.03, 0.12, blurLight), plainSkin * (1.0 - keepBeard));
      cover *= 1.0 - hardLight * smoothstep(0.42, 0.58, -at.y) * smoothstep(0.5, 0.75, at.x); // the corners of the forehead: there the photo has its own hair and the deepest shade, and no features
      // light from one side (sideLight): the scene has its own lamps, and shade that stays on half a face ends in dark patches. That half is brought to the skin's brightness, its detail stays
      float inShade = abs(sideLight) * smoothstep(-0.08, 0.2, vAt.x * sign(sideLight) / (2.0 * eye.x));
      wide = mix(wide, max(b, vec3(0.01)), inShade * (1.0 - max(browHere, eyeHere)));
      nearEnd = max(nearEnd, 0.9 * inShade * (1.0 - 0.6 * max(browHere, eyeHere)));
      // too dark to hold any detail: the head's own skin instead
      // dark facial hair the photo has and the choice keeps (a beard) is not 'shade' to be lifted to the skin tone: it stays as dark as it is
      float keepHair = (facialPhoto > 0.5 && facial >= facialPhoto) ? (facialPhoto > 1.5 ? beardZone(at) : moustacheZone(at)) * (1.0 - smoothstep(0.35, 0.7, blurLight)) : 0.0;
      nearEnd *= 1.0 - keepHair;
      // the brightness is moved by one factor (up to 4x on the upper face, for a photo whose light falls off hard at the sides) and the colour by a limited factor per channel, so a very dark edge is lifted without turning yellow or green
      vec3 ratio = base / (wide * gain);
      float ratioL = clamp(dot(ratio, vec3(0.33)), 0.55, mix(4.0, 1.8, smoothstep(0.0, 0.6, at.y - 0.45 * smoothstep(0.5, 0.75, vEdge))) * (1.0 + plainSkin) * (1.0 + 3.0 * inShade)); // below the eyes (beard, jaw shadow) the old, smaller limit stays
      vec3 matched = p.rgb * mix(vec3(1.0), ratioL * clamp(ratio / max(dot(ratio, vec3(0.33)), 1e-4), vec3(0.75), vec3(1.35)), nearEnd);
      // a dark edge lifted a lot turns saturated orange-yellow (its blue is nearly zero): the more it is lifted, the more it takes the head's own colour at that brightness
      matched = mix(matched, base / max(dot(base, vec3(0.33)), 1e-4) * dot(matched, vec3(0.33)), smoothstep(1.3, 2.5, ratioL) * nearEnd);
      // a pixel lifted earlier (temple, jaw) must not be lifted again past the head's own skin
      float matchedL = dot(matched, vec3(0.33)), limitL = dot(base, vec3(0.33)) * 1.05;
      p.rgb = matched * min(1.0, limitL / max(matchedL, 1e-4));
      // a flash highlight held at the skin's brightness was left without colour: a grey patch. It takes the skin's colour (not the teeth, nor the corners of the eyes)
      float teeth = (1.0 - smoothstep(0.5, 0.65, at.x)) * smoothstep(0.75, 0.85, at.y) * (1.0 - smoothstep(1.3, 1.4, at.y));
      p.rgb = mix(p.rgb, base * dot(p.rgb, vec3(0.33)) / max(dot(base, vec3(0.33)), 1e-4), 0.85 * smoothstep(1.0, 1.4, matchedL / max(limitL, 1e-4)) * (1.0 - teeth) * (1.0 - eyeHere));
      // at the temple the photo ends in the reddish edge of hair and shade: it keeps its brightness there, the colour is the head's own
      float baseL = max(dot(base, vec3(0.33)), 1e-4);
      p.rgb = mix(p.rgb, base * dot(p.rgb, vec3(0.33)) / baseL, sideEdge);
      vec3 beyond = mix(b * gain, base * dot(b * gain, vec3(0.33)) / baseL, sideEdge);
      // where the sharp photo ends, carry on with its own blurred colour instead of the flat skin tone: a forehead in shade or a
      // sunlit cheek then fades into the same tone, not into a lighter or darker band (only from skin-like pixels, never hair or background)
      float skinLike = smoothstep(0.5, 0.8, blurLight) * (1.0 - smoothstep(1.6, 2.2, blurLight)) * smoothstep(0.5, 1.0, warm);
      float reach = smoothstep(0.0, 0.03, vDepth) * smoothstep(0.0, 0.4, facing) * (1.0 - smoothstep(top - mix(0.1, 0.6, openTop), top + mix(0.1, -0.05, openTop), -at.y)) * (1.0 - smoothstep(1.3, 1.6, at.y)) * (1.0 - smoothstep(0.5, 0.9, at.y) * smoothstep(0.45, 0.7, vEdge)); // not along the jaw, where the blur holds the wall too, and not under the jaw: a blurred beard there only makes a dark band
      float free = 1.0 - ownHair(vTex);
      cover *= free;
      base = mix(base, beyond, reach * skinLike * (1.0 - cover) * 0.35 * free);
      base = mix(base, p.rgb * gain, cover);
      shown = cover;
    }
    if (grow > 0.01) {
      // stubble-fine strokes on top; where the photo already has dark hair there is less to add
      float cell = hash(floor(vTex * 1400.0)), cell2 = hash(floor(vTex * 520.0) + 3.7);
      float density = mix(0.55, 1.0, cell) * mix(0.8, 1.0, cell2);
      float already = 0.0;
      if (usePhoto) {
        vec3 q = texture2D(photo, vec2(vPhoto.x, 1.0 - vPhoto.y)).rgb;
        already = 1.0 - smoothstep(0.45, 0.7, dot(q, vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01));
        already *= shown; // only where the photo itself is drawn: outside the patch there is nothing to reduce
      }
      vec3 strand = hairTone * mix(0.9, 2.8, cell) * mix(0.85, 1.15, cell2);
      if (growBeard > 0.01 && hash(floor(vTex * 700.0) + 4.3) > 0.97) strand = hairTone * 2.5 + vec3(0.01); // a few lighter hairs
      // a beard is dense: nearly all of the zone is hair (mixing in linear light, 0.88 of dark hair over skin still reads as brown skin)
      float beardOwn = growBeard >= max(growMoustache * frontOnly, growStubble * frontOnly) ? 1.0 : 0.0;
      float clump = hash(floor(vTex * 260.0) + 9.1); // hair grows in clumps, so the edge of the beard breaks up instead of ending in a line
      float fullness = mix(0.55, 1.0, smoothstep(0.85, 1.45, atFace.y)) * mix(0.7, 1.0, smoothstep(0.55, 0.9, atFace.y)); // thin on the cheeks and above the lip, full at the chin and jaw line
      float coverage = clamp((growBeard * fullness - 0.85 * (1.0 - mix(cell, clump, 0.5))) / 0.5, 0.0, 1.0);
      float strength = mix(grow * 0.88 * density * (1.0 - 0.6 * already), coverage * (1.0 - 0.25 * already), beardOwn);
      if ((beardOwn > 0.5 || growMoustache > 0.01) && !(usePhoto && facialPhoto > 1.5)) { // a painted beard: hairs in three layers over their own shade, down the chin and outwards beside it
        float side = vTex.x < 0.5 ? -1.0 : 1.0, thick = clamp(max(growBeard, growMoustache * frontOnly), 0.0, 1.0);
        vec2 way = normalize(vec2(side * (0.15 + 0.5 * smoothstep(0.05, 0.5, atFace.x)), -1.0));
        float hairs = max(beardHairs(vTex, way, 1.7, thick), max(beardHairs(vTex, normalize(way + vec2(0.22, 0.0)), 23.1, thick), beardHairs(vTex, normalize(way - vec2(0.22, 0.0)), 51.9, thick)));
        strand = hairTone * mix(0.9, 1.9, hairs * cell2); strength = clamp(0.8 * smoothstep(0.15, 1.0, thick) + 0.7 * hairs, 0.0, 0.97) * (1.0 - 0.25 * already);
      }
      if (usePhoto && growBeard > 0.01 && facialPhoto > 1.5) strength = growBeard * beardDensity * mix(0.55, 0.9, cell) * (1.0 - smoothstep(0.45, 0.95, shown)); // the photo's own beard in front; at the sides the skin under the fuzz (hairFuzz.js) is darkened
      base = mix(base, strand, clamp(strength, 0.0, 1.0));
    }
    gl_FragColor = vec4(clamp(base, 0.0, 1.0), shown);
  }`;

const BROW_POINTS = [[70, 46], [63, 53], [105, 52], [66, 65], [107, 55], [336, 285], [296, 295], [334, 282], [293, 283], [300, 276]]; // [upper, lower] edge in the landmark model, from left to right in the photo
/** The brows in the photo: ten points along their middle, [x, y, half the thickness] in photo units, from the 468 face points (eye distances from the middle of the irises). Null without them. */
export function browsOf(faceMesh, { right_eye: re, left_eye: le }) {
  if (!Array.isArray(faceMesh) || faceMesh.length < 468) return null;
  const dx = le[0] - re[0], dy = le[1] - re[1], apart = Math.hypot(dx, dy), mx = (re[0] + le[0]) / 2, my = (re[1] + le[1]) / 2;
  const out = BROW_POINTS.map(([a, b]) => {
    const p = faceMesh[a], q = faceMesh[b], x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2;
    return [mx + x * dx - y * dy, my + x * dy + y * dx, (Math.hypot(p[0] - q[0], p[1] - q[1]) / 2) * apart];
  });
  return out.flat().every(Number.isFinite) ? out : null;
}

/** The photo's pixels, also under its transparent border (a 2D canvas would lose those). First row = top. */
export function readPhoto(renderer, texture, size = 256) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    uniforms: { photo: { value: texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D photo; varying vec2 at; void main() { gl_FragColor = vec4(pow(texture2D(photo, vec2(at.x, 1.0 - at.y)).rgb, vec3(1.0 / 2.2)), 1.0); }',
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), pixels = new Uint8Array(size * size * 4), before = renderer.getRenderTarget();
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  renderer.setRenderTarget(before);
  target.dispose(); material.dispose(); quad.geometry.dispose();
  return { pixels, size };
}

/** Draws the head texture: shipped skin -> wanted tone -> photo face. Everything happens on the graphics chip, in a few ms.
 * `own` is for another head than the man's: { position: its vertices in the man's measures, shipped: its skin colour (hex), skin: GLSL for skinAt and ownHair, uniforms }. */
export function createHeadPainter(renderer, head, textures, own = {}) {
  const size = textures.head.image.width;
  const makeTarget = (n) => new THREE.WebGLRenderTarget(n, n, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4,
  });
  const target = makeTarget(size), closed = makeTarget(size / 2); // closed: the same face with plain lids
  const uniforms = {
    skin: { value: textures.head }, mask: { value: textures.mask }, photo: { value: null }, usePhoto: { value: false }, plainLids: { value: false }, facePass: { value: false }, photoSkin: { value: new THREE.Vector3(0.5, 0.3, 0.2) }, bald: { value: false }, clean: { value: false }, female: { value: false }, hardLight: { value: 0 }, browsKnown: { value: false }, browLine: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) },
    tone: { value: vec(own.shipped ?? HEAD_SKIN) }, shipped: { value: vec(own.shipped ?? HEAD_SKIN) }, eye: { value: new THREE.Vector2(...FACE_POINTS.left_eye) }, top: { value: 1 }, eyeV: { value: 0.42 }, eyeUnit: { value: 0.345 }, chin: { value: 9 }, facial: { value: 0 }, facialPhoto: { value: 0 }, sideLight: { value: 0 }, beardDensity: { value: 1 }, hairTone: { value: vec('#2b1f1a') }, gain: { value: new THREE.Vector3(1, 1, 1) },
    box: { value: new THREE.Vector4(FACE_BOX.u0, FACE_BOX.u1, FACE_BOX.v0, FACE_BOX.v1) }, ...own.uniforms, ...PAINT_UNIFORMS(),
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: fragmentShader(own.skin ?? MALE_SKIN_GLSL), side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const src = head.geometry, geo = new THREE.BufferGeometry();
  const at = own.position ?? src.attributes.position;
  geo.setAttribute('position', at);
  for (const a of ['normal', 'uv']) geo.setAttribute(a, src.attributes[a]);
  geo.setIndex(src.index);
  (src.userData.sharedWith ??= []).push(geo); // see setFit
  const photoUv = new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2);
  geo.setAttribute('photoUv', photoUv);
  const photoTwin = new THREE.BufferAttribute(new Float32Array(photoUv.count * 2), 2); // where the mirrored point of the face is in the photo
  geo.setAttribute('photoTwin', photoTwin);
  const photoEdge = new THREE.BufferAttribute(new Float32Array(photoUv.count), 1); // 1 = on the outline of the face
  geo.setAttribute('photoEdge', photoEdge);
  const face = new THREE.Mesh(geo, material);
  const plane = new THREE.PlaneGeometry(2, 2);
  plane.setAttribute('photoUv', plane.attributes.uv);
  plane.setAttribute('photoEdge', new THREE.BufferAttribute(new Float32Array(4), 1));
  const full = new THREE.Mesh(plane, material);
  face.frustumCulled = full.frustumCulled = false;
  const camera = new THREE.Camera();
  src.setAttribute('photoUv', photoUv); // the eyeballs look the photo up while drawing
  return {
    texture: target.texture, closed: closed.texture,
    aim({ look, top, photoEyes, chin, eyeCentres, brows }, lift = () => 0) {
      uniforms.browsKnown.value = !!brows;
      brows?.forEach((b, i) => uniforms.browLine.value[i].set(...b));
      uniforms.eyeV.value = photoEyes.v; uniforms.eyeUnit.value = photoEyes.unit; uniforms.chin.value = chin;
      const p = at;
      for (let i = 0; i < p.count; i++) {
        let [u, v, edge] = look(p.getX(i), p.getY(i) + lift(p.getX(i), p.getY(i), p.getZ(i), i));
        if (onEyeball(src.attributes.uv, i)) u = eyeballU(p.getX(i), eyeCentres, photoEyes.unit) ?? u;
        const [mu, mv] = magnifyEyes(u, v, eyeCentres, photoEyes.unit);
        photoUv.setXY(i, mu, mv);
        photoEdge.setX(i, edge);
        const twin = look(-p.getX(i), p.getY(i) + lift(p.getX(i), p.getY(i), p.getZ(i), i));
        photoTwin.setXY(i, twin[0], twin[1]);
      }
      photoUv.needsUpdate = photoTwin.needsUpdate = photoEdge.needsUpdate = true;
      uniforms.top.value = top;
    },
    paint({ tone, photo, gain, photoSkin, facial = 0, facialPhoto = 0, hairTone, bald = false, clean = false, female = false, hardLight = 0, sideLight = 0, beardDensity = 1, makeup = null }) {
      uniforms.paintOn.value = makeup && !photo ? 1 : 0; if (makeup) for (const k in makeup) uniforms[k].value = makeup[k]; // a ready face (faces.js)
      uniforms.bald.value = bald; uniforms.clean.value = clean; uniforms.female.value = female; uniforms.hardLight.value = photo ? hardLight : 0; uniforms.sideLight.value = photo ? sideLight : 0; uniforms.beardDensity.value = beardDensity;
      uniforms.facialPhoto.value = photo ? facialPhoto : 0;
      uniforms.tone.value.copy(tone);
      uniforms.facial.value = facial;
      if (hairTone) uniforms.hairTone.value.copy(hairTone);
      uniforms.photo.value = photo;
      uniforms.gain.value.fromArray(gain);
      if (photoSkin) uniforms.photoSkin.value.copy(photoSkin);
      const before = renderer.getRenderTarget(), auto = renderer.autoClear;
      renderer.autoClear = false;
      for (const [to, lids] of photo ? [[target, false], [closed, true]] : [[target, false]]) {
        renderer.setRenderTarget(to);
        uniforms.usePhoto.value = false; uniforms.facePass.value = false;
        renderer.render(full, camera);
        if (!photo && !facial) continue;
        uniforms.usePhoto.value = !!photo; uniforms.plainLids.value = lids; uniforms.facePass.value = true;
        renderer.render(face, camera);
      }
      renderer.setRenderTarget(before);
      renderer.autoClear = auto;
    },
  };
}

/** Adds to the head's material: the photo's eyes on the eyeballs, and plain lids while the eyes close. */
// The photo's mouth opens in the texture, not in the geometry. Each point of the skin asks which point of the photo it shows: the lower lip
// slides down and the upper lip up a little, both by the same lens (nothing at the corners, so the lips stay joined there); further down the
// chin follows more broadly. For "oo" both lips are drawn together sideways, for "ee" apart. Between the lips: a dark cavity, the edge of the
// upper teeth, a hint of tongue. All in mouth widths around the photo's own line between the lips (x right, y down), found from the head
// texture coordinates through a local affine map (mouthMap.js). Closed = the texture untouched.
const MOUTH_GLSL = /* glsl */`
  vec2 uvM = vMapUv; vec3 cavity = vec3(0.0); float cavityMask = 0.0, rimMask = 0.0;
  if (mouthOn > 0.5 && (mouthOpen > 0.002 || abs(mouthWide - 1.0) > 0.002)) {
    vec3 hom = vec3(vMapUv, 1.0);
    vec2 q = (vec2(dot(uvToPx, hom), dot(uvToPy, hom)) - mouthM) / mouthW;
    if (abs(q.x) < 1.1 && q.y > -0.8 && q.y < 1.3) {
      float near = (1.0 - smoothstep(0.35, 1.1, abs(q.x))) * smoothstep(-0.5, -lips.x, q.y) * (1.0 - smoothstep(lips.y + 0.15, lips.y + 0.75, q.y));
      float a = q.x * mix(1.0, 1.0 / mouthWide, near);                    // sideways: the lips themselves get narrower or wider
      float line = mouthTilt * a + mouthBend * min(a * a, 0.3), b = q.y - line; // b = 0: where the lips meet, with its slope and its curve
      float lens = pow(max(1.0 - a * a / 0.19, 0.0), 0.8);                // 1 in the middle, 0 at the corners (0.44 from the middle)
      float down = mouthOpen * 0.2, up = mouthOpen * 0.045 * lens, low = down * lens;
      float jaw = 1.0 - smoothstep(0.25, 0.95, abs(a));                   // the chin moves as one piece, wider than the lips
      float under = b - low, source;                                      // under: below the lower lip's edge
      if (under > 0.0) source = b - down * mix(lens, jaw, smoothstep(0.0, lips.y + 0.25, under)) * (1.0 - smoothstep(lips.y + 0.2, lips.y + 0.75, b));
      else source = b < -up ? b + up * smoothstep(-lips.x - 0.3, -lips.x * 0.5, b) : 0.0;
      uvM = vMapUv + (uvAcross * (a - q.x) + uvOff * (source - b)) * mouthW;
      float gap = low + up, shown = smoothstep(0.012, 0.035, gap);
      cavityMask = smoothstep(-up - 0.004, -up + 0.01, b) * (1.0 - smoothstep(-0.016, 0.004, under)) * shown;
      rimMask = (1.0 - smoothstep(0.0, 0.045, under)) * step(0.0, under) * shown; // the lower lip turns inwards at its edge
      float depth = clamp((b + up) / max(gap, 0.001), 0.0, 1.0);
      cavity = mix(vec3(0.045, 0.012, 0.011), vec3(0.17, 0.045, 0.04), smoothstep(0.3, 1.0, depth));
      cavity = mix(cavity, vec3(0.36, 0.13, 0.12), smoothstep(0.5, 0.95, depth) * (1.0 - smoothstep(0.1, 0.3, abs(a))) * smoothstep(0.08, 0.2, gap) * 0.75); // tongue
      // the upper teeth belong to the skull: their edge keeps its place, just below the resting upper lip; more of them when the mouth is wide
      float edge = (0.018 + 0.12 * clamp(mouthWide - 1.0, 0.0, 0.25)) * (1.0 - a * a / 0.14) - 0.4 * mouthBend * min(a * a, 0.3);
      float teeth = (1.0 - smoothstep(edge - 0.008, edge + 0.008, b)) * (1.0 - smoothstep(0.2, 0.36, abs(a)));
      float lit = smoothstep(0.03, 0.16, gap) * mix(0.55, 1.0, smoothstep(0.0, 0.05, b + up)) * mix(1.0, 0.45, smoothstep(0.05, 0.34, abs(a))); // in the shade of the lip, darker to the sides
      cavity = mix(cavity, vec3(0.38, 0.32, 0.255) * lit * (1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.06, abs(fract(a * 11.0 + 0.5) - 0.5)))), teeth);
    }
  }
  vec4 sampledDiffuseColor = texture2D(map, uvM);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, sampledDiffuseColor.rgb * vec3(0.62, 0.42, 0.42), rimMask * 0.5);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, cavity, cavityMask);
  diffuseColor *= sampledDiffuseColor;`;

const UNDER_LIGHT = 0.4; // extra light on down-facing head surfaces (the jaw's underside), as a share of its colour
/** What the head's shader (addEyes) needs to know. underY: the height of the jaw's underside on the head. */
export const eyeUniforms = (underY) => ({ eyePhoto: { value: null }, eyeGain: { value: new THREE.Vector3(1, 1, 1) }, eyeSide: { value: 0 }, eyesOn: { value: 0 }, shut: { value: 0 }, blink: { value: 0 },
    underY: { value: underY }, mouthOn: { value: 0 }, mouthOpen: { value: 0 }, mouthWide: { value: 1 }, mouthTilt: { value: 0 }, mouthBend: { value: 0 }, mouthM: { value: new THREE.Vector2() }, mouthW: { value: 0.3 }, uvToPx: { value: new THREE.Vector3() }, uvToPy: { value: new THREE.Vector3() }, uvOff: { value: new THREE.Vector2() }, uvAcross: { value: new THREE.Vector2() }, lips: { value: new THREE.Vector2(0.16, 0.2) },
    irisR: { value: new THREE.Vector2() }, irisL: { value: new THREE.Vector2() }, irisUnit: { value: 0 }, irisSize: { value: IRIS_RADIUS }, eyeCentreR: { value: new THREE.Vector3() }, eyeCentreL: { value: new THREE.Vector3() }, eyeRadius: { value: 0 } });
/** `own` is for another head than the man's: { headAt: GLSL taking a point of it to the man's measures, hair: GLSL giving 0..1 where hair is painted on it, uniforms: their declarations } */
export function addEyes(material, painter, eyes, { headAt = 'position', hair = '0.0', uniforms = '', calm = '', lipShine = 0.45 } = {}) { // lipShine: how much of a soft shine the lips have, 0..1
  material.userData.cartoon = { uv: 'uvM', reach: 0.009, eye: 'isEye', iris: 'irisFrom', shine: false, calm: `skinFlatN = normal; oil = 0.0;${calm}` }; // drawing.js
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, eyes, { closedMap: { value: painter.closed } });
    s.vertexShader = `attribute vec2 photoUv; varying vec2 vPhotoUv; varying float vUnder, vLocalY; uniform vec3 eyeCentreR, eyeCentreL; uniform float eyeRadius; varying vec3 vEyeP, vEyeX, vEyeY, vEyeZ, vHeadP;\n${s.vertexShader}`.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n mat3 eyeTurn = normalMatrix;\n #ifdef USE_SKINNING\n eyeTurn = normalMatrix * mat3(skinMatrix);\n #endif\n vEyeX = eyeTurn[0]; vEyeY = eyeTurn[1]; vEyeZ = eyeTurn[2]; // the axes of the rest pose, as they lie now').replace('#include <uv_vertex>', '#include <uv_vertex>\n vPhotoUv = photoUv;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vUnder = -objectNormal.y; vLocalY = transformed.y; vHeadP = ${headAt};\n vEyeP = (position - (position.x > 0.0 ? eyeCentreL : eyeCentreR)) / max(eyeRadius, 1e-4); // on the eyeball, in its radii (rest pose: it turns with the eye)`);
    s.fragmentShader = `${uniforms}\n float bare = 1.0;\n uniform sampler2D closedMap, eyePhoto; uniform float eyeSide; uniform vec3 eyeGain, uvToPx, uvToPy; uniform vec2 mouthM, uvOff, uvAcross, lips; uniform float eyesOn, shut, blink, mouthOn, mouthOpen, mouthW, mouthWide, mouthTilt, mouthBend; varying vec2 vPhotoUv; varying float vUnder, vLocalY; uniform float underY; bool isEye = false; float lipGloss = 0.0;\n uniform vec2 irisR, irisL; uniform float irisUnit, irisSize, eyeRadius; varying vec3 vEyeP, vEyeX, vEyeY, vEyeZ, vHeadP; vec2 irisFrom = vec2(9.0); float eyeShade = 1.0, irisAt = 2.0, oil = 0.0;\n vec3 skinFlatN = vec3(0.0); float skinSoft = 0.0;\n${RELIEF_GLSL}\n${EYE_GLSL}\n${SKIN_OIL_GLSL}\n${SKIN_DETAIL_GLSL}\n${s.fragmentShader}`.replace('#include <map_fragment>', `${MOUTH_GLSL}
      isEye = vMapUv.x > 0.19 && vMapUv.x < 0.36 && vMapUv.y < 0.17;
      bare = 1.0 - ${hair}; // hair painted on the head has no pores and no oil
      vec2 eyeDx = dFdx(vPhotoUv), eyeDy = dFdy(vPhotoUv); // before any branch: inside one they are undefined
      if (eyesOn > 0.5) {
        if (vMapUv.x > 0.19 && vMapUv.x < 0.36 && vMapUv.y < 0.17) { // the eyeball's place in the texture
          bool isLeft = distance(vPhotoUv, irisL) <= distance(vPhotoUv, irisR);
          float shaded = max(0.0, eyeSide * (isLeft ? 1.0 : -1.0)); // the eye on the side a lamp did not reach (sideLight)
          vec2 eyeUv = vPhotoUv, centre = isLeft ? irisL : irisR;
          if (shaded > 0.55 && irisUnit > 0.0) { vec2 other = isLeft ? irisR : irisL; eyeUv = other + vec2(centre.x - vPhotoUv.x, vPhotoUv.y - centre.y); centre = other; shaded = 0.0; } // nothing to see there: the other eye, mirrored
          vec3 eyeRaw = eyePhotoAt(eyePhoto, eyeUv);
          if (irisUnit > 0.0) { // the photo's iris (where findEyes put it), in eye distances
            vec2 q = (eyeUv - centre) / irisUnit;
            irisAt = length(q) / irisSize; // 1 at the edge of the iris
            irisFrom = (vPhotoUv - (isLeft ? irisL : irisR)) * vec2(1.0, -1.0) / (irisUnit * irisSize); // for the bulge of the cornea: always this eye's own side
            eyeRaw = eyeIris(eyeNoGlint(eyePhoto, centre, eyeRaw, q, irisAt, irisUnit, eyeDx, eyeDy), q, irisAt);
          }
          eyeRaw *= 1.0 + 1.6 * shaded;
          diffuseColor.rgb = clamp(eyeRaw * eyeGain, 0.0, 1.0);
          diffuseColor.rgb = clamp((diffuseColor.rgb - 0.12) * ${EYE_CONTRAST.toFixed(2)} + 0.12, 0.0, 1.0); // around the brightness of an iris (linear light): around middle grey it turned every iris black
          // whites are never as bright as paper: they lie in the shade of the lids, the upper one most of all
          float glare = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          diffuseColor.rgb *= min(1.0, (0.42 + 0.45 * (glare - 0.42)) / max(glare, 0.001) + step(glare, 0.42));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), 0.35 * smoothstep(0.28, 0.42, glare)); // and not yellow
          // the lids leave a thin gap when closed: make it a lash line
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.018, 0.012), smoothstep(0.75, 1.0, blink));
        } else {
          float lids = 1.0 - smoothstep(0.7, 1.0, length((vec2(abs(vMapUv.x - 0.5), vMapUv.y) - vec2(0.07, 0.727)) / vec2(0.07, 0.045)));
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(closedMap, vMapUv).rgb, lids * shut);
        }
      }
      float rim = !isEye && eyeRadius > 0.0 ? eyeRim(vEyeP) : 0.0;
      diffuseColor.rgb *= mix(vec3(1.0), vEyeP.y < 0.0 ? vec3(0.62, 0.45, 0.42) : vec3(0.32, 0.26, 0.24), rim);
      // the lids shade the eyeball; a photo already carries most of that shade, so it gets a quarter
      if (isEye && eyeRadius > 0.0) { eyeShade = eyeLidShade(vEyeP); diffuseColor.rgb *= mix(1.0, eyeShade, eyesOn > 0.5 ? 0.25 : 1.0); }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // a photo brings its own shadows; lit like plain skin it gets them twice and turns muddy
      if (eyesOn > 0.5) totalEmissiveRadiance += diffuseColor.rgb * sampledDiffuseColor.a * ${PHOTO_LIGHT.toFixed(2)};
      if (eyesOn > 0.5 && vMapUv.x > 0.19 && vMapUv.x < 0.36 && vMapUv.y < 0.17) totalEmissiveRadiance += diffuseColor.rgb * ${EYE_LIGHT.toFixed(2)};
      // the underside of the jaw faces down and the lights are above: it came out darker than the neck right below it
      totalEmissiveRadiance += diffuseColor.rgb * ${UNDER_LIGHT.toFixed(2)} * smoothstep(0.2, 0.8, vUnder) * (1.0 - smoothstep(underY - 0.012, underY + 0.012, vLocalY));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (isEye) roughnessFactor = eyesOn > 0.5 ? 0.2 : 0.08; // wet; with the cornea's bulge (photo eyes) any smoother and the lamp shows as a hard-edged square
      else roughnessFactor = clamp(roughnessFactor + 0.12 * (reliefNoise(vMapUv * 90.0) - 0.5) - 0.5 * reliefDetail(map, vMapUv), 0.3, 1.0); // skin is not evenly oily\n      roughnessFactor = mix(0.75, roughnessFactor, bare);\n      if (!isEye) { oil = skinOil(vHeadP) * bare; roughnessFactor = mix(roughnessFactor, 0.3, 0.65 * oil); lipGloss = eyesOn > 0.5 ? 0.0 : skinLips(vHeadP) * bare * ${lipShine.toFixed(2)}; } // a photo has its own shine; forehead, nose and chin are oilier: smoother, they shine`)
      .replace('#include <normal_fragment_maps>', `float skinPx = max(length(dFdx(vHeadP)), length(dFdy(vHeadP))); // metres per pixel on the skin, before any branch
      #include <normal_fragment_maps>
      if (isEye && eyeRadius > 0.0) normal = normalize(mat3(normalize(vEyeX), normalize(vEyeY), normalize(vEyeZ)) * eyeCornea(vEyeP, irisFrom));
      if (!isEye) {
        ${reliefFragment({ map: 'map', uv: 'vMapUv', pores: 520, poreDepth: 0, detailDepth: 0.0006, amount: '(1.0 - cavityMask)' })}
        // pores, fine lines and lip lines (surface.js): their slope is in the head's own space, the rest axes as they lie now take it to the view
        float skinK = (1.0 - cavityMask) * bare;
        vec3 skinSlope = mat3(vEyeX, vEyeY, vEyeZ) * skinDetail(vHeadP, skinPx) * skinK;
        skinFlatN = normal; skinSoft = skinK;
        normal = normalize(normal - (skinSlope - normal * dot(skinSlope, normal)));
        // the inside of a pore or a line is in its own shade and rougher; tiny ones that cannot be seen still take some shine off
        diffuseColor.rgb *= mix(vec3(1.0), skinBlotch(vHeadP), skinK) * (1.0 - skinK * (0.2 * skinPit + 0.07 * skinLine) * vec3(1.0, 1.08, 1.1));
        roughnessFactor = clamp(roughnessFactor + skinK * (0.12 * skinPit + 0.08 * skinLine + 0.04 * skinBlur), 0.25, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.27, 0.8 * lipGloss);
      }`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${SKIN_LIGHT_GLSL}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= mix(isEye ? 1.0 : 0.7, 0.1, cavityMask);\n material.specularColor *= 1.0 - 0.8 * rim; material.specularF90 *= 1.0 - 0.8 * rim;\n material.specularColor *= 1.0 + 0.5 * oil + 0.9 * lipGloss;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (isEye) { // the lids hide the room from the eye
        float flatness = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
        reflectedLight.indirectSpecular *= eyeShade * (eyesOn > 0.5 ? eyeSheen(eyeLum(reflectedLight.indirectSpecular), 0.04 + 0.96 * flatness, irisAt) : eyeShade);
        if (eyesOn > 0.5) reflectedLight.directSpecular = vec3(0.0); else reflectedLight.directSpecular *= eyeShade * eyeShade; // the lamp is already in the room's reflection: no second dot
        // the catch light: a small soft spot high on the iris, on the lamp's side. A photo's own was taken out with its iris (eyeNoGlint), the painted eyes have none
        if (eyeRadius > 0.0 && vEyeP.z > 0.0) { vec2 at = eyesOn > 0.5 ? irisFrom : vEyeP.xy / 0.32; reflectedLight.directSpecular += vec3(eyesOn > 0.5 ? 0.6 : 0.95) * (1.0 - smoothstep(eyesOn > 0.5 ? 0.1 : 0.13, eyesOn > 0.5 ? 0.23 : 0.29, length(at - vec2(0.3))));
          if (eyesOn < 0.5) { reflectedLight.directSpecular += vec3(0.16, 0.17, 0.2) * (1.0 - smoothstep(0.08, 0.26, length(at - vec2(-0.34, -0.3)))); // the room on the other side, faint
            float ringAt = length(at); reflectedLight.directDiffuse *= 1.0 + 0.55 * smoothstep(0.3, 0.55, ringAt) * (1.0 - smoothstep(0.85, 1.0, ringAt)) * (0.6 - 0.4 * at.y); } } // light that falls through the iris: brighter below, so the eye is not a dark button
      }
${skinScatter('isEye || (vMapUv.x < 0.19 && vMapUv.y < 0.385) ? 0.0 : bare')}
      if (vMapUv.x < 0.19 && vMapUv.y < 0.385) { // the inside of the mouth (its place in both heads' pictures): lips and cheeks keep the lamps out, or a coloured one behind the head shone on the teeth
        reflectedLight.directDiffuse = diffuseColor.rgb * 1.3 * dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb, vec3(0.33)), 1e-3);
        reflectedLight.directSpecular *= 0.04; reflectedLight.indirectSpecular *= 0.12;
      }`);
  };
}

/**
 * Ribbons of hair: each one is drawn as the fine hairs it stands for (\`hairs\` across it, from its width in metres), with gaps between them, uneven
 * tips, each hair a little lighter or darker than the next and gently curved by itself. Where single hairs would be thinner than about two
 * pixels, neighbours are drawn together as one, so the hair always shows lines along the strands and never shimmers.
 */
export function strandMaterial(fx, { silky = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...HAIR_BLEND });
  m.userData.cartoon = { hair: true, start: silky ? 'hairVary = 0.2; hairSheen = 0.16;' : 'hairVary = 0.2;', calm: silky ? '' : darkHairShine({ how: 'round', vary: '(0.55 + 0.45 * hairGlint) * hairOpen', most: 0.045 }) }; // drawing.js
  m.customProgramCacheKey = () => `strands${silky ? ' silky' : ''}`; // the two differ only in what this function closes over
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, fx);
    s.vertexShader = `varying vec3 vHairAt; uniform vec4 hatPlane; uniform float hatPress; attribute vec3 along, card; attribute float silver, hairs; varying vec3 vHairAlong, vCard; varying float vSilver, vHairs;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (hatPress > 0.0) { // a hat that covers the head presses the hair flat at its brim; further down big hair comes out again, but less than without a hat
        vec2 mid = vec2(0.0, 0.025), at = position.xz - mid; float up = clamp((position.y - 1.7) / 0.111, 0.0, 0.92), lies = 1.06 * hatPress;
        float far = length(at / (vec2(0.084, 0.109) * sqrt(1.0 - up * up))), keep = mix(0.1, 0.5, smoothstep(0.0, 0.1, hatPlane.w - dot(position, hatPlane.xyz)));
        if (far > lies) transformed.xz = mid + at * (lies + (far - lies) * keep) / far;
      }
      vHairAt = transformed; vHairAlong = normalMatrix * along; vCard = card; vSilver = silver; vHairs = hairs;`);
    s.fragmentShader = `varying vec3 vHairAt; uniform vec4 hatPlane; uniform int hairFx; uniform vec3 hairFxColor; varying vec3 vHairAlong, vCard; varying float vSilver, vHairs; float hairFall = 1.0, hairRandom = 0.5, hairOpen = 1.0, hairGlint = 1.0, hairVary = 1.0, hairSheen = 1.0;\n${RELIEF_GLSL}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `
        float across = vCard.x * vHairs, perPx = fwidth(across); // hairs across the ribbon, and how many of them one pixel holds
        float group = min(exp2(ceil(max(0.0, log2(perPx * 1.8)))), max(1.0, exp2(floor(log2(max(vHairs, 1.0)))))); // hairs drawn as one line, so a line is about two pixels wide
        float bend = 0.16 * smoothstep(1.5, 3.0, vHairs) * sin(vCard.y * 7.0 + vCard.x * 23.0 + vCard.z * 50.0) / sqrt(group); // a single hair is not straight
        float lane = across / group + bend, hairNo = floor(lane) * group, alone = inversesqrt(group);
        float r1 = reliefHash(vec2(hairNo + 3.0, vCard.z * 971.0)), r2 = reliefHash(vec2(hairNo + 17.0, vCard.z * 577.0));
        hairRandom = r1;
        float rim = 1.0 - abs(vCard.x - 0.5) * 2.0;
        float tip = 1.0 - smoothstep(-0.12, 0.0, vCard.y - (0.45 + 0.35 * r2 + 0.25 * rim));
        float hairShape = 1.0 - smoothstep(0.38, 0.56, abs(fract(lane) - 0.5) + 0.12 * vCard.y);
        diffuseColor.a = clamp((hairShape - 0.5) / max(fwidth(hairShape), 0.05) + 0.5, 0.0, 1.0) * tip; // sharp edges: ribbons on top of each other cover the same samples, so half-covered ones would let the background through
        if (diffuseColor.a < 0.05) discard;
        hairOpen = smoothstep(0.0, 0.35, vCard.y);${silky ? '\n        hairFall = mix(0.06, 1.0, smoothstep(1.56, 1.7, vHairAt.y));' : ''}
        diffuseColor.rgb *= (1.0 + (r1 - 0.5) * 0.7 * alone * hairVary) * mix(0.7, 1.06, hairOpen); // the root is in the shade of the hair above it, but a strong step from root to tip shows every ribbon as a scale
        // the shine of a hair is broken along it: kinks and twists turn it away from the light here and there
        hairGlint = mix(1.0, 0.3 + 1.4 * smoothstep(0.25, 0.85, reliefNoise(vec2(hairNo * 1.7 + vCard.z * 313.0, vCard.y * (6.0 + 6.0 * r2)))), alone);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14) * (0.6 + 0.7 * r1) * mix(0.6, 1.0, hairOpen), mix(vSilver, step(r2, vSilver), alone)); // that share of the hairs is grey: single ones between the dark
        if (dot(vHairAt, hatPlane.xyz) > hatPlane.w) discard; // under a hat
        if (hairFx > 0) { // dyed (dress-up): the strands keep their own light and shade
          vec3 dye = hairFxColor, own = diffuseColor.rgb / max(diffuse, vec3(0.004)); float much = 1.0;
          if (hairFx == 1) much = smoothstep(0.35, 0.8, vCard.y);
          if (hairFx == 2) much = step(0.72, fract(vCard.z * 7.7));
          if (hairFx == 3) { float h = fract(atan(vHairAt.x, vHairAt.y - 1.66) / 3.0 + 0.5 + 0.8 * vHairAt.z); dye = clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); dye = dye * dye * 0.8 + 0.02; }
          diffuseColor.rgb = mix(diffuseColor.rgb, dye * clamp(own, 0.25, 1.6), much);
        }`)
      // ribbons seen from behind keep the normal of the head's curve
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection; nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.15; material.specularF90 = 0.1;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${silky ? FALL_LIGHT : HAIR_LIGHT}`);
  };
  return m;
}

/** Finds the photo's mouth in head-texture coordinates (a local affine map from the vertices around it) and hands it to the shader. `pos`: the head's vertices in the man's measures. */
export function mouthFromPhoto(eyes, geometry, pos, lm, lips, placed) {
  eyes.mouthOn.value = 0;
  const { photoUv, uv } = geometry.attributes;
  const mid = placed?.mid ?? [(lm.mouth_right[0] + lm.mouth_left[0]) / 2, (lm.mouth_right[1] + lm.mouth_left[1]) / 2], W = placed?.width ?? Math.hypot(lm.mouth_left[0] - lm.mouth_right[0], lm.mouth_left[1] - lm.mouth_right[1]);
  if (!(W > 0.03)) return;
  const pairs = [];
  for (let i = 0; i < photoUv.count; i++) {
    if (pos.getZ(i) < 0.03) continue;
    const x = photoUv.getX(i), y = photoUv.getY(i);
    if (Math.hypot(x - mid[0], (y - mid[1]) * 1.0) < 0.7 * W) pairs.push([x, y, uv.getX(i), uv.getY(i)]);
  }
  const A = fitAffineRobust(pairs), B = A && invertAffine(A);
  if (!B) return;
  const L = placed ?? lips ?? { upper: 0.16, lower: 0.2 };
  eyes.mouthM.value.set(mid[0], mid[1]); eyes.mouthW.value = W;
  eyes.mouthBend.value = placed?.bend ?? 0;
  eyes.mouthTilt.value = placed?.tilt ?? Math.max(-0.35, Math.min(0.35, (lm.mouth_left[1] - lm.mouth_right[1]) / Math.max(lm.mouth_left[0] - lm.mouth_right[0], 1e-3)));
  eyes.uvToPx.value.set(B[0], B[1], B[2]); eyes.uvToPy.value.set(B[3], B[4], B[5]);
  eyes.uvOff.value.set(A[1], A[4]); // uv shift for one photo unit down
  eyes.uvAcross.value.set(A[0], A[3]); // and to the right
  eyes.lips.value.set(L.upper, L.lower);
  eyes.mouthOn.value = 1;
}

/** @param renderer needed for skin tone and photo face on the head; without it (tests) the shipped head texture stays */
/** The colour of the beard: the hair's, but dyed hair (pink, blue, green) leaves the beard its natural dark brown. */
export function beardColour(hair) {
  const { h, s } = new THREE.Color(hair).getHSL({}, THREE.SRGBColorSpace);
  return s > 0.35 && h > 0.15 && h < 0.97 ? DEFAULT_SPEC.hair_color : hair;
}

export function buildMaleRig({ model, textures, faceModel = null }, { renderer = null, spec = DEFAULT_SPEC } = {}) {
  const root = new THREE.Group();
  root.name = 'avatar-root';
  root.add(model);
  const part = (n) => model.getObjectByName(n);
  const head = part('head'), body = part('body'), hair = part('hair');
  smoothForehead(head.geometry);
  const { joints, rest } = proxyJoints();
  const build = createBuild(root, rest); // slim, athletic, fuller and so on (build.js)
  const follow = createRetarget(model, BIPED);
  const fingers = createFingers(model, THREE);
  if (follow.missing.length) throw new Error(`The body is missing bones: ${follow.missing.join(', ')}`);
  const faceBones = createFaceBones(model, THREE); // moods move the face's own bones (faceBones.js); measured here, in the rest pose

  const eyes = eyeUniforms(FACE_POINTS.left_eye[1] - 0.8 * 2 * FACE_POINTS.left_eye[0]);
  const shippedHead = head.geometry.attributes.position.array.slice();
  { // where the eyeballs are (their bones, in the head's own space) and how big, for the lids' shade in the shader
    model.updateMatrixWorld(true);
    for (const [bone, key] of [['Bip01_REye', 'eyeCentreR'], ['Bip01_LEye', 'eyeCentreL']]) {
      const b = model.getObjectByName(bone);
      if (b) eyes[key].value.copy(head.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
    }
    const radii = [eyes.eyeCentreR.value, eyes.eyeCentreL.value].map((c) => eyeballRadius(shippedHead, head.geometry.attributes.uv.array, c.toArray()));
    eyes.eyeRadius.value = Math.min(...radii) > 0 ? (radii[0] + radii[1]) / 2 : 0;
  }
  addShapeMorphs(head, THREE);
  addShapeMorphs(hair, THREE, ['shape_width']);
  addFitMorph(head, THREE); addFitMorph(hair, THREE); // the measured outline of the face (headFit.js); empty until setPhotoFace gets one
  const shippedHair = hair.geometry.attributes.position.array.slice();
  let fit = null, forward = null; // the outline from the front, and how far each vertex comes forward for the profile in the side photo
  let shaped = null, shapeState = null; // the face model fitted to the photo ({ head, hair } offsets, skin: how the head's surface moves), and why it is or is not used
  let headMoved = null; // what the fit morph moves each head vertex by, as set last
  /** Fits the 3D face model to the photo's points (measurements.face_mesh). The offsets are from the shipped head, before the photo fit. */
  function fitModel(faceMesh, oval) {
    if (!faceModel) return { reason: 'the face model file could not be loaded' };
    const points = meshPoints(faceMesh);
    if (!points) return { reason: faceMesh ? 'the 3D points from the photo could not be read' : 'the photo has no 3D points: measure it again with the face outline set up' };
    const f = fitFace(faceModel, points), check = checkFit(f);
    if (!check.ok) return { reason: check.reason };
    const w = usedWeights(f), from = SHIPPED_READING, moved = shapeDeltas(faceModel, w, 'head', shippedHead, { from }), trim = trimToOutline(shippedHead, moved, head.geometry.index.array, oval); // the edge of the face: as measured in the photo
    if (trim) for (let i = 0; i < moved.length; i++) moved[i] += trim[i];
    return { head: moved, skin: skinMoves(shippedHead, moved), hair: shapeDeltas(faceModel, w, 'hair', shippedHair, { from }), fit: f };
  }
  const hairShipped = new THREE.Color(DEFAULT_SPEC.hair_color); // the colour the shipped hair texture stands for
  const bodyTone = { value: vec(BODY_SKIN) }, dress = bodyDress();
  for (const m of [head, body, hair]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  if (textures) {
    const painter = renderer && createHeadPainter(renderer, head, textures);
    head.material = new THREE.MeshStandardMaterial({ name: 'head', map: painter ? painter.texture : textures.head, roughness: 0.52 });
    body.material = new THREE.MeshStandardMaterial({ name: 'body', map: textures.body, roughness: 0.85 });
    body.userData.skinMask = textures.mask; // living/touch.js: where the arms are bare
    body.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, dress.uniforms); s.vertexShader = dress.vertex(s.vertexShader);
      s.uniforms.skinTone = bodyTone; s.uniforms.skinShipped = { value: vec(BODY_SKIN) }; s.uniforms.skinMask = { value: textures.mask };
      s.fragmentShader = `uniform vec3 skinTone, skinShipped; uniform sampler2D skinMask; float skinPart = 0.0;\n${dress.head}\n${SKIN_GLSL}\n${RELIEF_GLSL}\n${s.fragmentShader}`.replace('#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb = toTone(diffuseColor.rgb, skinTone, skinShipped, texture2D(skinMask, vMapUv).g); skinPart = texture2D(skinMask, vMapUv).g; diffuseColor.rgb = dress(diffuseColor.rgb, vMapUv, skinPart); skinPart = max(skinPart, legSkin);').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * skinPart * ${NECK_LIGHT.toFixed(2)};`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.3, clothShine), 0.55, skinPart);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = 0.6 * clothShine;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${reliefFragment({ map: 'map', uv: 'vMapUv', pores: 900, poreDepth: 0.00005, detailDepth: 0.0016 })}`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= mix(0.5, 0.7, skinPart);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${skinScatter('skinPart')}`);
    };
    hair.material = new THREE.MeshStandardMaterial({ name: 'hair', map: textures.hair, roughness: 0.8, side: THREE.DoubleSide, transparent: true, alphaTest: 0.02 });
    hair.material.userData.cartoon = { hair: true };
    if (painter) addEyes(head.material, painter, eyes);
    head.userData.painter = painter;
  }
  const painter = head.userData.painter ?? null;

  let skinHex = DEFAULT_SPEC.skin_tone;
  let photo = null;
  let facial = 0, hairHex = DEFAULT_SPEC.hair_color;

  // ---- hair: the shipped mesh tinted, built-in styles in code, or none ----
  const hairDye = { hairFx: { value: 0 }, hairFxColor: { value: new THREE.Color() }, hatPlane: { value: new THREE.Vector4(0, 0, 0, 9) }, hatPress: { value: 0 } }; // dress-up: dyed hair, and the hat that hides the hair under it
  const made = {}; // style -> { group, strands: material, scalp: material }
  const bone = follow.bones.head;
  model.updateMatrixWorld(true);
  const toBone = bone.matrixWorld.clone().invert().multiply(model.matrixWorld);
  let figure = 'male';
  const keyOf = (style) => (hangsOf(style) ? `${style}:${figure}` : style); // long hair lies on the body, which differs for a man and a woman
  const hairBones = ['Bip01_Head', 'Bip01_Spine2'].map((n) => body.skeleton.bones.findIndex((b) => b.name === n));
  function procedural(style) {
    const key = keyOf(style);
    if (made[key]) return made[key];
    const { coiled, combed } = kindOf(style, figure), h = hairFor(style, figure), cap = buildScalp(capGrow(style), hairHigher(style), style);
    if (combed && !hangsOf(style)) h.head = null; // it ends above the shoulders: it goes with the head alone
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(h.positions, 3));
    const grey = new Float32Array(h.shade.length * 3);
    h.shade.forEach((v, i) => grey.fill(v, i * 3, i * 3 + 3));
    g.setAttribute('color', new THREE.BufferAttribute(grey, 3));
    g.setIndex(new THREE.BufferAttribute(h.indices, 1));
    g.setAttribute('normal', new THREE.BufferAttribute(h.normals, 3));
    g.setAttribute('along', new THREE.BufferAttribute(h.along, 3));
    g.setAttribute('card', new THREE.BufferAttribute(h.card, 3));
    g.setAttribute('silver', new THREE.BufferAttribute(h.silver, 1));
    g.setAttribute('hairs', new THREE.BufferAttribute(h.hairs, 1));
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(cap.positions, 3));
    cg.setIndex(new THREE.BufferAttribute(cap.indices, 1));
    cg.computeVertexNormals();
    const strands = strandMaterial(hairDye, { silky: combed || (coiled && style !== 'afro') });
    const scalp = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
    const group = new THREE.Group();
    group.name = `hair-${style}`;
    group.matrixAutoUpdate = false;
    const capMesh = new THREE.Mesh(cg, scalp);
    let strandMesh;
    if (h.head && hairBones.every((i) => i >= 0)) { // long hair: bound to the head above the jaw and to the chest below it, with the body's own bones
      const n = h.head.length, index = new Uint16Array(4 * n), weight = new Float32Array(4 * n);
      for (let i = 0; i < n; i++) { index[4 * i] = hairBones[0]; index[4 * i + 1] = hairBones[1]; weight[4 * i] = h.head[i]; weight[4 * i + 1] = 1 - h.head[i]; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
      strandMesh = new THREE.SkinnedMesh(g, strands);
      strandMesh.bind(body.skeleton, body.bindMatrix);
      strandMesh.name = `hair-${style}-long`;
      body.parent.add(strandMesh);
    } else strandMesh = new THREE.Mesh(g, strands);
    for (const mesh of [capMesh, strandMesh]) { mesh.castShadow = !(mesh === strandMesh && coiled); mesh.frustumCulled = false; } // coils are finer than the shadow map: their shadow is specks on the forehead
    group.add(capMesh);
    if (!strandMesh.isSkinnedMesh) group.add(strandMesh);
    bone.add(group);
    let fuzz = null;
    if (fuzzOf(style) && textures) { // on the head itself; it takes the place of the cap, and for close-cut hair of the strands too
      fuzz = buildFuzz(head, style, { higher: figure === 'male' && style in HIS_HAIR ? 0.016 : 0 });
      head.parent.add(fuzz);
      capMesh.visible = false;
      strandMesh.visible = !fuzzOnly(style);
    }
    return (made[key] = { group, strands, scalp, fuzz, capMesh, strandMesh, hangs: strandMesh.isSkinnedMesh, lying: [cg, g].map((geo) => ({ geo, built: geo.attributes.position.array.slice() })), skin: null, width: 1, over: null, dress: strandMesh.isSkinnedMesh ? hairOver(strandMesh, h.strands) : null });
  }
  /** Shows or hides one style's hair. */
  const showMade = (m, on) => { m.group.visible = on; if (m.hangs) m.strandMesh.visible = on && !(m.fuzz && fuzzOnly(m.style)); if (m.fuzz) m.fuzz.visible = on; };
  /** The hair measured in the photo, for hair style 'photo' (null: a plain short cut). Built when it is shown. */
  let photoHair = null;
  let photoFigure = 'male'; // whose hair the photo style was planned for (a woman's may be long: hairStyles.js)
  function setPhotoHair(m) {
    if (JSON.stringify(m ?? null) === JSON.stringify(photoHair) && photoFigure === figure) return;
    photoHair = m ?? null; photoFigure = figure;
    setPhotoStyle(photoHair, { figure });
    for (const key of Object.keys(made).filter((k) => k === 'photo' || k.startsWith('photo:'))) {
      const old = made[key];
      delete made[key];
      old.group.removeFromParent(); old.fuzz?.removeFromParent(); old.strandMesh.removeFromParent();
      for (const mesh of new Set([...old.group.children, old.strandMesh])) { mesh.geometry.dispose(); mesh.material.dispose(); }
      if (old.fuzz) { // its vertices are the head's own: only the list of triangles and the material are its own
        const shared = head.geometry.userData.sharedWith;
        shared?.splice(shared.indexOf(old.fuzz.geometry), 1);
        old.fuzz.material.dispose();
      }
    }
    if (lastSpec.hair_style === 'photo') applyHair('photo');
  }
  // ---- glasses: an object on the head, shaped like the frame in the photo ----
  let glasses = null, glassesMeasured = null, earsNow = null;
  function wearGlasses(measured, ears) {
    glassesMeasured = measured; earsNow = ears;
    if (glasses) { glasses.removeFromParent(); glasses.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); glasses = null; }
    const fromMirror = mirrorItem(worn.eyewear, 'glasses');
    const plan = fromMirror ? null : worn.eyewear === 'photo' ? planGlasses(measured) : worn.eyewear === 'none' ? null : planShades(worn.eyewear, worn.eyeColor);
    if (!plan && !fromMirror) return;
    const at = Float32Array.from(head.geometry.attributes.position.array), moved = headMoved ?? fitDeltas(shippedHead, fit, ears, forward);
    for (let i = 0; i < at.length; i++) at[i] += moved[i];
    const wide = fit ? Math.max(1, ...fit.scale.slice(0, 4)) : shaped ? Math.max(1, shaped.temple) : 1;
    const sideAt = sideFinder(at, (y, z) => (z < 0.034 ? (y > 1.695 ? 0.084 : 0.0765) * wide : Infinity)); // not the ears
    let noseZ = 0.136;
    const bridgeY = fromMirror ? BRIDGE_Y : plan.bridge.y;
    for (let i = 0; i < at.length; i += 3) if (Math.abs(at[i]) < 0.005 && Math.abs(at[i + 1] - bridgeY) < 0.005) noseZ = Math.max(noseZ, at[i + 2]);
    const ear = { y: 1.689 + (ears ? earOffset(ears, 0.08, 1.689, 0.01).dy : 0), z: 0.012 };
    if (fromMirror) { // Magic Mirror's own glasses (mirrorWear.js)
      glasses = mirrorGlasses(worn.eyewear, { sideAt, noseZ: Math.min(noseZ, 0.148), ear }); glasses.matrixAutoUpdate = false; glasses.matrix.copy(toBone); bone.add(glasses); return;
    }
    const made = buildGlasses(plan, { sideAt, noseZ: Math.min(noseZ, 0.148), ear });
    const mesh = ({ position, index }, material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index); g.computeVertexNormals();
      const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
    };
    const frame = mesh(made.frame, new THREE.MeshStandardMaterial({ color: plan.color, roughness: 0.38 }));
    frame.castShadow = frame.receiveShadow = true;
    const lenses = mesh(made.lenses, new THREE.MeshStandardMaterial({ color: plan.lens?.color ?? '#dfe8ee', roughness: 0.08, transparent: true, opacity: plan.lens?.opacity ?? 0.07, depthWrite: false, side: THREE.DoubleSide }));
    glasses = new THREE.Group(); glasses.name = 'glasses'; glasses.matrixAutoUpdate = false; glasses.matrix.copy(toBone);
    glasses.add(frame, lenses); bone.add(glasses);
  }
  // ---- dress-up: clothes, hats and jewellery (outfit.js), chosen in the browser, not read from the photo ----
  let worn = { ...DEFAULT_LOOK }, printed = null, hairShape = null, cloth = null; // cloth: the garment that long hair lies on
  const outfit = createOutfit({ body, head, bones: follow.bones, model, changed: () => dressUp() });
  head.userData.shippedPosition = shippedHead;
  /** How far the hair stands off the skull, for hats: { top, wide } in metres. */
  function hairSize() {
    const style = lastSpec?.hair_style, m = made[keyOf(style)];
    if (!m) return style === 'bald' ? { top: 0, wide: 0 } : { top: 0.012, wide: 0.01 };
    if (hairShape?.style === style && hairShape.skin === m.skin) return hairShape;
    const p = m.strandMesh.geometry.attributes.position.array, high = [], wide = [];
    for (let i = 0; i < p.length; i += 3 * 37) { if (Math.hypot(p[i], p[i + 2] - 0.025) < 0.05) high.push(p[i + 1]); if (Math.abs(p[i + 1] - 1.768) < 0.012 && Math.abs(p[i + 2] - 0.025) < 0.05) wide.push(Math.abs(p[i])); }
    const at = (a, q, none) => (a.length ? a.sort((x, y) => x - y)[Math.floor(q * (a.length - 1))] : none);
    return (hairShape = { style, skin: m.skin, top: Math.max(0, at(high, 0.97, 1.811) - 1.811), wide: Math.max(0, at(wide, 0.95, 0.067) - 0.067) });
  }
  function dressUp() {
    const u = dress.uniforms, kinds = WARDROBE.pattern.map(([v]) => v), at = Float32Array.from(head.geometry.attributes.position.array);
    u.dressOn.value.set(worn.topColor || worn.topPattern !== 'plain' ? 1 : 0, worn.bottomColor || worn.bottomPattern !== 'plain' ? 1 : 0, worn.shoeColor ? 1 : 0);
    u.topA.value.set(worn.topColor ?? '#a0b8cc'); u.topB.value.set(worn.topColor2); u.legA.value.set(worn.bottomColor ?? '#2a2d33'); u.legB.value.set(worn.bottomColor2); u.legStyle.value = worn.bottom === 'trousers' ? 0 : { trousers: 0, bare: 1, leggings: 2 }[worn.legs]; u.legC.value.set(worn.legs === 'leggings' ? worn.legColor : worn.bottomColor ?? '#34405a').multiplyScalar(worn.legs === 'leggings' ? 1 : 0.35); if (worn.shoeColor) u.shoeA.value.set(worn.shoeColor);
    u.topKind.value = kinds.indexOf(worn.topPattern); u.legKind.value = kinds.indexOf(worn.bottomPattern);
    if (headMoved) for (let i = 0; i < at.length; i++) at[i] += headMoved[i];
    hairDye.hairFx.value = WARDROBE.hairFx.findIndex(([v]) => v === worn.hairFx); hairDye.hairFxColor.value.set(worn.hairFxColor);
    const c = new THREE.Color(LAYERS[worn.layer]?.closed ? worn.layerColor : worn.topColor ?? '#a0b8cc'), ink = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b > 0.3 ? '#1b1d24' : '#ffffff';
    if (printed?.text !== worn.print || printed?.ink !== ink) { printed?.map?.dispose(); printed = { text: worn.print, ink, map: printTexture(worn.print, ink) }; }
    const { hatPlane, grow, sewn } = outfit.wear(worn, { at, hair: hairSize(), print: printed.map });
    cloth = sewn; const long = made[keyOf(lastSpec?.hair_style)]; if (long?.hangs) layHair(long);
    hairDye.hatPlane.value.copy(hatPlane); hairDye.hatPress.value = hatPlane.w < 9 && lastSpec?.hair_style !== 'ponytail' ? grow : 0; // a tail stays a tail
    u.printMap.value = printed.map; u.printOn.value = printed.map ? 1 : 0;
    build.adopt();
  }
  /** @param next a look from wardrobe.js; missing values are the default ones */
  function wear(next) { worn = normalizeLook(next); dressUp(); wearGlasses(glassesMeasured, earsNow); }
  // ---- figure: a man as shipped, or a woman made from him (female.js) ----
  const shippedBody = { position: Float32Array.from(body.geometry.attributes.position.array), normal: Float32Array.from(body.geometry.attributes.normal.array) };
  const skeletons = [];
  model.traverse((o) => { if (o.isSkinnedMesh && !skeletons.includes(o.skeleton)) skeletons.push(o.skeleton); });
  const shippedInverses = new Map(skeletons.map((sk) => [sk, sk.boneInverses.map((m) => m.clone())]));
  const arms = Object.fromEntries(['L', 'R'].map((s) => { const b = model.getObjectByName(`Bip01_${s}_UpperArm`); return [s, b && { bone: b, rest: b.position.clone() }]; }));
  const bindIndex = (name) => body.skeleton.bones.findIndex((b) => b.name === name);
  /** Where a bone is in the rest pose (model space), from the body's bind matrices: the bones themselves may be posed now. */
  const restOf = (name) => { const i = bindIndex(name); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(body.skeleton.boneInverses[i].clone().invert()); };
  let woman = null; // worked out once
  function womansBody() {
    if (woman) return woman;
    const g = body.geometry, names = body.skeleton.bones.map((b) => b.name);
    // the bind matrices are the shipped ones even if a woman was shown before (they are put back first)
    for (const [sk, inv] of shippedInverses) sk.boneInverses.forEach((m, i) => m.copy(inv[i]));
    const bones = Object.fromEntries(['L', 'R'].flatMap((s) => ['UpperArm', 'Forearm', 'Hand'].map((b) => [`Bip01_${s}_${b}`, restOf(`Bip01_${s}_${b}`)?.toArray() ?? null])));
    const plan = planFemaleBody({ positions: shippedBody.position, joints: g.attributes.skinIndex.array, weights: g.attributes.skinWeight.array, boneNames: names, bones });
    const position = shippedBody.position.map((v, i) => v + plan.delta[i]);
    const normal = movedNormals(shippedBody.position, position, g.index.array, shippedBody.normal);
    // each arm moves in with its bones: the upper arm's place under the collar bone, and the bind matrices of it and every bone below it
    const moved = new Map(); // bone -> shift in model space
    const local = {};
    for (const s of ['L', 'R']) {
      const a = arms[s]; if (!a) continue;
      const d = new THREE.Vector3(...plan.shift[s]), parent = bindIndex(a.bone.parent?.name);
      local[s] = parent >= 0 ? d.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(body.skeleton.boneInverses[parent])) : d.clone();
      a.bone.traverse((b) => { if (b.isBone) moved.set(b.name, d); });
    }
    return (woman = { position, normal, moved, local });
  }
  /** Gives the body a man's (shipped) or a woman's shape; clothes and jewellery are measured on it again. */
  function setFigure(next) {
    if (next === figure) return;
    figure = next;
    const w = next === 'female' ? womansBody() : null, g = body.geometry;
    outfit.release();
    g.attributes.position.array.set(w ? w.position : shippedBody.position); g.attributes.normal.array.set(w ? w.normal : shippedBody.normal);
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    g.computeBoundingSphere(); g.computeBoundingBox();
    for (const s of ['L', 'R']) if (arms[s]) { arms[s].bone.position.copy(arms[s].rest); if (w?.local[s]) arms[s].bone.position.add(w.local[s]); }
    const shift = new THREE.Matrix4();
    for (const [sk, inv] of shippedInverses) sk.boneInverses.forEach((m, i) => { m.copy(inv[i]); const d = w?.moved.get(sk.bones[i]?.name); if (d) m.multiply(shift.makeTranslation(-d.x, -d.y, -d.z)); });
    outfit.refit(w ? (name) => w.moved.get(name)?.toArray() ?? null : null);
    if (photoHair) setPhotoHair(photoHair); // planned again for her or him
    dressUp();
  }
  let beard = null;
  /** How thick the photo's own beard is (backend: beard_density); a beard the person chose is a full one. */
  const beardDensity = () => (photo?.baseline?.facial_hair === 'beard' ? THREE.MathUtils.clamp(photo.baseline.beard_density ?? 1, 0.2, 1) : 1);
  /** The sides of a full beard, as hair; the front is the photo's own beard or a painted one. */
  function applyBeard(on) {
    if (on && !beard && textures) head.parent.add(beard = buildFuzz(head, 'beard'));
    if (beard) { beard.visible = on; beard.material.color.copy(new THREE.Color(beardColour(hairHex))).multiplyScalar(1.4 + 1.6 * (1 - beardDensity())); beard.userData.density(beardDensity()); }
  }
  let widthScale = 1;
  /** Built hair lies on the shipped head: it goes with the skin when the face model reshapes the head. */
  function layHair(m) {
    const skin = shaped?.skin ?? null, width = m.hangs ? widthScale : 1; // long hair is not in the scaled group: the part on the head is made wider in place
    const over = m.hangs ? cloth : null;
    if (m.skin === skin && m.width === width && m.over === over) return;
    m.skin = skin; m.width = width; m.over = over;
    for (const { geo, built } of m.lying) {
      const p = geo.attributes.position.array;
      p.set(skin ? moveWithSkin(built, skin) : built);
      if (m.hangs && geo === m.strandMesh.geometry && width !== 1) for (let i = 0; i < p.length; i += 3) p[i] *= 1 + (width - 1) * withHead(p[i + 1]);
      if (m.hangs && geo === m.strandMesh.geometry) m.dress(over, p);
      geo.attributes.position.needsUpdate = true;
    }
  }
  /** 0: dark hair, 1: fair. The roots of dark hair lie in shade; fair hair lets the light through, and cut short it is nearly as light as the long hair above it. */
  const fairness = (c) => Math.max(0, Math.min(1, (0.3 * c.r + 0.6 * c.g + 0.1 * c.b - 0.03) / 0.27));
  function applyHair(style) {
    const target = new THREE.Color(hairHex);
    const proc = PROCEDURAL_STYLES.includes(style);
    hair.visible = !proc && style !== 'bald' && style !== 'buzz';
    // the shipped hair texture is the default dark brown: multiplying by (wanted / default) gives the wanted colour with its own strands and shine
    if (textures) hair.material.color.setRGB(...['r', 'g', 'b'].map((k) => Math.min(6, target[k] / Math.max(hairShipped[k], 1e-4))));
    for (const [name, m] of Object.entries(made)) showMade(m, proc && name === keyOf(style));
    if (proc) {
      const m = procedural(style);
      m.style = style;
      showMade(m, true);
      layHair(m);
      if (m.fuzz) { m.fuzz.visible = true; m.fuzz.material.color.copy(target).multiplyScalar(style === 'photo' ? 2 * hairTint(style) : LOCKS[style] ? 0.7 + 1.1 * fairness(target) : 1.4 + 0.4 * fairness(target)); }
      m.strands.color.copy(target).multiplyScalar(hairTint(style));
      m.scalp.color.copy(target).multiplyScalar(scalpDarkness(style) * hairTint(style));
      m.group.matrix.copy(toBone).multiply(new THREE.Matrix4().makeScale(widthScale, 1, 1));
    }
  }
  function repaint() {
    if (!painter) return;
    // the app's gains work on sRGB numbers; the shader works in linear light, hence the power
    // the colour cast correction (per-channel linear gains from the whites of the eyes) goes onto the photo first; "Match patch to skin" then moves
    // what is left towards the skin swatch, which already carries the same correction, so face, neck and hands agree
    const cast = validGains(photo?.cast) ? photo.cast : [1, 1, 1];
    const skinC = photo?.skinMedian ? tintHex(photo.skinMedian, cast) : null;
    const residual = skinC ? colorGains(hexToRgb(skinC), hexToRgb(skinHex), photo.match ?? 1).map((g) => g ** 2.2) : [1, 1, 1];
    const gain = residual.map((g, i) => g * cast[i]);
    painter.paint({ makeup: ready?.paint, beardDensity: beardDensity(), tone: vec(skinHex), photo: photo?.texture ?? null, gain, photoSkin: skinC && vec(skinC), facial, facialPhoto: { none: 0, moustache: 1, beard: 2 }[photo?.baseline?.facial_hair] ?? 0, hairTone: vec(beardColour(hairHex)), bald: lastSpec.hair_style === 'bald' || !!fuzzOf(lastSpec.hair_style), clean: (!!photo && lastSpec.hair_style === 'photo') || figure === 'female', female: figure === 'female', hardLight: photo?.hardLight ?? 0, sideLight: photo?.sideLight ?? 0 });
    eyes.eyePhoto.value = photo?.texture ?? null;
    eyes.eyesOn.value = photo ? 1 : 0;
    eyes.eyeSide.value = photo?.sideLight ?? 0;
    // eyes keep their own colour: only brightness follows the skin, or brown eyes and whites would turn orange or grey
    // (the brightness follows the skin; the colour cast correction is applied to the whites as well, or they would stay orange)
    const bright = residual[0] * 0.3 + residual[1] * 0.5 + residual[2] * 0.2;
    eyes.eyeGain.value.set(bright * cast[0], bright * cast[1], bright * cast[2]);
  }
  let lastSpec = spec, faceNow = '';
  function applySpec(input) {
    const s = normalizeSpec(input);
    lastSpec = s;
    skinHex = s.skin_tone;
    bodyTone.value.copy(vec(skinHex));
    root.scale.setScalar(s.height);
    setFigure(s.figure);
    build.set(s.figure, s.body_shape, { arms: s.figure === 'male' });
    if (s.ready_face !== faceNow) { faceNow = s.ready_face; setReadyFace(faceOf('male', faceNow)); if (!photo) return; } // (it comes back here with the new face)
    const w = shapeWeights(s, { mouth_width: photo?.baseline?.mouth_width });
    w.shape_full = photo && !shaped ? fullnessOf(photo.baseline?.face_ratio) : 0; // a round face in the photo: fuller cheeks and jaw than the lean shipped head (the face model has its own)
    w.shape_full += { full: 0.8, strong: 0.25 }[s.body_shape] ?? 0;
    w.shape_length = s.chin_shorten / (LENGTH_REACH * 100); // centimetres -> morph weight
    w.shape_female = figure === 'female' ? 1 : 0;
    if (figure === 'female') { // her jaw, chin and nose, where nothing from the photo shapes them (its outline or the face model would, and its picture shows the nose)
      if (!fit && (!shaped || !photo)) { w.shape_jaw += FEMALE_FACE.shape_jaw; w.shape_chin += FEMALE_FACE.shape_chin; }
      if (!photo) w.shape_nose += FEMALE_FACE.shape_nose;
    }
    for (const m of [head, hair]) for (const n in w) if (n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = w[n];
    widthScale = (1 + w.shape_width * SHAPE_REACH.shape_width) * (fit ? fit.temple : 1); // procedural hair is scaled as a whole: the temples' scale (the face model moves it with the skin instead: layHair)
    const facialNow = { none: 0, stubble: 0.6, moustache: 1, beard: 2 }[s.facial_hair];
    hairHex = s.hair_color;
    facial = facialNow;
    applyHair(s.hair_style);
    applyBeard(s.facial_hair === 'beard');
    repaint();
  }
  /** A ready face (faces.js): the shipped head in another person's shape, while no photo shapes it. weights: how far from the shipped head's own, per shape of the face model; null: as shipped. */
  let ready = null;
  head.geometry.setAttribute('noInk', new THREE.BufferAttribute(Float32Array.from({ length: shippedHead.length / 3 }, (_, i) => { const [x, y, z] = shippedHead.subarray(3 * i, 3 * i + 3); return Math.abs(x) > 0.04 && y > 1.545 && y < 1.66 && z > -0.012 && z < 0.07 ? 1 : 0; }), 1)); // drawing.js: at the corner of the jaw the skin folds in, and the drawn line came out as three
  const headNormals = head.geometry.attributes.normal.array.slice(), isBall = (i) => inEyeUv(head.geometry.attributes.uv.getX(i), head.geometry.attributes.uv.getY(i));
  function setReadyFace(face) {
    ready = face && faceModel ? face : null;
    if (!photo) setPhotoFace(null);
  }
  function readyShape() {
    const balls = [eyes.eyeCentreR.value.toArray(), eyes.eyeCentreL.value.toArray()];
    return onceFor(ready, `male ${shippedHead.length} ${balls}`, () => {
      const id = faceModel.c0.map((v, k) => v + (ready.weights?.[k] ?? 0)), moved = shapeDeltas(faceModel, id, 'head', shippedHead), hairMoved = shapeDeltas(faceModel, id, 'hair', shippedHair), skin = skinMoves(shippedHead, moved);
      featureDeltas(shippedHead, ready.features, balls, isBall).forEach((v, i) => { moved[i] += v; }); featureDeltas(shippedHair, ready.features, balls, () => false).forEach((v, i) => { hairMoved[i] += v; });
      return { head: moved, skin, hair: hairMoved, normals: movedNormals(shippedHead, shippedHead.map((v, i) => v + moved[i]), head.geometry.index.array, headNormals) };
    });
  }
  function setPhotoFace(opts) {
    photo = opts?.texture && opts?.landmarks ? { ...opts } : null;
    const position = head.geometry.attributes.position;
    let points = null;
    fit = forward = shaped = headMoved = null; // no usable outline: the head keeps the estimate from the landmarks
    shapeState = null;
    if (photo) {
      try {
        const placed = placeLips(opts.lips, photo.landmarks); // the detector's mouth corners sit on a moustache as often as on the lips
        const landmarks = { ...refineEyesIn(photo.texture.image, photo.landmarks, opts.features), ...(placed && { mouth_right: placed.right, mouth_left: placed.left }) };
        points = faceShape(landmarks);
        const apart = Math.hypot(landmarks.left_eye[0] - landmarks.right_eye[0], landmarks.left_eye[1] - landmarks.right_eye[1]);
        const lift = landmarks.iris && eyes.eyeRadius.value ? apart * irisLift(landmarks.iris * (1 + EYE_MAGNIFY), eyes.eyeRadius.value / EYES_BETWEEN) : 0;
        const aimed = { ...landmarks, right_eye: [landmarks.right_eye[0], landmarks.right_eye[1] + lift], left_eye: [landmarks.left_eye[0], landmarks.left_eye[1] + lift] };
        const features = placeFeatures(opts.features, points, photo.landmarks), names = [...LANDMARK_NAMES, ...Object.keys(features?.head ?? {})];
        if (features) { Object.assign(points, features.head); Object.assign(aimed, features.photo); } // nose and lips of the head get the size of those in the photo, so the photo's lie on them
        const warp = thinPlateWarp(names.map((n) => points[n]), names.map((n) => aimed[n]));
        reshape(position.array, shippedHead, points);
        // the 3D face model, fitted to the photo's points, shapes the whole face; without it the outline fit does what it can
        const model = fitModel(opts.faceMesh, opts.fit);
        shapeState = model.head ? { used: true, fit: model.fit } : { used: false, reason: model.reason };
        if (model.head) shaped = model;
        // the fit plans the chin from where the photo fit left it
        else if (opts.fit) fit = planFit(opts.fit, (chinRow(position.array) ?? 0) - (chinRow(shippedHead) ?? 0));
        // the face model's offsets from where the photo fit left each vertex: the head ends up exactly in the model's shape
        const modelMove = shaped && Float32Array.from(position.array, (v, i) => shippedHead[i] + shaped.head[i] - v);
        if (opts.profile) {
          const planned = modelMove ?? fitDeltas(shippedHead, fit), now = position.array.map((v, i) => v + planned[i]);
          const plan = planProfile(opts.profile, now, head.geometry.index.array, featurePairs(opts.features, points, features, shippedHead, now));
          if (plan) forward = Float32Array.from({ length: position.count }, (_, i) => profileOffset(plan, now[3 * i], now[3 * i + 1], now[3 * i + 2]));
        }
        if (painter) {
          // the photo is looked up where each vertex is shown, after the fit's chin move
          const shown = modelMove ? Float32Array.from({ length: position.count }, (_, i) => modelMove[3 * i + 1] * chinZone(shippedHead[3 * i], shippedHead[3 * i + 1], shippedHead[3 * i + 2])) : photoLift(shippedHead, fit);
          let outline = AVERAGE_OUTLINE, lips = null;
          if (photo.skinMedian) {
            const { pixels, size } = readPhoto(renderer, photo.texture), skin = hexToRgb(photo.skinMedian);
            outline = measureOutline(pixels, size, landmarks, skin, { beard: photo.baseline?.facial_hair === 'beard' });
            photo.hardLight = measureHardLight(pixels, size, landmarks); photo.sideLight = measureSideLight(pixels, size, landmarks);
            lips = measureLips(pixels, size, landmarks, skin);
          }
          painter.aim({ ...fitOutline(warp, withFaceEdge(outline, opts.faceMesh), { between: EYES_BETWEEN, y: EYE_Y }, landmarks, photoHair ? (curveOf('photo')[0][0] - EYE_Y) / EYES_BETWEEN : undefined), eyeCentres: [aimed.right_eye, aimed.left_eye], brows: browsOf(opts.faceMesh, landmarks) }, (x, y, z, i) => shown[i]);
          mouthFromPhoto(eyes, head.geometry, position, landmarks, lips, placed);
          eyes.irisR.value.set(...landmarks.right_eye); eyes.irisL.value.set(...landmarks.left_eye); // the irises, for the eye shading
          eyes.irisSize.value = landmarks.iris ?? IRIS_RADIUS;
          eyes.irisUnit.value = apart;
        }
      } catch { photo = points = fit = forward = shaped = shapeState = null; } // unusable landmarks: stay with the shipped face
    }
    if (!points) { reshape(position.array, shippedHead, null); eyes.mouthOn.value = 0; eyes.irisUnit.value = 0; }
    if (!points && ready) shaped = readyShape();
    head.geometry.attributes.normal.array.set((!points && shaped?.normals) || headNormals); head.geometry.attributes.normal.needsUpdate = true;
    const ears = points && planEars(opts.ears);
    if (shaped) {
      headMoved = fitDeltas(shippedHead, null, ears, forward); // the ears and the side photo's profile, as with the outline
      for (let i = 0; i < headMoved.length; i++) headMoved[i] += shippedHead[i] + shaped.head[i] - position.array[i];
      setFitDeltas(head, headMoved); setFitDeltas(hair, shaped.hair);
    } else { setFit(head, fit, shippedHead, ears, forward); setFit(hair, fit, shippedHair); }
    position.needsUpdate = true;
    wearGlasses(points ? opts.glasses : null, ears);
    applySpec(lastSpec); // the mouth morph is relative to what the photo fit already gave
    dressUp(); // earrings and hats go with the reshaped head
  }

  // The browser may drop all graphics memory (driver reset, laptop waking up). three.js reloads normal textures by itself,
  // but the painted head texture has to be painted again.
  if (painter) renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(repaint));

  const look = createEyeTurner(model);

  const shapes = [head, hair].filter((m) => m.morphTargetDictionary);
  function setExpression(e) { // called last in avatar.update, when all joints are set
    follow.apply(joints, { collar: 1, palm: Math.PI / 2 });
    const w = morphWeights(e, JAW);
    // the photo's mouth opens in the texture; the lip geometry stays (only a trace of jaw), and puckers would only bend the photo
    const drawn = eyes.mouthOn.value > 0.5;
    eyes.mouthOpen.value = drawn ? (e.exact ? Math.max(0, Math.min(1, e.open ?? 0)) : mouthSpeech(e.open ?? 0)) : 0;
    eyes.mouthWide.value = mouthWidth(e.widthFactor ?? 1); // "oo" narrower, "ee" wider
    if (drawn) { w.jawOpen *= 0.1; w.mouthPucker = w.mouthFunnel = w.mouthStretchLeft = w.mouthStretchRight = w.mouthSmileLeft = w.mouthSmileRight = 0; }
    eyes.shut.value = ramp(0.1, 0.5, w.eyeBlinkLeft);
    eyes.blink.value = w.eyeBlinkLeft;
    faceBones?.set(expressionOffsets(e.face, { blink: e.blink })); // the mood's face (brows, lids, cheeks, mouth corners)
    const lowered = lidFollow(e.gaze?.[1] ?? 0) + squintLid(e.face, e.blink); // the upper lids follow the eyes down (the shape only: the plain closed lids stay away), and narrow in a squint
    w.eyeBlinkLeft = Math.min(1, w.eyeBlinkLeft + lowered); w.eyeBlinkRight = Math.min(1, w.eyeBlinkRight + lowered);
    applyMirror(w, e.mirror, JAW, { drawn }); // mirror mode: the webcam's lids, smile and mouth (a smile stays on a photo face: the picture moves with the lips)
    for (const m of shapes) for (const n in w) if (n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = w[n];
    look(e.gaze ?? [0, 0]);
  }
  applySpec(spec);

  return {
    root, joints, rest, kind: 'male', poses: THINK, setFingers: fingers.set, shift: (x) => { model.position.x = x; }, applySpec, setReadyFace, setPhotoFace, setPhotoHair, setExpression, wear, faceShape: () => shapeState,
    setPhotoMatch(v) { if (photo) { photo.match = v; repaint(); } },
    setPhotoCast(gains) { if (photo) { photo.cast = gains; repaint(); } },
    bones: follow.bones, parts: { head, body, hair }, get hasPhoto() { return !!photo; },
  };
}
