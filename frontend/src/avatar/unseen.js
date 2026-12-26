// What cannot be in the picture is not drawn. The skinned meshes of an avatar are never left out by three.js itself (`frustumCulled` is off: their bones
// move them), so with several people on the stage everybody is drawn into the shadow, whose picture covers only the middle of the stage, and those behind
// the camera are drawn as well. The picture is the same without them. Far away, hair is drawn from fewer pieces (long hair has 432,000 triangles). It holds for one picture only: afterwards everything is as it was.
import * as THREE from 'three';

const MIDDLE = 1, REACH = 2; // metres: an avatar with raised arms, a jump, a wide skirt and the name above it is inside a ball this large

/**
 * Hair with about a sixth of its triangles: half the strands, and each in a third of its steps, from root to tip. Which half is drawn by lot (the same each
 * time): some styles make their strands left and right in turn, so every second one would be one side of the head. A strand is a ribbon: two points a step, two
 * triangles between two steps, all in a row (hairStyles.js, herHair.js). null when the index is not made like that.
 * { half: false, steps: 2 }: every strand, in half its steps, for someone a few metres away.
 */
export function lighterHair(index, { half = true, steps = 3 } = {}) {
  const a = index.array, out = [];
  let from = 0, strand = 0;
  for (let q = 0; q < a.length; q += 6) {
    const o = a[q];
    if (a[q + 1] !== o + 1 || a[q + 2] !== o + 2 || a[q + 3] !== o + 1 || a[q + 4] !== o + 3 || a[q + 5] !== o + 2) return null;
    const last = q + 6 >= a.length || a[q + 6] !== o + 2;
    if ((!half || (Math.imul(strand + 1, 2654435761) ^ Math.imul(strand + 7, 1597334677) >>> 15) & 0x10000) && (last || (o + 2 - a[from]) % (2 * steps) === 0)) {
      const s = out.length && out.from === from ? out.at : a[from];
      out.push(s, s + 1, o + 2, s + 1, o + 3, o + 2); out.from = from; out.at = o + 2;
    }
    if (last) { strand++; from = q + 6; }
  }
  return new THREE.BufferAttribute(Uint32Array.from(out), 1);
}
const light = new WeakMap(), middle = new WeakMap(); // the index of a hair -> its lighter one, made when somebody first stands far away, or a few metres away
function lightened(index, away) {
  const kept = away ? light : middle;
  if (!kept.has(index)) kept.set(index, lighterHair(index, away ? {} : { half: false, steps: 2 }));
  return kept.get(index);
}

export function createUnseen() {
  const ball = new THREE.Sphere(), view = new THREE.Frustum(), m = new THREE.Matrix4(), hidden = [], shadeless = [], thin = [];
  const isIn = (frustum) => frustum.intersectsSphere(ball);
  return {
    /** Before a picture. roots: the avatars, each with its meshes, and whether it is far away or a few metres away: [{ root, meshes, away, some }]; lights: those that cast shadows. */
    leaveOut(roots, lights, camera) {
      for (const { root, meshes, away, some } of roots) {
        if (!(away || some) || !root.visible) continue;
        for (const { geometry: g } of meshes) {
          const less = g.attributes.card && g.index && lightened(g.index, away);
          if (less) { thin.push([g, g.index]); g.index = less; }
        }
      }
      if (roots.length < 2) return; // one alone is in the middle
      view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
      for (const l of lights) l.shadow.updateMatrices(l);
      for (const { root, meshes } of roots) {
        if (!root.visible) continue;
        const s = root.matrixWorld.getMaxScaleOnAxis();
        ball.center.set(0, MIDDLE, 0).applyMatrix4(root.matrixWorld); ball.radius = REACH * s;
        if (lights.some((l) => isIn(l.shadow.getFrustum()))) continue;
        if (!isIn(view)) { root.visible = false; hidden.push(root); continue; }
        for (const o of meshes) if (o.castShadow) { o.castShadow = false; shadeless.push(o); }
      }
    },
    /** After it. */
    putBack() {
      for (const o of hidden) o.visible = true;
      for (const o of shadeless) o.castShadow = true;
      for (const [g, index] of thin) g.index = index;
      hidden.length = shadeless.length = thin.length = 0;
    },
  };
}
