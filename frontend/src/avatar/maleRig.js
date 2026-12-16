// The realistic male body: Microsoft Rocketbox "Male_Adult_08" (MIT licence, see public/models/male08/LICENSE.md),
// converted by tools/convert-rocketbox.mjs. Same interface as styledRig.js, so gestures, blinking and lip sync are unchanged.
//
//   const assets = await loadMaleBody();                       // files in public/models/male08
//   const avatar = createAvatar(buildMaleRig(assets, { renderer }));
//
// Skin tone: a mask says where skin is in the textures; those parts are multiplied towards the wanted tone.
// Photo face: the picture is drawn from the front into a copy of the head texture, matched on five points (warp.js).
// Hair, clothes and body shape are fixed as shipped.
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

const vertexShader = /* glsl */`
  attribute vec2 photoUv; varying vec2 vPhoto, vTex, vAt; varying vec3 vN;
  void main() { vAt = position.xy; vPhoto = photoUv; vTex = uv; vN = normal; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const fragmentShader = /* glsl */`
  uniform sampler2D skin, mask, photo; uniform vec3 tone, shipped, gain; uniform vec4 box; uniform vec2 eye; uniform bool usePhoto;
  varying vec2 vPhoto, vTex, vAt; varying vec3 vN;
  ${SKIN_GLSL}
  vec3 skinAt(vec2 p) { return toTone(texture2D(skin, p).rgb, tone, shipped, texture2D(mask, p).r); }
  void main() {
    vec3 base = skinAt(vTex);
    if (usePhoto) {
      if (vTex.x < box.x || vTex.x > box.y || vTex.y < box.z || vTex.y > box.w) discard;
      if (vPhoto.x < 0.0 || vPhoto.x > 1.0 || vPhoto.y < 0.0 || vPhoto.y > 1.0) discard;
      vec4 p = texture2D(photo, vec2(vPhoto.x, 1.0 - vPhoto.y));
      // the picture brings its own brows: cover the shipped ones with skin from the forehead above them
      vec2 toEye = vec2(abs(vAt.x), vAt.y) - eye;
      float brow = 1.0 - smoothstep(0.7, 1.0, length((toEye - vec2(0.003, 0.0175)) / vec2(0.034, 0.013)));
      base = mix(base, skinAt(vTex + vec2(0.0, 0.055)), brow * smoothstep(0.1, 0.8, p.a) * step(0.0, normalize(vN).z)); // where the picture fades, they carry on
      // the lids keep plain skin, or a closed eye would show the picture's open eye
      float lids = smoothstep(0.8, 1.35, length(toEye / vec2(0.0165, 0.0085)));
      // stop a little above the brows: higher up a photo often shows a fringe, which would print as a dark band
      float forehead = 1.0 - smoothstep(0.026, 0.042, toEye.y);
      base = mix(base, p.rgb * gain, p.a * lids * forehead * smoothstep(0.1, 0.55, normalize(vN).z));
    }
    gl_FragColor = vec4(clamp(base, 0.0, 1.0), 1.0);
  }`;

/** Draws the head texture: shipped skin -> wanted tone -> photo face. Everything happens on the graphics chip, in a few ms. */
function createHeadPainter(renderer, head, textures) {
  const size = textures.head.image.width;
  const target = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4,
  });
  const uniforms = {
    skin: { value: textures.head }, mask: { value: textures.mask }, photo: { value: null }, usePhoto: { value: false },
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
  return {
    texture: target.texture,
    aim(warp) {
      const p = src.attributes.position;
      for (let i = 0; i < p.count; i++) photoUv.setXY(i, ...warp(p.getX(i), p.getY(i)));
      photoUv.needsUpdate = true;
    },
    paint({ tone, photo, gain }) {
      uniforms.tone.value.copy(tone);
      const before = renderer.getRenderTarget(), auto = renderer.autoClear;
      renderer.setRenderTarget(target);
      renderer.autoClear = false;
      uniforms.usePhoto.value = false;
      renderer.render(full, camera);
      if (photo) {
        uniforms.photo.value = photo; uniforms.gain.value.fromArray(gain); uniforms.usePhoto.value = true;
        renderer.render(face, camera);
      }
      renderer.setRenderTarget(before);
      renderer.autoClear = auto;
    },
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
    head.userData.painter = painter;
  }
  const painter = head.userData.painter ?? null;

  let skinHex = DEFAULT_SPEC.skin_tone;
  let photo = null;
  function repaint() {
    if (!painter) return;
    // the app's gains work on sRGB numbers; the shader works in linear light, hence the power
    const gain = photo?.skinMedian ? colorGains(hexToRgb(photo.skinMedian), hexToRgb(skinHex), photo.match ?? 1).map((g) => g ** 2.2) : [1, 1, 1];
    painter.paint({ tone: vec(skinHex), photo: photo?.texture ?? null, gain });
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
    if (photo) {
      try {
        const warp = thinPlateWarp(LANDMARK_NAMES.map((n) => FACE_POINTS[n]), LANDMARK_NAMES.map((n) => photo.landmarks[n] ?? []));
        if (![...warp(0, 1.65)].every(Number.isFinite)) throw new Error('unusable landmarks');
        painter?.aim(warp);
      } catch { photo = null; } // unusable landmarks: stay with the shipped face
    }
    repaint();
  }

  // The browser may drop all graphics memory (driver reset, laptop waking up). three.js reloads normal textures by itself,
  // but the painted head texture has to be painted again.
  if (painter) renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(repaint));

  const shapes = [head, hair].filter((m) => m.morphTargetDictionary);
  function setExpression(e) { // called last in avatar.update, when all joints are set
    follow.apply(joints, { collar: 1, palm: Math.PI / 2 });
    const w = morphWeights(e, JAW);
    for (const m of shapes) for (const n in w) if (n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = w[n];
  }
  applySpec(spec);

  return {
    root, joints, rest, kind: 'male', poses: THINK, applySpec, setPhotoFace, setExpression,
    setPhotoMatch(v) { if (photo) { photo.match = v; repaint(); } },
    bones: follow.bones, parts: { head, body, hair }, get hasPhoto() { return !!photo; },
  };
}
