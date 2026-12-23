// Turns the eyeballs of a Rocketbox body on their own bones.
import * as THREE from 'three';
import { eyeAngles } from './eyes.js';

/** @param model the loaded scene in its rest pose. Returns look([yaw, pitch]): both eyes turn in a little towards the viewer (eyes.js). */
export function createEyeTurner(model) {
  // the axes are the head's, worked out once from the rest pose
  const balls = ['Bip01_LEye', 'Bip01_REye'].map((n) => model.getObjectByName(n)).filter(Boolean).map((b) => {
    const parent = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(model.getWorldQuaternion(new THREE.Quaternion()));
    return { b, side: b.name === 'Bip01_LEye' ? 1 : -1, rest: b.quaternion.clone(), up: new THREE.Vector3(0, 1, 0).applyQuaternion(parent), across: new THREE.Vector3(1, 0, 0).applyQuaternion(parent) };
  });
  const yawQ = new THREE.Quaternion(), pitchQ = new THREE.Quaternion();
  return (gaze) => {
    for (const { b, side, rest, up, across } of balls) {
      const [yaw, pitch] = eyeAngles(gaze, side);
      b.quaternion.copy(yawQ.setFromAxisAngle(up, yaw)).multiply(pitchQ.setFromAxisAngle(across, pitch)).multiply(rest);
    }
  };
}
