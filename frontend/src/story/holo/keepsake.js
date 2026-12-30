// What we took out of Zoya's box (docs/STORY.md), in the right hand: the old lamp, or the silver whistle. The lamp is held out, the whistle goes to the lips.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), soft = (t) => t * t * (3 - 2 * t), near = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
const GRIP = { lamp: [0.75, 0.85, 0.88, 0.9, 0.9, 0.6], whistle: [0.55, 0.62, 0.7, 0.8, 0.85, 0.6] };

const halo = (size) => { // light only, turned to whoever looks
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { much: { value: 0 }, tint: { value: new THREE.Color('#ffb45e') } },
    vertexShader: 'varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * ( modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) + vec4( position.xy, 0.09, 0.0 ) ); }',
    fragmentShader: 'uniform float much; uniform vec3 tint; varying vec2 at; void main() { float r = length( at ); gl_FragColor = vec4( tint * much * ( 0.75 * pow( max( 0.0, 1.0 - r ), 2.6 ) + 0.9 * smoothstep( 0.22, 0.0, r ) ), 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.renderOrder = 15; m.frustumCulled = false; return m;
};
function lamp() { // a hand lantern of brass and glass: it hangs from its handle
  const g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: '#a47a3c', roughness: 0.42, metalness: 0.35, emissive: '#5a3410', emissiveIntensity: 0.5 }), fire = new THREE.MeshBasicMaterial({ color: '#ffc877', transparent: true, opacity: 0.85, fog: false }), add = (geo, m, y, x = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const ring = add(new THREE.TorusGeometry(0.052, 0.0045, 6, 24, Math.PI), brass, -0.052); ring.rotation.y = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.018, 0.05, 0.03, 8), brass, -0.066); add(new THREE.CylinderGeometry(0.052, 0.052, 0.008, 8), brass, -0.084); add(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 8), brass, -0.206); add(new THREE.CylinderGeometry(0.036, 0.04, 0.106, 8), fire, -0.141);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.115, 5), brass, -0.142, 0.045 * Math.cos(a), 0.045 * Math.sin(a)); }
  const glow = halo(0.8); glow.position.y = -0.141; g.add(glow); return { object: g, glow, fire, middle: -0.141 };
}
function whistle() {
  const g = new THREE.Group(), silver = new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.2, metalness: 0.4, emissive: '#7d8ba0', emissiveIntensity: 0.45 }), body = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.075, 12), silver), lip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.02, 0.008), silver), knob = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 12, 8), silver);
  lip.position.y = 0.045; knob.position.y = -0.04; g.add(body, lip, knob); const glow = halo(0.36); glow.material.uniforms.tint.value.set('#c9dcff'); g.add(glow); return { object: g, glow, fire: null, middle: 0 };
}

/** kind: 'lamp' | 'whistle'. { take (), away (), gone, at (v) -> where it is in the world, hold (k 0..1 how far held out or up), shine (k), update (dt), dispose () } */
export function createKeepsake(avatar, kind, { calm = false } = {}) {
  const thing = kind === 'whistle' ? whistle() : lamp(), root = thing.object; root.name = `keepsake-${kind}`; root.visible = false; root.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  let up = 0, want = 0, out = 0, outTo = 0, bright = 0.5, brightTo = 0.5, time = 0; const q = new THREE.Quaternion(), down = new THREE.Quaternion();
  const carry = {
    fresh: true, k: 0, grip: GRIP[kind], head: [0, 0, 0],
    where(arms) {
      const from = arms.shoulder('r'), mid = arms.shoulder('l').lerp(from, 0.5), long = arms.length('r'), k = soft(out);
      if (kind === 'lamp') return { point: V(from.x - 0.03 - 0.2 * k, from.y - long * (0.66 - 0.5 * k), from.z + long * (0.5 + 0.34 * k)), part: 'palm', faces: V(1, -0.15, 0).normalize(), fingers: V(0.05, -0.1, 1).normalize(), straight: 0.6, pole: V(-0.5, -1, -0.2) };
      const mouth = arms.mouth(), low = V(from.x - 0.1, from.y - long * 0.5, from.z + long * 0.52), lips = V(mouth.x - 0.012, mouth.y - 0.035, mouth.z + 0.05); return { point: low.lerp(lips, k), part: 'pinch', faces: V(0.5, 0.25, -0.8).normalize(), fingers: V(0.75, 0.6, -0.1).normalize(), straight: 0.4, pole: V(-0.7, -0.8, 0.1) };
    },
    taken({ palm, pinch, hang }) { const p = (kind === 'lamp' ? palm.clone().add(V(0.02, 0, 0)) : pinch.clone()); hang.bone.add(root); root.position.copy(p.applyQuaternion(hang.turn).multiplyScalar(hang.scale)); root.quaternion.copy(hang.turn); root.scale.setScalar(hang.scale); },
  };
  return {
    kind, object3d: root, get gone() { return want === 0 && up === 0; },
    take() { if (want === 0 && up === 0) { carry.fresh = true; avatar.setCarry?.(carry); } want = 1; }, away() { want = 0; }, hold(k) { outTo = k; }, shine(k) { brightTo = k; },
    at(v) { root.updateWorldMatrix(true, false); return v.set(0, thing.middle, 0).applyMatrix4(root.matrixWorld); },
    /** After the avatar has moved: the lamp hangs straight down, the whistle points to the mouth. */
    update(dt) {
      time += dt; if (want === 0 && up === 0) return; up = near(up, want, dt / 0.6); out += (outTo - out) * (1 - Math.exp(-7 * dt)); bright += (brightTo - bright) * (1 - Math.exp(-3 * dt)); carry.k = soft(up); root.visible = carry.k > 0.2;
      if (root.parent) { root.parent.getWorldQuaternion(q).invert(); if (kind === 'lamp') root.quaternion.copy(q); else { down.setFromEuler(new THREE.Euler(-1.25 * soft(out) - 0.25, 0, 0)); avatar.object3d.getWorldQuaternion(root.quaternion); root.quaternion.multiply(down).premultiply(q); } }
      const breathes = calm ? 1 : 1 + 0.08 * Math.sin(time * 1.9); thing.glow.material.uniforms.much.value = carry.k * bright * breathes; if (thing.fire) thing.fire.color.setRGB(0.12 + 0.95 * bright, 0.09 + 0.62 * bright, 0.07 + 0.3 * bright);
      if (want === 0 && up === 0) { root.visible = false; avatar.setCarry?.(null); }
    },
    dispose() { if (up > 0 || want) avatar.setCarry?.(null); up = want = 0; root.removeFromParent(); root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); },
  };
}
