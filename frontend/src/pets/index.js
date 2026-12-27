// Our own pet (docs/PETS.md): the Pet panel, the pet on the stage beside the avatar, and touching it to stroke it. On the square world/index.js moves it, with everyone else's.
import * as THREE from 'three';
import './pets.css';
import { createCompanion, TURN } from './companion.js';
import { ANIMALS, LOVE, keepPets, keptPets } from './pet.js';
import { initPetPanel } from './panel.js';

const TAP = 450, STILL = 7; // ms and px: longer or further is turning the view

/**
 * @param where () -> 'stage': beside our avatar; 'world': the square moves it; 'room': rooms/remote.js does, we are with others; null: not there (two talk, slides)
 * @param room { act (name, whose), on (ray) -> { id, far } | null }: telling the others, and whose pet of theirs is touched
 * @param speaking () -> our avatar talks; toWorld () goes to the square
 */
export function initPets({ stage, root, getAvatar, where, speaking = () => false, room = null, toWorld = () => {}, reducedMotion = () => false, storage = window.localStorage }) {
  const kept = keptPets(storage), canvas = stage.renderer.domElement, owner = { x: 0, z: 0, yaw: 0, speed: 0 };
  let own = null, gesture = null, tell = null, down = null;
  const now = () => (kept.on ? kept.pets[kept.now] : null);
  /** On a narrow picture it stands closer and a little further back, so it is not cut off. */
  function ground(x, z) { const wide = 1.18 * stage.camera.aspect; return where() !== 'stage' ? square(x, z) : wide > 1.15 ? [x, z] : [Math.max(-wide * 0.62, Math.min(wide * 0.62, x)), own?.follow.called ? z : document.body.classList.contains('at-home') ? -1.1 : -0.22]; } // on the first screen further back: its face over the words
  let square = (x, z) => [x, z];
  function make() {
    const pet = now();
    if (own && own.rig.animal !== pet?.animal) { own.dispose(); own = null; }
    if (!pet) return;
    if (own) own.apply(pet); else own = createCompanion(pet, { ground });
  }
  function change(patch) {
    if ('animal' in patch) { kept.on = !!patch.animal; if (patch.animal) kept.now = patch.animal; } else kept.pets[kept.now] = { ...kept.pets[kept.now], ...patch };
    keepPets(storage, kept); make(); if (patch.animal) own.rig.do('happy');
  }
  /** Tells it something; on the square the others are told as well. */
  function act(name) { const at = where(); if (own && at) (at === 'world' && tell ? tell : at === 'room' ? (n) => room.act(n, 'me') : show)(name); }
  function show(name) {
    if (!own) return;
    own.act(name, { own: true });
    if (name === LOVE) getAvatar().play('stroke', { low: ANIMALS[own.rig.animal].low, turn: -TURN }).catch(() => {});
  }
  const panel = initPetPanel(root, { state: () => kept, change, act, toWorld });

  canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary && !e.button ? [e.clientX, e.clientY, performance.now()] : null; });
  canvas.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || !['stage', 'room'].includes(where()) || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > STILL || performance.now() - d[2] > TAP) return;
    const ray = rayAt(e), mine = own?.object3d.parent ? own.touched(ray) : null, other = where() === 'room' ? room.on(ray) : null;
    if (other && (mine === null || other.far < mine)) { e.preventDefault(); room.act(LOVE, other.id); } else if (mine !== null) { e.preventDefault(); act(LOVE); } // others see that it was meant for the pet
  });
  function rayAt(e) { const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), stage.camera); return ray.ray; }

  make();
  return {
    panel, act, show, rayAt,
    /** What others are told of it, or null. */
    get pet() { return now(); },
    get own() { return own; },
    /** While we are on the square: how the others hear of a trick, and where one can walk there. */
    onSquare(fn, land) { tell = fn; square = land ?? ((x, z) => [x, z]); own?.follow.forget(); },
    /** Every frame, after the avatar has moved. */
    update(dt) {
      if (!own) return;
      const at = where(), a = getAvatar();
      if (at && !own.object3d.parent) { stage.scene.add(own.object3d); own.follow.forget(); } else if (!at && own.object3d.parent) own.object3d.removeFromParent();
      if (!at) return;
      own.rig.setReducedMotion(reducedMotion()); own.rig.listen(speaking());
      const g = a.gesture ?? null; if (g !== gesture) { gesture = g; if (g) own.react(g); }
      if (at === 'stage') { owner.yaw = a.object3d.rotation.y; own.update(dt, owner); }
    },
  };
}
