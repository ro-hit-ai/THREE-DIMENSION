// Rounder heads and hands without a bigger file: when a body is loaded, every edge that bends is split and its new middle put on the curve that the
// normals at both ends describe (the middle of a PN triangle's edge). The shipped points keep their places and their numbers and the new ones come
// after them, so everything measured on the shipped points still holds. No three.js here but the geometry passed in.

const KEY = 1e5; // points nearer than 0.01 mm are one place (the picture's seams store a place twice)
const CREASE = Math.cos(1.0); // normals further apart than this at one place are a real edge (57 degrees): it stays straight

/** Which edges to split and where the new points go. @param bend smallest angle (radians) between the normals at both ends @param least metres; shorter edges stay */
export function planRefine({ position: P, normal: N, index }, { bend = 0.12, least = 0.0025, only = () => true } = {}) {
  const n = P.length / 3, at = new Int32Array(n), places = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[3 * i] * KEY)},${Math.round(P[3 * i + 1] * KEY)},${Math.round(P[3 * i + 2] * KEY)}`; if (!places.has(k)) places.set(k, i); at[i] = places.get(k); }
  // one normal for a place; where the shipped ones disagree there is a crease
  const mean = new Float32Array(3 * n), crease = new Uint8Array(n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mean[3 * at[i] + c] += N[3 * i + c];
  for (let i = 0; i < n; i++) if (at[i] === i) { const l = Math.hypot(mean[3 * i], mean[3 * i + 1], mean[3 * i + 2]) || 1; for (let c = 0; c < 3; c++) mean[3 * i + c] /= l; }
  for (let i = 0; i < n; i++) { const p = 3 * at[i]; if (N[3 * i] * mean[p] + N[3 * i + 1] * mean[p + 1] + N[3 * i + 2] * mean[p + 2] < CREASE) crease[at[i]] = 1; }
  const split = new Map(), pairs = [], offset = []; // split: "place-place" -> bow or null
  function bow(i, j) {
    const a = Math.min(at[i], at[j]), b = Math.max(at[i], at[j]), k = a * n + b;
    if (split.has(k)) return split.get(k);
    const d = [0, 1, 2].map((c) => P[3 * b + c] - P[3 * a + c]), long = Math.hypot(...d), turn = Math.acos(Math.max(-1, Math.min(1, mean[3 * a] * mean[3 * b] + mean[3 * a + 1] * mean[3 * b + 1] + mean[3 * a + 2] * mean[3 * b + 2])));
    let out = null;
    if (long >= least && turn >= bend && only(a) && only(b)) {
      const wa = crease[a] ? 0 : d[0] * mean[3 * a] + d[1] * mean[3 * a + 1] + d[2] * mean[3 * a + 2], wb = crease[b] ? 0 : -(d[0] * mean[3 * b] + d[1] * mean[3 * b + 1] + d[2] * mean[3 * b + 2]);
      out = [0, 1, 2].map((c) => -(wa * mean[3 * a + c] + wb * mean[3 * b + c]) / 8);
      const far = Math.hypot(...out), most = 0.12 * long; if (far > most) out = out.map((x) => x * most / far);
    }
    split.set(k, out); return out;
  }
  const middle = new Map(), mid = (i, j) => {
    const o = bow(i, j); if (!o) return -1;
    const k = Math.min(i, j) * n + Math.max(i, j); if (!middle.has(k)) { middle.set(k, n + pairs.length / 2); pairs.push(i, j); offset.push(...o); }
    return middle.get(k);
  };
  const faces = [];
  for (let t = 0; t < index.length; t += 3) {
    let v = [index[t], index[t + 1], index[t + 2]], m = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])];
    const cut = m.filter((x) => x >= 0).length;
    if (!cut) { faces.push(...v); continue; }
    if (cut === 3) { faces.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]); continue; }
    while (cut === 1 ? m[0] < 0 : m[2] >= 0) { v = [v[1], v[2], v[0]]; m = [m[1], m[2], m[0]]; } // one cut: on the first edge; two: not on the last
    if (cut === 1) faces.push(v[0], m[0], v[2], m[0], v[1], v[2]);
    else faces.push(m[0], v[1], m[1], v[0], m[0], m[1], v[0], m[1], v[2]);
  }
  return { from: n, pairs: Uint32Array.from(pairs), offset: Float32Array.from(offset), index: faces };
}

/** A list of numbers per point, longer by the new points: each the mean of its two ends. */
export function spread(array, size, { from, pairs }, Type = array.constructor) {
  const out = new Type((from + pairs.length / 2) * size); out.set(array);
  for (let k = 0; k < pairs.length / 2; k++) for (let c = 0; c < size; c++) out[(from + k) * size + c] = (array[pairs[2 * k] * size + c] + array[pairs[2 * k + 1] * size + c]) / 2;
  return out;
}

/** The new points' bones: the four that pull most of both ends together. */
function spreadBones(bones, weights, { from, pairs }) {
  const count = pairs.length / 2, b = new bones.constructor((from + count) * 4), w = new Float32Array((from + count) * 4); b.set(bones); w.set(weights);
  for (let k = 0; k < count; k++) {
    const all = new Map(); for (const i of [pairs[2 * k], pairs[2 * k + 1]]) for (let c = 0; c < 4; c++) if (weights[4 * i + c]) all.set(bones[4 * i + c], (all.get(bones[4 * i + c]) ?? 0) + weights[4 * i + c]);
    const best = [...all].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = best.reduce((s, x) => s + x[1], 0) || 1;
    best.forEach(([bone, weight], c) => { b[4 * (from + k) + c] = bone; w[4 * (from + k) + c] = weight / sum; });
  }
  return { b, w };
}

/** Splits a loaded mesh's bent edges in place. @returns the plan, for what else is kept per point (refineFaceModel), or null when nothing bends */
export function refineMesh(mesh, options) {
  const g = mesh.geometry, a = g.attributes, plan = planRefine({ position: a.position.array, normal: a.normal.array, index: g.index.array }, options);
  if (!plan.pairs.length) return null;
  const put = (old, array) => new old.constructor(array, old.itemSize, old.normalized), { b, w } = spreadBones(a.skinIndex.array, a.skinWeight.array, plan);
  const position = spread(a.position.array, 3, plan), normal = spread(a.normal.array, 3, plan);
  for (let k = 0; k < plan.offset.length; k++) position[3 * plan.from + k] += plan.offset[k];
  for (let i = 3 * plan.from; i < normal.length; i += 3) { const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1; normal[i] /= l; normal[i + 1] /= l; normal[i + 2] /= l; }
  for (const [name, old] of Object.entries(a)) g.setAttribute(name, put(old, name === 'position' ? position : name === 'normal' ? normal : name === 'skinIndex' ? b : name === 'skinWeight' ? w : spread(old.array, old.itemSize, plan)));
  for (const name in g.morphAttributes) g.morphAttributes[name] = g.morphAttributes[name].map((old) => put(old, spread(old.array, 3, plan)));
  g.setIndex(plan.index); g.computeBoundingSphere(); g.computeBoundingBox();
  return plan;
}

/** The point nearest to the mirror image of point i. */
function nearest(P, i) {
  let best = i, least = Infinity;
  for (let j = 0; j < P.length / 3; j++) { const d = (P[3 * i] + P[3 * j]) ** 2 + (P[3 * i + 1] - P[3 * j + 1]) ** 2 + (P[3 * i + 2] - P[3 * j + 2]) ** 2; if (d < least) { least = d; best = j; } }
  return best;
}

/** The face model's shapes for the new points too: they move with the two they lie between. */
export function refineFaceModel(model, plan, position) {
  if (!model || !plan || model.head !== plan.from) return model;
  const { K, headId, headMirror } = model, n = plan.from, total = n + plan.pairs.length / 2, out = new Float32Array(K * total * 3);
  for (let k = 0; k < K; k++) out.set(spread(headId.subarray(3 * k * n, 3 * (k + 1) * n), 3, plan, Float32Array), 3 * k * total);
  const mirror = new headMirror.constructor(total), found = new Map(), key = (i, j) => Math.min(i, j) * n + Math.max(i, j); mirror.set(headMirror);
  for (let k = 0; k < total - n; k++) found.set(key(plan.pairs[2 * k], plan.pairs[2 * k + 1]), n + k);
  for (let k = 0; k < total - n; k++) mirror[n + k] = found.get(key(headMirror[plan.pairs[2 * k]], headMirror[plan.pairs[2 * k + 1]])) ?? nearest(position, n + k); // (an edge that was split on one side only)
  return { ...model, head: total, headId: out, headMirror: mirror };
}

/** A freshly loaded body (parts 'head' and 'body'): the whole head, and what shows round on the body. @returns the head's plan */
export function roundBody(model, before = () => {}) {
  const head = model.getObjectByName('head'), body = model.getObjectByName('body');
  before(head.geometry); refineMesh(body, { bend: 0.3, least: 0.012 });
  return refineMesh(head);
}
