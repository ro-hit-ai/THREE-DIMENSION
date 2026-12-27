// The studio's light follows the mood: a warm edge when happy, cool and dim when thinking, stage lamps when
// dancing. The coloured part is mostly the light from behind
// and the pool on the floor; the lamp on the face changes little, so skin and a photo face keep their colours. No avatar material is touched.
import * as THREE from 'three';

const SECONDS = 1.1; // about how long a change takes
/** key: strength and colour of the main lamp; rim: of the two behind (rimTint: one colour, or one for each); room: the backdrop's brightness; floor: its colour (mixed in).
 * front, frontTint (places only): the soft lamp in front, times as strong as in the studio. It then stands beside whoever looks on, so a face turned to them is always lit,
 * and the two behind go round with it, so that their edge is always seen from behind. */
export const LIGHTS = {
  neutral: { key: 1, keyTint: null, rim: 1, rimTint: null, room: 1, floor: null },
  happy: { key: 1.05, keyTint: 0xffe2bd, rim: 1.9, rimTint: 0xffb45e, room: 1.12, floor: 0xe0a766 },
  surprised: { key: 1.08, keyTint: 0xf2f6ff, rim: 2.1, rimTint: 0x8fd0ff, room: 1.18, floor: 0x9fc0e6 },
  angry: { key: 0.95, keyTint: 0xffdccf, rim: 1.7, rimTint: 0xff5140, room: 0.74, floor: 0xa4564e },
  thinking: { key: 0.88, keyTint: 0xdbe6ff, rim: 1.6, rimTint: 0x6f95ff, room: 0.72, floor: 0x5f74b0 },
  // dancing: the two lamps behind swing slowly between pink and cyan, opposite each other, and the floor between blue and magenta
  stage: { key: 0.88, keyTint: null, rim: 3.6, rimTint: 0xff2fa8, room: 0.5, floor: 0x7a35e8, floorMix: 0.72, turning: true },
};
const KEY_TINT = 0.45; // how much of keyTint is used
const AWAY = 2.2; // how many times stronger the front lamp is where the main one is behind whoever is looked at
const BESIDE = 0.65, ABOVE = 0.34; // where the front lamp stands then, seen from the face: to the right of the camera and above the eyes (radians)
const TURN = 14; // seconds for the stage lamps to swing there and back

/** The light for a mood; one it does not know, or none: the plain studio. */
export const lightFor = (mood) => (Object.hasOwn(LIGHTS, mood ?? '') ? LIGHTS[mood] : LIGHTS.neutral);

/**
 * @param stage what createStage returns; its `lights`: { key, rims: [], ground, backdrop }
 * @param reducedMotion () -> boolean: change at once
 */
export function createMoodLight({ stage, reducedMotion = () => false }) {
  const { key, front, rims, ground, backdrop } = stage.lights;
  const plain = { front: front.intensity, frontColor: front.color.clone(), frontAt: front.position.clone(), rimsAt: rims.map((l) => l.position.clone()), key: key.intensity, keyColor: key.color.clone(), rims: rims.map((l) => ({ power: l.intensity, color: l.color.clone() })), floor: ground.material.color.clone() };
  const now = { front: 1, frontColor: plain.frontColor.clone(), key: 1, keyColor: plain.keyColor.clone(), rim: 1, tints: rims.map(() => new THREE.Color(0xffffff)), rimMix: 0, room: 1, floor: plain.floor.clone() };
  let place = null; // a 3D place has its own light while no mood is set
  let mood = 'neutral', enabled = true, moving = false, turn = 0, wasOwn = true, beside = false, away = 1;
  const colour = new THREE.Color(), floorNow = new THREE.Color();

  function target() {
    const own = place ?? LIGHTS.neutral, l = !enabled || lightFor(mood) === LIGHTS.neutral ? own : lightFor(mood);
    return {
      turning: !!l.turning, front: l.front ?? place?.front ?? 1, frontColor: (l.frontTint ?? place?.frontTint) === undefined ? plain.frontColor : new THREE.Color(l.frontTint ?? place.frontTint), // a mood in a place keeps the place's
      key: l.key, rim: l.rim, room: l.room, rimMix: l.rimTint === null ? 0 : l.turning ? 1 : 0.85,
      keyColor: l.keyTint === null ? plain.keyColor : plain.keyColor.clone().lerp(new THREE.Color(l.keyTint), KEY_TINT),
      rimTint: l.rimTint === null ? null : [l.rimTint].flat().map((c) => new THREE.Color(c)),
      floor: (l.floor ?? null) === null ? plain.floor : plain.floor.clone().lerp(new THREE.Color(l.floor), l.floorMix ?? 0.45),
    };
  }
  let to = target();
  /** The colour lamp i is on its way to; null: none (it only fades out). */
  const wanted = (i) => (to.rimTint ? colour.copy(to.rimTint[i % to.rimTint.length]).offsetHSL(to.turning ? 0.2 * (Math.cos(2 * Math.PI * (turn / TURN + 0.5 * i)) - 1) : 0, 0, 0) : null);
  const floorWanted = () => (to.turning ? floorNow.copy(to.floor).offsetHSL(0.13 * Math.sin((2 * Math.PI * turn) / TURN), 0, 0) : to.floor);
  function start() {
    to = target();
    if (to.rimTint && now.rimMix < 0.01) now.tints.forEach((t, i) => t.copy(wanted(i))); // from the plain light: straight to the new colour, not through the last one
    moving = true;
  }
  const ownBackdrop = () => stage.scene.background === backdrop; // a Dress up backdrop keeps its own brightness and floor
  function show() {
    key.intensity = plain.key * now.key; key.color.copy(now.keyColor);
    front.intensity = plain.front * now.front * away; front.color.copy(now.frontColor);
    rims.forEach((l, i) => {
      l.intensity = plain.rims[i].power * now.rim; l.color.copy(plain.rims[i].color).lerp(now.tints[i], now.rimMix);
    });
    wasOwn = ownBackdrop();
    stage.scene.backgroundIntensity = wasOwn ? now.room : 1;
    if (wasOwn) ground.material.color.copy(now.floor);
  }

  /** In a place the front lamp and the two behind go round with the camera; in the studio they stand still. The main lamp never moves: the shadows and the painted light of a place belong to it. */
  const way = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), keyRound = Math.atan2(key.position.x, key.position.z);
  function follow() {
    const goes = now.front > 1.001 && !!stage.camera;
    if (goes) {
      way.copy(stage.camera.position).sub(stage.controls?.target ?? front.target.position); const round = Math.atan2(way.x, way.z), a = round + BESIDE;
      away = 1 + (AWAY - 1) * (0.5 - 0.5 * Math.cos(round - keyRound)) * Math.min(1, now.front - 1);
      front.position.set(Math.sin(a) * Math.cos(ABOVE), Math.sin(ABOVE), Math.cos(a) * Math.cos(ABOVE)).multiplyScalar(5);
      rims.forEach((l, i) => l.position.copy(plain.rimsAt[i]).applyAxisAngle(UP, round));
    } else if (beside) { away = 1; front.position.copy(plain.frontAt); rims.forEach((l, i) => l.position.copy(plain.rimsAt[i])); }
    if (goes || beside) front.intensity = plain.front * now.front * away;
    beside = goes;
  }

  const light = {
    get mood() { return mood; },
    /** Whether it is still changing (the stage may draw less often when nothing moves). */
    get moving() { return moving || (to.turning && !reducedMotion()); },
    setMood(name) { const next = name ?? 'neutral'; if (next === mood) return; mood = next; start(); },
    /** The lamps were set anew (another way of drawing, stage.js): the mood's light goes on from those, at once. */
    lookChanged() {
      plain.key = key.intensity; plain.keyColor.copy(key.color);
      to = target(); now.keyColor.copy(to.keyColor);
      show();
    },
    /** The light of a 3D place (places/), as an entry of LIGHTS; null: the studio's. */
    setPlace(l) { if (l === place) return; place = l ?? null; start(); },
    setEnabled(on) { if (enabled === !!on) return; enabled = !!on; start(); },
    /** Every frame, before the picture is drawn; does nothing while the light stands still. */
    update(dt) {
      const turning = to.turning && !reducedMotion(); follow();
      if (!moving && !turning) { if (ownBackdrop() !== wasOwn) show(); return; } // another backdrop was chosen
      if (turning) turn = (turn + dt) % TURN;
      const k = reducedMotion() ? 1 : 1 - Math.exp((-4 * dt) / SECONDS);
      if (to.rimTint) now.tints.forEach((t, i) => t.lerp(wanted(i), k));
      now.floor.lerp(floorWanted(), k);
      if (!moving) { show(); return; }
      let far = 0;
      for (const n of ['front', 'key', 'rim', 'room', 'rimMix']) { now[n] += (to[n] - now[n]) * k; far = Math.max(far, Math.abs(to[n] - now[n])); }
      now.keyColor.lerp(to.keyColor, k); now.frontColor.lerp(to.frontColor, k);
      if (far < 0.002 && k < 1) { Object.assign(now, { front: to.front, key: to.key, rim: to.rim, room: to.room, rimMix: to.rimMix }); now.keyColor.copy(to.keyColor); now.frontColor.copy(to.frontColor); now.floor.copy(floorWanted()); if (to.rimTint && !to.turning) now.tints.forEach((t, i) => t.copy(wanted(i))); moving = false; }
      if (k === 1) moving = false;
      show();
    },
  };
  stage.drawing?.onChange(light.lookChanged); // after the stage's own: its lamps are set by then
  return light;
}
