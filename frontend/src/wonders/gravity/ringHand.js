// The arm that points to where down is, and the glowing ring round the hand (docs/GRAVITY_RING.md).
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GRIP = [0.35, 0.02, 0.75, 0.85, 0.9, 0.6], Z = V(0, 0, 1);
/** { to (x, y): where it points; up (k): 0 the arm hangs, 1 it points; update (dt), after the avatar has moved; dispose () } */
export function createRingHand(avatar) {
  const metal = new THREE.MeshBasicMaterial({ color: '#ffdf9a' }), haze = new THREE.MeshBasicMaterial({ color: '#ff9d3c', transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Group(), band = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.006, 10, 48), metal), glow = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.017, 10, 48), haze); ring.name = 'gravity-ring'; ring.add(band, glow); ring.visible = false;
  const at = V(0, -1, 0), goal = V(0, -1, 0), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), way = V(); let want = 0, time = 0;
  const carry = {
    fresh: true, k: 0, grip: GRIP, head: [0, 0, 0],
    where(arms) {
      const from = arms.shoulder('r'), long = arms.length('r'), over = Math.max(0, at.x), up = Math.max(0, at.y), x = at.x * (1 - 0.35 * over) - 0.38 * up * (1 - Math.abs(at.x)), y = at.y * 0.95; // across the chest the arm goes further forward
      const d = V(x, y, 0.25 + 0.5 * over + 0.3 * up).normalize(); return { point: d.clone().multiplyScalar(long * 1.1).add(from), part: 'palm', faces: V(-at.y, at.x, 0).addScaledVector(Z, -0.2).normalize(), fingers: d, straight: 0.9, pole: V(-0.6, -0.8, -0.2) };
    },
    taken({ palm, hang }) { hang.bone.add(ring); ring.position.copy(palm.clone().multiplyScalar(0.35).applyQuaternion(hang.turn).multiplyScalar(hang.scale)); ring.scale.setScalar(hang.scale); },
  };
  avatar.setCarry?.(carry);
  return {
    ring, to(x, y) { goal.set(x, y, 0); }, up(k) { want = k; },
    update(dt) {
      time += dt; const s = 1 - Math.exp(-7 * dt); at.lerp(goal, s); if (at.lengthSq() < 0.05) at.set(goal.y, -goal.x, 0); at.normalize(); carry.k += (want - carry.k) * (1 - Math.exp(-4 * dt)); ring.visible = !!ring.parent; haze.opacity = 0.28 + 0.1 * Math.sin(time * 2.2);
      if (ring.parent) { ring.parent.getWorldQuaternion(q).invert(); way.set(at.x, at.y, 0.3).normalize(); turn.setFromUnitVectors(Z, way); ring.quaternion.copy(q.multiply(turn)); }
    },
    dispose() { avatar.setCarry?.(null); ring.removeFromParent(); for (const m of [band, glow]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
