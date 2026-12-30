// The realistic female body: Microsoft Rocketbox "Female_Adult_01" (MIT licence, see public/models/female01/LICENSE.md),
// converted by tools/convert-rocketbox.mjs. Same interface as maleRig.js, so gestures, blinking, gaze and lip sync are the same code.
//
//   const avatar = createAvatar(buildFemaleRig(await loadFemaleBody()));
//
// She has a file of her own because maleRig.js is measured on the man's head and body. What can be changed: skin tone, hair colour, height,
// the face from a photo (femaleFace.js), long hair and a bob (hairStyles.js) and Dress up (outfit.js, cloth.js). Built hair and clothes are made
// in the man's measures and hung on her bones as his (womanFit.js). A mask (tools/make-female-mask.py) says where skin and hair are.
import * as THREE from 'three';
import { applyMirror } from './faceMorphs.js';
import { createEyeTurner } from './eyeBones.js';
import { lidFollow } from './eyes.js';
import { createFemaleFace, loadFaceMap } from './femaleFace.js';
import { loadFaceModel } from './faceModel.js';
import { morphWeights } from './faceMorphs.js';
import { createFaceBones, expressionOffsets, squintLid } from './faceBones.js';
import { FACE_MODEL_URL, SKIN_GLSL, THINK, mouthSpeech, mouthWidth, strandMaterial } from './maleRig.js';
import { createFingers } from './fingers.js';
import { BIPED, createRetarget, proxyJoints } from './retarget.js';
import { DEFAULT_SPEC, FEMALE_HAIR, FEMALE_HAIR_STYLES, normalizeSpec } from './spec.js';
import { bodyDress } from './cloth.js';
import { LAYERS, createOutfit, planShades, printTexture } from './outfit.js';
import { DEFAULT_LOOK, WARDROBE, normalizeLook } from './wardrobe.js';
import { buildGlasses, sideFinder } from './glasses.js';
import { BRIDGE_Y, mirrorGlasses, mirrorItem } from './mirrorWear.js';
import { HEAD_TOP, buildScalp, capGrow, fuzzOf, fuzzOnly, hairHigher, hairTint, scalpDarkness, skinAlong } from './hairStyles.js';
import { buildFuzz } from './hairFuzz.js';
import { herOwn } from './hairAhead.js';
import { CURLS, HER_CURLS } from './curls.js';
import { HER_HAIR } from './herHair.js';
import { buildHerFineHairs, buildHerTail, buildTailCore } from './hairTail.js';
import { hairOver } from './hairOver.js';
import { createWomanFit, manBone } from './womanFit.js';
import { createBuild } from './build.js';
import { faceOf } from './faces.js';
import { FIT_MORPH } from './headFit.js';
import { roundBody } from './refine.js';
import { RELIEF_GLSL, darkHairShine, reliefFragment, skinScatter } from './surface.js';

export const MODEL_URL = '/models/female01/';
// Mean colours of the shipped pictures, printed by tools/make-female-mask.py.
const HEAD_SKIN = '#bb8869', BODY_SKIN = '#cf9e84', HEAD_HAIR = FEMALE_HAIR, LOOSE_HAIR = '#9c7752';
const JAW = 0.65; // a jawOpen of 1 drops her chin 1.7 cm; with this she opens as far as the man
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
    new GLTFLoader().loadAsync(`${url}female01.glb`), texture('head.webp'), texture('body.webp'), texture('hair.webp'), texture('skin-mask.png', false),
    loadFaceModel(faceUrl), loadFaceMap(`${url}face-map.bin`), // null when they cannot be had: the head keeps the outline fit
  ]);
  const plan = roundBody(gltf.scene);
  return { model: gltf.scene, textures: { head, body, hair, mask }, faceModel, faceMap: faceMap && { ...faceMap, plan } };
}

/** The body: skin moves to the wanted tone; her shirt, jeans and shoes take the colours of Dress up (cloth.js, bodyDress). The head is painted by femaleFace.js. */
function bodyMaterial({ map, mask, tone, dress }) {
  const m = new THREE.MeshStandardMaterial({ name: 'body', map, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, dress.uniforms, { skinTone: tone, skinShipped: { value: vec(BODY_SKIN) }, skinMask: { value: mask } });
    s.vertexShader = dress.vertex(s.vertexShader);
    s.fragmentShader = `uniform vec3 skinTone, skinShipped; uniform sampler2D skinMask; float skinPart = 0.0;\n${dress.head}\n${SKIN_GLSL}\n${RELIEF_GLSL}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>
        skinPart = texture2D(skinMask, vMapUv).g;
        diffuseColor.rgb = toTone(diffuseColor.rgb, skinTone, skinShipped, skinPart);
        diffuseColor.rgb = dress(diffuseColor.rgb, vMapUv, skinPart); skinPart = max(skinPart, legSkin);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.3, clothShine), 0.55, skinPart);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = 0.6 * clothShine;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${reliefFragment({ map: 'map', uv: 'vMapUv', pores: 900, poreDepth: 0.00004, detailDepth: 0.0016, amount: '(1.0 - legSkin)' })}`)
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
    s.vertexShader = `varying vec3 vTail; varying float vTailY;\n${s.vertexShader}`.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      vTail = vec3(0.0, -1.0, -0.15); // which way the tail hangs
      #ifdef USE_SKINNING
        vTail = (skinMatrix * vec4(vTail, 0.0)).xyz;
      #endif
      vTail = normalMatrix * vTail; vTailY = position.y;`);
    s.fragmentShader = `varying vec3 vTail; varying float vTailY; uniform vec3 hairGain;\n${s.fragmentShader}`.replace('#include <map_fragment>',
      '#include <map_fragment>\n if (!(vMapUv.x > 0.74 && vMapUv.y < 0.15)) diffuseColor.rgb *= hairGain;');
  };
  m.customProgramCacheKey = () => 'female-hair';
  m.userData.cartoon = { hair: true, calm: darkHairShine({ how: 'along', way: 'vTail', share: 'vMapUv.x > 0.74 && vMapUv.y < 0.15 ? 0.0 : 1.0', vary: '(0.3 + 1.3 * smoothstep(0.06, 0.3, dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)))) * mix(0.15, 1.0, smoothstep(1.48, 1.6, vTailY))', most: 0.14 }) }; // not the lashes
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
  const build = createBuild(root, rest); // slim, athletic, fuller and so on (build.js)
  const follow = createRetarget(model, BIPED);
  const fingers = createFingers(model, THREE);
  if (follow.missing.length) throw new Error(`The body is missing bones: ${follow.missing.join(', ')}`);
  const look = createEyeTurner(model);
  const faceBones = createFaceBones(model, THREE); // moods move the face's own bones (faceBones.js), as on the man

  const tone = { value: vec(spec.skin_tone) }, headHair = { value: new THREE.Vector3(1, 1, 1) }, looseHair = { value: new THREE.Vector3(1, 1, 1) };
  for (const m of [head, body, hair]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  // ---- her body in the man's measures (womanFit.js): what is built for him is built there and hung on her bones ----
  const fit = createWomanFit(model), part = fit.parts(body), place = fit.inMan(body);
  body.geometry.setAttribute('clothAt', new THREE.BufferAttribute(place, 3)); // where the cloth patterns are drawn (cloth.js)
  body.geometry.setAttribute('clothPart', new THREE.BufferAttribute(Float32Array.from(part), 1));
  const dress = bodyDress({ woman: true });
  if (textures) {
    body.material = bodyMaterial({ map: textures.body, mask: textures.mask, tone, dress });
    hair.material = hairMaterial(textures.hair, looseHair);
    body.userData.skinMask = textures.mask; // living/touch.js: where the arms are bare
  }
  const face = createFemaleFace({ head, hair, model, textures, renderer, faceModel, faceMap, shipped: HEAD_SKIN, hairGain: headHair, roughness: 0.6 }), { eyes } = face;

  // ---- hair: her own (tied back), or long hair or a bob built in code (hairStyles.js, in the man's measures) ----
  const ownTail = herTail(head), headIndex = { tied: dropTriangles(head.geometry.index, (i) => ownTail[i], (i) => isTie(head, i)), bare: dropTriangles(head.geometry.index, (i) => ownTail[i]) }; // under built hair her own ponytail goes
  const lashesOnly = hair.geometry.attributes.uv ? dropTriangles(hair.geometry.index, (i) => !isLash(hair.geometry.attributes.uv, i)) : hair.geometry.index;
  const headPlace = head.userData.place = fit.inMan(head), headBone = model.getObjectByName('Bip01_Head'), onHead = fit.jointTo('Bip01_Head'), manSkeleton = fit.skeleton(body.skeleton);
  const under = underHair(head, headPlace, ownTail, fit.toHer('Bip01_Head', head.skeleton)); // her tied-back hair stands off her scalp: under built hair it lies down
  // her head in his measures, for the short hair on the scalp (hairFuzz.js): his hairline, her skin
  const scalp = new THREE.BufferGeometry();
  scalp.setAttribute('position', new THREE.BufferAttribute(headPlace, 3)); scalp.setAttribute('normal', new THREE.BufferAttribute(fit.normalsInMan(head), 3));
  for (const n of ['skinIndex', 'skinWeight']) scalp.setAttribute(n, head.geometry.attributes[n]);
  scalp.setIndex(headIndex.bare); scalp.morphAttributes = head.geometry.morphAttributes; scalp.morphTargetsRelative = head.geometry.morphTargetsRelative;
  const scalpHead = { geometry: scalp, skeleton: fit.skeleton(head.skeleton), bindMatrix: head.bindMatrix, morphTargetDictionary: head.morphTargetDictionary, morphTargetInfluences: head.morphTargetInfluences };
  const hairBones = ['Bip01_Head', 'Bip01_Spine2'].map((n) => body.skeleton.bones.findIndex((b) => b.name === n));
  const hairDye = { hairFx: { value: 0 }, hairFxColor: { value: new THREE.Color() }, hatPlane: { value: new THREE.Vector4(0, 0, 0, 9) }, hatPress: { value: 0 } };
  const made = {};
  let style = 'ponytail', hairHex = spec.hair_color, skinHex = spec.skin_tone;
  function built(name) {
    if (made[name]) return made[name];
    const cut = HER_CURLS[name] ?? name, h = herOwn(name), cap = buildScalp(capGrow(cut), hairHigher(cut) + (cut in CURLS ? 0.028 : 0), cut), // under curls it ends well behind the hairline: it only closes the gap of the tail
      g = strandGeometry(h);
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(cap.positions, 3)); cg.setIndex(new THREE.BufferAttribute(cap.indices, 1)); cg.computeVertexNormals();
    const strands = strandMaterial(hairDye, { silky: name in HER_HAIR || name === 'curly' }), scalp = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }), group = new THREE.Group();
    group.name = `hair-${name}`; group.matrixAutoUpdate = false; group.matrix.copy(onHead);
    const capMesh = new THREE.Mesh(cg, scalp);
    let strandMesh;
    if (h.head && hairBones.every((i) => i >= 0)) { // long hair: with her head above the jaw and her chest below it
      const n = h.head.length, index = new Uint16Array(4 * n), weight = new Float32Array(4 * n);
      for (let i = 0; i < n; i++) { index[4 * i] = hairBones[0]; index[4 * i + 1] = hairBones[1]; weight[4 * i] = h.head[i]; weight[4 * i + 1] = 1 - h.head[i]; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
      strandMesh = new THREE.SkinnedMesh(g, strands); strandMesh.bind(manSkeleton, body.bindMatrix); strandMesh.name = `hair-${name}-long`;
      body.parent.add(strandMesh);
    } else { strandMesh = new THREE.Mesh(g, strands); group.add(strandMesh); }
    for (const m of [capMesh, strandMesh]) { m.castShadow = !(m === strandMesh && name in CURLS); m.frustumCulled = false; } // coils are finer than the shadow map: their shadow is specks on the forehead
    group.add(capMesh); headBone.add(group);
    let fuzz = null;
    if (fuzzOf(cut) && textures) { fuzz = buildFuzz(scalpHead, cut, { part: HER_HAIR[name]?.open ? { at: HER_HAIR[name].part, open: HER_HAIR[name].open, soft: HER_HAIR[name].soft } : null }); head.parent.add(fuzz); capMesh.visible = name in CURLS; } // short hair on her scalp in place of the cap, as on the man; between curls the gap her own tail leaves in her head would show, so there the cap stays
    return (made[name] = { group, strands, scalp, strandMesh, fuzz, only: fuzzOnly(name), over: null, lying: strandMesh.isSkinnedMesh ? h.positions.slice() : null, dress: strandMesh.isSkinnedMesh ? hairOver(strandMesh, h.strands) : null });
  }
  let cloth = null; // the garment that long hair lies on
  function layHair(m) {
    if (!m?.lying || m.over === cloth) return;
    m.over = cloth; m.dress(cloth, m.lying);
  }
  let tail = null, fine = null, core = null; // her ponytail as strands (hairTail.js), on her head's bone in her own measures; the painted sheets of her model stay hidden
  /** Her forehead as it is shown: a ready face has another shape. */
  function headNow() {
    const g = head.geometry, at = g.attributes.position.array.slice(), k = head.morphTargetDictionary?.[FIT_MORPH], by = g.morphAttributes.position?.[k]?.array;
    if (by && !face.photo) for (let i = 0; i < at.length; i++) at[i] += by[i] * head.morphTargetInfluences[k];
    return at;
  }
  const fineHairs = () => strandGeometry(buildHerFineHairs(headNow(), headIndex.bare.array));
  function showTail(on) {
    if (on && !tail) {
      const fx = { ...hairDye, hatPlane: { value: new THREE.Vector4(0, 0, 0, 9) }, hatPress: { value: 0 } }; // no hat hides it
      tail = new THREE.Mesh(strandGeometry(buildHerTail()), strandMaterial(fx, { silky: true }));
      tail.name = 'hair-ponytail'; tail.castShadow = true; tail.frustumCulled = false; tail.matrixAutoUpdate = false;
      fine = new THREE.Mesh(fineHairs(), strandMaterial(fx)); // the fine hairs at her forehead
      fine.name = 'hair-fine'; fine.frustumCulled = false; tail.add(fine);
      const inside = buildTailCore(), cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(inside.positions, 3)); cg.setIndex(new THREE.BufferAttribute(inside.indices, 1)); cg.computeVertexNormals();
      core = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide, alphaToCoverage: true })); core.name = 'hair-core'; core.frustumCulled = false; core.renderOrder = -1; tail.add(core); // drawn first; alphaToCoverage: no ink line round it (drawing.js)
      tail.matrix.multiplyMatrices(head.skeleton.boneInverses[head.skeleton.bones.indexOf(headBone)], head.bindMatrix); headBone.add(tail);
    }
    if (!tail) return;
    tail.visible = on; fine.visible = !face.photo; // a photo brings its own hairline
    fine.material.color.copy(tail.material.color.set(hairHex).multiplyScalar(0.72)); // as light as the hair painted on her head
    core.material.color.copy(tail.material.color).multiplyScalar(0.75);
  }
  function showHair(name) {
    style = FEMALE_HAIR_STYLES.includes(name) && name !== 'ponytail' ? name : 'ponytail';
    const own = style === 'ponytail';
    head.geometry.setIndex(own ? headIndex.tied : headIndex.bare); hair.geometry.setIndex(lashesOnly); showTail(own);
    if (under !== null) head.morphTargetInfluences[under] = own ? 0 : 1;
    for (const [n, m] of Object.entries(made)) { const on = n === style; m.group.visible = on; m.strandMesh.visible = on && !m.only; if (m.fuzz) m.fuzz.visible = on; }
    if (own) return;
    const m = built(style), target = new THREE.Color(hairHex);
    m.group.visible = true; m.strandMesh.visible = !m.only; layHair(m);
    if (m.fuzz) { m.fuzz.visible = true; m.fuzz.userData.skin?.set(skinHex); m.fuzz.material.color.copy(target).multiplyScalar(1.4); }
    m.strands.color.copy(target).multiplyScalar(hairTint(style));
    m.scalp.color.copy(target).multiplyScalar(scalpDarkness(style) * hairTint(style));
  }

  // ---- Dress up (outfit.js): built in the man's measures, measured on her body and head moved into them ----
  const solid = new THREE.BufferGeometry(), both = new Float32Array(place.length + headPlace.length);
  both.set(place); both.set(headPlace, place.length);
  const bare = headIndex.bare.array, rays = new Uint32Array(body.geometry.index.count + bare.length);
  rays.set(body.geometry.index.array); for (let i = 0; i < bare.length; i++) rays[body.geometry.index.count + i] = bare[i] + body.geometry.attributes.position.count;
  solid.setAttribute('position', new THREE.BufferAttribute(both, 3)); solid.setIndex(new THREE.BufferAttribute(rays, 1));
  const outfit = createOutfit({ body, head, bones: follow.bones, model, changed: () => dressUp(), fit: { place, part, solid, skeleton: manSkeleton, jointTo: fit.jointTo, boneAt: (n) => fit.boneAt(n) } });
  head.userData.shippedPosition = headPlace;
  let worn = { ...DEFAULT_LOOK }, printed = null, glasses = null;
  /** How far the hair stands off the skull, for hats: { top, wide } in metres (as on the man). */
  function hairSize() {
    if (style === 'ponytail') return { top: 0.006, wide: 0.006 }; // her own hair lies close: the tail is behind, under the brim
    const p = built(style).strandMesh.geometry.attributes.position.array, high = [], wide = [];
    for (let i = 0; i < p.length; i += 3 * 37) { if (Math.hypot(p[i], p[i + 2] - 0.025) < 0.05) high.push(p[i + 1]); if (Math.abs(p[i + 1] - 1.768) < 0.012 && Math.abs(p[i + 2] - 0.025) < 0.05) wide.push(Math.abs(p[i])); }
    const at = (a, q, none) => (a.length ? a.sort((x, y) => x - y)[Math.floor(q * (a.length - 1))] : none);
    return { top: Math.max(0, at(high, 0.97, 1.811) - 1.811), wide: Math.max(0, at(wide, 0.95, 0.067) - 0.067) };
  }
  const eyeDrop = fit.boneAt('Bip01_LEye') && herEyeInMan(fit, model) - fit.boneAt('Bip01_LEye').y; // her eyes sit a little lower on the head than his: glasses follow them
  function wearGlasses() {
    if (glasses) { glasses.removeFromParent(); glasses.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); glasses = null; }
    const fromMirror = mirrorItem(worn.eyewear, 'glasses');
    const plan = fromMirror || ['photo', 'none'].includes(worn.eyewear) ? null : planShades(worn.eyewear, worn.eyeColor);
    if (!plan && !fromMirror) return;
    const at = Float32Array.from(headPlace), sideAt = sideFinder(at, (y, z) => (z < 0.034 ? (y > 1.695 ? 0.084 : 0.0765) : Infinity));
    let noseZ = 0.13;
    const bridgeY = fromMirror ? BRIDGE_Y : plan.bridge.y;
    for (let i = 0; i < at.length; i += 3) if (Math.abs(at[i]) < 0.005 && Math.abs(at[i + 1] - bridgeY - eyeDrop) < 0.005) noseZ = Math.max(noseZ, at[i + 2]);
    if (fromMirror) { // Magic Mirror's own glasses (mirrorWear.js), measured on her head as if her eyes were his: the group puts them down to hers
      glasses = mirrorGlasses(worn.eyewear, { sideAt: (y, z) => sideAt(y + eyeDrop, z), noseZ: Math.min(noseZ, 0.148), ear: { y: 1.689, z: 0.012 } });
      glasses.matrixAutoUpdate = false; glasses.matrix.copy(onHead).multiply(new THREE.Matrix4().makeTranslation(0, eyeDrop, 0)); headBone.add(glasses); return;
    }
    const made = buildGlasses(plan, { sideAt, noseZ: Math.min(noseZ, 0.148), ear: { y: 1.689, z: 0.012 } });
    const mesh = ({ position, index }, material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m; };
    const frame = mesh(made.frame, new THREE.MeshStandardMaterial({ color: plan.color, roughness: 0.38 }));
    frame.castShadow = frame.receiveShadow = true;
    const lenses = mesh(made.lenses, new THREE.MeshStandardMaterial({ color: plan.lens?.color ?? '#dfe8ee', roughness: 0.08, transparent: true, opacity: plan.lens?.opacity ?? 0.07, depthWrite: false, side: THREE.DoubleSide }));
    glasses = new THREE.Group(); glasses.name = 'glasses'; glasses.matrixAutoUpdate = false;
    glasses.matrix.copy(onHead).multiply(new THREE.Matrix4().makeTranslation(0, eyeDrop, 0));
    glasses.add(frame, lenses); headBone.add(glasses);
  }
  function dressUp() {
    const u = dress.uniforms, kinds = WARDROBE.pattern.map(([v]) => v);
    u.dressOn.value.set(worn.topColor || worn.topPattern !== 'plain' ? 1 : 0, worn.bottomColor || worn.bottomPattern !== 'plain' ? 1 : 0, worn.shoeColor ? 1 : 0);
    u.topA.value.set(worn.topColor ?? '#c4687e'); u.topB.value.set(worn.topColor2); u.legA.value.set(worn.bottomColor ?? '#3a5174'); u.legB.value.set(worn.bottomColor2);
    u.legStyle.value = worn.bottom === 'trousers' ? 0 : { trousers: 0, bare: 1, leggings: 2 }[worn.legs];
    u.legC.value.set(worn.legs === 'leggings' ? worn.legColor : worn.bottomColor ?? '#34405a').multiplyScalar(worn.legs === 'leggings' ? 1 : 0.35); if (worn.shoeColor) u.shoeA.value.set(worn.shoeColor);
    u.topKind.value = kinds.indexOf(worn.topPattern); u.legKind.value = kinds.indexOf(worn.bottomPattern);
    hairDye.hairFx.value = WARDROBE.hairFx.findIndex(([v]) => v === worn.hairFx); hairDye.hairFxColor.value.set(worn.hairFxColor);
    const c = new THREE.Color(LAYERS[worn.layer]?.closed ? worn.layerColor : worn.topColor ?? '#c4687e'), ink = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b > 0.3 ? '#1b1d24' : '#ffffff';
    if (printed?.text !== worn.print || printed?.ink !== ink) { printed?.map?.dispose(); printed = { text: worn.print, ink, map: printTexture(worn.print, ink) }; }
    const { hatPlane, grow, sewn } = outfit.wear(worn, { at: headPlace, hair: hairSize(), print: printed.map });
    cloth = sewn; layHair(made[style]);
    hairDye.hatPlane.value.copy(hatPlane); hairDye.hatPress.value = hatPlane.w < 9 && style !== 'ponytail' ? grow : 0;
    u.printMap.value = printed.map; u.printOn.value = printed.map ? 1 : 0;
    // a hat that covers the head hides her own tied-back hair on top; the tail stays
    wearGlasses();
    build.adopt();
  }
  /** @param next a look from wardrobe.js; missing values are the default ones */
  function wear(next) { worn = normalizeLook(next); dressUp(); }

  let faceNow = '';
  function applySpec(input) {
    const s = normalizeSpec(input);
    tone.value.copy(vec(s.skin_tone));
    headHair.value.copy(hairGain(s.hair_color, HEAD_HAIR));
    looseHair.value.copy(hairGain(s.hair_color, LOOSE_HAIR));
    root.scale.setScalar(s.height);
    build.set('female', s.body_shape);
    if (s.ready_face !== faceNow) { faceNow = s.ready_face; face.setReady(faceOf('female', faceNow)); if (fine) { fine.geometry.dispose(); fine.geometry = fineHairs(); } }
    face.setLook(tone.value, s.skin_tone);
    const before = style;
    hairHex = s.hair_color; skinHex = s.skin_tone;
    showHair(s.hair_style);
    if (style !== before) dressUp(); // a hat sits on the new hair
  }

  const shapes = [head, hair].filter((m) => m.morphTargetDictionary);
  function setExpression(e) { // called last in avatar.update, when all joints are set
    follow.apply(joints, { collar: 1, palm: Math.PI / 2 });
    const w = morphWeights(e, JAW), lowered = lidFollow(e.gaze?.[1] ?? 0) + squintLid(e.face, e.blink); // the upper lids follow the eyes down, and narrow in a squint
    faceBones?.set(expressionOffsets(e.face, { blink: e.blink })); // the mood's face (brows, lids, cheeks, mouth corners)
    // a photo's mouth opens in the picture, as on the man: the lips themselves stay (only a trace of jaw)
    const drawn = eyes.mouthOn.value > 0.5;
    eyes.mouthOpen.value = drawn ? (e.exact ? Math.max(0, Math.min(1, e.open ?? 0)) : mouthSpeech(e.open ?? 0)) : 0;
    eyes.mouthWide.value = mouthWidth(e.widthFactor ?? 1);
    if (drawn) { w.jawOpen *= 0.1; w.mouthPucker = w.mouthFunnel = w.mouthStretchLeft = w.mouthStretchRight = w.mouthSmileLeft = w.mouthSmileRight = 0; }
    eyes.shut.value = THREE.MathUtils.smoothstep(w.eyeBlinkLeft, 0.1, 0.5);
    eyes.blink.value = w.eyeBlinkLeft;
    w.eyeBlinkLeft = Math.min(1, w.eyeBlinkLeft + lowered); w.eyeBlinkRight = Math.min(1, w.eyeBlinkRight + lowered);
    applyMirror(w, e.mirror, JAW, { drawn }); // mirror mode: the webcam's lids, smile and mouth (a smile stays on a photo face: the picture moves with the lips)
    for (const m of shapes) for (const n in w) if (n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = w[n];
    look(e.gaze ?? [0, 0]);
  }
  applySpec(spec);

  return { root, joints, rest, kind: 'female', poses: THINK, setFingers: fingers.set, shift: (x) => { model.position.x = x; }, faceHeight: FACE_HEIGHT, applySpec, setExpression, wear, bones: follow.bones, parts: { head, body, hair }, colours: { tone, headHair, looseHair },
    get hairStyle() { return style; }, outfit,
    setReadyFace: face.setReady, setPhotoFace(photo) { face.setPhoto(photo); showTail(style === 'ponytail'); }, setPhotoMatch: face.setMatch, setPhotoCast: face.setCast, faceShape: face.faceShape, get hasPhoto() { return !!face.photo; } };
}

const UNDER_HAIR = 'underHair';
/**
 * A shape of her head (a morph target) that lays her tied-back hair down on the man's skull: where her scalp, moved into his measures, stands off
 * his skin (her hair gathered at the back, up to 2 cm), it is brought onto it. @returns the shape's place among the head's shapes, or null
 */
function underHair(head, place, tail, toHer) {
  const geo = head.geometry, n = geo.attributes.position.count, delta = new Float32Array(3 * n), m = new THREE.Matrix3().setFromMatrix4(toHer), d = new THREE.Vector3();
  const { c, r } = HEAD_TOP;
  let moved = 0;
  for (let i = 0; i < n; i++) {
    const x = place[3 * i], y = place[3 * i + 1], z = place[3 * i + 2];
    if (tail[i] || y < 1.6 || (z > 0.06 && y < 1.74)) continue; // the face and her ponytail (hidden) stay
    const q = [x / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]], len = Math.hypot(...q), skin = skinAlong(q.map((v) => v / len));
    if (len <= skin) continue;
    const k = skin / len - 1; // in his measures: onto his skin, towards the middle
    d.set(x * k, (y - c[1]) * k, (z - c[2]) * k).applyMatrix3(m).toArray(delta, 3 * i); moved++;
  }
  if (!moved) return null;
  geo.morphAttributes.position ??= []; head.morphTargetDictionary ??= {}; head.morphTargetInfluences ??= [];
  if (!geo.morphAttributes.position.length) geo.morphTargetsRelative = true;
  if (!geo.morphTargetsRelative) return null; // (the shipped head's shapes are offsets: always so)
  geo.morphAttributes.position.push(new THREE.Float32BufferAttribute(delta, 3));
  if (geo.morphAttributes.normal) geo.morphAttributes.normal.push(new THREE.Float32BufferAttribute(new Float32Array(3 * n), 3));
  head.morphTargetDictionary[UNDER_HAIR] = head.morphTargetInfluences.length;
  head.morphTargetInfluences.push(0);
  return head.morphTargetDictionary[UNDER_HAIR];
}

/** Her own ponytail: two pieces of the head mesh behind it, in a corner of the head picture (they show nothing else). */
export function herTail(head) {
  const { uv, position } = head.geometry.attributes, out = new Uint8Array(position.count);
  if (uv) for (let i = 0; i < position.count; i++) out[i] = uv.getX(i) > 0.5 && uv.getY(i) < 0.4 && position.getZ(i) < -0.14 ? 1 : 0;
  return out;
}
/** Strands (hairStyles.js, curls.js) as three.js wants them. */
function strandGeometry(h) {
  const g = new THREE.BufferGeometry(), grey = new Float32Array(h.shade.length * 3);
  h.shade.forEach((v, i) => grey.fill(v, i * 3, i * 3 + 3));
  for (const [n, a, k] of [['position', h.positions, 3], ['color', grey, 3], ['normal', h.normals, 3], ['along', h.along, 3], ['card', h.card, 3], ['silver', h.silver, 1], ['hairs', h.hairs, 1]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  g.setIndex(new THREE.BufferAttribute(h.indices, 1));
  return g;
}
const isLash = (uv, i) => uv.getX(i) > 0.74 && uv.getY(i) < 0.15; // the lashes' corner of the hair picture (hairMaterial)
/** The black tie her ponytail comes out of: the first part of the same two pieces. */
const isTie = (head, i) => { const p = head.geometry.attributes.position; return p.getZ(i) > -0.1835 && p.getY(i) > 1.624; };
/** The triangles of an index, without those whose three corners all pass `gone` (but with those whose corners all pass `kept`). */
function dropTriangles(index, gone, stays = () => false) {
  const a = index.array, kept = [];
  for (let t = 0; t < a.length; t += 3) if (!(gone(a[t]) && gone(a[t + 1]) && gone(a[t + 2])) || (stays(a[t]) && stays(a[t + 1]) && stays(a[t + 2]))) kept.push(a[t], a[t + 1], a[t + 2]);
  return new THREE.BufferAttribute(a instanceof Uint32Array || a.length > 65535 ? Uint32Array.from(kept) : Uint16Array.from(kept), 1);
}
/** Her left eye's height once her head is moved into the man's measures. */
function herEyeInMan(fit, model) {
  const eye = model.getObjectByName('Bip01_LEye'), head = model.getObjectByName('Bip01_Head'), inModel = (o) => new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(o.matrixWorld);
  const m = manBone('Bip01_Head').multiply(inModel(head).invert()).multiply(inModel(eye));
  return new THREE.Vector3().setFromMatrixPosition(m).y;
}
