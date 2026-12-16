// Makes a ready-made skeleton follow our 16 named joints, so the existing gestures work on it unchanged.
//
// Our rig: every limb hangs along -Y when its joint is at zero, avatar faces +Z. The model stands in an A-pose,
// maybe with bent elbows. For every mapped bone we work out once which world rotation it would have in OUR zero pose ("neutral"), and
// each frame set   bone world rotation = joint world rotation * neutral.
import * as THREE from 'three';
import { JOINT_NAMES } from './rig.js';

/** our joint -> bone, Mixamo-style names. Note shoulder = LeftArm (the upper arm): LeftShoulder is the collar bone. */
export const JOINT_TO_BONE = {
  hips: 'Hips', spine: 'Spine', neck: 'Neck', head: 'Head',
  shoulder_l: 'LeftArm', elbow_l: 'LeftForeArm', wrist_l: 'LeftHand',
  shoulder_r: 'RightArm', elbow_r: 'RightForeArm', wrist_r: 'RightHand',
  hip_l: 'LeftUpLeg', knee_l: 'LeftLeg', ankle_l: 'LeftFoot',
  hip_r: 'RightUpLeg', knee_r: 'RightLeg', ankle_r: 'RightFoot',
};
export const JOINT_PARENT = {
  hips: null, spine: 'hips', neck: 'spine', head: 'neck',
  shoulder_l: 'spine', elbow_l: 'shoulder_l', wrist_l: 'elbow_l',
  shoulder_r: 'spine', elbow_r: 'shoulder_r', wrist_r: 'elbow_r',
  hip_l: 'hips', knee_l: 'hip_l', ankle_l: 'knee_l',
  hip_r: 'hips', knee_r: 'hip_r', ankle_r: 'knee_r',
};
// Only the arms are far from our zero pose. The second name is the bone whose position gives the limb its direction.
const ARM_TIPS = {
  shoulder_l: 'LeftForeArm', elbow_l: 'LeftHand', wrist_l: 'LeftHandMiddle1',
  shoulder_r: 'RightForeArm', elbow_r: 'RightHand', wrist_r: 'RightHandMiddle1',
};
const COLLARS = { l: 'LeftShoulder', r: 'RightShoulder' };
export const MIXAMO = { bones: JOINT_TO_BONE, armTips: ARM_TIPS, collars: COLLARS };

/** 3ds Max Biped names, as in Microsoft Rocketbox characters. */
const bip = (s) => ({
  bones: { [`shoulder_${s}`]: 'UpperArm', [`elbow_${s}`]: 'Forearm', [`wrist_${s}`]: 'Hand', [`hip_${s}`]: 'Thigh', [`knee_${s}`]: 'Calf', [`ankle_${s}`]: 'Foot' },
  tips: { [`shoulder_${s}`]: 'Forearm', [`elbow_${s}`]: 'Hand', [`wrist_${s}`]: 'Finger2' },
});
const named = (s, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `Bip01_${s.toUpperCase()}_${v}`]));
export const BIPED = {
  bones: { hips: 'Bip01_Pelvis', spine: 'Bip01_Spine', neck: 'Bip01_Neck', head: 'Bip01_Head', ...named('l', bip('l').bones), ...named('r', bip('r').bones) },
  armTips: { ...named('l', bip('l').tips), ...named('r', bip('r').tips) },
  collars: { l: 'Bip01_L_Clavicle', r: 'Bip01_R_Clavicle' },
};

const DOWN = new THREE.Vector3(0, -1, 0);
const REST_Z = { shoulder_l: 0.08, shoulder_r: -0.08 };

/** 16 empty joints for createAvatar() to pose. */
export function proxyJoints() {
  const joints = {}, rest = {};
  for (const n of JOINT_NAMES) {
    joints[n] = new THREE.Object3D();
    joints[n].name = n;
    rest[n] = [0, 0, REST_Z[n] ?? 0];
  }
  return { joints, rest };
}

/**
 * @param model the loaded scene, in its bind pose, not rotated
 * @param names which bone is which: MIXAMO or BIPED
 * @returns { apply(joints, {collar, palm}), missing: [bone names not found] }
 */
export function createRetarget(model, { bones: boneNames, armTips, collars: collarNames } = MIXAMO) {
  model.updateMatrixWorld(true);
  const toModel = model.getWorldQuaternion(new THREE.Quaternion()).invert();
  const bones = {}, missing = [];
  for (const n of JOINT_NAMES) {
    bones[n] = model.getObjectByName(boneNames[n]);
    if (!bones[n]) missing.push(boneNames[n]);
  }
  if (missing.length) return { apply() {}, missing, bones };

  const worldQ = (o) => o.getWorldQuaternion(new THREE.Quaternion()).premultiply(toModel);
  const worldP = (o) => o.getWorldPosition(new THREE.Vector3());
  const neutral = {}, swing = {}, between = {};
  const collars = ['l', 'r'].map((s) => ({ s, bone: model.getObjectByName(collarNames[s]) }));

  for (const n of JOINT_NAMES) { // parents come first in JOINT_NAMES
    const tip = armTips[n] && model.getObjectByName(armTips[n]);
    swing[n] = new THREE.Quaternion();
    if (tip) {
      // straighten down the chain: start from what the parent already did, so no extra twist appears at the elbow
      const inherited = swing[JOINT_PARENT[n]] ?? swing[n];
      const dir = worldP(tip).sub(worldP(bones[n])).normalize().applyQuaternion(inherited);
      swing[n].setFromUnitVectors(dir, DOWN).multiply(inherited);
    }
    neutral[n] = swing[n].clone().multiply(worldQ(bones[n]));
    // bind rotation of the unmapped bones between this bone and the nearest mapped bone above it
    const ancestor = JOINT_PARENT[n] ? worldQ(bones[JOINT_PARENT[n]]) : new THREE.Quaternion();
    between[n] = ancestor.invert().multiply(worldQ(bones[n].parent));
  }
  const collarBind = collars.map((c) => c.bone?.quaternion.clone());
  const collarParentBind = collars.map((c) => c.bone && worldQ(c.bone.parent));

  const W = {}, B = {};
  for (const n of JOINT_NAMES) { W[n] = new THREE.Quaternion(); B[n] = new THREE.Quaternion(); }
  const q = new THREE.Quaternion(), twist = new THREE.Quaternion(), lift = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

  return {
    missing, bones,
    /**
     * collar: 0..1, how much the collar bone follows a raised arm (0 = our rig's plain behaviour)
     * palm:   radians, turns forearm and hand about their own length so the palm faces forward when the arm is up
     */
    apply(joints, { collar = 0, palm = 0 } = {}) {
      for (const n of JOINT_NAMES) {
        const p = JOINT_PARENT[n];
        q.setFromEuler(joints[n].rotation);
        if (p) W[n].copy(W[p]).multiply(q); else W[n].copy(q);
        B[n].copy(W[n]);
        if (palm && /^(elbow|wrist)/.test(n)) B[n].multiply(twist.setFromAxisAngle(Y, (n.endsWith('_l') ? 1 : -1) * palm * raised(joints, n.slice(-1))));
        B[n].multiply(neutral[n]);
      }
      const extra = {};
      collars.forEach((c, i) => {
        if (!c.bone) return;
        const angle = collar * 0.2 * Math.max(0, outward(joints, c.s) - 0.5);
        // a rotation about the body's front-back axis, expressed in the collar bone's parent space
        lift.setFromAxisAngle(Z, (c.s === 'l' ? 1 : -1) * angle);
        extra[c.s] = q.copy(collarParentBind[i]).invert().multiply(lift).multiply(collarParentBind[i]).clone();
        c.bone.quaternion.copy(extra[c.s]).multiply(collarBind[i]);
      });
      for (const n of JOINT_NAMES) {
        const p = JOINT_PARENT[n];
        if (p) q.copy(B[p]).multiply(between[n]); else q.copy(between[n]);
        const side = n.startsWith('shoulder_') && n.slice(-1);
        if (side && extra[side]) {
          const i = side === 'l' ? 0 : 1; // the collar moved: use its real rotation as the parent
          const collarRest = collarBind[i];
          q.multiply(lift.copy(collarRest).invert()).multiply(extra[side]).multiply(collarRest);
        }
        bones[n].quaternion.copy(q.invert()).multiply(B[n]);
      }
    },
  };
}

/** How far the upper arm is raised away from the body (radians); negative across the chest. */
const outward = (joints, side) => joints[`shoulder_${side}`].rotation.z * (side === 'l' ? 1 : -1);

/** 0 with the arm down, 1 when it is raised sideways to about 70 degrees or more. */
function raised(joints, side) {
  const a = Math.min(1, Math.max(0, (outward(joints, side) - 0.2) / 1.0));
  return a * a * (3 - 2 * a);
}
