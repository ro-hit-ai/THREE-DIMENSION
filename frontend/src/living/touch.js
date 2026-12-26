// Touch to change: the part of the avatar under the pointer lights up along its edges and shows its name; a click (not a drag) picks it.
// The light is a thin layer of its own over the part, there only while it is needed: the avatar's own materials are not touched.
// To stay cheap no triangles are searched: a few thousand points of the avatar are followed instead, and only when the pointer moved.
import * as THREE from 'three';
import { PARTS, PART_NAMES, bodyPart, garmentPart, headPart, nearest, spread } from './parts.js';

const LOOKS_PER_SECOND = 12, STILL = 6 /* px a finger may move and still tap */, TAP = 450; // ms
const POINTS = { head: 350, body: 1500, hair: 400, garment: 500 };

/** 0..1 for every vertex: how much bare skin the mask shows there. null: no mask to read. */
function readSkin(mask, uv) {
  const image = mask?.image;
  if (!image?.width || !uv) return null;
  const c = document.createElement('canvas'), n = c.width = c.height = 256, g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, out = new Float32Array(uv.count), at = (v) => Math.min(n - 1, Math.max(0, Math.floor(v * n)));
  for (let i = 0; i < uv.count; i++) out[i] = d[4 * (at(mask.flipY ? 1 - uv.getY(i) : uv.getY(i)) * n + at(uv.getX(i))) + 1] / 255;
  return out;
}
const HAIR = PARTS.indexOf('hair');
const under = (o, test) => { for (let p = o; p; p = p.parent) if (test(p)) return true; return false; };
const shown = (o) => !under(o, (p) => !p.visible);

/** What a mesh is: { kind, tag(i) -> part, points } or null when it is not to be touched. */
function readMesh(mesh) {
  const { position, uv, clothAt, clothPart } = mesh.geometry.attributes, name = mesh.name;
  if (name === 'living-glow' || mesh.userData.living || !position) return null;
  if (name === 'head') { const at = mesh.userData.place ?? position.array; return { points: POINTS.head, tag: (i) => headPart([at[3 * i], at[3 * i + 1], at[3 * i + 2]]) }; } // place: hers in the man's measures
  if (name === 'body') {
    const skin = readSkin(mesh.userData.skinMask, uv), place = clothAt ?? position;
    return { points: POINTS.body, tag: (i) => bodyPart([place.getX(i), place.getY(i), place.getZ(i)], { uv: uv ? [uv.getX(i), uv.getY(i)] : null, limb: clothPart ? Math.round(clothPart.getX(i)) : null, skin: skin?.[i] ?? 0 }) };
  }
  if (name === 'hair' || name.startsWith('fuzz-') || under(mesh, (p) => p.name.startsWith('hair-'))) return { points: POINTS.hair, tag: () => 'hair', strands: position.count > 20000, fuzz: name.startsWith('fuzz-') };
  // the stylised figure: its parts have no names of their own, but its hair and its head do
  if (under(mesh, (p) => p.isGroup && p.name === 'hair')) return { points: position.count > 300 ? 250 : 14, tag: () => 'hair' };
  if (!mesh.isSkinnedMesh && under(mesh, (p) => p.isGroup && p.name === 'head')) return { points: position.count > 300 ? 250 : 14, tag: () => 'face' };
  if (name === 'wardrobe' && mesh.isSkinnedMesh) { // jackets, skirts; jewellery and hats hang on a bone and are left alone
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const part = garmentPart(mesh.geometry.boundingBox.max.y);
    return { points: POINTS.garment, tag: () => part };
  }
  return null;
}

const GLOW = {
  vertex: /* glsl */`
    attribute float livingPart; uniform float grow; varying float vPart, vHigh; varying vec3 vN, vAt;
    #include <common>
    #include <morphtarget_pars_vertex>
    #include <skinning_pars_vertex>
    void main() {
      #include <beginnormal_vertex>
      #include <morphinstance_vertex>
      #include <morphnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <morphtarget_vertex>
      transformed += objectNormal * grow;
      #include <skinning_vertex>
      #include <project_vertex>
      vPart = livingPart; vN = transformedNormal; vAt = -mvPosition.xyz; vHigh = (modelMatrix * vec4(transformed, 1.0)).y;
    }`,
  fragment: /* glsl */`
    uniform vec3 colour; uniform float strength, sweep, soft, fill; varying float vPart, vHigh; varying vec3 vN, vAt;
    void main() {
      float part = smoothstep(0.35, 0.65, vPart);
      if (part * strength < 0.004) discard;
      float facing = abs(dot(normalize(vN), normalize(vAt))), edge = pow(1.0 - facing, 2.4);
      float band = exp(-pow((vHigh - sweep) / 0.075, 2.0)); // the light that runs up the part once
      gl_FragColor = vec4(colour * (part * strength * (fill + soft * edge + 0.3 * band)), 1.0); // added to the finished picture, so no colour conversion
    }`,
};

/**
 * @param canvas the picture; camera
 * @param getAvatar() the avatar on the stage; allowed() false: nothing lights up or opens
 * @param onPick(part), onDrag(): the view is being turned or zoomed by hand; onAway(): a tap beside the avatar
 * @param label the element that follows the pointer
 */
export function createTouch({ canvas, camera, getAvatar, allowed = () => true, reducedMotion = () => false, onPick, onDrag = () => {}, onAway = () => {}, label }) {
  let meshes = [], signature = '', count = 0, flat = new Float32Array(0), owner = new Int32Array(0); // owner: mesh number * 8 + part number
  const v = new THREE.Vector3(), sources = new Map(); // geometry -> its points and their parts, kept as long as the mesh is the same

  // ---- which points to follow ----
  /** ahead: before anybody points at it, one new mesh at a time, so the page does not stand still; false while there is more to do. */
  function gather(ahead = false) {
    const found = [], root = getAvatar().object3d;
    root.traverse((o) => { if (o.isMesh && shown(o)) found.push(o); });
    const now = found.map((m) => `${m.id}:${m.geometry.id}:${m.geometry.index?.count ?? 0}`).join();
    if (now === signature) return true;
    const keyOf = ({ geometry: g }) => `${g.id}:${g.index?.count ?? 0}`;
    if (ahead) { const open = found.filter((m) => !sources.has(keyOf(m))); if (open.length > 1) { read(open[0], keyOf(open[0])); return false; } }
    signature = now; meshes = [];
    for (const mesh of found) {
      const key = keyOf(mesh); if (!sources.has(key)) read(mesh, key);
      const s = sources.get(key);
      if (s) meshes.push({ mesh, ...s });
    }
    if (sources.size > 60) for (const k of [...sources.keys()].slice(0, 30)) sources.delete(k);
    count = meshes.reduce((n, m) => n + m.parts.length, 0);
    flat = new Float32Array(4 * count); owner = new Int32Array(count);
    return true;
  }
  function read(mesh, key) {
    const g = mesh.geometry, what = readMesh(mesh), total = g.index?.count ?? g.attributes.position.count;
    if (what && total > 0) {
      const index = g.index ? g.index.array.subarray(0, total) : Uint32Array.from({ length: total }, (_, i) => i), s = spread(g.attributes.position.array, index, what.points), parts = new Uint8Array(what.points);
      for (let k = 0; k < parts.length; k++) { const w = s.weights.subarray(3 * k, 3 * k + 3), most = w.indexOf(Math.max(...w)); parts[k] = PARTS.indexOf(what.tag(s.vertices[s.corners[3 * k + most]])); }
      sources.set(key, { ...what, ...s, parts, seen: new Float32Array(3 * s.vertices.length) });
    } else sources.set(key, null);
  }
  /** The part at a place in the picture (pixels in the canvas), or null. */
  function partAt(x, y) {
    gather();
    const w = canvas.clientWidth, h = canvas.clientHeight, focal = h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let n = 0;
    meshes.forEach(({ mesh, vertices, corners, weights, seen, parts }) => {
      for (let k = 0; k < vertices.length; k++) mesh.getVertexPosition(vertices[k], v).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).toArray(seen, 3 * k);
      for (let k = 0; k < parts.length; k++, n++) {
        v.set(0, 0, 0);
        for (let j = 3 * k; j < 3 * k + 3; j++) { const c = 3 * corners[j], w = weights[j]; v.x += w * seen[c]; v.y += w * seen[c + 1]; v.z += w * seen[c + 2]; }
        const depth = -v.z;
        flat[4 * n] = w / 2 + (v.x * focal) / depth; flat[4 * n + 1] = h / 2 - (v.y * focal) / depth; flat[4 * n + 2] = depth - (parts[k] === HAIR ? 0.025 : 0); /* thin hair on a head wins from the head */ owner[n] = parts[k];
      }
    });
    const hit = nearest(flat, n, x, y, (depth) => focal / depth);
    return hit < 0 ? null : PARTS[owner[hit]];
  }

  // ---- the light on a part ----
  const uniforms = { colour: { value: new THREE.Color('#ecd9b4') }, strength: { value: 0 }, sweep: { value: -1 } };
  const make = ({ soft, fill, grow = 0, strands = false }) => new THREE.ShaderMaterial({
    uniforms: { ...uniforms, soft: { value: soft }, fill: { value: fill }, grow: { value: grow } }, vertexShader: GLOW.vertex, fragmentShader: GLOW.fragment, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, // brightens, and never burns out
    side: strands ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const materials = { cloth: make({ soft: 0.85, fill: 0.09 }), face: make({ soft: 0.7, fill: 0.03 }), hair: make({ soft: 0.7, fill: 0.1, grow: 0.011 }), strands: make({ soft: 0.05, fill: 0.012, strands: true }) };
  let lit = null, layers = [], target = 0, ran = Infinity;
  const span = { hair: [1.55, 1.9], face: [1.4, 1.85], skin: [0.75, 1.55], top: [0.85, 1.55], bottom: [0.05, 1.08], shoes: [0, 0.14] };
  function unlight() { for (const l of layers) { l.removeFromParent(); l.geometry.dispose(); } layers = []; lit = null; }
  function light(part) {
    unlight(); lit = part; ran = 0;
    for (const { mesh, tag, strands, fuzz } of meshes) {
      if (fuzz) continue; // short hair is many layers on the scalp: the scalp itself lights up
      const from = mesh.geometry, n = from.attributes.position.count, on = new Float32Array(n);
      let any = false;
      for (let i = 0; i < n; i++) if (tag(i) === part) { on[i] = 1; any = true; }
      if (!any) continue;
      const g = new THREE.BufferGeometry(); // the same points, with one number more for each
      for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) if (from.attributes[k]) g.setAttribute(k, from.attributes[k]);
      g.setIndex(from.index); g.setAttribute('livingPart', new THREE.BufferAttribute(on, 1));
      g.morphAttributes = from.morphAttributes; g.morphTargetsRelative = from.morphTargetsRelative;
      const look = materials[strands ? 'strands' : part === 'hair' ? (mesh.name === 'head' ? 'hair' : mesh.name === '' && !mesh.geometry.attributes.card ? 'cloth' : 'strands') : part === 'face' || part === 'skin' ? 'face' : 'cloth'];
      const layer = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(g, look) : new THREE.Mesh(g, look);
      if (mesh.isSkinnedMesh) layer.bind(mesh.skeleton, mesh.bindMatrix);
      if (mesh.morphTargetInfluences) { layer.morphTargetInfluences = mesh.morphTargetInfluences; layer.morphTargetDictionary = mesh.morphTargetDictionary; }
      layer.matrixAutoUpdate = false; layer.matrix.copy(mesh.matrix); layer.frustumCulled = false; layer.renderOrder = 5; layer.name = 'living-glow';
      mesh.parent.add(layer); layers.push(layer);
    }
  }

  // ---- the pointer ----
  let pointer = null, moved = false, down = null, over = null, wait = 0, held = null, early = 1; // early: seconds until the points are chosen, before anyone needs them
  const place = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const setOver = (part) => {
    if (part === over) return;
    over = part;
    canvas.style.cursor = part ? 'pointer' : '';
    if (part) label.firstElementChild.textContent = PART_NAMES[part] ?? part;
  };
  canvas.addEventListener('pointermove', (e) => {
    if (down && !down.dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) > STILL) { down.dragged = true; setOver(null); onDrag(); }
    if (e.pointerType !== 'touch') { pointer = place(e); moved = true; }
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; setOver(null); });
  canvas.addEventListener('pointerdown', (e) => { down = down ? { ...down, dragged: true } : { x: e.clientX, y: e.clientY, at: performance.now(), id: e.pointerId, dragged: e.button > 0 }; });
  canvas.addEventListener('wheel', () => onDrag(), { passive: true });
  window.addEventListener('pointercancel', () => { down = null; });
  window.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || d.dragged || d.id !== e.pointerId || performance.now() - d.at > TAP || e.defaultPrevented || e.target !== canvas || !allowed()) return;
    const at = place(e), part = partAt(at.x, at.y);
    if (part) { setOver(part); onPick(part, at); } else onAway();
  });

  return {
    partAt,
    get over() { return over; },
    /** This part's choices are open: it does not light up, so its real colours can be judged. null: none are. */
    hold(part) { held = part; },
    /** Another avatar, or the clothes changed: the layers belong to the old shapes. */
    forget() { signature = ''; unlight(); early = 1; },
    /** Before the picture is drawn. */
    update(dt) {
      wait -= dt;
      if (early > 0 && (early -= dt) <= 0) { if (!getAvatar().object3d.parent) early = 1; else if (!gather(true)) early = 0.001; }
      if (!allowed()) { setOver(null); held = null; }
      else if (pointer && moved && !down && wait <= 0) { moved = false; wait = 1 / LOOKS_PER_SECOND; setOver(partAt(pointer.x, pointer.y)); }
      if (over && pointer) label.style.transform = `translate3d(${Math.round(pointer.x + 18)}px, ${Math.round(pointer.y + 16)}px, 0)`;
      label.classList.toggle('on', !!over && over !== held);
      const want = over === held ? null : over, before = signature;
      if (lit) { gather(); if (before !== signature) { const l = lit; unlight(); if (l === want) light(l); ran = 1; } } // the hair or the clothes changed under it
      target = want ? 1 : 0;
      if (want && want !== lit) { gather(); light(want); uniforms.strength.value = Math.min(uniforms.strength.value, 0.25); }
      const s = uniforms.strength; s.value += (target - s.value) * (1 - Math.exp(-dt * 9));
      if (lit && !want && s.value < 0.01) unlight();
      ran += dt;
      const [low, high] = span[lit] ?? [0, 0], k = ran / 0.7;
      uniforms.sweep.value = !lit || k > 1 || reducedMotion() ? -9 : low - 0.15 + (high - low + 0.3) * k * k * (3 - 2 * k);
    },
  };
}
