// Puts a look (wardrobe.js) on the realistic body: outer clothes, neckwear, hats and jewellery. Everything is built in code and laid on the body's
// measured surface, in the rest pose; clothes are bound to the same bones as the body, hard things hang on one bone.
import { alongRay, reachAround } from './slice.js';
import * as THREE from 'three';
import { ARM, clothMaterial } from './cloth.js';
import { MADE_OF, insideOf, keepOffLegs, loadTailored, sewTailored, tailoredHere, wearing } from './tailored.js';
import { METALS } from './wardrobe.js';
import { mirrorEarrings, mirrorItem, mirrorNecklace, mirrorRing, mirrorWatch } from './mirrorWear.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HEAD = { c: [0, 1.7, 0.025], r: [0.084, 0.111, 0.109] }; // the skull of the shipped head (hairStyles.js, HEAD_TOP)

/** How each outer garment is cut (cloth.js, clothMaterial) and how far it stands off the shirt (metres). */
export const LAYERS = {
  jacket: { off: 0.011, cut: [0.055, 0.05, 0.525, 0.925], neck: 1.535, trim: 0.009 },
  blazer: { off: 0.009, cut: [0.022, 0.062, 0.535, 0.9], neck: 1.53, lapel: 0.042 },
  waistcoat: { off: 0.006, cut: [0.006, 0.05, 0, 0.955], neck: 1.5, trim: 0.004 },
  hoodie: { off: 0.013, cut: [0, 0, 0.53, 0.92], neck: 1.53, trim: 0.022, closed: true, hood: true },
  kurta: { off: 0.008, cut: [0, 0, 0.52, 0.93], neck: 1.525, trim: 0.012, closed: true, skirt: [0.5, 0.05] },
  overcoat: { off: 0.015, cut: [0.022, 0.062, 0.535, 0.93], neck: 1.53, lapel: 0.055, skirt: [0.4, 0.05] },
  denim: { off: 0.013, cut: [0.03, 0.055, 0.535, 0.93], neck: 1.53, trim: 0.012 },
  nehru: { off: 0.009, cut: [0, 0, 0, 0.94], neck: 1.54, trim: 0.006, closed: true, buttons: true },
  sweater: { off: 0.014, cut: [0, 0, 0.53, 0.92], neck: 1.54, trim: 0.02, closed: true },
  anarkali: { off: 0.007, cut: [0, 0, 0.535, 0.93], neck: 1.53, trim: 0.014, closed: true, skirt: [0.27, 0.16] },
  sherwani: { off: 0.01, cut: [0, 0, 0.535, 0.93], neck: 1.545, trim: 0.016, closed: true, skirt: [0.48, 0.04], buttons: true },
};

/**
 * fit (Character > Female, womanFit.js): her body measured in the man's rest pose. Then everything is built in his measures and hung on her bones as his.
 * { place: her body's vertices in his rest pose, part: 0 body, 1 arm, 2 leg per vertex, solid: what rays meet (her body and head in his pose),
 *   skeleton: her bones bound as his, jointTo(bone), boneAt(bone): his }
 */
/** Garments that also exist as cloth (public/models/clothes, tools/clothes). */
/** The hem of a plain skirt: its own colour, a little deeper. Its second colour cannot be chosen, and was a white band nobody asked for. */
const hemOf = (colour) => `#${new THREE.Color(colour).multiplyScalar(0.7).getHexString()}`;
export const TAILORED = ['sherwani', 'kurta', 'anarkali', 'blazer', 'overcoat', 'jacket', 'denim', 'waistcoat', 'nehru', 'hoodie', 'sweater'];
/** Fetches the sewn garment of a look before it is put on, for a picture that is taken once. @returns {Promise<boolean>} false: it did not come in time, so the drawn one would show */
export function clothesHere(kind, look, most = 8000) {
  if (!TAILORED.includes(look?.layer) || !['male', 'female'].includes(kind)) return Promise.resolve(true);
  let t; const late = new Promise((r) => { t = setTimeout(r, most, false); });
  return Promise.race([loadTailored(`${look.layer}-${kind === 'female' ? 'her' : 'him'}`).then(() => true, () => false), late]).finally(() => clearTimeout(t));
}
/** changed(): a garment that had to be fetched is here; wear the look again */
export function createOutfit({ body, head, bones, model, fit = null, changed = null }) {
  const position = body.geometry.attributes.position, uv = body.geometry.attributes.uv, joints = {};
  const place = fit ? new THREE.BufferAttribute(fit.place, 3) : position; // where things are measured
  model.updateMatrixWorld(true);
  const rest = new THREE.Matrix4().copy(model.matrixWorld);
  for (const [k, n] of Object.entries({ head: 'Bip01_Head', chest: 'Bip01_Spine2', armL: 'Bip01_L_Forearm', armR: 'Bip01_R_Forearm', ringL: 'Bip01_L_Finger3', ringR: 'Bip01_R_Finger3', indexL: 'Bip01_L_Finger1', indexR: 'Bip01_R_Finger1', midL: 'Bip01_L_Finger2', midR: 'Bip01_R_Finger2' })) {
    const b = model.getObjectByName(n); joints[k] = { bone: b, to: fit?.jointTo(n) ?? b.matrixWorld.clone().invert().multiply(rest) };
  }
  const where = (n) => fit?.boneAt(n) ?? model.worldToLocal(model.getObjectByName(n).getWorldPosition(V(0, 0, 0)));
  const fingers = Object.fromEntries(['L', 'R'].flatMap((s) => [1, 2, 3].map((f) => [`${s}${f}`, [where(`Bip01_${s}_Finger${f}`), where(`Bip01_${s}_Finger${f}1`)]])));
  const shipped = { joints: Object.fromEntries(Object.entries(joints).map(([k, j]) => [k, j.to.clone()])), fingers: Object.fromEntries(Object.entries(fingers).map(([k, f]) => [k, f.map((v) => v.clone())])) };

  // ---- the body's surface in the rest pose ----
  const solid = new THREE.Mesh(fit?.solid ?? new THREE.BufferGeometry().setAttribute('position', position).setIndex(body.geometry.index), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  /** Where a ray meets the body: the nearest point, or the last one within `far` (the outside, seen from inside). */
  function hit(from, dir, far, last = false) {
    const d = dir.clone().normalize(), r = alongRay(solid.geometry.attributes.position, solid.geometry.index, from, d, far, last); return r < 0 ? null : d.multiplyScalar(r).add(from);
  }
  // ---- legs under a skirt: the trousers' surface drawn in to the size of a leg, round the bones; the hem goes round the ankle into the shoe ----
  const shippedLegs = { position: new Float32Array(position.array.length), normal: Float32Array.from(body.geometry.attributes.normal.array) };
  const LEG = [[0.06, 0.121, -0.01, 0], [0.115, 0.118, -0.012, 0.041], [0.2, 0.115, -0.012, 0.045], [0.34, 0.112, -0.012, 0.058], [0.44, 0.109, 0.004, 0.054], [0.5, 0.108, 0.012, 0.056], [0.7, 0.098, 0.008, 0.077], [0.84, 0.09, 0.005, 0]]; // height, middle x and z, radius (0: as shipped)
  // hers, in her own rest pose: the ankle stands further back
  const HER_LEG = [[-0.02, 0.12, -0.07, 0.036], [0.05, 0.119, -0.066, 0.036], [0.1, 0.118, -0.063, 0.035], [0.17, 0.116, -0.063, 0.038], [0.34, 0.11, -0.06, 0.053], [0.44, 0.106, -0.042, 0.048], [0.5, 0.104, -0.03, 0.051], [0.7, 0.096, -0.015, 0.07], [0.84, 0.09, -0.01, 0]];
  const shape = fit ? HER_LEG : LEG, low = shape[0][0];
  const onLeg = fit ? (u, v) => u < 0.33 && v > 0.56 : (u, v) => u < 0.305 && v < 0.465; // where the trousers are in the picture; v: from the edge that LEG was measured from
  /** Her shoes are low and sewn to the hem: the hem stays on the shoe's edge (low at the heel, high in front) and rises from there into the ankle, as a foot does. 0 on the edge, 1 on the leg. */
  const offShoe = (y, z) => smooth(0.004, 0.085, y - 0.017 - 0.04 * smooth(-0.09, 0.05, z));
  /** Trousers that follow the leg: from the knee down their cloth lies halfway between how wide it was cut and the leg in it. */
  function taper(p) {
    for (let i = 0; i < position.count; i++) {
      const y = p[3 * i + 1], u = Math.min(uv.getX(i), 1 - uv.getX(i)), v = 1 - uv.getY(i);
      if (!onLeg(u, v) || y >= 0.7 || y <= low) continue;
      const k = shape.findIndex(([h]) => h > y), a = shape[k - 1], b = shape[k], t = (y - a[0]) / (b[0] - a[0]), s = Math.sign(p[3 * i]) || 1, mx = s * (a[1] + (b[1] - a[1]) * t), mz = a[2] + (b[2] - a[2]) * t;
      const dx = p[3 * i] - mx, dz = p[3 * i + 2] - mz, r = Math.hypot(dx, dz) || 1e-6, leg = 1.12 * ((a[3] || 0.045) + ((b[3] || 0.045) - (a[3] || 0.045)) * t);
      if (r <= leg) continue;
      const q = 1 - ((r - leg) / r) * 0.55 * (1 - smooth(0.3, 0.7, y)) * (fit ? offShoe(y, p[3 * i + 2]) : smooth(0.09, 0.22, y)); p[3 * i] = mx + dx * q; p[3 * i + 2] = mz + dz * q;
    }
  }
  taper(position.array); position.needsUpdate = true; shippedLegs.position.set(position.array);
  let slim = false;
  function slimLegs(on) {
    if (on === slim) return;
    slim = on;
    const p = position.array, n = body.geometry.attributes.normal.array;
    p.set(shippedLegs.position); n.set(shippedLegs.normal);
    if (on) for (let i = 0; i < position.count; i++) {
      const y = p[3 * i + 1], u = Math.min(uv.getX(i), 1 - uv.getX(i)), v = 1 - uv.getY(i);
      if (!onLeg(u, v) || y >= 0.84 || y <= low) continue;
      const k = shape.findIndex(([h]) => h > y), a = shape[k - 1], b = shape[k], t = (y - a[0]) / (b[0] - a[0]), s = Math.sign(p[3 * i]) || 1, mx = s * (a[1] + (b[1] - a[1]) * t), mz = a[2] + (b[2] - a[2]) * t;
      const dx = p[3 * i] - mx, dz = p[3 * i + 2] - mz, r = Math.hypot(dx, dz) || 1e-6, want = (a[3] || r) + ((b[3] || r) - (a[3] || r)) * t;
      const on = fit ? offShoe(y, p[3 * i + 2]) : 1, fx = p[3 * i], fz = p[3 * i + 2];
      p[3 * i] = fx + (mx + (dx / r) * want - fx) * on; p[3 * i + 2] = fz + (mz + (dz / r) * want - fz) * on;
      const up = dz > 0 ? 0.8 * (1 - on) : 0, k1 = Math.hypot(1, up); n[3 * i] = dx / r / k1; n[3 * i + 1] = up / k1; n[3 * i + 2] = dz / r / k1; // the instep faces up a little
    }
    position.needsUpdate = body.geometry.attributes.normal.needsUpdate = true;
  }
  // the open collar has no cloth at the throat: there the front goes on in a straight line
  const frontZ = (x, y) => { const z = hit(V(x, y, 0.5), V(0, 0, -1), 0.6)?.z ?? -1; return z > 0 ? z : y > 1.44 && Math.abs(x) < 0.06 ? 0.07 - 0.65 * (y - 1.47) : 0.11; }, backZ = (x, y) => hit(V(x, y, -0.5), V(0, 0, 1), 0.6)?.z ?? -0.11;

  // ---- which garment a vertex belongs to (0 body, 1 arm), from the shipped picture's layout ----
  const isArm = fit ? (i) => fit.part[i] === 1 && place.getY(i) > 0.85 && Math.abs(place.getX(i)) > 0.15 : (i) => { const u = Math.min(uv.getX(i), 1 - uv.getX(i)), v = 1 - uv.getY(i); return u < 0.305 && v > 0.44 && position.getY(i) > 0.85 && Math.abs(position.getX(i)) > 0.15; };
  const isBody = fit ? (i) => fit.part[i] === 0 && place.getY(i) > 0.85 && Math.abs(place.getX(i)) < 0.3 : (i) => { const u = Math.min(uv.getX(i), 1 - uv.getX(i)); return u >= 0.29 && position.getY(i) > 0.85 && Math.abs(position.getX(i)) < 0.3; };
  /** The collar of his shirt, a piece of its own: under an open jacket all of it is drawn, or its edge is torn along the triangles. */
  const isCollar = fit ? () => false : (i) => { const v = 1 - uv.getY(i); return v > 0.815 && v < 0.895 && position.getY(i) > 1.455 && Math.abs(position.getX(i)) < 0.1; };
  let collarAlone = null;
  let shellBase = null;
  /** The shirt's own surface with even normals, once: every outer garment is this, pushed outwards. */
  function shell() {
    if (shellBase) return shellBase;
    const arm = Array.from({ length: position.count }, (_, i) => isArm(i)), torso = Array.from({ length: position.count }, (_, i) => isBody(i)), src = body.geometry.index, index = [];
    for (let t = 0; t < src.count; t += 3) { const v = [src.getX(t), src.getX(t + 1), src.getX(t + 2)]; if (v.every((i) => arm[i]) || v.every((i) => torso[i]) || (fit && v.every((i) => arm[i] || torso[i]))) index.push(...v); } // her sleeves and body are told apart by bones, not by pieces of the picture: the triangles between them are kept
    // vertices at the same place (picture seams) move the same way, or the garment would tear there
    const key = (i) => `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`, sums = new Map(), e1 = V(), e2 = V(), at = (i) => V().fromBufferAttribute(position, i);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(index[t + k])), n = e1.subVectors(b, a).cross(e2.subVectors(c, a)).clone();
      for (let k = 0; k < 3; k++) { const q = key(index[t + k]); sums.set(q, (sums.get(q) ?? V(0, 0, 0)).add(n)); }
    }
    const normal = new Float32Array(position.count * 3), part = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) { const n = sums.get(key(i)); if (n) n.clone().normalize().toArray(normal, 3 * i); part[i] = arm[i] ? 1 : 0; }
    // sleeves lie closer than the body of a garment, but where they are sewn on both stand off equally far
    const sewn = new Map(), lie = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) if (arm[i] || torso[i]) { const q = key(i); sewn.set(q, (sewn.get(q) ?? 0) | (arm[i] ? 1 : 2)); }
    for (let i = 0; i < position.count; i++) lie[i] = arm[i] && sewn.get(key(i)) === 1 ? 0.72 : 1;
    return (shellBase = { index, normal, part, lie });
  }
  /** own: the geometry is on her own body (garment), not built in the man's measures */
  function skinned(geometry, material, own = false) {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.bind(fit && !own ? fit.skeleton : body.skeleton, body.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    return m;
  }
  // ---- clothes made as cloth (tailored.js), for the man's own body and for hers: until the file is here, and on another shape, the drawn one ----
  let hisShape = true; const allOfBody = body.geometry.index, waiting = new Set(), covers = new Map();
  function tailored(layer) {
    if (!changed || !hisShape || !TAILORED.includes(layer)) return null;
    const name = `${layer}-${fit ? 'her' : 'him'}`, kept = tailoredHere(name);
    if (!kept && !waiting.has(name)) { waiting.add(name); loadTailored(name).then(() => { waiting.delete(name); changed(); }, (e) => { waiting.delete(name); console.warn('The drawn clothes stay:', e.message); }); }
    return kept;
  }
  /**
   * What lies wholly under a garment is not drawn, or the shirt's folds, collar and rolled cuffs would come through. how: 'all' the shirt, 'most' all but the
   * front and the collar, 'torso' all but the sleeves, 'back' only behind.
   */
  function hideUnder({ hide, hem, open }) {
    const name = `${hide} ${hem} ${open}`, wide = (y) => { if (!open) return 1; const k = open.findIndex(([h]) => h >= y); if (k <= 0) return open.at(k)[1]; const [a, b] = [open[k - 1], open[k]]; return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); }; // open: how far the front stands open at some heights
    if (!covers.has(name)) {
      const inv = (fit?.skeleton ?? body.skeleton).boneInverses, src = allOfBody, index = [], arms = ['L', 'R'].map((s) => ['Forearm', 'Hand'].map((n) => V(0, 0, 0).setFromMatrixPosition(inv[boneAt(`${s}_${n}`)].clone().invert()))), low = Math.max(0.85, hem);
      const gone = Array.from({ length: position.count }, (_, i) => {
        const x = place.getX(i), y = place.getY(i), z = place.getZ(i);
        if (isArm(i)) { if (hide === 'torso' || hide === 'back') return false; const [e, h] = arms[x > 0 ? 0 : 1], d = h.clone().sub(e); return V(x, y, z).sub(e).dot(d) / d.lengthSq() < 0.93; }
        if (Math.abs(x) > 0.3 || y < low || (open && isCollar(i))) return false; // also the top of the trousers
        if ((hide === 'back' || (hide === 'torso' && y < (Math.abs(x) > 0.145 ? 1.52 : 1.475))) && y > (fit ? 1.29 : 1.265) && Math.abs(x) > (hide === 'torso' && y > 1.42 ? (z > 0 ? 0.138 : 0.115) : 0.065)) return false; // the shirt's shoulders, at the armholes
        if (hide === 'most' && !fit && y > 1.45 && Math.abs(x) > 0.066 + 0.024 * smooth(1.5, 1.47, y) * smooth(0, 0.03, z)) return true; // beside his collar
        if (hide === 'most' && y < 1.52 && (Math.abs(x) > 0.105 || (z < -0.05 && y < 1.49))) return true; // the shoulders under a sleeved garment, or they come through when an arm goes up
        return hide === 'all' || hide === 'torso' || (y < 1.44 && (z < (fit ? -0.05 : -0.02) || (y < 1.42 && Math.abs(x) > wide(y) + (wide(y) < 0.004 ? -1 : 0.058 + 0.02 * smooth(1.2, 1.3, y)))));
      });
      const beside = (i) => !isArm(i) && place.getY(i) > 1.44 && place.getZ(i) > -0.01 && Math.abs(place.getX(i)) < 0.115; // under a closed collar his shirt shows nowhere, not even with half a triangle
      for (let t = 0; t < src.count; t += 3) { const v = [src.getX(t), src.getX(t + 1), src.getX(t + 2)]; if (!v.every((i) => gone[i]) && !(hide === 'torso' && !fit && v.some(beside))) index.push(...v); }
      covers.set(name, { index: new THREE.Uint16BufferAttribute(index, 1), gone });
    }
    const { index, gone } = covers.get(name), p = position.array; body.geometry.setIndex(index);
    // where a drawn triangle still reaches under the garment it dives below it
    for (let i = 0; i < position.count; i++) if (!isArm(i) && Math.abs(place.getX(i)) < 0.3 && place.getY(i) > Math.max(0.85, hem) && (gone[i] || place.getY(i) < 1.42)) { const seam = ['torso', 'back'].includes(hide) && place.getY(i) > 1.15 ? 1 - 0.4 * smooth(0.055, 0.09, Math.abs(place.getX(i))) - 0.6 * smooth(0.13, 0.165, Math.abs(place.getX(i))) : 1; const deep = (gone[i] ? 0.03 : 0.01 + (fit ? 0.03 : 0.022) * smooth(-0.012, 0.014, Math.abs(place.getX(i)) - wide(place.getY(i)))) * seam, x = place.getX(i), z = place.getZ(i) + (fit ? 0.02 : 0), r = Math.hypot(x, z) || 1; p[3 * i] -= (deep * x) / r; p[3 * i + 2] -= (deep * z) / r; }
    // behind the armholes his shirt lies under the edge of what has no sleeves, not across it in steps
    if (!fit && ['torso', 'back'].includes(hide)) for (let i = 0; i < position.count; i++) { const x = Math.abs(place.getX(i)), y = place.getY(i), z = place.getZ(i); if (isCollar(i) || y < 1.15 || x > 0.2) continue; const k = smooth(0.0, -0.05, z) * smooth(1.15, 1.25, y) * (1 - smooth(0.165, 0.2, x)); p[3 * i + 2] += 0.014 * k; if (y > 1.4) p[3 * i + 1] -= 0.01 * k * smooth(1.4, 1.46, y); }
    // the shirt's collar lies over a waistcoat and inside a jacket
    if (open && !fit) body.geometry.setAttribute('noInk', collarAlone ??= new THREE.BufferAttribute(Float32Array.from({ length: position.count }, (_, i) => (isCollar(i) || (!isArm(i) && place.getY(i) > 1.42 && place.getZ(i) > -0.02 && Math.abs(place.getX(i)) < 0.12) ? 1 : 0)), 1)); // drawing.js
    if (open) for (let i = 0; i < position.count; i++) if (isCollar(i)) { const x = place.getX(i), z = place.getZ(i), r = Math.hypot(x, z) || 1, out = hide === 'back' ? 0.012 + 0.008 * smooth(1.535, 1.49, place.getY(i)) : -0.005 * smooth(1.55, 1.52, place.getY(i)); p[3 * i] += (out * x) / r; p[3 * i + 2] += (out * z) / r; }
    position.needsUpdate = true;
    if (hem > 0.7) return;
    // the trousers are drawn in under long skirts, or a thigh would come through when it moves; below the hem they are as wide as ever
    const a = hem - (hem < 0.35 ? 0.14 : 0.06), b = hem + 0.04, side = (i) => (place.getX(i) > 0 ? 1 : 0), slice = (y) => Math.round(y / 0.04), middle = new Map(); // of each leg, at every 4 cm
    const legs = Array.from({ length: position.count }, (_, i) => i).filter((i) => { const y = place.getY(i); return y > a - 0.08 && y < 1.05 && !isArm(i) && Math.abs(place.getX(i)) < 0.3; });
    for (const i of legs) for (const d of [-1, 0, 1]) { const k = `${side(i)} ${slice(place.getY(i)) + d}`, x = place.getX(i), z = place.getZ(i), m = middle.get(k); if (m) { m[0] = Math.min(m[0], x); m[1] = Math.max(m[1], x); m[2] = Math.min(m[2], z); m[3] = Math.max(m[3], z); } else middle.set(k, [x, x, z, z]); }
    for (const i of legs) {
      const x = place.getX(i), y = place.getY(i), z = place.getZ(i), m = middle.get(`${side(i)} ${slice(y)}`), k = 0.5 * smooth(a, b, y), up = smooth(1.0, 0.86, y);
      p[3 * i] -= (x - ((m[0] + m[1]) / 2) * up) * k; p[3 * i + 2] -= (z - (m[2] + m[3]) / 2) * k + 0.03 * smooth(0.42, 0.58, y) * smooth(0.95, 0.8, y);
    }
    position.needsUpdate = true;
  }
  /** A shirt worn in a skirt: what is below the waistband is not drawn (clear() brings it back). */
  let tucked = null;
  function tuckIn() {
    if (!tucked) {
      const inside = Array.from({ length: position.count }, (_, i) => !isArm(i) && Math.abs(place.getX(i)) < 0.23 && place.getY(i) > 0.86 && place.getY(i) < 1.048), index = [];
      for (let t = 0; t < allOfBody.count; t += 3) { const v = [allOfBody.getX(t), allOfBody.getX(t + 1), allOfBody.getX(t + 2)]; if (!v.every((i) => inside[i])) index.push(...v); }
      tucked = new THREE.Uint16BufferAttribute(index, 1);
    }
    body.geometry.setIndex(tucked);
  }
  function garment(def, material) {
    const s = shell(), g = new THREE.BufferGeometry(), p = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) p[3 * i + k] = position.array[3 * i + k] + s.normal[3 * i + k] * s.lie[i] * def.off;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3)); g.setAttribute('part', new THREE.BufferAttribute(s.part, 1));
    for (const n of ['uv', 'skinIndex', 'skinWeight']) g.setAttribute(n, body.geometry.attributes[n]);
    g.setIndex(s.index);
    if (fit) { // on her body as it is; the pattern and the cut are drawn where it is in the man's measures
      const at = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) at[3 * i + k] = fit.place[3 * i + k] + s.normal[3 * i + k] * s.lie[i] * def.off;
      g.setAttribute('clothAt', new THREE.BufferAttribute(at, 3)); material.defines = { ...material.defines, CLOTH_AT: '' };
    }
    return skinned(g, material, true);
  }
  const boneAt = (n) => body.skeleton.bones.findIndex((b) => b.name === `Bip01_${n}`);
  const girths = new Map();
  /** How far the body reaches in 48 directions at a height, hands and gaps between the legs left out. */
  function girth(y) {
    const k = y.toFixed(3);
    if (!girths.has(k)) girths.set(k, reachAround(solid.geometry.attributes.position, solid.geometry.index, y));
    return girths.get(k);
  }
  /** Cloth hanging from the waist: a tube round the body that only widens on its way down. It goes with the thighs and, below the knee, with the shins, so that it lies over them when someone sits; what a leg still reaches is moved out of its way (keepOffLegs). over: what is worn over it (tailored.js); it stays inside that and comes to its own width below the hem. */
  function skirt(top, bottom, flare, off, material, wave = 0, over = null, tucked = false) { // tucked: the shirt is in it, so it goes from the waist to the hips and not round the shirt's hem
    const ROWS = over ? 40 : top - bottom > 0.6 ? 28 : 18, N = 48, p = [], part = [], si = [], sw = [], index = [], pelvis = boneAt('Pelvis'), spine = boneAt('Spine'), legs = [boneAt('L_Thigh'), boneAt('R_Thigh')], shins = [boneAt('L_Calf'), boneAt('R_Calf')], loose = [];
    // the waistband moves with the shirt in it: how much of the shirt goes with the spine there
    const band = (y) => { const near = (h) => { let sum = 0, all = 0; for (let i = 0; i < position.count; i++) { if (isArm(i) || Math.abs(place.getY(i) - h) > 0.025 || Math.abs(place.getX(i)) > 0.23) continue; for (let c = 0; c < 4; c++) { const b = body.geometry.attributes.skinIndex.getComponent(i, c), w = body.geometry.attributes.skinWeight.getComponent(i, c); all += w; if (b !== pelvis && !legs.includes(b)) sum += w; } } return all ? sum / all : 0; }; return smooth(0.95, 1.0, y) * (bands.get(y) ?? bands.set(y, near(y)).get(y)); }, bands = new Map();
    let wide = girth(top).map(() => 0), held = null;
    for (let j = 0; j <= ROWS; j++) {
      const t = j / ROWS, y = top + (bottom - top) * t, round = tucked && y > 0.86 ? smooth(0.86, top, y) : 0, hips = round > 0 ? girth(0.86) : null, g = hips ? girth(top).map((v, i) => hips[i] + (v - hips[i]) * round) : girth(Math.max(0.35, y));
      wide = wide.map((v, i) => Math.max(v, g[i])); wide = wide.map((v, i) => Math.max(v, (wide[(i + 47) % 48] + v + wide[(i + 1) % 48]) / 3));
      const inside = over && insideOf(over, y), past = over ? over.head.hem - y : 0, short = over?.head.hem > 0.7, free = !over ? 1 : inside ? 0 : smooth(0, short ? 0.06 : 0.16, past), fall = !over || short || !free ? free : Math.min(1, past / (over.head.hem - bottom)); // below a garment: free, how far it moves by itself again; fall, how far it is at its own width
      if (inside) held = inside.map((v, i) => ({ ...v, r: v.open ? Math.max(v.r - 0.012, g[i] + 0.003) : v.r - 0.014 }));
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * 2 * Math.PI, h = held?.[i % N], fold = 0.75 * Math.sin(a * 8) + 0.45 * Math.sin(a * 5 + 1.3), own = wide[i % N] + off + (tucked ? 0.011 * smooth(0.94, 1.0, y) + 0.008 * Math.abs(Math.sin(a)) * smooth(1.03, 0.93, y) * (1 - 0.7 * t) : 0) + flare * t ** 1.25 + wave * t * fold, r = h ? Math.min(own, Math.max(h.r + (own - h.r) * fall, inside ? 0 : g[i % N] + 0.008)) : own, x = Math.sin(a) * r, side = smooth(-0.09, 0.09, x), k = smooth(0.98, 0.74, y), below = 0.75 * smooth(0.6, 0.4, y);
        let left = k * side, right = k * (1 - side); if (h) { left = h.l + (left - h.l) * free; right = h.t + (right - h.t) * free; } // under a garment it moves with that
        p.push(x, y, Math.cos(a) * r); part.push(0); const shin = below * (h ? free : 1), waist = !tucked ? 0 : band(y), rest = Math.max(0, 1 - left - right), four = [[pelvis, rest * (1 - waist)], [spine, rest * waist], [legs[0], left * (1 - shin)], [legs[1], right * (1 - shin)], [shins[0], left * shin], [shins[1], right * shin]].sort((m, n) => n[1] - m[1]).slice(0, 4), all = four.reduce((sum, [, w]) => sum + w, 0);
        loose.push(h ? free : 1); si.push(...four.map(([b]) => b)); sw.push(...four.map(([, w]) => w / all));
      }
    }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(index); g.computeVertexNormals();
    const cloth = skinned(g, material); keepOffLegs(cloth, loose); return cloth;
  }
  function cape(material) {
    const ROWS = 18, COLS = 28, p = [], part = [], si = [], sw = [], index = [], chest = boneAt('Spine2'), pelvis = boneAt('Pelvis');
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
      const v = j / ROWS, u = (i / COLS) * 2 - 1, half = 0.185 + 0.17 * v, x = half * Math.sin(u * 1.45) / Math.sin(1.45), y = 1.515 - 0.02 * u * u * (1 - v) - 1.07 * v - 0.02 * Math.cos(u * 9) * v;
      const back = Math.min(-0.09, backZ(Math.max(-0.17, Math.min(0.17, x)), Math.max(0.95, Math.min(1.46, y)))) - 0.018 - 0.09 * v, z = back + (0.11 * (1 - v) + 0.07 * v) * u ** 4 + 0.016 * Math.sin(u * 13) * smooth(0.05, 0.6, v);
      p.push(x, y, z); part.push(3); const w = 0.75 * smooth(0.3, 1, v); si.push(chest, pelvis, 0, 0); sw.push(1 - w, w, 0, 0);
    }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const a = j * (COLS + 1) + i, b = a + COLS + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(index); g.computeVertexNormals();
    return skinned(g, material);
  }

  // ---- small parts ----
  const curve = (pts, closed) => new THREE.CatmullRomCurve3(pts, closed);
  const tube = (pts, r, closed = false, n = 64, sides = 8) => new THREE.TubeGeometry(curve(pts, closed), n, r, sides, closed);
  const mesh = (g, m, at, turn, scale) => { const o = new THREE.Mesh(g, m); if (at) o.position.set(...at); if (turn) o.rotation.set(...turn); if (scale) o.scale.set(...scale); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; };
  /** Marks code-made cloth pieces for the cloth shader (a flat pattern: their own place counts). */
  const clothPart = (g, part = 0) => g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
  const paint = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const gem = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.25, emissive: color, emissiveIntensity: 0.18, flatShading: true });
  /** The same thing at many places along a curve. turn(i): extra turn round the curve's direction. */
  function along(c, count, geometry, material, { turn = () => 0, scale = () => 1, stretch = null } = {}) {
    const m = new THREE.InstancedMesh(geometry, material, count), q = new THREE.Quaternion(), r = new THREE.Quaternion(), M = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const t = c.closed ? i / count : (i + 0.5) / count, p = c.getPointAt(t), d = c.getTangentAt(t), s = scale(i, t);
      q.setFromUnitVectors(UP, d).multiply(r.setFromAxisAngle(UP, turn(i))); m.setMatrixAt(i, M.compose(p, q, stretch ? V(...stretch).multiplyScalar(s) : V(s, s, s)));
    }
    m.castShadow = true; m.frustumCulled = false; return m;
  }
  /** A line round the neck that lies on the shirt: over the shoulders at the back, down to `drop` metres below the collar in front. */
  /** How far forward the sewn garment that is worn closed reaches at a point (a knitted collar stands off much further than the shirt); null: none is worn. */
  let coatFront = null;
  const frontOf = ({ position: q }) => (x, y) => { let z = -1; for (let i = 0; i < q.length; i += 3) if (q[i + 2] > z && Math.abs(q[i] - x) < 0.011 && Math.abs(q[i + 1] - y) < 0.011) z = q[i + 2]; return z; };
  function neckLine(drop, off, { width = 0.072, sharp = 1.4 } = {}) {
    const pts = [], F = 18, B = 8;
    for (let i = 0; i <= F; i++) { const u = (i / F) * 2 - 1, x = width * Math.sin(u * 1.5), y = 1.515 - drop * (1 - Math.abs(u) ** sharp); pts.push(V(x, y, Math.max(frontZ(x, y), frontZ(x, y - 0.012), coatFront ? coatFront(x, y) - off + 0.005 : -1) + off)); }
    for (let i = 1; i < B; i++) { const u = 1 - (i / B) * 2, x = (width + 0.008) * Math.sin(u * 1.5), y = 1.525 + 0.012 * (1 - u * u); pts.push(V(x, y, Math.min(-0.045, backZ(x, y - 0.01)) - off + 0.05 * u ** 4)); }
    if (off < 0.008 && !coatFront) for (const p of pts) { const k = THREE.MathUtils.smoothstep(p.y, 1.44, 1.5); p.x *= 1 - 0.26 * k; p.y -= 0.04 * k; p.z -= Math.sign(p.z + 0.012) * 0.024 * k; } // an open shirt: under its collar, not round it
    // even it out: the collar's points must not kink the chain
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < pts.length; i++) { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; pts[i].z = Math.abs(pts[i].x) < 0.05 && pts[i].z > 0 ? Math.max(pts[i].z, (a.z + b.z) / 2) : (a.z + b.z + 2 * pts[i].z) / 4; }
    return curve(pts, true);
  }
  /** A loop on the skin round a limb: the nearest skin from its middle, all the way round. */
  function limbLoop(centre, axis, off, most) {
    const n = axis.clone().normalize(), a = V(0, 0, 1).cross(n).normalize(), b = n.clone().cross(a), N = 24, r = [];
    for (let i = 0; i < N; i++) { const t = (i / N) * 2 * Math.PI, d = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)), p = hit(centre, d, most); r.push([d, p ? p.distanceTo(centre) : null]); }
    const seen = r.map((v) => v[1]).filter((v) => v !== null).sort((x, y) => x - y), mid = seen[seen.length >> 1] ?? most / 2;
    return curve(r.map(([d, v]) => centre.clone().addScaledVector(d, Math.max(0.75 * mid, Math.min(1.35 * mid, v ?? mid)) + off)), true);
  }

  // ---- hats: built round a ring of radius 1 at the height of the forehead, then sized to head and hair ----
  const HATS = {
    cap(c) {
      const m = paint(c, 0.8), dome = new THREE.SphereGeometry(1, 32, 16, 0, 2 * Math.PI, 0, Math.PI / 2), brim = new THREE.CircleGeometry(1, 32, Math.PI * 1.12, Math.PI * 0.76);
      const p = brim.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); p.setXYZ(i, x * 1.02, -0.012 - 0.018 * (x * x) * (r > 0.1 ? 1 : 0) - 0.006, r > 0.1 ? 0.45 - y * 1.28 : 0.4); }
      brim.computeVertexNormals(); m.side = THREE.DoubleSide;
      const seams = [0, 1, 2].map((k) => { const t = new THREE.TorusGeometry(1.004, 0.007, 5, 40, Math.PI); return mesh(t, m, [0, 0, 0], [0, (k * Math.PI) / 3, 0], [1, 0.082, 1]); });
      return { cover: true, parts: [mesh(dome, m, [0, 0, 0], null, [1, 0.082, 1]), mesh(brim, m), ...seams, mesh(new THREE.SphereGeometry(0.06, 12, 8), m, [0, 0.082, 0], null, [1, 0.07, 1])] };
    },
    beanie(c) {
      const m = paint(c, 0.95), g = new THREE.SphereGeometry(1, 72, 20, 0, 2 * Math.PI, 0, Math.PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + 0.018 * Math.cos(Math.atan2(x, z) * 36) * Math.min(1, Math.hypot(x, z) * 2); p.setXYZ(i, x * k, p.getY(i) * 0.1, z * k); }
      g.computeVertexNormals();
      return { cover: true, low: 0.012, parts: [mesh(g, m), mesh(new THREE.TorusGeometry(1.02, 0.09, 10, 64), m, [0, 0.004, 0], [Math.PI / 2, 0, 0], [1, 1, 0.17]), mesh(new THREE.IcosahedronGeometry(0.24, 3), paint('#ffffff', 1), [0, 0.115, 0], null, [1, 0.095, 1])] };
    },
    tophat(c) {
      const m = paint(c, 0.45), side = paint('#a01830', 0.6); m.side = THREE.DoubleSide;
      return { cover: true, parts: [mesh(new THREE.CylinderGeometry(1.08, 0.99, 0.15, 48), m, [0, 0.075, 0]), mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.024, 48, 1, true), side, [0, 0.014, 0], null, [1.02, 1, 1.02]), mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.005, 48), m)] };
    },
    cowboy(c) {
      const m = paint(c, 0.85), brim = new THREE.RingGeometry(0.9, 1.85, 64, 8), p = brim.attributes.position; m.side = THREE.DoubleSide;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i), k = Math.max(0, Math.hypot(x, z) - 0.95); p.setXYZ(i, x * (1 - 0.1 * k), 0.075 * k * (x / 1.85) ** 2 * 1.6 - 0.016 * k * Math.abs(z), z); }
      brim.computeVertexNormals();
      const crown = new THREE.CylinderGeometry(0.8, 1, 0.115, 48, 8), q = crown.attributes.position;
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), y = q.getY(i); if (y > 0.02) q.setY(i, y - 0.028 * Math.exp(-((x / 0.24) ** 2)) * smooth(0.02, 0.057, y) + 0.008 * z); }
      crown.computeVertexNormals();
      return { cover: true, parts: [mesh(crown, m, [0, 0.057, 0]), mesh(brim, m), mesh(new THREE.CylinderGeometry(1, 1.0, 0.014, 48, 1, true), paint('#2a1a10', 0.6), [0, 0.01, 0], null, [1.01, 1, 1.01])] };
    },
    turban(c) {
      const m = paint(c, 0.75), parts = [mesh(new THREE.SphereGeometry(0.98, 32, 14, 0, 2 * Math.PI, 0, Math.PI / 2), m, [0, 0.005, 0], null, [1, 0.095, 1])];
      for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1, r = 1.04 - 0.05 * Math.max(0, i - 2) ** 1.25; parts.push(mesh(new THREE.TorusGeometry(r, 0.16, 10, 48), m, [0, 0.006 + 0.0125 * i, 0], [Math.PI / 2, 0, 0], [1, 1, 0.09])); parts.at(-1).rotation.y = s * 0.012; }
      parts.push(mesh(new THREE.OctahedronGeometry(1), gem('#1f9d6b'), [0, 0.052, 1.17], null, [0.13, 0.018, 0.1]), mesh(new THREE.TorusGeometry(1, 0.2, 8, 24), paint(METALS.gold, 0.25, 1), [0, 0.052, 1.14], null, [0.16, 0.021, 0.1]));
      const plume = new THREE.ConeGeometry(0.09, 0.07, 16); parts.push(mesh(plume, paint('#fff6df', 0.9), [0, 0.105, 1.08], [-0.06, 0, 0]));
      return { cover: true, low: 0.006, parts };
    },
    graduate(c) {
      const m = paint('#16171c', 0.8), t = paint(c === '#16171c' ? '#e8c46a' : c, 0.6), cord = tube([V(0, 0.077, 0), V(0.6, 0.078, 0.45), V(0.98, 0.074, 0.75), V(1.0, 0.045, 0.78), V(1.0, 0.01, 0.78)], 0.02, false, 24, 6);
      const cs = cord.attributes.position; for (let i = 0; i < cs.count; i++) cs.setY(i, cs.getY(i)); // (the cord is thin in height too: hats are squeezed by their size only sideways)
      return { cover: true, parts: [mesh(new THREE.CylinderGeometry(0.98, 1, 0.055, 40), m, [0, 0.027, 0]), mesh(new THREE.BoxGeometry(2.5, 0.006, 2.1), m, [0, 0.07, 0], [0, 0.35, 0]), mesh(new THREE.BoxGeometry(0.012, 0.004, 1.15), t, [0.33, 0.075, 0.24], [0, 0.95, 0]), mesh(new THREE.CylinderGeometry(0.02, 0.045, 0.075, 10), t, [0.8, 0.034, 0.6]), mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.004, 14), t, [0, 0.076, 0])] };
    },
    party(c) {
      const parts = [mesh(new THREE.ConeGeometry(0.62, 0.17, 40), clothMaterialFor(c), [0, 0.085, 0]), mesh(new THREE.IcosahedronGeometry(1, 2), paint('#ffffff', 1), [0, 0.172, 0], null, [0.2, 0.018, 0.17])];
      for (let i = 0; i < 26; i++) { const t = (i * 0.618) % 1, a = i * 2.4 + i * i * 0.7, r = 0.62 * (1 - t * 0.9); parts.push(mesh(new THREE.SphereGeometry(1, 8, 6), paint(['#ff4fa3', '#2f7de0', '#4cc46a', '#ffffff'][i % 4], 0.5), [Math.sin(a) * r, 0.153 * t + 0.004, Math.cos(a) * r], null, [0.07, 0.006, 0.06])); }
      return { top: true, parts };
    },
    crown() {
      const m = paint(METALS.gold, 0.22, 1), N = 80, p = [], index = []; m.side = THREE.DoubleSide;
      for (let i = 0; i <= N; i++) { const a = (i / N) * 2 * Math.PI, k = Math.abs(((i / N) * 8) % 1 - 0.5) * 2, h = 0.028 + 0.036 * k; for (const [y, r] of [[0, 0.95], [h, 1.05]]) p.push(Math.sin(a) * r, y, Math.cos(a) * r); }
      for (let i = 0; i < N; i++) { const a = 2 * i; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
      const parts = [mesh(g, m), mesh(new THREE.TorusGeometry(0.97, 0.03, 8, 64), m, [0, 0.003, 0], [Math.PI / 2, 0, 0], [1, 1, 0.12])];
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; parts.push(mesh(new THREE.SphereGeometry(1, 12, 8), paint('#fff8ec', 0.2), [Math.sin(a) * 1.05, 0.068, Math.cos(a) * 1.05], null, [0.055, 0.005, 0.048]), mesh(new THREE.OctahedronGeometry(1), gem(['#d81f4a', '#1c6fe0', '#19a35f'][i % 3]), [Math.sin(a) * 1.0, 0.017, Math.cos(a) * 1.0], [0, a, 0], [0.07, 0.008, 0.05])); }
      return { top: true, parts };
    },
    flowers() {
      const parts = [mesh(new THREE.TorusGeometry(1, 0.035, 6, 48), paint('#3f7a3a', 0.9), [0, 0.004, 0], [Math.PI / 2, 0, 0], [1, 1, 0.12])], petal = new THREE.SphereGeometry(1, 8, 6), colours = ['#ff7eb6', '#fff3f7', '#ffcf5a', '#c58bff', '#ff8a6a'];
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * 2 * Math.PI, big = i % 2 ? 0.8 : 1, f = new THREE.Group(), m = paint(colours[i % 5], 0.8);
        for (let k = 0; k < 5; k++) { const t = (k / 5) * 2 * Math.PI; f.add(mesh(petal, m, [Math.cos(t) * 0.009, Math.sin(t) * 0.009, 0], [0, 0, t], [0.0085, 0.006, 0.0035])); }
        f.add(mesh(petal, paint('#ffd23f', 0.8), [0, 0, 0.002], null, [0.005, 0.005, 0.004])); f.userData.place = [Math.sin(a) * 1.02, 0.006, Math.cos(a) * 1.02, a, big]; parts.push(f);
      }
      return { top: true, parts };
    },
    halo() { const m = paint('#ffe9a0', 0.3); m.emissive.set('#ffcf4a'); m.emissiveIntensity = 0.9; return { top: true, above: 0.032, parts: [mesh(new THREE.TorusGeometry(0.8, 0.055, 12, 64), m, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.11])] }; },
  };
  const clothMaterialFor = (c) => paint(c, 0.55);

  const group = { list: [], add(joint, ...objects) { const g = new THREE.Group(); g.name = 'wardrobe'; g.matrixAutoUpdate = false; g.matrix.copy(joints[joint].to); g.add(...objects); joints[joint].bone.add(g); this.list.push(g); return g; }, skin(m) { m.name = 'wardrobe'; body.parent.add(m); this.list.push(m); } };
  let inUse = null;
  function clear() {
    if (body.geometry.index !== allOfBody) { body.geometry.setIndex(allOfBody); position.array.set(shippedLegs.position); position.needsUpdate = true; body.geometry.deleteAttribute('noInk'); } // see hideUnder
    for (const o of group.list) { o.removeFromParent(); o.traverse((m) => { if (!m.isMesh) return; m.geometry.dispose(); m.material.dispose(); m.dispose?.(); }); }
    group.list = []; inUse?.off(); inUse = null;
  }

  /** hair: { top, wide }: how far the hair stands off the skull above and at the sides (metres). grow: size of the head against the shipped one. */
  function wearHat(kind, colour, hair, grow) {
    const plane = new THREE.Vector4(0, 0, 0, 9);
    if (kind === 'none') return plane;
    const [hx, hy, hz] = HEAD.c, [rx, ry, rz] = HEAD.r;
    if (kind === 'headphones' || kind === 'cat' || kind === 'bunny') {
      const m = paint(colour, 0.5), dark = paint('#1b1d22', 0.6), R = (rx + 0.003) * grow + hair.wide * 0.6, top = hy + ry * grow + hair.top * 0.7, arc = [];
      const phones = kind === 'headphones', z = 0.015, low = phones ? 1.672 : 1.7;
      for (let i = 0; i <= 24; i++) { const a = Math.PI * (i / 24); arc.push(V(Math.cos(a) * (R + (phones ? 0.008 : 0.002)) * (phones ? 1 : 1 - 0.16 * (1 - Math.sin(a)) ** 2), low + 0.03 + (top + 0.003 - low - 0.03) * Math.sin(a) ** 0.75, z)); }
      const parts = [mesh(tube(arc, phones ? 0.0065 : 0.003, false, 48), phones ? dark : m)];
      if (phones) for (const s of [1, -1]) parts.push(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 28), m, [s * (0.1 * grow), low, 0.005], [0, 0, Math.PI / 2], [1, 1, 0.85]), mesh(new THREE.TorusGeometry(0.026, 0.011, 10, 28), dark, [s * (0.09 * grow), low, 0.005], [0, Math.PI / 2, 0]));
      else for (const s of [1, -1]) {
        const cat = kind === 'cat', at = [s * (cat ? 0.05 : 0.032), top - (cat ? 0.012 : 0.004), z], pink = paint('#ffb3cf', 0.8), g = cat ? new THREE.ConeGeometry(0.026, 0.055, 24) : new THREE.SphereGeometry(1, 20, 14);
        const ear = mesh(g, m, [at[0], at[1] + (cat ? 0.022 : 0.065), z], [0, 0, -s * (cat ? 0.35 : 0.14)], cat ? [1, 1, 0.45] : [0.02, 0.078, 0.01]);
        parts.push(ear, mesh(g.clone(), pink, [at[0] - s * 0.001, at[1] + (cat ? 0.019 : 0.062), z + 0.005], [0, 0, -s * (cat ? 0.35 : 0.14)], cat ? [0.62, 0.72, 0.36] : [0.012, 0.06, 0.007]));
      }
      group.add('head', ...parts); return plane;
    }
    const made = HATS[kind](colour), cover = made.cover, g = new THREE.Group();
    // covering hats press the hair flat and hide what is under them; the others sit on top of the hair
    const y = cover ? 1.75 - (made.low ?? 0) : made.above ? hy + ry * grow + hair.top + made.above : kind === 'party' ? hy + ry * grow + hair.top * 0.75 - 0.012 : 1.768, at = Math.min(0.96, Math.max(0, (y - hy) / (ry * grow))), k = Math.sqrt(1 - at * at), extra = cover ? 0.0115 : made.above ? 0 : 0.35 * hair.wide + 0.004;
    const s = kind === 'party' || made.above ? [0.075, 1, 0.08] : [(rx * grow * k + extra), 1, (rz * grow * k + extra)];
    g.position.set(0, y, hz - (cover ? 0.002 : kind === 'party' ? 0.02 : 0)); g.rotation.x = cover ? -0.12 : kind === 'crown' || kind === 'flowers' ? -0.14 : 0; g.scale.set(...s);
    for (const o of made.parts) if (o.userData.place) { const [px, py, pz, a, big] = o.userData.place; o.position.set(px, py, pz); o.rotation.y = a; o.scale.set(big / s[0], big, big / s[2]); if (Math.abs(Math.sin(a)) > 0.5) o.scale.set(big / s[2], big, big / s[0]); }
    g.add(...made.parts); g.updateMatrix(); group.add('head', g);
    if (cover) { const n = V(0, 1, 0).applyEuler(g.rotation), p = g.position; plane.set(n.x, n.y, n.z, n.dot(p) - 0.005); }
    return plane;
  }

  function wearNeck(look, closed) {
    const off = 0.004 + closed, front = (x, y) => frontZ(x, y) + off, cloth = (o = {}) => clothMaterial({ a: look.neckColor, b: look.neckColor2, kind: look.neckPattern, rough: 0.7, ...o });
    if (look.neckwear === 'tie') {
      const ROWS = 24, p = [], index = [];
      for (let j = 0; j <= ROWS; j++) { const t = j / ROWS, y = 1.482 - 0.41 * t, w = t > 0.93 ? 0.04 * (1 - (t - 0.93) / 0.07) + 0.001 : 0.014 + 0.028 * t, z = Math.max(front(0, y), front(0.02, y)) + 0.004; for (const [x, dz] of [[-w, -0.003], [0, 0.002], [w, -0.003]]) p.push(x, y, z + dz); }
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < 2; i++) { const a = 3 * j + i; index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals(); clothPart(g);
      const knotAt = V(0, 1.482, front(0, 1.476) + 0.008), k = new THREE.CylinderGeometry(0.019, 0.013, 0.03, 4, 1); k.rotateY(Math.PI / 4); k.scale(1.05, 1, 0.6); k.translate(knotAt.x, knotAt.y, knotAt.z); clothPart(k);
      group.add('chest', mesh(g, cloth()), mesh(k, cloth()));
    } else if (look.neckwear === 'bowtie') {
      const z = front(0, 1.49) + 0.008, parts = [];
      for (const s of [1, -1]) { const w = new THREE.CylinderGeometry(0.027, 0.007, 0.05, 20, 4); w.rotateZ(-s * Math.PI / 2); w.scale(1, 1, 0.42); w.translate(s * 0.03, 1.494, z); clothPart(w); parts.push(mesh(w, cloth())); }
      const k = new THREE.SphereGeometry(0.0095, 14, 10); k.translate(0, 1.494, z + 0.003); clothPart(k); parts.push(mesh(k, cloth()));
      group.add('chest', ...parts);
    } else if (look.neckwear === 'scarf') {
      const parts = [], ring = (y, r, thick, tilt) => { const pts = Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return V(Math.sin(a) * (r + 0.004 + closed), y - tilt * Math.cos(a), -0.012 + Math.cos(a) * (r + 0.014 + closed)); }); const g = tube(pts, thick, true, 60, 12); clothPart(g); return mesh(g, cloth()); };
      parts.push(ring(1.52, 0.086, 0.02, 0.026), ring(1.49, 0.104, 0.027, 0.034));
      for (const [x, y0, y1] of [[0.045, 1.468, 1.14], [-0.02, 1.464, 1.23]]) {
        const ROWS = 14, W = 6, p = [], index = [];
        for (let j = 0; j <= ROWS; j++) { const y = y0 + (y1 - y0) * (j / ROWS), z = Math.max(...[-0.036, -0.024, -0.012, 0, 0.012, 0.024, 0.036].flatMap((d) => [front(x + d, y - 0.012), front(x + d, y), front(x + d, y + 0.012)])) + 0.014 + 0.012 * (1 - j / ROWS); for (let i = 0; i <= W; i++) { const u = (i / W) * 2 - 1; p.push(x + 0.036 * u, y, z + 0.004 * Math.cos(u * 5) - 0.006 * u * u); } }
        for (let j = 0; j < ROWS; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals(); clothPart(g); parts.push(mesh(g, cloth()));
      }
      group.add('chest', ...parts);
    }
  }

  function wearJewellery(look, closed, faceAt) {
    const metal = () => paint(METALS[look.metal], look.metal === 'black' ? 0.4 : 0.22, look.metal === 'black' ? 0.6 : 1), stone = () => gem(look.gemColor), pearl = () => paint('#fbf3e6', 0.18, 0.05);
    const off = 0.0035 + closed;
    if (mirrorItem(look.necklace, 'necklaces')) group.add('chest', ...mirrorNecklace(look.necklace, neckLine(0.165, off, { sharp: 1.25 }), { off: 0.0025 }));
    else if (look.necklace !== 'none') {
      const parts = [], kind = look.necklace;
      const chain = (c, size) => along(c, Math.round(c.getLength() / (size * 2.7)), new THREE.TorusGeometry(size, size * 0.3, 6, 12), metal(), { turn: (i) => (i % 2 ? Math.PI / 2 : 0), stretch: [0.72, 1.5, 0.72] });
      const lowest = (c) => c.getPointAt(0).clone().set(0, 0, 0).copy(c.getPoints(200).reduce((a, b) => (b.y < a.y ? b : a)));
      if (kind === 'chain') parts.push(chain(neckLine(0.17, off), 0.0032));
      if (kind === 'pendant') { const c = neckLine(0.2, off, { sharp: 1.1 }), p = lowest(c); parts.push(chain(c, 0.0016), mesh(new THREE.OctahedronGeometry(0.011, 0), stone(), [p.x, p.y - 0.014, p.z + 0.004], null, [0.8, 1.2, 0.5]), mesh(new THREE.TorusGeometry(0.0125, 0.0014, 8, 28), metal(), [p.x, p.y - 0.014, p.z + 0.003], null, [0.85, 1.2, 1])); }
      if (kind === 'pearls') for (const [d, r] of [[0.1, 0.0042], [0.155, 0.0046], [0.215, 0.005]]) { const c = neckLine(d, off + 0.002); parts.push(along(c, Math.round(c.getLength() / (2.05 * r)), new THREE.SphereGeometry(r, 12, 8), pearl())); }
      if (kind === 'beads') { const c = neckLine(0.25, off + 0.002), n = Math.round(c.getLength() / 0.0125), m = along(c, n, new THREE.SphereGeometry(0.0062, 14, 10), paint('#ffffff', 0.35)); for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(i % 6 === 0 ? METALS[look.metal] : i % 2 ? look.gemColor : '#7a3b1c')); parts.push(m); }
      if (kind === 'bling') { const c = neckLine(0.22, off + 0.004), p = lowest(c), coin = new THREE.CylinderGeometry(0.031, 0.031, 0.006, 40); coin.rotateX(Math.PI / 2); const star = starShape(0.021, 0.0095, 5); parts.push(chain(c, 0.0058), mesh(coin, metal(), [p.x, p.y - 0.034, p.z + 0.004]), mesh(new THREE.TorusGeometry(0.03, 0.0032, 10, 40), metal(), [p.x, p.y - 0.034, p.z + 0.007]), mesh(new THREE.ExtrudeGeometry(star, { depth: 0.003, bevelEnabled: false }), stone(), [p.x, p.y - 0.034, p.z + 0.007])); }
      group.add('chest', ...parts);
    }
    if (mirrorItem(look.earrings, 'earrings')) group.add('head', ...mirrorEarrings(look.earrings, [1, -1].map((s) => { const lobe = faceAt(s * 0.0812, 1.6328, 0.0175); return { side: s, at: lobe.setX(lobe.x + s * 0.0018) }; })));
    else if (look.earrings !== 'none') {
      const parts = [];
      for (const s of [1, -1]) {
        const lobe = faceAt(s * 0.0812, 1.6328, 0.0175), x = lobe.x + s * 0.0018, y = lobe.y, z = lobe.z;
        parts.push(mesh(new THREE.SphereGeometry(0.0028, 12, 8), look.earrings === 'studs' ? stone() : metal(), [x, y, z], null, [1.1, 1.1, 1.1]));
        if (look.earrings === 'studs') parts.push(mesh(new THREE.TorusGeometry(0.0034, 0.0008, 8, 20), metal(), [x, y, z], [0, Math.PI / 2, 0]));
        if (look.earrings === 'hoops') parts.push(mesh(new THREE.TorusGeometry(0.0145, 0.0012, 8, 40), metal(), [x + s * 0.001, y - 0.0145, z], [0, 0.35 * s, 0]));
        if (look.earrings === 'drops') parts.push(mesh(new THREE.CylinderGeometry(0.0005, 0.0005, 0.012, 6), metal(), [x, y - 0.008, z]), mesh(new THREE.OctahedronGeometry(0.005, 1), stone(), [x, y - 0.019, z], null, [0.9, 1.5, 0.9]));
        if (look.earrings === 'jhumka') {
          const bell = new THREE.SphereGeometry(0.0095, 24, 10, 0, 2 * Math.PI, 0, Math.PI / 2), rim = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => V(Math.sin((i / 16) * 6.2832) * 0.0092 + x, y - 0.0215, Math.cos((i / 16) * 6.2832) * 0.0092 + z)), true), m = metal(); m.side = THREE.DoubleSide;
          parts.push(mesh(new THREE.SphereGeometry(0.0044, 14, 10), stone(), [x, y - 0.004, z]), mesh(bell, m, [x, y - 0.021, z]), along(rim, 16, new THREE.SphereGeometry(0.0014, 8, 6), pearl()));
        }
      }
      group.add('head', ...parts);
    }
    if (look.nosepin !== 'none') { const p = faceAt(0.0187, 1.6468, 0.126), out = V(0.8, 0, 0.6); group.add('head', look.nosepin === 'stud' ? mesh(new THREE.OctahedronGeometry(0.0017, 1), stone(), p.clone().addScaledVector(out, 0.0007).toArray()) : mesh(new THREE.TorusGeometry(0.0048, 0.0006, 8, 28), metal(), p.clone().add(V(0.0004, -0.004, 0.001)).toArray(), [0, -0.6, 0])); }
    if (look.wrist !== 'none') {
      const d = V(...ARM.hand).sub(V(...ARM.elbow)).normalize(), at = (s, a) => { const p = V(...ARM.elbow).addScaledVector(d, a); p.x *= s; return p; }, axis = (s) => V(s * d.x, d.y, d.z);
      const sleeve = 0;
      const tide = mirrorItem(look.wrist, 'watches');
      for (const s of look.wrist === 'watch' || tide ? [1] : [1, -1]) {
        const parts = [], loop = (a, o) => limbLoop(at(s, a), axis(s), o + sleeve, 0.07);
        if (tide) { // Magic Mirror's Tide (mirrorWear.js), sized to the wrist
          const c = loop(0.236, 0.0015), mid = at(s, 0.236), pts = c.getPoints(96), top = pts.reduce((m, p) => (score(p, s) > score(m, s) ? p : m)), y = axis(s).normalize();
          const n = top.clone().sub(mid); n.addScaledVector(y, -n.dot(y)).normalize(); const x = y.clone().cross(n);
          const across = Math.max(...pts.map((p) => Math.abs(p.clone().sub(mid).dot(x)))), deep = Math.max(...pts.map((p) => Math.abs(p.clone().sub(mid).dot(n))));
          const [index] = fingers[`${s > 0 ? 'L' : 'R'}1`], [ring] = fingers[`${s > 0 ? 'L' : 'R'}3`], pinky = ring.clone().sub(index); // across the knuckles, towards the little finger
          parts.push(mirrorWatch(look.wrist, { mid, axis: y, top, across, deep, pinky }));
        } else if (look.wrist === 'watch') {
          const c = loop(0.236, 0.002), top = c.getPoints(120).reduce((m, p) => (score(p, s) > score(m, s) ? p : m)), mid = at(s, 0.236), n = top.clone().sub(mid).normalize(), q = new THREE.Quaternion().setFromUnitVectors(UP, n);
          const strap = along(c, 90, new THREE.BoxGeometry(0.0024, 0.0035, 0.017), paint(look.metal === 'black' ? '#1b1d22' : '#4a2c18', 0.6)); aimFlat(strap, c, 90, mid, axis(s));
          const face = [[new THREE.CylinderGeometry(0.0185, 0.0185, 0.007, 40), metal(), 0.003], [new THREE.CylinderGeometry(0.016, 0.016, 0.0012, 40), paint('#0f1726', 0.15), 0.0068]].map(([g, m, h]) => { const o = mesh(g, m); o.quaternion.copy(q); o.position.copy(top).addScaledVector(n, h); return o; });
          const hands = [[0.011, 0.5], [0.0075, 2.3]].map(([l, a]) => { const g = new THREE.BoxGeometry(0.0013, 0.0008, l); g.translate(0, 0, l / 2); g.rotateY(a); const o = mesh(g, paint('#ffffff', 0.4)); o.quaternion.copy(q); o.position.copy(top).addScaledVector(n, 0.0078); return o; });
          parts.push(strap, ...face, ...hands);
        } else if (look.wrist === 'bangles') for (let i = 0; i < 6; i++) parts.push(mesh(new THREE.TubeGeometry(loop(0.2 + 0.0085 * i, 0.003), 56, 0.0019, 8, true), i % 2 ? stone() : metal()));
        else if (look.wrist === 'beads') for (const a of [0.222, 0.236]) { const c = loop(a, 0.004), n = Math.round(c.getLength() / 0.0095), m = along(c, n, new THREE.SphereGeometry(0.0047, 12, 8), paint('#ffffff', 0.35)); for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(i % 5 === 0 ? METALS[look.metal] : a > 0.23 ? look.gemColor : '#5a3018')); parts.push(m); }
        else { const c = loop(0.23, 0.0025), m = along(c, 90, new THREE.BoxGeometry(0.003, 0.0036, 0.026), metal()); aimFlat(m, c, 90, at(s, 0.23), axis(s)); parts.push(m); }
        group.add(s > 0 ? 'armL' : 'armR', ...parts);
      }
    }
    if (mirrorItem(look.rings, 'rings')) { // Magic Mirror's Sol (mirrorWear.js), on the left ring finger where the avatar's ring goes
      const [a, b] = fingers.L3, mid = a.clone().lerp(b, 0.42), c = limbLoop(mid, b.clone().sub(a), 0, 0.016), pts = c.getPoints(48), axisF = b.clone().sub(a).normalize();
      const top = pts.reduce((m, p) => (score(p, 1) > score(m, 1) ? p : m)), radius = pts.reduce((sum, p) => { const d = p.clone().sub(mid); return sum + d.addScaledVector(axisF, -d.dot(axisF)).length(); }, 0) / pts.length;
      group.add('ringL', mirrorRing(look.rings, { mid, axis: axisF, top, radius }));
    } else if (look.rings !== 'none') for (const [side, finger, joint] of look.rings === 'many' ? [['L', 3, 'ringL'], ['L', 1, 'indexL'], ['R', 3, 'ringR'], ['R', 2, 'midR'], ['R', 1, 'indexR']] : [['L', 3, 'ringL']]) {
      const [a, b] = fingers[`${side}${finger}`], mid = a.clone().lerp(b, 0.55), c = limbLoop(mid, b.clone().sub(a), 0.0006, 0.016), parts = [mesh(new THREE.TubeGeometry(c, 36, 0.0014, 8, true), metal())];
      if (look.rings !== 'band') { const s = side === 'L' ? 1 : -1, top = c.getPoints(60).reduce((m, p) => (score(p, s) > score(m, s) ? p : m)), n = top.clone().sub(mid).normalize(), o = mesh(new THREE.OctahedronGeometry(0.0044, 1), stone(), top.clone().addScaledVector(n, 0.002).toArray()); parts.push(o); }
      group.add(joint, ...parts);
    }
  }
  const score = (p, s) => s * p.x + 0.9 * p.y; // the back of the hand and the wrist's top side face up and outwards
  /** Turns the pieces of a flat band so that they lie on the limb: their long side along it. */
  function aimFlat(m, c, count, middle, axis) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = axis.clone().normalize();
    for (let i = 0; i < count; i++) { const p = c.getPointAt(i / count), t = c.getTangentAt(i / count).normalize(), out = t.clone().cross(ax).normalize(); q.setFromRotationMatrix(M.makeBasis(out, t, ax.clone())); m.setMatrixAt(i, M.compose(p, q, V(1, 1, 1))); }
  }

  /**
   * @param look normalized (wardrobe.js); at: the head's vertices as shaped now; hair: see wearHat; print: texture for the chest or null
   * @returns {{hatPlane: THREE.Vector4, covered: boolean}} the plane above which hair is hidden, and whether an outer garment carries the print
   */
  function wear(look, { at, hair = { top: 0.01, wide: 0.01 }, print = null } = {}) {
    clear(); slimLegs(false); coatFront = null; let under = null, sewn = null; // garments are measured on the shipped body
    const def = LAYERS[look.layer], closed = def?.closed ? def.off : 0;
    if (def) {
      const material = (o) => clothMaterial({ a: look.layerColor, b: look.layerColor2, kind: look.layerPattern, rough: look.layer === 'jacket' ? 0.55 : 0.85, cut: def.cut, neck: def.neck, trim: def.trim, lapel: def.lapel, print: def.closed ? print : null, ...o });
      const coat = tailored(look.layer);
      if (coat) { for (const m of sewTailored(coat, body, { a: look.layerColor, b: look.layerColor2, metal: METALS.gold, kind: look.layerPattern, print: def.closed ? print : null, fabric: MADE_OF[look.layer], skeleton: fit?.skeleton })) group.skin(m); under = coat.data.head; sewn = coat.data; if (def.closed) coatFront = frontOf(sewn); inUse = wearing(coat); } else group.skin(garment(def, material()));
      if (def.skirt && !coat) group.skin(skirt(0.975, def.skirt[0], def.skirt[1], def.off + 0.004, material({ cut: [0, 0, 1, def.skirt[0]], neck: 9 }), 0.002));
      if (def.hood && !coat) { // the hood lies on the back, its edge comes round the neck
        const g = new THREE.SphereGeometry(1, 28, 18); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 0.105, 1.475 + y * 0.075, -0.105 + z * 0.05 + 0.03 * (y > 0 ? y : 0)); } g.computeVertexNormals(); clothPart(g, 3);
        const rim = tube(Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return V(Math.sin(a) * 0.092, 1.522 - 0.026 * Math.cos(a), -0.012 + Math.cos(a) * 0.092); }), 0.0155, true, 60, 12); clothPart(rim, 3);
        const cords = [1, -1].map((s) => tube([1.485, 1.44, 1.39, 1.35].map((y) => V(s * 0.028, y, frontZ(s * 0.028, y) + def.off + 0.004)), 0.0022, false, 20, 6));
        group.add('chest', mesh(g, material({ cut: [0, 0, 1, -9], neck: 9, trim: 0, print: null })), mesh(rim, material({ cut: [0, 0, 1, -9], neck: 9, trim: 0, print: null })), ...cords.map((c) => mesh(c, paint(look.layerColor2, 0.8))));
      }
      if (def.buttons && !coat) group.add('chest', ...Array.from({ length: 8 }, (_, i) => { const y = 1.47 - 0.055 * i; return mesh(new THREE.SphereGeometry(0.0062, 14, 10), paint(METALS.gold, 0.25, 1), [0, y, frontZ(0, y) + def.off + 0.001], null, [1, 1, 0.6]); }));
    }
    if (look.layer === 'cape') {
      group.skin(cape(clothMaterial({ a: look.layerColor, b: look.layerColor2, kind: look.layerPattern, rough: 0.6 })));
      const cord = neckLine(0.045, 0.005, { width: 0.09, sharp: 2 }), z = frontZ(0, 1.47) + 0.008;
      group.add('chest', mesh(new THREE.TubeGeometry(cord, 80, 0.006, 8, true), paint(look.layerColor, 0.6)), mesh(new THREE.SphereGeometry(0.014, 18, 12), paint(METALS.gold, 0.25, 1), [0, 1.468, z], null, [1, 1, 0.5]));
    }
    if (look.bottom !== 'trousers') {
      const long = look.bottom === 'longskirt';
      group.skin(skirt(def ? 0.985 : 1.06, long ? 0.12 : 0.5, long ? 0.105 : 0.06, 0.004, clothMaterial({ a: look.bottomColor ?? '#34405a', b: look.bottomPattern === 'plain' ? hemOf(look.bottomColor ?? '#34405a') : look.bottomColor2, kind: look.bottomPattern, trim: 0.012, cut: [0, 0, 1, long ? 0.12 : 0.5] }), long ? 0.02 : 0.014, sewn, !def));
    }
    wearNeck(look, closed);
    /** The point of the head as it is now that was at x, y, z on the shipped one. */
    const shipped = head.userData.shippedPosition ?? head.geometry.attributes.position.array;
    const faceAt = (x, y, z) => { let best = 0, far = Infinity; for (let i = 0; i < shipped.length; i += 3) { const d = (shipped[i] - x) ** 2 + (shipped[i + 1] - y) ** 2 + (shipped[i + 2] - z) ** 2; if (d < far) { far = d; best = i; } } const now = at ?? shipped; return fit ? V(now[best], now[best + 1], now[best + 2]) : V(x + now[best] - shipped[best], y + now[best + 1] - shipped[best + 1], z + now[best + 2] - shipped[best + 2]); }; // her ear and nose are a few millimetres from his: on her, the point of her own skin nearest to his
    wearJewellery(look, closed, faceAt);
    let grow = 1;
    if (at) { let a = 0, b = 0; for (let i = 0; i < shipped.length; i += 3) if (shipped[i + 1] > 1.72) { a = Math.max(a, Math.abs(shipped[i])); b = Math.max(b, Math.abs(at[i])); } grow = Math.max(0.95, Math.min(1.12, b / a)); }
    slimLegs(look.bottom !== 'trousers' && look.legs !== 'trousers');
    if (under) hideUnder(under); // last: things are measured on the whole body
    else if (!def && look.bottom !== 'trousers') tuckIn();
    return { grow, hatPlane: wearHat(look.hat, look.hatColor, hair, grow), covered: !!def?.closed, sewn }; // sewn: the garment made as cloth, for hair that lies on it (hairOver.js)
  }
  /** Before the body's vertices change (another figure, female.js): takes everything off and gives the legs back their own shape. */
  function release() { clear(); slimLegs(false); }
  /**
   * After the body's vertices changed: what is measured on it is measured again. `shiftOf(bone)`: how far (model space, [x, y, z]) a bone's rest place
   * moved with them (the arms of a narrower body), or null; things worn on that bone are made for the new place.
   */
  function refit(shiftOf = null) {
    shippedLegs.position.set(position.array); shippedLegs.normal.set(body.geometry.attributes.normal.array);
    shellBase = null; hisShape = !shiftOf; girths.clear(); solid.geometry.boundingSphere = solid.geometry.boundingBox = null;
    for (const [k, j] of Object.entries(joints)) { const d = shiftOf?.(j.bone.name); j.to.copy(shipped.joints[k]); if (d) j.to.multiply(new THREE.Matrix4().makeTranslation(-d[0], -d[1], -d[2])); }
    for (const [k, f] of Object.entries(fingers)) f.forEach((v, i) => { const d = shiftOf?.(`Bip01_${k[0]}_Finger${k[1]}${i ? '1' : ''}`); v.copy(shipped.fingers[k][i]); if (d) v.add(V(...d)); });
  }
  return { wear, clear, release, refit, get count() { return group.list.length; } };
}

const starShape = (R, r, n) => { const s = new THREE.Shape(); for (let i = 0; i < 2 * n; i++) { const a = (i / (2 * n)) * 2 * Math.PI, d = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * d, Math.cos(a) * d); } return s; };

/** Words or a picture sign for the chest, drawn with the computer's own letters. */
export function printTexture(text, ink = '#ffffff') {
  if (!text || typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  let size = 380; const font = () => { g.font = `900 ${size}px "Trebuchet MS", "Noto Color Emoji", "Segoe UI Emoji", system-ui, sans-serif`; };
  font(); while (size > 40 && g.measureText(text).width > 480) { size -= 12; font(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.fillStyle = ink; g.fillText(text, 256, 270);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Fashion glasses as a plan for buildGlasses (glasses.js): the rim's outline round the eye, metres. */
export function planShades(kind, color) {
  const N = 40, cx = 0.0335, cy = 1.6835, shape = {
    round: () => 0.0225, square: (a) => 0.0265 / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a) * 1.25) ** 5) ** 0.2,
    cateye: (a) => 0.0235 / (Math.abs(Math.cos(a)) ** 3 + Math.abs(Math.sin(a) * 1.35) ** 3) ** (1 / 3) * (1 + 0.42 * Math.exp(-(((a - 0.65) / 0.33) ** 2))),
  }[kind];
  const point = (a) => {
    if (kind === 'heart') { const t = Math.PI / 2 - a, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [x * 0.00165, (y + 1) * 0.00165]; }
    if (kind === 'star') { const k = Math.abs((((a - Math.PI / 2) / (2 * Math.PI)) * 5 % 1 + 1) % 1 - 0.5) * 2, r = 0.0155 + 0.0145 * k ** 1.25; return [r * Math.cos(a), r * Math.sin(a)]; }
    if (kind === 'aviator') { const s = Math.sin(a), c = Math.cos(a); return [0.0272 * Math.sign(c) * Math.abs(c) ** 0.85 * (s < 0 ? 1 + 0.22 * s : 1) - 0.0018 * Math.min(0, s), (s > 0 ? 0.0145 : 0.0275) * s - 0.001]; } // flat on top, a drop below
    const r = shape(a); return [r * Math.cos(a), r * Math.sin(a)];
  };
  const rim = Array.from({ length: N }, (_, i) => { const [x, y] = point((i / N) * 2 * Math.PI); return [Math.max(0.0035, cx + x), cy + y]; }), thin = kind === 'aviator' || kind === 'round';
  return { rim, thick: rim.map(() => (thin ? 0.0016 : 0.0034)), bridge: { y: 1.688, thick: thin ? 0.0016 : 0.003 }, color, lens: { color: kind === 'heart' || kind === 'star' ? color : '#14171c', opacity: kind === 'heart' || kind === 'star' ? 0.62 : 0.86 } };
}
