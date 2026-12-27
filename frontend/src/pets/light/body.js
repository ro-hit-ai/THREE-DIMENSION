// A small animal of light at one's side (docs/PETS.md): the shapes and the light of the story (story/holo/), and the life of a pet: it walks as fast as it is moved, sits down when nothing
// happens, later lies down, and does its tricks. Loaded only when somebody has such a pet (stand.js).
import * as THREE from 'three';
import { KINDS, animalSkinInSteps, createHoloAnimal } from '../../story/holo/animals.js';
import { LIGHT_COLOURS } from '../pet.js';
import { createBlend, smooth } from './blend.js';
import { ELEPHANT_PET } from './elephant.js';
import { LION_PET } from './lion.js';
import { WHALE_PET } from './whale.js';

const PETS = { lion: LION_PET, elephant: ELEPHANT_PET, whale: WHALE_PET }, SITS_AFTER = 2.6, LIES_AFTER = 26, FADE = 0.3, FAR = 4.4;
const near = (now, want, dt, s) => now + (want - now) * (1 - Math.exp(-dt / s));

/** Its skin, in small pieces; and the lighter one for far away. */
export const inSteps = (animal) => animalSkinInSteps(animal, 'pet'), farInSteps = (animal) => animalSkinInSteps(animal, 'far');

export function createLightBody(pet) {
  const P = PETS[pet.animal], A = KINDS[pet.animal], blend = createBlend(), group = new THREE.Group(), lift = new THREE.Group(); group.add(lift);
  let speed = 0, stand = 0, trick = null, last = null, calm = false, hears = false, want = null, listens = 0, sits = 0, fade = 0, away = 0, time = 0, high = P.floats ?? 0; // floats: how high it swims, hand: where it comes to be stroked
  function move(pose, at) {
    blend.take(A.move, { ...at, listen: listens });
    blend.onto(P.sit, smooth(0, 1, sits) * (1 - at.lie));
    if (last) blend.onto(last.pose(last.t, calm), last.k * (1 - fade)); if (trick) blend.onto(trick.pose(trick.t, calm), fade);
    return blend.put(pose);
  }
  const animal = createHoloAnimal(pet.animal, { colour: LIGHT_COLOURS[pet.light], lines: P.lines, strength: P.strength, fine: 'pet', move, quick: 7 }); lift.add(animal.object3d); lift.scale.setScalar(P.scale); animal.light(0, true); animal.light(1);
  function end(done) { if (!trick) return; const t = trick; last = { pose: t.pose, t: t.t, k: fade }; away = 0; trick = null; fade = 0; t.done(done); }
  return {
    object3d: group, bones: { ...animal.bones, head: animal.bones.head ?? animal.bones.neck, chest: animal.bones.chest ?? animal.bones.mid }, // every pet has these two (companion.js)
    animal, scale: P.scale,
    get trick() { return trick?.name ?? null; }, get awake() { return trick?.name !== 'sleep'; }, get sitting() { return sits > 0.5; },
    apply(next) { animal.colour(LIGHT_COLOURS[next.light]); },
    farther() { animal.farther(FAR); },
    do(name) {
      const t = P.tricks[name]; if (!t) return Promise.resolve(false);
      end(false); stand = 0; fade = 0; return new Promise((done) => { trick = { name, t: 0, done, ...t }; });
    },
    stop() { end(false); },
    setWalk(v) { speed = Math.max(0, v); }, lookAt(a) { want = a; }, listen(on) { hears = !!on; }, setReducedMotion(v) { if (calm !== !!v) { calm = !!v; animal.calm(calm); } },
    update(dt) {
      dt = Math.min(0.1, Math.max(0, dt)); time += dt; const moves = speed > 0.06; if (moves && trick && !trick.gait) end(false);
      stand = moves || trick ? 0 : stand + dt; sits = near(sits, P.sit && stand > SITS_AFTER && stand <= LIES_AFTER ? 1 : 0, dt, moves ? 0.12 : 0.28); listens = near(listens, hears && !moves ? 1 : 0, dt, 0.3);
      if (trick) { trick.t += dt; fade = Math.min(1, fade + dt / FADE); if (trick.t >= trick.seconds) end(true); }
      if (last) { away += dt / FADE; last.k = Math.max(0, last.k - dt / FADE); if (last.k <= 0) last = null; }
      animal.walk(moves || !!trick?.gait); if (moves || trick?.gait) animal.pace(moves ? speed / P.scale : trick.gait); else animal.lie(trick ? !!trick.lie : stand > LIES_AFTER);
      animal.aim(want && !trick ? [want.yaw, want.pitch] : null); animal.update(dt);
      const { up, turn, tumble } = blend.now; if (P.floats) high = near(high, trick?.name === 'love' ? P.hand : P.floats, dt, 0.45); lift.position.y = high + up * P.scale; lift.rotation.set(0, turn, tumble);
    },
    dispose() { trick?.done(false); trick = null; animal.dispose(); group.removeFromParent(); },
  };
}
