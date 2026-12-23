// The realistic female body: Microsoft Rocketbox "Female_Adult_01" (MIT licence, see public/models/female01/LICENSE.md),
// converted by tools/convert-rocketbox.mjs. Same interface as maleRig.js, so gestures, blinking, gaze and lip sync are the same code.
//
//   const avatar = createAvatar(buildFemaleRig(await loadFemaleBody()));
//
// She has a file of her own because maleRig.js is measured on the man's head and body: hair styles and dress-up do not fit her yet
// (docs/FEMALE_BODY.md). What can be changed: skin tone, hair colour, height and the face from a photo (femaleFace.js). A mask
// (tools/make-female-mask.py) says where skin and hair are.
import * as THREE from 'three';
import { createEyeTurner } from './eyeBones.js';
import { lidFollow } from './eyes.js';
import { createFemaleFace, loadFaceMap } from './femaleFace.js';
import { loadFaceModel } from './faceModel.js';
import { morphWeights } from './faceMorphs.js';
import { FACE_MODEL_URL, SKIN_GLSL, THINK, mouthSpeech, mouthWidth } from './maleRig.js';
import { BIPED, createRetarget, proxyJoints } from './retarget.js';
import { DEFAULT_SPEC, FEMALE_HAIR, normalizeSpec } from './spec.js';
import { RELIEF_GLSL, reliefFragment, skinScatter } from './surface.js';

export const MODEL_URL = '/models/female01/';
// Mean colours of the shipped pictures, printed by tools/make-female-mask.py.
const HEAD_SKIN = '#bb8869', BODY_SKIN = '#cf9e84', HEAD_HAIR = FEMALE_HAIR, LOOSE_HAIR = '#9c7752';
const JAW = 0.65; // jawOpen = 1 drops her chin 1.7 cm; with this she opens as far as the man
const FORWARD = 0.055; // the model stands this far behind the middle: the camera turns around her head, not in front of it
/** How high her eyes are, as a share of the man's (1.612 m and 1.686 m): the face view looks there. */
export const FACE_HEIGHT = 1.612 / 1.686;

const vec = (hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };
/** What the shipped hair is multiplied by (linear light) to come out in the wanted colour with its own strands. */
export function hairGain(wanted, shipped) {
  const w = vec(wanted), s = vec(shipped);
  return new THREE.Vector3(...['x', 'y', 'z'].map((k) => Math.min(6, w[k] / Math.max(s[k], 1e-4))));
}

export async function loadFemaleBody(url = MODEL_URL, faceUrl = FACE_MODEL_URL) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new THREE.TextureLoader();
  const texture = async (name, color = true) => {
    const t = await loader.loadAsync(url + name);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.name = name;
    t.anisotropy = 4;
    return t;
  };
  const [gltf, head, body, hair, mask, faceModel, faceMap] = await Promise.all([
    new GLTFLoader().loadAsync(`${url}female01.glb`), texture('head.jpg'), texture('body.jpg'), texture('hair.png'), texture('skin-mask.png', false),
    loadFaceModel(faceUrl), loadFaceMap(`${url}face-map.bin`), // null when they cannot be had: the head keeps the outline fit
  ]);
  return { model: gltf.scene, textures: { head, body, hair, mask }, faceModel, faceMap };
}

/** The body: skin moves to the wanted tone, clothes stay. The head is painted by femaleFace.js. */
function bodyMaterial({ map, mask, tone }) {
  const m = new THREE.MeshStandardMaterial({ name: 'body', map, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { skinTone: tone, skinShipped: { value: vec(BODY_SKIN) }, skinMask: { value: mask } });
    s.fragmentShader = `uniform vec3 skinTone, skinShipped; uniform sampler2D skinMask; float skinPart = 0.0;\n${SKIN_GLSL}\n${RELIEF_GLSL}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>
        skinPart = texture2D(skinMask, vMapUv).g;
        diffuseColor.rgb = toTone(diffuseColor.rgb, skinTone, skinShipped, skinPart);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.55, skinPart);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${reliefFragment({ map: 'map', uv: 'vMapUv', pores: 900, poreDepth: 0.00004, detailDepth: 0.0016 })}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= mix(0.5, 0.7, skinPart);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${skinScatter('skinPart')}`);
  };
  m.customProgramCacheKey = () => 'female-body';
  return m;
}

/** Loose hair and lashes are one mesh; the lashes (a corner of the picture) keep their own black. */
function hairMaterial(map, gain) {
  const m = new THREE.MeshStandardMaterial({ name: 'hair', map, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.35 }); // cut out, not blended: half-clear edges hid the strands behind them and let the background through as pale dots
  m.onBeforeCompile = (s) => {
    s.uniforms.hairGain = gain;
    s.fragmentShader = `uniform vec3 hairGain;\n${s.fragmentShader}`.replace('#include <map_fragment>',
      '#include <map_fragment>\n if (!(vMapUv.x > 0.74 && vMapUv.y < 0.15)) diffuseColor.rgb *= hairGain;');
  };
  m.customProgramCacheKey = () => 'female-hair';
  return m;
}

/** textures may be left out (tests): then only shape and movement are there. @param renderer needed for skin tone, hair colour and photo face on the head; without it (tests) the shipped picture stays */
export function buildFemaleRig({ model, textures, faceModel = null, faceMap = null }, { renderer = null, spec = DEFAULT_SPEC } = {}) {
  const root = new THREE.Group();
  root.name = 'avatar-root';
  model.position.z = FORWARD;
  root.add(model);
  const [head, body, hair] = ['head', 'body', 'hair'].map((n) => model.getObjectByName(n));
  const { joints, rest } = proxyJoints();
  const follow = createRetarget(model, BIPED);
  if (follow.missing.length) throw new Error(`The body is missing bones: ${follow.missing.join(', ')}`);
  const look = createEyeTurner(model);

  const tone = { value: vec(spec.skin_tone) }, headHair = { value: new THREE.Vector3(1, 1, 1) }, looseHair = { value: new THREE.Vector3(1, 1, 1) };
  for (const m of [head, body, hair]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  if (textures) {
    body.material = bodyMaterial({ map: textures.body, mask: textures.mask, tone });
    hair.material = hairMaterial(textures.hair, looseHair);
  }
  const face = createFemaleFace({ head, hair, model, textures, renderer, faceModel, faceMap, shipped: HEAD_SKIN, hairGain: headHair, roughness: 0.6 }), { eyes } = face;

  function applySpec(input) {
    const s = normalizeSpec(input);
    tone.value.copy(vec(s.skin_tone));
    headHair.value.copy(hairGain(s.hair_color, HEAD_HAIR));
    looseHair.value.copy(hairGain(s.hair_color, LOOSE_HAIR));
    root.scale.setScalar(s.height);
    face.setLook(tone.value, s.skin_tone);
  }

  const shapes = [head, hair].filter((m) => m.morphTargetDictionary);
  function setExpression(e) { // called last in avatar.update, when all joints are set
    follow.apply(joints, { collar: 1, palm: Math.PI / 2 });
    const w = morphWeights(e, JAW), lowered = lidFollow(e.gaze?.[1] ?? 0); // the upper lids follow the eyes down
    // a photo's mouth opens in the picture, as on the man: the lips themselves stay (only a trace of jaw)
    const drawn = eyes.mouthOn.value > 0.5;
    eyes.mouthOpen.value = drawn ? (e.exact ? Math.max(0, Math.min(1, e.open ?? 0)) : mouthSpeech(e.open ?? 0)) : 0;
    eyes.mouthWide.value = mouthWidth(e.widthFactor ?? 1);
    if (drawn) { w.jawOpen *= 0.1; w.mouthPucker = w.mouthFunnel = w.mouthStretchLeft = w.mouthStretchRight = w.mouthSmileLeft = w.mouthSmileRight = 0; }
    eyes.shut.value = THREE.MathUtils.smoothstep(w.eyeBlinkLeft, 0.1, 0.5);
    eyes.blink.value = w.eyeBlinkLeft;
    w.eyeBlinkLeft = Math.min(1, w.eyeBlinkLeft + lowered); w.eyeBlinkRight = Math.min(1, w.eyeBlinkRight + lowered);
    for (const m of shapes) for (const n in w) if (n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = w[n];
    look(e.gaze ?? [0, 0]);
  }
  applySpec(spec);

  return { root, joints, rest, kind: 'female', poses: THINK, faceHeight: FACE_HEIGHT, applySpec, setExpression, bones: follow.bones, parts: { head, body, hair }, colours: { tone, headHair, looseHair },
    setPhotoFace: face.setPhoto, setPhotoMatch: face.setMatch, setPhotoCast: face.setCast, faceShape: face.faceShape, get hasPhoto() { return !!face.photo; } };
}
