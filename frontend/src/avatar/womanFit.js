// Character > Female wears the man's hair styles and clothes. They are all built in the man's measures (hairStyles.js, outfit.js, cloth.js) and hung
// on her bones as if her bones were his: a point at p in his rest pose shows at her bone x his bone^-1 x p. Her bones lie where his do,
// a few centimetres apart (she is shorter in the body, with longer legs), so the man's hair reaches her shoulders and his hats sit on her head.
//
// For what has to fit her own surface (a raised collar, a skirt round her hips, a necklace on her chest) her body is moved the other way, into his
// rest pose (`inMan`): measured there, it is built there, and her bones bring it back onto her.
import * as THREE from 'three';
import { MALE_BONES } from './maleBones.js';

const ARM_BONES = /^Bip01_[LR]_(Clavicle|UpperArm|Forearm|Hand|Finger)/, LEG_BONES = /^Bip01_[LR]_(Thigh|Calf|Foot|Toe)/;

/** His rest pose for a bone: the matrix that took the bone to where it stands, in the model (null for a bone he does not have). */
export const manBone = (name) => (MALE_BONES[name] ? new THREE.Matrix4().fromArray(MALE_BONES[name]) : null);

/**
 * @param model her loaded scene; skinned meshes in it must still be in their rest pose
 * @returns inMan(mesh): her mesh's vertices in his rest pose; skeleton(): her bones with his rest pose, to bind what was built in his;
 * jointTo(name): for a thing hung on one of her bones, its matrix (the man's bone^-1); boneAt(name): his bone's place; parts(mesh): 0 body, 1 arm, 2 leg for every vertex
 */
export function createWomanFit(model) {
  const toMan = new Map(); // her skeleton -> per bone: his bone x her bone^-1 (her rest pose), from the skeleton's own bind
  function matsOf(skeleton) {
    if (!toMan.has(skeleton)) toMan.set(skeleton, skeleton.bones.map((b, i) => { const m = manBone(b.name); return m ? m.multiply(skeleton.boneInverses[i]) : new THREE.Matrix4(); }));
    return toMan.get(skeleton);
  }
  /** Her mesh's rest-pose vertices moved into his rest pose, each by the bones it is bound to. */
  function inMan(mesh, source = mesh.geometry.attributes.position.array) {
    const mats = matsOf(mesh.skeleton), si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, out = new Float32Array(source.length), p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < si.count; i++) {
      p.fromArray(source, 3 * i); let x = 0, y = 0, z = 0, sum = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; q.copy(p).applyMatrix4(mats[si.getComponent(i, k)]); x += w * q.x; y += w * q.y; z += w * q.z; sum += w; }
      out[3 * i] = sum ? x / sum : p.x; out[3 * i + 1] = sum ? y / sum : p.y; out[3 * i + 2] = sum ? z / sum : p.z;
    }
    return out;
  }
  /** Her mesh's normals turned into his rest pose. */
  function normalsInMan(mesh) {
    const mats = matsOf(mesh.skeleton).map((m) => new THREE.Matrix3().setFromMatrix4(m)), n = mesh.geometry.attributes.normal, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, out = new Float32Array(n.count * 3), v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < n.count; i++) {
      v.fromBufferAttribute(n, i); const sum = new THREE.Vector3();
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w) sum.addScaledVector(q.copy(v).applyMatrix3(mats[si.getComponent(i, k)]), w); }
      (sum.lengthSq() ? sum.normalize() : v).toArray(out, 3 * i);
    }
    return out;
  }
  /** His rest pose back to hers, for a point on one of her bones: her bone x his bone^-1. */
  function toHer(name, skeleton) { const i = skeleton.bones.findIndex((b) => b.name === name); return matsOf(skeleton)[i].clone().invert(); }
  const skeletons = new Map();
  /** Her bones, but bound as his: what is bound to this skeleton was built in his rest pose. */
  function skeleton(of) {
    if (!skeletons.has(of)) skeletons.set(of, new THREE.Skeleton(of.bones, of.bones.map((b, i) => { const m = manBone(b.name); return m ? m.invert() : of.boneInverses[i].clone(); })));
    return skeletons.get(of);
  }
  function jointTo(name) { const m = manBone(name); return m ? m.invert() : null; }
  /** Where one of his bones is in his rest pose. */
  function boneAt(name) { const m = manBone(name); return m ? new THREE.Vector3().setFromMatrixPosition(m) : null; }
  /** Which piece of clothing a vertex is on, from the bones it moves with. */
  function parts(mesh) {
    const names = mesh.skeleton.bones.map((b) => b.name), si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, out = new Uint8Array(si.count);
    for (let i = 0; i < si.count; i++) {
      let arm = 0, leg = 0;
      for (let k = 0; k < 4; k++) { const n = names[si.getComponent(i, k)], w = sw.getComponent(i, k); if (ARM_BONES.test(n) && !/Clavicle/.test(n)) arm += w; else if (LEG_BONES.test(n)) leg += w; }
      out[i] = arm > 0.5 ? 1 : leg > 0.5 ? 2 : 0;
    }
    return out;
  }
  model.updateMatrixWorld(true);
  return { inMan, normalsInMan, toHer, skeleton, jointTo, boneAt, parts };
}
