// The moonquill in the right hand (docs/SPELL_ACADEMY.md): a feather whose tip is light. The arm follows what is drawn. And how a hand before the camera holds it.
import * as THREE from 'three';
import { gap } from '../gravity/pinch.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GRIP = [0.5, 0.55, 0.7, 0.8, 0.85, 0.6];
function feather() {
  const at = [], idx = [], n = 18; for (let i = 0; i <= n; i++) { const t = i / n, w = 0.032 * Math.sin(Math.PI * Math.min(1, t * 1.08 + 0.06)) ** 0.7 * (i % 3 === 2 ? 0.82 : 1), y = 0.03 + 0.3 * t, bend = 0.05 * t * t; at.push(-w + bend, y + 0.012, 0, bend, y, 0.004, w + bend, y + 0.012, 0); if (i < n) { const k = 3 * i; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** { to (x, y): -1..1 across and up, where it writes; up (k); shine (k); tip (v) in the world; update (dt) after the avatar has moved; dispose () } */
export function createQuill(avatar) {
  const root = new THREE.Group(), vane = new THREE.Mesh(feather(), new THREE.MeshStandardMaterial({ color: '#e8ecff', emissive: '#8fa0e8', emissiveIntensity: 0.5, roughness: 0.6, side: THREE.DoubleSide })), stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.002, 0.13, 6).translate(0, -0.015, 0), new THREE.MeshStandardMaterial({ color: '#d9b36a', emissive: '#6a4a18', roughness: 0.4 })), tip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3c8' })); tip.position.y = -0.082; root.name = 'moonquill'; root.add(vane, stem, tip); root.visible = false;
  let want = 0, bright = 0, brightTo = 0; const at = [0.1, 0], goal = [0.1, 0], q = new THREE.Quaternion(), lean = new THREE.Quaternion();
  const carry = {
    fresh: true, k: 0, grip: GRIP, head: [0, 0, 0],
    where(arms) { const from = arms.shoulder('r'), long = arms.length('r'); return { point: V(from.x * 0.55 - at[0] * long * 0.62, from.y - long * 0.06 + at[1] * long * 0.5, from.z + long * (0.74 - 0.16 * Math.abs(at[0]))), part: 'pinch', faces: V(0.35, -0.2, 0.9).normalize(), fingers: V(0.15, 0.55, 0.82).normalize(), straight: 0.5, pole: V(-0.6, -0.8, 0) }; },
    taken({ pinch, hang }) { hang.bone.add(root); root.position.copy(pinch.clone().applyQuaternion(hang.turn).multiplyScalar(hang.scale)); root.scale.setScalar(hang.scale); },
  }; avatar.setCarry?.(carry);
  return {
    root, to(x, y) { goal[0] = Math.max(-1, Math.min(1, x)); goal[1] = Math.max(-1, Math.min(1, y)); }, up(k) { want = k; }, shine(k) { brightTo = k; }, tip(v) { return tip.getWorldPosition(v); },
    update(dt) {
      const s = 1 - Math.exp(-12 * dt); at[0] += (goal[0] - at[0]) * s; at[1] += (goal[1] - at[1]) * s; carry.k += (want - carry.k) * (1 - Math.exp(-4 * dt)); bright += (brightTo - bright) * s; root.visible = !!root.parent && carry.k > 0.25; tip.scale.setScalar(1 + 1.6 * bright);
      if (root.parent) { root.parent.getWorldQuaternion(q).invert(); avatar.object3d.getWorldQuaternion(root.quaternion); lean.setFromEuler(new THREE.Euler(-0.75, 0, -0.3)); root.quaternion.multiply(lean).premultiply(q); }
    },
    dispose() { avatar.setCarry?.(null); root.removeFromParent(); root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); },
  };
}

const SHUT = 0.36, OPEN = 0.52, SMOOTH = 0.5;
/** Writes while thumb and first finger are together. read (hand or null, aspect) -> { seen, down, at: [x, y] in the picture, 0..1, as one sees oneself in a mirror, or null, aspect: the picture's width over its height } */
/** Where that is in a window: as large across as up, so that a circle stays one, whatever the window's shape. */
export function onWindow([x, y], aspect, w, h) { const s = Math.min(1.3 * h, (1.3 * w) / aspect); return [Math.max(0, Math.min(w, w / 2 + (x - 0.5) * aspect * s)), Math.max(0, Math.min(h, 0.44 * h + (y - 0.45) * s))]; }
export function createPen() {
  let down = false, at = null, lost = 0;
  return { read(hand, aspect = 4 / 3) {
    const g = gap(hand); if (g === Infinity || !hand?.image) { if (++lost > 5) { down = false; at = null; } return { seen: false, down, at, aspect }; } lost = 0; down = down ? g < OPEN : g < SHUT;
    const p = hand.image, x = 1 - (p[4][0] + p[8][0]) / 2, y = (p[4][1] + p[8][1]) / 2; at = at ? [at[0] + (x - at[0]) * SMOOTH, at[1] + (y - at[1]) * SMOOTH] : [x, y]; return { seen: true, down, at: [...at], aspect };
  } };
}
