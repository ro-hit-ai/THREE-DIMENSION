// The fingers of the realistic bodies: how far each is bent. The skeletons have three bones a finger; the shared joints end at the wrist.
//
//   const fingers = createFingers(model, THREE);      // once, with the model in its rest pose
//   fingers.set({ r: [0.8, 0, 1, 1, 1] });            // thumb, index, middle, ring, little: 0 as modelled, 1 in the fist, below 0 straighter
const BEND = [1.35, 1.6, 1.1]; // radians at 1, from the knuckle to the tip
const THUMB = [0.55, 0.75, 0.8];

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
    sides[s] = [0, 1, 2, 3, 4].map((f) => [0, 1, 2].map((k) => {
      const bone = model.getObjectByName(name(f, k));
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      return { bone, rest: bone.quaternion.clone(), axis: (f ? axis : thumbAxis).clone().applyQuaternion(parent), by: (f ? BEND : THUMB)[k] };
    }));
  }
  const q = new THREE.Quaternion(), now = { l: [0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0] };
  return {
    set(bent = {}) {
      for (const s of ['l', 'r']) for (let f = 0; f < 5; f++) {
        const v = bent[s]?.[f] ?? 0;
        if (Math.abs(v - now[s][f]) < 1e-4) continue;
        now[s][f] = v;
        for (const b of sides[s][f]) b.bone.quaternion.copy(q.setFromAxisAngle(b.axis, b.by * v)).multiply(b.rest);
      }
    },
  };
}
