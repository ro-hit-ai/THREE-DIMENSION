// The old revolver in one's right hand (docs/ZOMBIE_FRONTIER.md): the arm held out towards where one aims, and a small flash when it fires. Built like the Gravity Ring's arm (wonders/gravity/ringHand.js).
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GRIP = [0.45, 0.35, 0.92, 0.95, 0.95, 0.62], Z = V(0, 0, 1);
/** The revolver itself, its barrel along +z. */
export function revolver() {
  const g = new THREE.Group(), steel = new THREE.MeshBasicMaterial({ color: '#4a4c52' }), wood = new THREE.MeshBasicMaterial({ color: '#6a3e24' }), add = (geo, m, at, turn = [0, 0, 0]) => { const x = new THREE.Mesh(geo, m); x.position.set(...at); x.rotation.set(...turn); g.add(x); return x; };
  add(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 10), steel, [0, 0.012, 0.1], [Math.PI / 2, 0, 0]); add(new THREE.CylinderGeometry(0.024, 0.024, 0.045, 12), steel, [0, 0.008, 0.02], [Math.PI / 2, 0, 0]); add(new THREE.BoxGeometry(0.026, 0.03, 0.06), steel, [0, 0.01, -0.01]);
  add(new THREE.BoxGeometry(0.024, 0.075, 0.034), wood, [0, -0.04, -0.035], [-0.35, 0, 0]); g.name = 'revolver'; return g;
}
/** { aim (pitch): how far up the arm points; up (k): 0 the arm hangs, 1 it is held out; fire (): a flash; update (dt), after the avatar has moved; dispose () } */
export function createGunHand(avatar) {
  const gun = revolver(), flash = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); flash.position.set(0, 0.012, 0.2); gun.add(flash); gun.visible = false;
  const q = new THREE.Quaternion(), turn = new THREE.Quaternion(), way = V(), fwd = V(); let want = 0, pitch = 0, glow = 0;
  const carry = {
    fresh: true, k: 0, grip: GRIP, head: [0, 0, 0],
    where(arms) { const from = arms.shoulder('r'), d = V(0.06, Math.sin(pitch), Math.cos(pitch)).normalize(); return { point: d.clone().multiplyScalar(arms.length('r') * 1.02).add(from), part: 'palm', faces: V(1, 0, 0), fingers: d, straight: 0.95, pole: V(-0.6, -0.8, -0.2) }; },
    taken({ palm, hang }) { hang.bone.add(gun); gun.position.copy(palm.clone().multiplyScalar(0.45).applyQuaternion(hang.turn).multiplyScalar(hang.scale)); gun.scale.setScalar(hang.scale); },
  };
  avatar.setCarry?.(carry);
  return {
    gun, aim(p) { pitch = Math.max(-0.5, Math.min(0.5, p)); }, up(k) { want = k; }, fire() { glow = 1; },
    update(dt) {
      carry.k += (want - carry.k) * (1 - Math.exp(-6 * dt)); gun.visible = !!gun.parent && carry.k > 0.2; glow = Math.max(0, glow - dt * 9); flash.material.opacity = glow; flash.scale.setScalar(1 + 2 * glow);
      if (gun.parent) { avatar.object3d.getWorldDirection(fwd); way.copy(fwd).setY(Math.sin(pitch)).normalize(); gun.parent.getWorldQuaternion(q).invert(); turn.setFromUnitVectors(Z, way); gun.quaternion.copy(q.multiply(turn)); }
    },
    dispose() { avatar.setCarry?.(null); gun.removeFromParent(); gun.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); },
  };
}
