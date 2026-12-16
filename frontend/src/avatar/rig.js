// Procedural humanoid stand-in built from primitives, as a real joint hierarchy.
// Conventions: avatar faces +Z, its left side is +X, units are metres (~1.75 m tall).
// Every limb hangs along -Y from its pivot, so a joint's rotation is its pose.
import * as THREE from 'three';

export const JOINT_NAMES = [
  'hips', 'spine', 'neck', 'head',
  'shoulder_l', 'elbow_l', 'wrist_l',
  'shoulder_r', 'elbow_r', 'wrist_r',
  'hip_l', 'knee_l', 'ankle_l',
  'hip_r', 'knee_r', 'ankle_r',
];

const COLORS = { skin: 0xe0b08c, shirt: 0x3b6ea5, pants: 0x34405a, shoe: 0x22252b, hair: 0x2b1f1a, dark: 0x15181d };

function mat(color, roughness = 0.75) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.0 });
}

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Capsule whose top end sits on the pivot and which hangs down by `length`. */
function limb(length, radius, material) {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(length - 2 * radius, 0.001), 6, 14);
  geo.translate(0, -length / 2, 0);
  return shadowed(new THREE.Mesh(geo, material));
}

export function buildRig() {
  const skin = mat(COLORS.skin, 0.6);
  const shirt = mat(COLORS.shirt);
  const pants = mat(COLORS.pants);
  const shoe = mat(COLORS.shoe, 0.5);

  const root = new THREE.Group();
  root.name = 'avatar-root';
  const joints = {};

  const joint = (name, parent, x, y, z) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    joints[name] = g;
    return g;
  };

  // --- pelvis / spine / torso ---
  const hips = joint('hips', root, 0, 0.97, 0);
  hips.add(shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.2), pants)));

  const spine = joint('spine', hips, 0, 0.08, 0);
  const torso = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 6, 16), shirt));
  torso.scale.set(1, 1, 0.65);
  torso.position.y = 0.25;
  spine.add(torso);

  // --- neck / head ---
  const neck = joint('neck', spine, 0, 0.5, 0);
  const neckMesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 14), skin));
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  const head = joint('head', neck, 0, 0.09, 0);
  const skull = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), skin));
  skull.scale.set(0.9, 1.1, 1);
  skull.position.y = 0.12;
  head.add(skull);
  const hair = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(COLORS.hair)));
  hair.scale.set(0.9, 1.1, 1.02);
  hair.position.set(0, 0.125, -0.005);
  head.add(hair);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), mat(COLORS.dark, 0.3));
    eye.position.set(sx * 0.04, 0.13, 0.106);
    head.add(eye);
  }
  const nose = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.035, 10), skin));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.105, 0.118);
  head.add(nose);

  // --- arms: shoulder -> elbow -> wrist (+ hand) ---
  for (const [side, s] of [['l', 1], ['r', -1]]) {
    const shoulder = joint(`shoulder_${side}`, spine, s * 0.23, 0.42, 0);
    const cap = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), shirt));
    shoulder.add(cap);
    shoulder.add(limb(0.3, 0.045, shirt));
    const elbow = joint(`elbow_${side}`, shoulder, 0, -0.3, 0);
    elbow.add(limb(0.27, 0.04, skin));
    const wrist = joint(`wrist_${side}`, elbow, 0, -0.27, 0);
    const hand = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.035), skin));
    hand.position.y = -0.055;
    wrist.add(hand);
  }

  // --- legs: hip -> knee -> ankle (+ foot) ---
  for (const [side, s] of [['l', 1], ['r', -1]]) {
    const hip = joint(`hip_${side}`, hips, s * 0.09, -0.05, 0);
    hip.add(limb(0.45, 0.065, pants));
    const knee = joint(`knee_${side}`, hip, 0, -0.45, 0);
    knee.add(limb(0.42, 0.05, pants));
    const ankle = joint(`ankle_${side}`, knee, 0, -0.42, 0);
    const foot = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.22), shoe));
    foot.position.set(0, -0.025, 0.05);
    ankle.add(foot);
  }

  // Rest pose: arms slightly away from the body (A-pose).
  joints.shoulder_l.rotation.z = 0.08;
  joints.shoulder_r.rotation.z = -0.08;

  const rest = {};
  for (const name of JOINT_NAMES) {
    if (!joints[name]) throw new Error(`rig is missing joint ${name}`);
    const r = joints[name].rotation;
    rest[name] = [r.x, r.y, r.z];
  }
  return { root, joints, rest };
}
