// The avatar's hair falls to where down is (docs/GRAVITY_RING.md). Whatever hair it wears: after its own shader has put a hair in its place, it is moved once more, the more the nearer it is to a hair's tip.
import * as THREE from 'three';

const HEAD = [0.088, 0.122, 0.112], taught = new WeakMap(); // half a head, in metres; taught: a material learns it only once
const isHair = (m) => !!m?.isMeshStandardMaterial && (!!m.userData?.cartoon?.hair || /hair|strand/i.test(m.name ?? '')) && !m.name?.startsWith('fuzz');
/** own: how far along a hair a point is, 0 at its root to 1 at its tip. Strands know it (card.y); other hair is taken by how far it stands off the head. */
const glsl = (own) => `
  if (hairDown.w > 0.001) {
    vec3 hairAt = (modelMatrix * vec4(transformed, 1.0)).xyz, hairOff = hairAt - hairHead.xyz, hairSize = vec3(${HEAD.map((v) => v.toFixed(3)).join(', ')}) * hairHead.w;
    float hairLong = ${own}, hairWas = length(hairOff / hairSize), hairFree = max(0.0, length(hairOff) - 0.135 * hairHead.w) * hairLong, hairMuch = hairDown.w * hairHead.w;
    hairOff += hairMuch * (hairDown.xyz * (0.075 * hairLong * hairLong + 0.75 * hairFree) + vec3(0.0, 0.55, 0.0) * hairFree * (1.0 + hairDown.y) * step(hairOff.y, 0.0));
    float hairNow = length(hairOff / hairSize), hairLeast = min(hairWas, 1.0); if (hairNow < hairLeast) hairOff *= hairLeast / max(hairNow, 0.01); // not into the head
    mvPosition = viewMatrix * vec4(hairHead.xyz + hairOff, 1.0); gl_Position = projectionMatrix * mvPosition;
  }`;

/** Adds it to a material's own shader; own: what it shares with all others: { hairDown: xyz where to, w how much; hairHead: the middle of the head in the world, w the body's size }. */
export function teach(material, own) {
  if (taught.has(material)) return; const before = material.onBeforeCompile, key = material.customProgramCacheKey, plain = key === THREE.Material.prototype.customProgramCacheKey ? before.toString() : null; taught.set(material, true);
  material.onBeforeCompile = function (s, renderer) { before.call(this, s, renderer); Object.assign(s.uniforms, own); const strands = /attribute vec3 along, card/.test(s.vertexShader); s.vertexShader = `uniform vec4 hairDown, hairHead;\n${s.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>${glsl(strands ? 'card.y' : 'smoothstep(1.05, 1.7, length((hairAt - hairHead.xyz) / hairSize))')}`); };
  material.customProgramCacheKey = function () { return `falls ${plain ?? key.call(this)}`; }; material.needsUpdate = true;
}

/** The middle of the head in the world, wherever it has turned to. The realistic bodies have a bone for it, the drawn ones the shared joint. */
export function middleOf(avatar, v = new THREE.Vector3()) {
  let bone = null, back = null; avatar.object3d.traverse((o) => { if (!bone && o.isSkinnedMesh) { const i = o.skeleton.bones.findIndex((b) => b.name === 'Bip01_Head'); if (i >= 0) { bone = o.skeleton.bones[i]; back = o.skeleton.boneInverses[i]; } } });
  if (bone) return v.set(0, 1.7, 0).applyMatrix4(back).applyMatrix4(bone.matrixWorld);
  const j = avatar.joints?.head; return j ? j.localToWorld(v.set(0, 0.12, 0)) : v.set(0, 1.7, 0);
}
const OWN = { hairDown: { value: new THREE.Vector4(0, -1, 0, 0) }, hairHead: { value: new THREE.Vector4(0, 1.7, 0, 1) } }; // one for all: only our own avatar is ever in the ring
/** For one avatar: to (x, y, k: how much), every frame; stop () leaves the hair as it was. */
export function createHairFall(avatar) {
  const at = new THREE.Vector3(), was = new THREE.Vector4(0, -1, 0, 0); let look = 0;
  const learn = () => avatar.object3d.traverse((o) => { for (const m of [o.material].flat()) if (isHair(m)) teach(m, OWN); }); learn();
  return {
    to(x, y, k, dt) {
      if ((look -= dt) <= 0) { look = 1; learn(); } // hair that came later
      middleOf(avatar, at); OWN.hairHead.value.set(at.x, at.y, at.z, avatar.object3d.scale.y || 1);
      const s = 1 - Math.exp(-5 * dt); was.x += (x - was.x) * s; was.y += (y - was.y) * s; was.w += (k - was.w) * s; const l = Math.hypot(was.x, was.y) || 1; OWN.hairDown.value.set(was.x / l, was.y / l, 0, was.w * Math.min(1, l));
    },
    stop() { OWN.hairDown.value.w = 0; }, get head() { return OWN.hairHead.value.toArray(); },
  };
}
