// How the avatar is drawn: 'realistic' (as its materials were made) or 'stylized' (a warm cartoon). One avatar underneath: the same meshes, bones,
// textures and materials. Every lit material of an avatar gets a few extra lines that one number switches on, so changing the look is instant and
// nothing is loaded or built again. The shape is never touched: only light, colour and an outline change. docs/CARTOON_LOOK.md.
import * as THREE from 'three';
import { createUnseen } from './unseen.js';

export const DRAWINGS = ['realistic', 'stylized'];
const KEY = 'avatarDrawing';

/** The look chosen last in this browser. */
export function keptDrawing(storage) {
  try { const v = storage.getItem(KEY); return DRAWINGS.includes(v) ? v : 'realistic'; } catch { return 'realistic'; }
}
export function keepDrawing(storage, name) {
  try { storage.setItem(KEY, name); } catch { /* a private window: not kept */ }
}

const INK = '#38211f'; // the outline: a warm dark brown, softer than black
/** How wide the outline is (metres) for a point `depth` metres from the camera: about one and a half pixels, whether the face or the whole body is in view.
 * The depth counts as seen through the stage's lens (40 degrees): through a longer one, as the share card's, things are larger and the line is not. */
export const inkWidth = (depth) => 0.0002 + 0.0007 * depth;
const LENS = 1 / Math.tan((20 * Math.PI) / 180);
/** Metres from the camera (through the stage's lens) from which someone is drawn the cheaper way. EDGE: no second mesh for the line but a dark edge, and no
 * smoothing; it begins behind one's own avatar on the square (4.7 m). FAR: lighter hair too. Two numbers each, so that someone who stands just there does not change all the time. */
export const EDGE = { from: 5.4, until: 5.1 }, FAR = { from: 6.5, until: 6 }, SOME = { from: 3.6, until: 3.3 }; // SOME: hair in half its steps, one's own on the square as well
export const isFar = (depth, was, at = FAR) => depth > (was ? at.until : at.from);
const SMALL = 0.02; // things smaller than this (metres, radius) have no outline: it would swallow them (rings, buttons, studs)

const LUM = 'vec3(0.3, 0.6, 0.1)';
const HEAD_GLSL = /* glsl */`
  uniform float cartoon;
  uniform float cartoonFar; // 1: far away, drawn the cheaper way
  #ifdef USE_MAP
  // The picture without its small detail: the mean of what is around that is about the same colour. Pores, blotches and folds go; brows, lips, seams and prints keep their edge.
  // Returned as what the colour is to be multiplied by, so a tone or a dye put on the picture afterwards stays.
  vec3 cartoonSmooth(sampler2D t, vec2 uv, float reach) {
    vec3 here = sqrt(texture2D(t, uv).rgb), sum = here; float n = 1.0;
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 2.39996, r = reach * sqrt((float(i) + 0.5) / 16.0); // a sunflower: even over the disc
      vec3 c = sqrt(texture2D(t, uv + r * vec2(cos(a), sin(a)), 1.0).rgb), d = c - here;
      float w = exp(-dot(d, d) * 90.0); sum += c * w; n += w;
    }
    sum /= n; return clamp((sum * sum + 0.004) / (here * here + 0.004), 0.4, 2.5);
  }
  #endif`;

/**
 * What a material may say about itself in \`material.userData.cartoon\`:
 * uv: where its picture is looked up (default vMapUv); reach: how far smoothing looks (texture units); eye: GLSL, true on an eyeball; hair: true for hair;
 * shine: false for no light spot (a face); start: GLSL run before the picture is looked up;
 * calm: GLSL run after the normal is made plain again; iris: GLSL vec2, the place on the iris (1 = its edge);
 * cut: the material's own onBeforeCompile, when its shader cuts the shape out (the outline is then cut by it too)
 */
function addCartoon(shader, uniform, far, { uv = 'vMapUv', reach = 0.007, eye = 'false', hair = false, shine = true, start = '', calm = '', iris = null } = {}) {
  shader.uniforms.cartoon = uniform; shader.uniforms.cartoonFar = far;
  const smooth = `if (cartoon > 0.5 && cartoonFar < 0.5 && !(${eye})) diffuseColor.rgb *= cartoonSmooth(map, ${uv}, ${reach.toFixed(4)});`;
  const early = shader.fragmentShader.includes('#include <map_fragment>'); // before a tone or a pattern is put on the picture, where the material still looks it up in the ordinary way
  shader.fragmentShader = `${HEAD_GLSL}\n${shader.fragmentShader}`
    .replace('#include <logdepthbuf_fragment>', `#include <logdepthbuf_fragment>\n ${start && `if (cartoon > 0.5) { ${start} }`}`)
    .replace('#include <map_fragment>', hair ? '#include <map_fragment>' : `#include <map_fragment>
      #ifdef USE_MAP
      ${smooth}
      #endif`)
    .replace('#include <alphamap_fragment>', hair || early ? '#include <alphamap_fragment>' : `
      #ifdef USE_MAP
      ${smooth}
      #endif
      #include <alphamap_fragment>`)
    .replace('#include <normal_fragment_begin>', 'vec3 cartoonOwn = diffuseColor.rgb;\n#include <normal_fragment_begin>')
    .replace('#include <clearcoat_normal_fragment_begin>', `if (cartoon > 0.5 && !(${eye})) { normal = nonPerturbedNormal; diffuseColor.rgb = cartoonOwn; ${calm} } // the colour too: pores and fine lines shade it
      #include <clearcoat_normal_fragment_begin>`)
    .replace('#include <opaque_fragment>', `
      if (cartoon < 0.5) { // the finish of the realistic look: the lamps behind trace the outline, warm, and colours a little fuller than in life
        #if NUM_DIR_LIGHTS > 3
        float turned = 1.0 - ${hair ? 'abs(dot(nonPerturbedNormal, normalize(vViewPosition)))' : 'saturate(max(dot(nonPerturbedNormal, normalize(vViewPosition)), dot(normal, normalize(vViewPosition))))'}, // hair seen from inside faces away: that is no edge, or it was one flat grey
           rim = turned * turned * turned;
        vec3 behind = directionalLights[2].color * saturate(0.35 + 0.65 * dot(nonPerturbedNormal, directionalLights[2].direction)) + directionalLights[3].color * saturate(0.35 + 0.65 * dot(nonPerturbedNormal, directionalLights[3].direction));
        outgoingLight += rim * behind * vec3(1.0, 0.86, 0.74) * (0.10 + 0.55 * diffuseColor.rgb)${hair ? ' * 0.5' : ''};
        #endif
        outgoingLight = max(vec3(0.0), mix(vec3(dot(outgoingLight, ${LUM})), outgoingLight, 1.10));
      }
      if (cartoon > 0.5) {
        vec3 own = diffuseColor.rgb, lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float grey = max(dot(own, ${LUM}), 0.0005), level = dot(lit, ${LUM}) / grey; // how much light falls here, shadows included: 1 = as bright as its own colour
        vec3 hue = clamp((lit + 0.0005) / (own + 0.0005) / max(level, 0.05), 0.6, 1.6); // the colour of that light (the mood's lamps)
        vec3 band = mix(mix(vec3(0.72, 0.61, 0.63), vec3(1.02, 0.97, 0.95), smoothstep(0.40, 0.58, level)), vec3(1.17, 1.13, 1.09), smoothstep(0.80, 0.97, level)); // three soft steps, warm in the shade as well
        vec3 clean = max(vec3(0.0), mix(vec3(dot(own, ${LUM})), own, 1.04)) + 0.012; // light, never muddy
        vec3 paint = clean * band * mix(vec3(1.0), hue, 0.4);
        vec3 V = normalize(vViewPosition);
        ${hair ? `
        float gloss = dot(reflectedLight.directSpecular, ${LUM}) / max(grey, 0.02);
        paint *= 1.0 + 0.55 * smoothstep(0.05, 0.12, gloss); // the shine of hair as one clean band
        float dark = 1.0 - smoothstep(0.02, 0.10, grey), lock = smoothstep(0.009, 0.058, dot(reflectedLight.directSpecular, vec3(0.3, 0.6, 0.1)));
        paint += band * dark * (own + 0.02) / (grey + 0.02) * mix(0.005, 0.067, lock); // black hair times anything stays black: where it shines its locks get a light of their own, in the hair's tint
        paint *= mix(vec3(0.42, 0.34, 0.34), vec3(1.0), smoothstep(0.10, 0.34, abs(dot(nonPerturbedNormal, V)))); // its outline: strands have no closed surface to put one round` : `
        if (${eye}) {
          paint = clean * mix(vec3(1.0), band, 0.35) * 1.12;
          ${iris ? `paint = mix(paint, vec3(0.95), 1.0 - smoothstep(0.12, 0.20, length(${iris} - vec2(-0.30, 0.34)))); // one round glint` : ''}
        } else {
          ${shine ? `paint += band * 0.10 * smoothstep(0.10, 0.16, dot(reflectedLight.directSpecular, ${LUM})); // leather, satin: one soft spot` : ''}
          if (cartoonFar > 0.5) paint *= mix(vec3(0.30, 0.22, 0.22), vec3(1.0), smoothstep(0.12, 0.42, abs(dot(nonPerturbedNormal, V)))); // in place of the outline
        }`}
        #ifndef USE_EMISSIVEMAP
        paint += emissive;
        #endif
        outgoingLight = mix(paint, outgoingLight, smoothstep(0.3, 0.6, metalnessFactor)); // metal is its reflections: it keeps them
      }
      #include <opaque_fragment>`);
}

const sizes = new WeakMap();
/** Half the diagonal of a geometry. Kept here and not on the geometry: its own bounds must stay unset where the rigs move the points later. */
function size(g) {
  if (!sizes.has(g)) sizes.set(g, new THREE.Box3().setFromBufferAttribute(g.attributes.position).getSize(new THREE.Vector3()).length() / 2);
  return sizes.get(g);
}
const isRoot = (o) => o.name === 'avatar-root';
/** Whether a mesh gets an outline: solid things only. Hair draws its own edge, glasses and jewellery are too thin. */
export function hasOutline(mesh) {
  const m = mesh.material, g = mesh.geometry;
  if (!m?.isMeshStandardMaterial || m.transparent || m.alphaTest > 0 || m.alphaToCoverage || m.alphaHash || mesh.isInstancedMesh || g.isInstancedBufferGeometry || !g.attributes.normal || mesh.parent?.name === 'glasses') return false;
  return size(g) >= SMALL;
}

/** @param scene everything in it that is an avatar is drawn in the chosen look, whenever it came and whoever draws the scene (the stage, a recording, the share card) */
export function createDrawing(scene, { name = 'realistic' } = {}) {
  const uniform = { value: 0 }, ready = new WeakSet(), outlines = new WeakMap(), inks = new WeakMap(), fars = new WeakMap(), notNear = new WeakSet(), at = new THREE.Vector3();
  let now = 'realistic', fresh = [];
  const told = [], farOff = new WeakSet(), edged = new WeakSet(), unseen = createUnseen();

  function teach(material) {
    ready.add(material);
    const far = { value: 0 }; fars.set(material, far);
    const own = material.onBeforeCompile, ownKey = material.customProgramCacheKey, key = ownKey === THREE.Material.prototype.customProgramCacheKey ? own.toString() : null, about = material.userData.cartoon;
    material.onBeforeCompile = function (shader, renderer) { own.call(this, shader, renderer); addCartoon(shader, uniform, far, about); };
    material.customProgramCacheKey = function () { return `cartoon ${JSON.stringify(about ?? {})} ${key ?? ownKey.call(this)}`; };
    material.needsUpdate = true;
  }

  /** The outline's material. A garment is cut to its shape in its own shader (cloth.js): its outline is cut the same way. */
  function ink(source) {
    const cut = source.userData.cartoon?.cut ? source : null, key = cut ?? scene;
    if (inks.has(key)) return inks.get(key);
    const m = new THREE.MeshBasicMaterial({ name: 'cartoon-ink', color: INK, side: THREE.BackSide });
    if (cut?.defines) m.defines = { ...cut.defines };
    m.onBeforeCompile = (s, renderer) => {
      cut?.userData.cartoon.cut(s, renderer);
      // noInk (1; missing: 0): a part that stands off what is under it, a shirt's collar beside a waistcoat: there one would see into the line's shell, a dark patch
      s.vertexShader = `attribute float noInk; varying float vNoInk;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        vNoInk = noInk; transformed += normalize(normal) * (${inkWidth(0).toFixed(5)} + ${(inkWidth(1) - inkWidth(0)).toFixed(5)} * max(0.0, -(modelViewMatrix * vec4(position, 1.0)).z) * ${LENS.toFixed(3)} / projectionMatrix[1][1]);`);
      s.fragmentShader = `varying float vNoInk;\n${s.fragmentShader}`.replace('#include <alphatest_fragment>', 'if (vNoInk > 0.01) discard;\ndiffuseColor.rgb = diffuse;\n#include <alphatest_fragment>');
    };
    m.customProgramCacheKey = () => `cartoon-ink ${cut ? 'cut' : ''}`;
    inks.set(key, m);
    cut?.addEventListener('dispose', () => m.dispose());
    return m;
  }

  /** The same mesh once more, a little larger and seen from inside: what sticks out behind it is the line. It shares geometry, bones and face shapes. */
  function outline(mesh) {
    const g = mesh.geometry, o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(g, ink(mesh.material)) : new THREE.Mesh(g, ink(mesh.material));
    if (mesh.isSkinnedMesh) { o.bindMode = mesh.bindMode; o.bind(mesh.skeleton, mesh.bindMatrix); }
    o.name = 'cartoon-outline'; o.userData.living = true; // not something to touch (living/touch.js)
    o.raycast = () => {}; o.frustumCulled = mesh.frustumCulled; o.matrixAutoUpdate = false;
    mesh.add(o); outlines.set(mesh, o); fresh.push(o);
    return o;
  }

  /** Before every picture: what is new on an avatar (another hair style, a jacket, someone in a live room) learns the look. */
  function prepare(camera = null) {
    const on = uniform.value > 0.5, meshes = [], roots = [], lights = [], distant = new Set();
    scene.traverse((o) => {
      if (o.isDirectionalLight && o.castShadow) lights.push(o);
      if (!isRoot(o)) return;
      const its = [], depth = camera ? -at.set(0, 1, 0).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z * LENS / camera.projectionMatrix.elements[5] : 0;
      const away = isFar(depth, farOff.has(o)), edge = isFar(depth, edged.has(o), EDGE), some = isFar(depth, notNear.has(o), SOME);
      if (some) notNear.add(o); else notNear.delete(o);
      if (away) farOff.add(o); else farOff.delete(o);
      if (edge) edged.add(o); else edged.delete(o);
      o.traverse((m) => { if (m.isMesh && m.name !== 'cartoon-outline') its.push(m); });
      meshes.push(...its); roots.push({ root: o, meshes: its, away, some }); for (const m of its) if (edge) distant.add(m);
    });
    for (const mesh of meshes) {
      const m = mesh.material;
      if (m?.isMeshStandardMaterial && !ready.has(m)) teach(m);
      if (fars.has(m)) fars.get(m).value = distant.has(mesh) ? 1 : 0;
      let o = outlines.get(mesh);
      const wanted = hasOutline(mesh);
      if (!o) { if (!wanted) continue; o = outline(mesh); o.updateMatrixWorld(true); }
      o.visible = on && wanted && !distant.has(mesh);
      if (!o.visible) continue;
      o.geometry = mesh.geometry; o.material = ink(m);
      if (mesh.isSkinnedMesh && o.skeleton !== mesh.skeleton) o.bind(mesh.skeleton, mesh.bindMatrix);
      o.morphTargetInfluences = mesh.morphTargetInfluences; o.morphTargetDictionary = mesh.morphTargetDictionary;
    }
    return { roots, lights };
  }
  const here = (o) => { while (o.parent) o = o.parent; return o === scene; };
  /** Gets the shaders of new outlines made ahead, so the first change of look does not wait for them. Between two pictures only, and not before the avatar itself is there: it would wait for them (stage.js, getReady). */
  function warm(renderer, camera) {
    const some = fresh.filter(here); fresh = fresh.filter((o) => o.parent && !some.includes(o));
    for (const o of some) renderer.compile(o, camera, scene);
  }
  let waiting = false;
  scene.onBeforeRender = (renderer, _scene, camera) => {
    const { roots, lights } = prepare(camera);
    unseen.leaveOut(roots, lights, camera);
    if (waiting || !fresh.some(here)) return;
    waiting = true; setTimeout(() => { waiting = false; warm(renderer, camera); }, 0);
  };

  scene.onAfterRender = () => unseen.putBack();

  const drawing = {
    get name() { return now; },
    set(next) {
      const before = now;
      now = DRAWINGS.includes(next) ? next : 'realistic'; uniform.value = now === 'stylized' ? 1 : 0;
      if (now !== before) for (const fn of told) fn(now);
    },
    /** For pictures that are made once and kept (dating/portrait.js): fn(name) after each change. */
    onChange(fn) { told.push(fn); },
    prepare: () => { prepare(); },
  };
  drawing.set(name);
  return drawing;
}
