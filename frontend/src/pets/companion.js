// A pet with someone: its body (rig.js), where it goes (follow.js), its name over it, and the hearts and words that rise from it. On the stage it stands beside
// our avatar; on the square everyone's walks with them (world/). docs/PETS.md.
import * as THREE from 'three';
import { dropTag, nameTag } from '../rooms/remote.js';
import { turnTo } from '../world/lobby.js';
import { createFollower } from './follow.js';
import { createLightPet } from './light/stand.js';
import { ANIMALS, LOVE, REACTIONS, isLight } from './pet.js';
import { createPet } from './rig.js';

const RISES = 2.2, EYES = 1.6;
export const TURN = 0.8; // radians one turns to one's right to stroke one's own pet: it comes there

/** The body of a pet: of fur (rig.js) or of light (light/). */
export const petBody = (pet) => (isLight(pet.animal) ? createLightPet(pet) : createPet(pet));

export function createCompanion(pet, { ground, named = false } = {}) {
  const rig = petBody(pet), follow = createFollower({ ground }), high = rig.high ?? rig.bones.head.position.y + 0.62 * (pet.animal === 'dog' ? 1.05 : pet.animal === 'cat' ? 0.95 : 0.9), ball = new THREE.Sphere(new THREE.Vector3(), pet.animal === 'dog' || rig.high ? 0.36 : 0.28);
  let floats = [], tag = null, waits = null, plain = false, time = Math.random() * 9;
  function label() { dropTag(tag); tag = null; if (!named) return; tag = nameTag(rig.pet.name); tag.scale.multiplyScalar(0.5); tag.material.depthTest = true; tag.position.set(0, high + 0.1, 0); rig.object3d.add(tag); }
  label();
  const api = {
    rig, follow, object3d: rig.object3d,
    get pet() { return rig.pet; },
    apply(next) { const same = next.name === rig.pet.name; rig.apply(next); if (!same) label(); },
    /** For a photo: without its name and what rises over it. */
    plain(on) { plain = on; if (tag) tag.visible = !on && !floats.length; floats.forEach((f) => { f.t.visible = !on; }); },
    /** Something rises over it: a heart, a word. */
    float(text) { const t = nameTag(text); t.scale.multiplyScalar(0.62); t.position.set(0, high, 0); rig.object3d.add(t); floats.push({ t, at: 0 }); },
    /** A trick, or LOVE. own: its owner strokes it, so it comes to them (or to whoever update() is given while follow.called). */
    act(name, { own = false, seconds } = {}) {
      if (name === LOVE) { if (own) follow.call(seconds); api.float('❤️'); setTimeout(() => { if (rig.object3d.parent) api.float('💕'); }, 1100); } else if (name === 'speak') api.float(ANIMALS[rig.animal].cry); else if (name === 'sleep') setTimeout(() => { if (rig.trick === 'sleep') api.float('💤'); }, 1500);
      if (name === LOVE && own) waits = { name, at: 0 }; else { waits = null; rig.do(name); } // it goes to them first
    },
    /** Its owner does something (a gesture, or a sign on the square). What it is doing itself goes on. */
    react(gesture) { const r = REACTIONS[gesture]; if (r && !rig.trick && !waits && !follow.called && !follow.state.speed) { rig.do(r); if (r === 'happy' && gesture === 'heart') api.float('❤️'); } },
    /** owner { x, z, yaw, speed } on the ground; spot: where it belongs beside them (follow.js besides); from: the place that is the middle of the stage. */
    update(dt, owner, from = { x: 0, z: 0 }) {
      time += dt;
      const s = follow.update(dt, ANIMALS[pet.animal].hand && !owner.hand ? { ...owner, hand: ANIMALS[pet.animal].hand } : owner), o = rig.object3d; o.position.x = s.x - from.x; o.position.z = s.z - from.z; o.rotation.y = s.yaw;
      rig.setWalk(s.speed); if (waits && ((waits.at += dt) > 2.4 || (waits.at > 0.38 && s.speed < 0.06))) { const { name } = waits; waits = null; rig.do(name); }
      const dx = owner.x - s.x, dz = owner.z - s.z, watches = follow.called || rig.sitting && Math.sin(time * 0.45) > -0.1;
      rig.lookAt(watches ? { yaw: turnTo(s.yaw, Math.atan2(dx, dz)), pitch: -Math.atan2(EYES - high, Math.hypot(dx, dz) + 0.3) * 0.75 } : null);
      rig.update(dt);
      for (const f of floats) { f.at += dt; f.t.position.y = high + 0.02 + 0.16 * f.at; f.t.material.opacity = Math.min(1, (RISES - f.at) * 2.2); }
      if (floats.some((f) => f.at > RISES)) { floats.filter((f) => f.at > RISES).forEach((f) => dropTag(f.t)); floats = floats.filter((f) => f.at <= RISES); }
      if (tag) tag.visible = !floats.length && !plain && rig.here !== false; // one of light: once it is there
    },
    /** How far along a ray it is touched, or null. */
    touched(ray) { rig.bones.chest.getWorldPosition(ball.center); ball.center.y += 0.06; const p = ray.intersectSphere(ball, new THREE.Vector3()); return p ? p.distanceTo(ray.origin) : null; },
    dispose() { floats.forEach((f) => dropTag(f.t)); floats = []; dropTag(tag); tag = null; rig.dispose(); },
  };
  return api;
}
