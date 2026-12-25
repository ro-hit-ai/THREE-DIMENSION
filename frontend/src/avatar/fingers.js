// The fingers of the realistic bodies: how far each is bent. The skeletons have three bones a finger; the shared joints end at the wrist.
//
//   const fingers = createFingers(model, THREE);      // once, with the model in its rest pose
//   fingers.set({ r: [0.8, 0, 1, 1, 1] });            // thumb, index, middle, ring, little: 0 as modelled, 1 in the fist, below 0 straighter
//   fingers.set({ r: [0.1, 0.2, 0.2, 0.3, 0.3, 1] }); // the sixth: 0 spread as modelled, 1 a closed hand: the fingers side by side, the thumb beside the index
const BEND = [1.35, 1.6, 1.1]; // radians at 1, from the knuckle to the tip
const THUMB = [0.55, 0.75, 0.8];
const TOUCH = [0, 0.09, 0, -0.08, -0.16]; // radians a finger of a closed hand leans to the middle one
const THUMB_IN = 0.95; // how far a closed hand takes the thumb from where it is modelled to along the index

export function createFingers(model, THREE) {
  model.updateMatrixWorld(true);
  const at = (n) => model.getObjectByName(n)?.getWorldPosition(new THREE.Vector3());
  const sides = {};
  for (const s of ['l', 'r']) {
    const name = (f, k) => `Bip01_${s.toUpperCase()}_Finger${f}${k || ''}`;
    const hand = at(`Bip01_${s.toUpperCase()}_Hand`), index = at(name(1)), little = at(name(4));
    if (!hand || !index || !little) return { set() {} };
    // across the palm, from the little finger to the index: a finger that turns about it bends towards the palm
    const across = index.clone().sub(little).normalize(), along = index.clone().add(little).multiplyScalar(0.5).sub(hand).normalize();
    const palm = new THREE.Vector3().crossVectors(across, along).multiplyScalar(s === 'l' ? -1 : 1).normalize(); // out of the palm
    const axis = new THREE.Vector3().crossVectors(along, palm).normalize();
    // the thumb lies beside the palm and closes over it
    const root = at(name(0)), tip = at(name(0, 2)), thumbAlong = tip.clone().sub(root).normalize();
    const inwards = palm.clone().multiplyScalar(0.6).addScaledVector(across, -1).normalize();
    const thumbAxis = new THREE.Vector3().crossVectors(thumbAlong, inwards).normalize();
    // closing the hand: every finger turns in the plane of the palm until it lies along the middle one
    const flat = (f) => { const v = at(name(f, 2)).sub(at(name(f))); return v.addScaledVector(palm, -v.dot(palm)).normalize(); }, middle = flat(2);
    const shut = [0, 1, 2, 3, 4].map((f) => {
      const v = f ? flat(f) : thumbAlong, to = f ? middle : along.clone().addScaledVector(palm, 0.02).addScaledVector(across, 0.02).normalize(), axis = new THREE.Vector3().crossVectors(v, to);
      const lean = palm.clone().multiplyScalar(Math.sign(new THREE.Vector3().crossVectors(along, across).dot(palm)) || 1);
      return new THREE.Quaternion().setFromAxisAngle(lean, -TOUCH[f]).multiply(new THREE.Quaternion().setFromAxisAngle(axis.lengthSq() > 1e-10 ? axis.normalize() : lean, v.angleTo(to) * (f ? 1 : THUMB_IN)));
    });
    sides[s] = [0, 1, 2, 3, 4].map((f) => [0, 1, 2].map((k) => {
      const bone = model.getObjectByName(name(f, k));
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      // the turn of the whole finger, seen from the bone's parent
      const turn = k ? null : parent.clone().multiply(shut[f]).multiply(parent.clone().invert());
      return { bone, turn, rest: bone.quaternion.clone(), axis: (f ? axis : thumbAxis).clone().applyQuaternion(parent), by: (f ? BEND : THUMB)[k] };
    }));
  }
  const q = new THREE.Quaternion(), half = new THREE.Quaternion(), now = { l: [0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0] }, closed = { l: 0, r: 0 };
  return {
    set(bent = {}) {
      for (const s of ['l', 'r']) {
        const c = bent[s]?.[5] ?? 0, moved = Math.abs(c - closed[s]) > 1e-4;
        if (moved) closed[s] = c;
        for (let f = 0; f < 5; f++) {
          const v = bent[s]?.[f] ?? 0;
          if (!moved && Math.abs(v - now[s][f]) < 1e-4) continue;
          now[s][f] = v;
          for (const b of sides[s][f]) {
            b.bone.quaternion.copy(q.setFromAxisAngle(b.axis, b.by * v));
            if (b.turn && closed[s]) b.bone.quaternion.premultiply(half.identity().slerp(b.turn, closed[s])); // bent first, then closed: the bend stays towards the palm
            b.bone.quaternion.multiply(b.rest);
          }
        }
      }
    },
  };
}
