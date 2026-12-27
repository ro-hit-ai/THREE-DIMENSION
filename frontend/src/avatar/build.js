// Body shapes: slim, athletic, fuller and so on. A body part is made thicker or narrower across its bone while the skeleton itself stays, so everything
// that hangs on the bones (clothes, long hair, bags) takes the shape with it, and hands, feet and gestures stay as they are.
// Done where three.js multiplies each bone with its rest pose; the rest pose others measure with (boneInverses) is left alone.
import * as THREE from 'three';

// across: how much wider (side to side) and deeper (front to back) for the trunk; limbs: how much thicker; nape: how long the neck is (1 as shipped); shoulders: how far the arms move out (metres); arms: how much further they hang from a wider body (radians)
const HIS = {
  slim: { chest: [0.9, 0.88], waist: [0.87, 0.84], hips: [0.91, 0.9], neck: 0.92, upper: 0.8, fore: 0.88, thigh: 0.84, calf: 0.88, shoulders: -0.01, arms: 0 },
  athletic: { chest: [1.11, 1.12], waist: [0.95, 0.94], hips: [0.98, 1.01], neck: 1.1, upper: 1.24, fore: 1.12, thigh: 1.09, calf: 1.08, shoulders: 0.022, arms: 0.05 },
  strong: { chest: [1.15, 1.18], waist: [1.05, 1.06], hips: [1.04, 1.06], neck: 1.18, upper: 1.32, fore: 1.18, thigh: 1.16, calf: 1.12, shoulders: 0.028, arms: 0.08 },
  full: { chest: [1.16, 1.24], waist: [1.3, 1.5], hips: [1.2, 1.24], neck: 1.18, upper: 1.27, fore: 1.12, thigh: 1.22, calf: 1.12, shoulders: 0.02, arms: 0.08 },
};
const HER = {
  slim: { chest: [0.92, 0.92], waist: [0.9, 0.88], hips: [0.91, 0.91], neck: 0.93, upper: 0.86, fore: 0.92, thigh: 0.87, calf: 0.91, shoulders: -0.007, arms: 0 },
  athletic: { chest: [1.06, 1.03], waist: [0.97, 0.96], hips: [1.01, 1.04], neck: 1.05, upper: 1.17, fore: 1.1, thigh: 1.1, calf: 1.1, shoulders: 0.014, arms: 0.04 },
  curvy: { chest: [1.04, 1.12], waist: [0.97, 0.98], hips: [1.18, 1.2], neck: 1.01, upper: 1.1, fore: 1.03, thigh: 1.19, calf: 1.1, shoulders: 0.002, arms: 0.07 },
  full: { chest: [1.17, 1.22], waist: [1.28, 1.38], hips: [1.29, 1.31], neck: 1.13, upper: 1.34, fore: 1.17, thigh: 1.32, calf: 1.19, shoulders: 0.014, arms: 0.11 },
};
export const BUILDS = { male: HIS, female: HER };
/** The figure everybody has, under any body shape: a waist, long lean limbs and trousers that follow the leg. The bodies as they came are cut wide, like work clothes. */
export const FIGURE = {
  male: { chest: [1.0, 0.95], waist: [0.9, 0.9], hips: [0.92, 0.92], neck: 0.76, nape: 0.72, upper: 0.93, fore: 0.9, thigh: 0.9, calf: 0.8, foot: 0.88, shoulders: 0.004, arms: -0.03 },
  female: { chest: [0.97, 1.0], waist: [0.88, 0.88], hips: [0.98, 0.98], neck: 0.92, nape: 0.76, upper: 0.88, fore: 0.9, thigh: 0.93, calf: 0.8, foot: 0.84, shoulders: -0.004, arms: -0.03 },
};
const both = (a, b) => (Array.isArray(a) ? a.map((v, i) => v * (b?.[i] ?? 1)) : a * (b ?? 1));
/** A body shape on that figure. */
export function shapeOf(kind, name) {
  const base = FIGURE[kind], more = BUILDS[kind]?.[name] ?? BUILDS[kind]?.[COUNTERPART[name]];
  return base ? Object.fromEntries(Object.entries(base).map(([k, v]) => [k, k === 'nape' ? v : k === 'shoulders' || k === 'arms' ? v + (more?.[k] ?? 0) : both(v, more?.[k])])) : null;
}

const PART = [[/Pelvis$/, 'hips'], [/Spine$/, 'waist'], [/Spine[1-4]$/, 'chest'], [/Neck$/, 'neck'], [/UpperArm$/, 'upper'], [/Forearm$/, 'fore'], [/Thigh$/, 'thigh'], [/Calf$/, 'calf'], [/_Foot$|_Toe0$/, 'foot']];

/** The nearest thing on the other body. */
export const COUNTERPART = { strong: 'curvy', curvy: 'strong' };
/** @param root what the avatar's meshes hang in @param rest the joints' places at rest (retarget.js) @returns { set(kind, name), adopt(): call it when meshes were added } */
export function createBuild(root, rest) {
  let shape = null;
  const hang = { l: rest.shoulder_l[2], r: rest.shoulder_r[2] };
  const known = new Set(), shoulders = [], heads = [];
  root.traverse((o) => { if (/_[LR]_UpperArm$/.test(o.name)) shoulders.push({ bone: o, at: o.position.clone() }); if (/_Head$/.test(o.name)) heads.push({ bone: o, at: o.position.clone() }); });
  /** A bone's rest pose with its part made thicker: scaled about the bone, before the bone moves it. */
  function built(skeleton) {
    return skeleton.bones.map((bone, i) => {
      const inverse = skeleton.boneInverses[i], part = PART.find(([p]) => p.test(bone.name))?.[1], s = part && shape[part];
      if (!s) return inverse;
      if (!Array.isArray(s)) return new THREE.Matrix4().makeScale(1, s, s).multiply(inverse); // a limb: its own x runs along it
      const at = new THREE.Vector3().setFromMatrixPosition(inverse.clone().invert());
      return inverse.clone().multiply(new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeScale(s[0], 1, s[1])).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z)));
    });
  }
  const refresh = (skeleton) => { skeleton.userShape = shape ? built(skeleton) : null; };
  function adopt() {
    root.traverse((o) => {
      const s = o.isSkinnedMesh && o.skeleton; if (!s || known.has(s)) return;
      known.add(s); const update = s.update;
      s.update = function () { const rest = this.boneInverses; if (this.userShape) this.boneInverses = this.userShape; try { update.call(this); } finally { this.boneInverses = rest; } };
      refresh(s);
    });
  }
  return {
    adopt,
    /** arms: false when the arms' places are set by somebody else (the woman made from the man) */
    set(kind, name, { arms = true } = {}) {
      shape = shapeOf(kind, name); adopt(); known.forEach(refresh);
      rest.shoulder_l[2] = hang.l + (shape?.arms ?? 0); rest.shoulder_r[2] = hang.r - (shape?.arms ?? 0);
      for (const { bone, at } of heads) bone.position.copy(at).multiplyScalar(shape?.nape ?? 1);
      if (arms) for (const { bone, at } of shoulders) bone.position.copy(at).multiplyScalar(1 + (shape?.shoulders ?? 0) / Math.max(at.length(), 0.01)); // further along the collar bone
    },
  };
}
