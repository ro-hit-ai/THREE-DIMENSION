// The place of an animal of light (docs/PETS.md): what companion.js asks of any pet (rig.js), at once, while its body (body.js, story/holo/) is loaded and made a little in every frame. Then it
// comes up as light does. This small file is all of it that is in the first load.
import * as THREE from 'three';
import { ANIMALS } from '../pet.js';

const share = (dt) => Math.max(6, Math.min(16, dt * 350)); // milliseconds of a frame for making it: more where frames are slow anyway
let loading = null, body = null; const made = new Map(); // animal -> its skin on the way, one for all who have it
/** The code of the bodies, once. */
const load = () => (loading ??= import('./body.js').then((m) => (body = m), (e) => { loading = null; console.warn('pets', e); throw e; }));
function* skins(animal) { yield* body.inSteps(animal); }
const work = (animal) => { if (!made.has(animal)) made.set(animal, { steps: skins(animal), done: false }); return made.get(animal); };
/** Goes on making it for so long; true when it is there. */
function goOn(job, ms) { const end = performance.now() + ms; while (!job.done && performance.now() < end) job.done = !!job.steps.next().done; return job.done; }
/** For a picture at once (card/shot.js): resolves when its code is here. */
export const lightLoaded = () => !!body, loadLight = load;

export function createLightPet(pet) {
  const root = new THREE.Group(), kind = ANIMALS[pet.animal], bones = { head: new THREE.Object3D(), chest: new THREE.Object3D() }; root.name = 'light-pet'; root.userData.pet = true; bones.head.position.y = kind.high - 0.2; bones.chest.position.y = kind.high * 0.6; root.add(bones.head, bones.chest);
  let it = null, gone = false, far = null, calm = false, again = 0; const start = () => load().catch(() => { again = 8; }); start();
  function come() { it = body.createLightBody(pet); it.setReducedMotion(calm); root.add(it.object3d); far = { steps: body.farInSteps(pet.animal), done: false }; }
  return {
    object3d: root, animal: pet.animal, high: kind.high, get bones() { return it?.bones ?? bones; }, get pet() { return pet; }, get here() { return !!it; },
    get trick() { return it?.trick ?? null; }, get awake() { return it?.awake ?? true; }, get sitting() { return it?.sitting ?? false; },
    apply(next) { pet = next; it?.apply(next); },
    do(name) { return it ? it.do(name) : Promise.resolve(false); }, stop() { it?.stop(); }, setWalk(v) { it?.setWalk(v); }, lookAt(a) { it?.lookAt(a); }, listen(on) { it?.listen(on); }, setReducedMotion(v) { calm = !!v; it?.setReducedMotion(calm); },
    /** Makes all of it now, for a picture; false: its code is not loaded yet. */
    now() { if (!body) return false; if (!it) { goOn(work(pet.animal), Infinity); come(); it.animal.light(1, true); } return true; },
    update(dt) {
      if (gone) return; if (again > 0 && (again -= dt) <= 0) start();
      if (!it) { if (body && goOn(work(pet.animal), share(dt))) come(); return; }
      if (far && goOn(far, share(dt) / 2)) { far = null; it.farther(); }
      it.update(dt);
    },
    dispose() { gone = true; it?.dispose(); it = null; root.removeFromParent(); },
  };
}
