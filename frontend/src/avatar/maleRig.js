// The realistic male body: Microsoft Rocketbox "Male_Adult_08" (MIT licence, see public/models/male08/LICENSE.md),
// converted by tools/convert-rocketbox.mjs. Same interface as styledRig.js, so gestures, blinking and lip sync are unchanged.
//
//   const assets = await loadMaleBody();                       // files in public/models/male08
//   const avatar = createAvatar(buildMaleRig(assets, { renderer }));
//
// Skin tone: a mask says where skin is in the textures; those parts are multiplied towards the wanted tone.
// Photo face: the head's nose and mouth move to the proportions of the photo (faceShape), then the picture is drawn from
// the front into a copy of the head texture, matched on five points (warp.js). The eyeballs show the photo's own eyes. A
// second, small texture has plain lids; it takes over while the eyes close, so a closed lid never shows an open eye.
// Hair, clothes and body shape are fixed as shipped.
import { refineEyesIn } from './findEyes.js';
import * as THREE from 'three';
import { colorGains, hexToRgb } from './faceCanvas.js';
import { morphWeights } from './faceMorphs.js';
import { BIPED, createRetarget, proxyJoints } from './retarget.js';
import { DEFAULT_SPEC, normalizeSpec } from './spec.js';
import { LANDMARK_NAMES, thinPlateWarp } from './warp.js';

export const MODEL_URL = '/models/male08/';
// Average skin colour in the shipped textures (printed by tools/convert-rocketbox-textures.py).
const HEAD_SKIN = '#b27c5d', BODY_SKIN = '#ba846d';
// The five points on this face, from the front, in metres (measured on the model; its right is -x).
export const FACE_POINTS = {
  right_eye: [-0.0325, 1.6845], left_eye: [0.0325, 1.6845], nose: [0, 1.6517], mouth_right: [-0.0246, 1.6173], mouth_left: [0.0246, 1.6173],
};
const FACE_BOX = { u0: 0.2, u1: 0.8, v0: 0.3, v1: 0.95 }; // the front of the face in the head texture
const EYES_BETWEEN = FACE_POINTS.left_eye[0] * 2, EYE_Y = FACE_POINTS.left_eye[1];
const PHOTO_LIGHT = 0.3; // share of the photo that shows without scene light
const JAW = 0.6; // jawOpen = 1 drops this chin 1.9 cm

const linear = (hex) => new THREE.Color(hex); // three.js converts sRGB hex to linear
const vec = (hex) => { const c = linear(hex); return new THREE.Vector3(c.r, c.g, c.b); };
/**
 * Moves shipped skin to the wanted tone. Lighter tones keep less of the texture's contrast, and a pixel that would get
 * too bright is dimmed as a whole: cutting off only its red would turn pale skin green.
 */
const SKIN_GLSL = /* glsl */`
  vec3 toTone(vec3 c, vec3 tone, vec3 shipped, float amount) {
    float lighter = clamp(dot(tone, vec3(0.33)) / dot(shipped, vec3(0.33)) - 1.0, 0.0, 1.0);
    vec3 t = tone * pow(c / shipped, vec3(1.0 - 0.45 * lighter));
    t /= max(1.0, max(t.r, max(t.g, t.b)) / 0.95);
    return mix(c, t, amount);
  }`;

// "Think" with the hand under the chin. The shared gesture is made for the simple body; here it folded the arm into the chest.
const THINK_ARM = { shoulder: [-0.56, 0.67, 0], elbow: [-2.19, 0, 0], wrist: [-0.2, 0, 0] }; // worked out from this body's arm lengths
const THINK = {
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

export async function loadMaleBody(url = MODEL_URL) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new THREE.TextureLoader();
  const texture = async (name, color = true) => {
    const t = await loader.loadAsync(url + name);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.name = name;
    t.anisotropy = 4;
    return t;
  };
  const [gltf, head, body, hair, mask] = await Promise.all([
    new GLTFLoader().loadAsync(`${url}male08.glb`), texture('head.jpg'), texture('body.jpg'), texture('hair.png'), texture('skin-mask.png', false),
  ]);
  return { model: gltf.scene, textures: { head, body, hair, mask } };
}

/**
 * Where nose and mouth go so the head has the proportions of the photo. Eyes stay put. Sides are kept equal (a slightly
 * turned head in the photo must not bend the face) and the change is limited, so odd landmarks cannot distort the head.
 */
export function faceShape(lm) {
  const [re, le] = [lm.right_eye, lm.left_eye], apart = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const k = EYES_BETWEEN / apart, eyeV = (re[1] + le[1]) / 2; // metres per picture unit
  const near = (v, want, by) => Math.max(want - by, Math.min(want + by, v));
  const noseY = near(EYE_Y - (lm.nose[1] - eyeV) * k, FACE_POINTS.nose[1], 0.009);
  const mouthY = near(EYE_Y - ((lm.mouth_right[1] + lm.mouth_left[1]) / 2 - eyeV) * k, FACE_POINTS.mouth_left[1], 0.009);
  const half = near((Math.abs(lm.mouth_left[0] - lm.mouth_right[0]) / 2) * k, FACE_POINTS.mouth_left[0], 0.006);
  if (![noseY, mouthY, half].every(Number.isFinite)) throw new Error('unusable landmarks');
  return { right_eye: FACE_POINTS.right_eye, left_eye: FACE_POINTS.left_eye, nose: [0, noseY], mouth_right: [-half, mouthY], mouth_left: [half, mouthY] };
}

const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Moves the front of the face from the shipped proportions to `points`, fading to nothing towards ears, neck and skull. */
export function reshape(positions, original, points) {
  const move = points && thinPlateWarp(LANDMARK_NAMES.map((n) => FACE_POINTS[n]), LANDMARK_NAMES.map((n) => points[n]));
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
  attribute vec2 photoUv; varying vec2 vPhoto, vTex, vAt; varying vec3 vN;
  void main() { vAt = position.xy; vPhoto = photoUv; vTex = uv; vN = normal; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const fragmentShader = /* glsl */`
  uniform sampler2D skin, mask, photo; uniform vec3 tone, shipped, gain, photoSkin; uniform vec4 box; uniform vec2 eye; uniform bool usePhoto, plainLids;
  varying vec2 vPhoto, vTex, vAt; varying vec3 vN;
  ${SKIN_GLSL}
  vec3 skinAt(vec2 p) { return toTone(texture2D(skin, p).rgb, tone, shipped, texture2D(mask, p).r); }
  void main() {
    vec3 base = skinAt(vTex);
    float shown = 0.0; // how much photo is here, kept in the alpha channel for the light below
    if (usePhoto) {
      if (vTex.x < box.x || vTex.x > box.y || vTex.y < box.z || vTex.y > box.w) discard;
      if (vPhoto.x < 0.0 || vPhoto.x > 1.0 || vPhoto.y < 0.0 || vPhoto.y > 1.0) discard;
      vec4 p = texture2D(photo, vec2(vPhoto.x, 1.0 - vPhoto.y));
      // place on the face in eye distances: x from the middle, y down from the eyes
      vec2 at = vec2(abs(vAt.x), eye.y - vAt.y) / (2.0 * eye.x);
      vec2 q = abs(at - vec2(0.0, 0.55)) / vec2(1.06, 1.2);
      float edge = pow(q.x * q.x * q.x + q.y * q.y * q.y, 1.0 / 3.0);
      // Towards the edge the picture may already show what is behind the person. Skin is warm; anything pale, grey, green or
      // blue there is background. Dark is hair only where brows and beard grow, elsewhere it may be a dark wall.
      float light = dot(p.rgb, vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01);
      float warm = smoothstep(0.12, 0.35, (p.r - p.b) / max(p.r, 0.001)) * smoothstep(0.0, 0.12, (p.r - p.g) / max(p.r, 0.001));
      float browZone = smoothstep(-0.7, -0.6, at.y) * (1.0 - smoothstep(-0.25, -0.1, at.y)) * (1.0 - smoothstep(0.88, 0.97, at.x));
      // a brow has skin above it, hair at the temples has more hair: look a fifth of an eye distance higher (eyes are 0.345 apart in the crop)
      vec4 above = texture2D(photo, vec2(vPhoto.x, 1.0 - (vPhoto.y - 0.07)));
      browZone *= smoothstep(0.35, 0.6, dot(above.rgb, vec3(0.33)) / max(dot(photoSkin, vec3(0.33)), 0.01));
      browZone *= smoothstep(-0.62, -0.5, at.y - 0.12 * smoothstep(0.6, 1.0, at.x));
      float beardZone = smoothstep(0.6, 0.8, at.y) * (1.0 - smoothstep(0.6, 0.8, at.x));
      float hair = max((1.0 - smoothstep(0.25, 0.5, light)) * browZone, (1.0 - smoothstep(0.5, 0.8, light)) * beardZone);
      // skin fades out slowly, so no line shows on the cheek; brows and beard stay whole
      float soft = (1.0 - smoothstep(0.5, 0.95, edge)) * smoothstep(0.02, 0.6, p.a) * smoothstep(0.1, 0.75, normalize(vN).z);
      float full = max(1.0 - smoothstep(0.85, 1.0, edge), browZone) * max(smoothstep(0.0, 0.05, p.a), browZone) * smoothstep(0.05, 0.4, normalize(vN).z); // the oval cuts through wide brows; the picture goes on under it
      float cover = mix(soft, full, hair);
      float person = max(warm * (1.0 - smoothstep(1.7, 2.4, light)), hair);
      cover *= mix(1.0, person, smoothstep(0.45, 0.7, edge));
      // above the brows: the model's forehead, and nothing dark, or a fringe would print as a band
      cover *= (1.0 - smoothstep(0.62, 0.9, -at.y)) * mix(1.0, smoothstep(0.3, 0.7, light), smoothstep(0.48, 0.62, -at.y));
      // the picture brings its own brows: cover the shipped ones with skin from the forehead above them
      vec2 toEye = vec2(abs(vAt.x), vAt.y) - eye;
      float brow = 1.0 - smoothstep(0.7, 1.0, length((toEye - vec2(0.003, 0.0175)) / vec2(0.034, 0.013)));
      base = mix(base, skinAt(vTex + vec2(0.0, 0.055)), brow * step(0.0, normalize(vN).z));
      if (plainLids) cover *= smoothstep(0.8, 1.35, length(toEye / vec2(0.02, 0.0095)));
      base = mix(base, p.rgb * gain, cover);
      shown = cover;
    }
    gl_FragColor = vec4(clamp(base, 0.0, 1.0), shown);
  }`;

/** Draws the head texture: shipped skin -> wanted tone -> photo face. Everything happens on the graphics chip, in a few ms. */
function createHeadPainter(renderer, head, textures) {
  const size = textures.head.image.width;
  const makeTarget = (n) => new THREE.WebGLRenderTarget(n, n, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4,
  });
  const target = makeTarget(size), closed = makeTarget(size / 2); // closed: the same face with plain lids
  const uniforms = {
    skin: { value: textures.head }, mask: { value: textures.mask }, photo: { value: null }, usePhoto: { value: false }, plainLids: { value: false }, photoSkin: { value: new THREE.Vector3(0.5, 0.3, 0.2) },
    tone: { value: vec(HEAD_SKIN) }, shipped: { value: vec(HEAD_SKIN) }, eye: { value: new THREE.Vector2(...FACE_POINTS.left_eye) }, gain: { value: new THREE.Vector3(1, 1, 1) },
    box: { value: new THREE.Vector4(FACE_BOX.u0, FACE_BOX.u1, FACE_BOX.v0, FACE_BOX.v1) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const src = head.geometry, geo = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'uv']) geo.setAttribute(a, src.attributes[a]);
  geo.setIndex(src.index);
  const photoUv = new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2);
  geo.setAttribute('photoUv', photoUv);
  const face = new THREE.Mesh(geo, material);
  const plane = new THREE.PlaneGeometry(2, 2);
  plane.setAttribute('photoUv', plane.attributes.uv);
  const full = new THREE.Mesh(plane, material);
  face.frustumCulled = full.frustumCulled = false;
  const camera = new THREE.Camera();
  src.setAttribute('photoUv', photoUv); // the eyeballs look the photo up while drawing
  return {
    texture: target.texture, closed: closed.texture,
    aim(warp) {
      const p = src.attributes.position;
      for (let i = 0; i < p.count; i++) photoUv.setXY(i, ...warp(p.getX(i), p.getY(i)));
      photoUv.needsUpdate = true;
    },
    paint({ tone, photo, gain, photoSkin }) {
      uniforms.tone.value.copy(tone);
      uniforms.photo.value = photo;
      uniforms.gain.value.fromArray(gain);
      if (photoSkin) uniforms.photoSkin.value.copy(photoSkin);
      const before = renderer.getRenderTarget(), auto = renderer.autoClear;
      renderer.autoClear = false;
      for (const [to, lids] of photo ? [[target, false], [closed, true]] : [[target, false]]) {
        renderer.setRenderTarget(to);
        uniforms.usePhoto.value = false;
        renderer.render(full, camera);
        if (!photo) continue;
        uniforms.usePhoto.value = true; uniforms.plainLids.value = lids;
        renderer.render(face, camera);
      }
      renderer.setRenderTarget(before);
      renderer.autoClear = auto;
    },
  };
}

/** Adds to the head's material: the photo's eyes on the eyeballs, and plain lids while the eyes close. */
function addEyes(material, painter, eyes) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, eyes, { closedMap: { value: painter.closed } });
    s.vertexShader = `attribute vec2 photoUv; varying vec2 vPhotoUv;\n${s.vertexShader}`.replace('#include <uv_vertex>', '#include <uv_vertex>\n vPhotoUv = photoUv;');
    s.fragmentShader = `uniform sampler2D closedMap, eyePhoto; uniform vec3 eyeGain; uniform float eyesOn, shut, blink; varying vec2 vPhotoUv;\n${s.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
      if (eyesOn > 0.5) {
        if (vMapUv.x > 0.19 && vMapUv.x < 0.36 && vMapUv.y < 0.17) { // the eyeball's place in the texture
          diffuseColor.rgb = clamp(texture2D(eyePhoto, vec2(vPhotoUv.x, 1.0 - vPhotoUv.y)).rgb * eyeGain, 0.0, 1.0);
          // the lids leave a thin gap when closed: make it a lash line
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.018, 0.012), smoothstep(0.75, 1.0, blink));
        } else {
          float lids = 1.0 - smoothstep(0.7, 1.0, length((vec2(abs(vMapUv.x - 0.5), vMapUv.y) - vec2(0.07, 0.727)) / vec2(0.07, 0.045)));
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(closedMap, vMapUv).rgb, lids * shut);
        }
      }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // a photo brings its own shadows; lit like plain skin it gets them twice and turns muddy
      if (eyesOn > 0.5) totalEmissiveRadiance += diffuseColor.rgb * sampledDiffuseColor.a * ${PHOTO_LIGHT.toFixed(2)};`);
  };
}

/** @param renderer needed for skin tone and photo face on the head; without it (tests) the shipped head texture stays */
export function buildMaleRig({ model, textures }, { renderer = null, spec = DEFAULT_SPEC } = {}) {
  const root = new THREE.Group();
  root.name = 'avatar-root';
  root.add(model);
  const part = (n) => model.getObjectByName(n);
  const head = part('head'), body = part('body'), hair = part('hair');
  const { joints, rest } = proxyJoints();
  const follow = createRetarget(model, BIPED);
  if (follow.missing.length) throw new Error(`The body is missing bones: ${follow.missing.join(', ')}`);

  const eyes = { eyePhoto: { value: null }, eyeGain: { value: new THREE.Vector3(1, 1, 1) }, eyesOn: { value: 0 }, shut: { value: 0 }, blink: { value: 0 } };
  const shippedHead = head.geometry.attributes.position.array.slice();
  const bodyTone = { value: vec(BODY_SKIN) };
  for (const m of [head, body, hair]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  if (textures) {
    const painter = renderer && createHeadPainter(renderer, head, textures);
    head.material = new THREE.MeshStandardMaterial({ name: 'head', map: painter ? painter.texture : textures.head, roughness: 0.7 });
    body.material = new THREE.MeshStandardMaterial({ name: 'body', map: textures.body, roughness: 0.85 });
    body.material.onBeforeCompile = (s) => {
      s.uniforms.skinTone = bodyTone; s.uniforms.skinShipped = { value: vec(BODY_SKIN) }; s.uniforms.skinMask = { value: textures.mask };
      s.fragmentShader = `uniform vec3 skinTone, skinShipped; uniform sampler2D skinMask;\n${SKIN_GLSL}\n${s.fragmentShader}`.replace('#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb = toTone(diffuseColor.rgb, skinTone, skinShipped, texture2D(skinMask, vMapUv).g);');
    };
    hair.material = new THREE.MeshStandardMaterial({ name: 'hair', map: textures.hair, roughness: 0.8, side: THREE.DoubleSide, transparent: true, alphaTest: 0.02 });
    if (painter) addEyes(head.material, painter, eyes);
    head.userData.painter = painter;
  }
  const painter = head.userData.painter ?? null;

  let skinHex = DEFAULT_SPEC.skin_tone;
  let photo = null;
  function repaint() {
    if (!painter) return;
    // the app's gains work on sRGB numbers; the shader works in linear light, hence the power
    const gain = photo?.skinMedian ? colorGains(hexToRgb(photo.skinMedian), hexToRgb(skinHex), photo.match ?? 1).map((g) => g ** 2.2) : [1, 1, 1];
    painter.paint({ tone: vec(skinHex), photo: photo?.texture ?? null, gain, photoSkin: photo?.skinMedian && vec(photo.skinMedian) });
    eyes.eyePhoto.value = photo?.texture ?? null;
    eyes.eyesOn.value = photo ? 1 : 0;
    // eyes keep their own colour: only brightness follows the skin, or brown eyes and whites would turn orange or grey
    eyes.eyeGain.value.setScalar(gain[0] * 0.3 + gain[1] * 0.5 + gain[2] * 0.2);
  }
  function applySpec(input) {
    const s = normalizeSpec(input);
    skinHex = s.skin_tone;
    bodyTone.value.copy(vec(skinHex));
    root.scale.setScalar(s.height);
    repaint();
  }
  function setPhotoFace(opts) {
    photo = opts?.texture && opts?.landmarks ? { ...opts } : null;
    const position = head.geometry.attributes.position;
    let points = null;
    if (photo) {
      try {
        const landmarks = refineEyesIn(photo.texture.image, photo.landmarks);
        points = faceShape(landmarks);
        const warp = thinPlateWarp(LANDMARK_NAMES.map((n) => points[n]), LANDMARK_NAMES.map((n) => landmarks[n]));
        reshape(position.array, shippedHead, points);
        painter?.aim(warp);
      } catch { photo = points = null; } // unusable landmarks: stay with the shipped face
    }
    if (!points) reshape(position.array, shippedHead, null);
    position.needsUpdate = true;
    repaint();
  }

  // The browser may drop all graphics memory (driver reset, laptop waking up). three.js reloads normal textures by itself,
  // but the painted head texture has to be painted again.
  if (painter) renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(repaint));

  const shapes = [head, hair].filter((m) => m.morphTargetDictionary);
  function setExpression(e) { // called last in avatar.update, when all joints are set
    follow.apply(joints, { collar: 1, palm: Math.PI / 2 });
    const w = morphWeights(e, JAW);
    eyes.shut.value = ramp(0.1, 0.5, w.eyeBlinkLeft);
    eyes.blink.value = w.eyeBlinkLeft;
    for (const m of shapes) for (const n in w) if (n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = w[n];
  }
  applySpec(spec);

  return {
    root, joints, rest, kind: 'male', poses: THINK, applySpec, setPhotoFace, setExpression,
    setPhotoMatch(v) { if (photo) { photo.match = v; repaint(); } },
    bones: follow.bones, parts: { head, body, hair }, get hasPhoto() { return !!photo; },
  };
}
