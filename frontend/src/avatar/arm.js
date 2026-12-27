// Putting a hand exactly somewhere, on every body (hold.js, lean.js). The gestures are angles, and with the same angles a tall man, a small woman and the drawn figure
// have their hands in different places. So this measures the body once, from the shoulder to the tips of the fingers, and works the angles out from where the hand should be.
// Everything is in the avatar's own space: metres at standard height, +z is where it looks, +x its left.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);
const LINE = ['hips', 'spine', 'neck', 'head'];
/** How far retarget.js turns forearm and hand of a raised arm on its own, so that this can be taken back. */
const turned = (z) => { const a = Math.min(1, Math.max(0, z - 0.2)); return a * a * (3 - 2 * a) * (Math.PI / 2); };
/** A rotation with -y along `along` and x as near to `x` as that allows. */
export function basis(along, x, out = Q()) {
  const y = along.clone().normalize().negate(), a = x.clone().addScaledVector(y, -x.dot(y));
  if (a.lengthSq() < 1e-6) a.set(1, 0, 0).addScaledVector(y, -y.x);
  a.normalize(); return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, y, V().crossVectors(a, y)));
}

export function createArms({ root, joints, bones, setFingers, faceParts }) {
  const at = (n) => bones?.[n] ?? joints[n], W = {}; let size = null;
  const inside = (o, back) => o.getWorldPosition(V()).applyMatrix4(back);
  /** Which way each joint is turned, from the joints as they are set now. */
  function turn() {
    let q = Q(); for (const n of LINE) W[n] = q = q.clone().multiply(joints[n].quaternion);
    for (const s of ['l', 'r']) { W[`shoulder_${s}`] = W.spine.clone().multiply(joints[`shoulder_${s}`].quaternion); W[`elbow_${s}`] = W[`shoulder_${s}`].clone().multiply(joints[`elbow_${s}`].quaternion); W[`wrist_${s}`] = W[`elbow_${s}`].clone().multiply(joints[`wrist_${s}`].quaternion); }
  }
  return {
    W, turn,
    get size() { return size; },
    /** Takes the measures. Call it before the joints are moved in a frame, so that the bones are where the joints say. grip: how the fingers are bent then. */
    measure(grip) {
      setFingers?.({ l: grip, r: grip }); root.updateMatrixWorld(true); turn();
      const back = root.matrixWorld.clone().invert(), p = {}; for (const n in joints) p[n] = inside(at(n), back);
      const from = (a, b, w) => p[b].clone().sub(p[a]).applyQuaternion(W[w].clone().invert());
      const lip = root.getObjectByName('Bip01_MUpperLip'), low = root.getObjectByName('Bip01_MBottomLip'), drawn = faceParts?.mouth;
      const mouth = lip && low ? inside(lip, back).lerp(inside(low, back), 0.5) : drawn ? inside(drawn, back) : p.head.clone().add(V(0, 0.06, 0.115).applyQuaternion(W.head));
      size = { hips: p.hips, spine: from('hips', 'spine', 'hips'), neck: from('spine', 'neck', 'spine'), head: from('neck', 'head', 'neck'), mouth: mouth.sub(p.head).applyQuaternion(W.head.clone().invert()) };
      for (const s of ['l', 'r']) {
        const S = s.toUpperCase(), f = (n) => root.getObjectByName(`Bip01_${S}_Finger${n}`), thumb = f('02'), index = f('11'), middle = f('21'), knuckle = f('2');
        const q = W[`wrist_${s}`].clone(); if (bones) q.multiply(Q().setFromAxisAngle(UP, (s === 'l' ? 1 : -1) * turned(joints[`shoulder_${s}`].rotation.z * (s === 'l' ? 1 : -1))));
        const bone = at(`wrist_${s}`), big = V(), own = Q(); back.clone().multiply(bone.matrixWorld).decompose(V(), own, big); const hang = { bone, turn: own.invert().multiply(q), scale: 1 / big.x }; q.invert(); // from the hand's own space into the bone's, for what hangs on it
        const of = (v) => v.sub(p[`wrist_${s}`]).applyQuaternion(q);
        size[s] = {
          hang,
          shoulder: from('spine', `shoulder_${s}`, 'spine'), upper: p[`shoulder_${s}`].distanceTo(p[`elbow_${s}`]), lower: p[`elbow_${s}`].distanceTo(p[`wrist_${s}`]),
          pinch: thumb && index && middle ? of(inside(thumb, back).multiplyScalar(0.45).addScaledVector(inside(index, back), 0.35).addScaledVector(inside(middle, back), 0.2)) : V(s === 'l' ? -0.034 : 0.034, -0.075, 0.015), // between the thumb and the first two fingers; a drawn hand does not close: beside its palm
          palm: knuckle ? of(inside(knuckle, back)).multiplyScalar(0.8) : V(0, -0.06, 0),
        };
      }
    },
    shoulder: (s) => size.hips.clone().add(size.spine.clone().applyQuaternion(W.hips)).add(size[s].shoulder.clone().applyQuaternion(W.spine)),
    mouth: () => size.hips.clone().add(size.spine.clone().applyQuaternion(W.hips)).add(size.neck.clone().applyQuaternion(W.spine)).add(size.head.clone().applyQuaternion(W.neck)).add(size.mouth.clone().applyQuaternion(W.head)),
    length: (s) => size[s].upper + size[s].lower,
    /**
     * Turns the joints of one arm, w = 0 (as they are) to 1 (there).
     * point: where the hand is; part: 'pinch' or 'palm'; faces: which way the palm looks; fingers: which way they point, or null: as the forearm; pole: where the elbow goes
     */
    put(s, { point, part = 'pinch', faces, fingers = null, straight = 0.7, pole }, w = 1) {
      const m = size[s], from = this.shoulder(s), k = s === 'l' ? -1 : 1, x = faces.clone().multiplyScalar(k), most = (m.upper + m.lower) * 0.992; // x of the hand's own space is where the right palm looks
      let along = fingers?.clone().normalize() ?? point.clone().sub(from).normalize(), elbow = V(), wrist = V(), hand = Q();
      for (let i = 0; i < 6; i++) {
        hand = basis(along, x, hand); wrist.copy(point).sub(m[part].clone().applyQuaternion(hand));
        const d = wrist.clone().sub(from), far = Math.min(most, Math.max(0.1, d.length())); d.normalize(); wrist.copy(from).addScaledVector(d, far);
        const a = (m.upper ** 2 + far ** 2 - m.lower ** 2) / (2 * far), out = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
        elbow.copy(from).addScaledVector(d, a).addScaledVector(out, Math.sqrt(Math.max(0, m.upper ** 2 - a * a)));
        const fore = wrist.clone().sub(elbow).normalize(); along = fingers ? fore.multiplyScalar(straight).addScaledVector(fingers, 1 - straight).normalize() : fore;
      }
      const u = elbow.clone().sub(from).normalize(), f = wrist.clone().sub(elbow).normalize(), hinge = V().crossVectors(f, u); if (hinge.lengthSq() < 1e-6) hinge.set(1, 0, 0); hinge.normalize();
      const half = hinge.clone().lerp(x, x.dot(hinge) > -0.5 ? 0.5 : 0); // the forearm takes part of the turn, so the wrist is not wrung
      const to = { shoulder: basis(u, hinge), elbow: basis(f, half), wrist: hand }; let up = W.spine;
      for (const n of ['shoulder', 'elbow', 'wrist']) {
        const j = joints[`${n}_${s}`], goal = to[n].clone();
        if (bones && n !== 'shoulder') goal.multiply(Q().setFromAxisAngle(UP, k * turned(-k * joints[`shoulder_${s}`].rotation.z)));
        j.quaternion.slerp(up.clone().invert().multiply(goal), w); up = W[`${n}_${s}`] = up.clone().multiply(j.quaternion);
      }
      return wrist.distanceTo(point.clone().sub(m[part].clone().applyQuaternion(hand))); // how much was missing, metres
    },
  };
}
