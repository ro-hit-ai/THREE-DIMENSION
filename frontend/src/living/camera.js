// The film camera: it glides to what is going on (the face while the avatar talks, the clothes while they are chosen, further back for a
// dance), drifts a little while it is there, and glides back afterwards. The person always wins: turning or zooming the view stops it
// until something new begins a while later. docs/LIVING_STAGE.md.
import * as THREE from 'three';
import { PARTS } from './parts.js';

/** at: height looked at, far: distance, up and round: angles in radians, all for a body of standard height. sway and push: the slow drift. */
export const SHOTS = {
  talk: { at: 1.4, far: 1.9, up: 0.04, round: 0.14, sway: 0.09, push: 0.05 },
  listen: { at: 1.55, far: 1.45, up: 0.03, round: -0.12, sway: 0.05, push: 0.03 },
  dance: { at: 1.0, far: 3.9, up: 0.02, round: 0, sway: 0.42, push: 0.05 },
  hair: { at: 1.66, far: 1.3, up: 0.05, round: 0, sway: 0.03, push: 0 },
  face: { at: 1.64, far: 1.15, up: 0.03, round: 0, sway: 0.03, push: 0 },
  skin: { at: 1.2, far: 2.0, up: 0.04, round: 0, sway: 0.03, push: 0 },
  top: { at: 1.24, far: 1.85, up: 0.05, round: 0, sway: 0.04, push: 0 },
  bottom: { at: 0.62, far: 2.3, up: 0.08, round: 0, sway: 0.04, push: 0 },
  outfit: { at: 0.98, far: 2.85, up: 0.05, round: 0.1, sway: 0.08, push: 0 },
  jewels: { at: 1.5, far: 1.35, up: 0.05, round: 0.1, sway: 0.05, push: 0 },
  pet: { at: 0.6, far: 2.9, up: 0.1, round: -0.12, sway: 0.05, push: 0, x: -0.26 }, // beside the avatar (pets/)
  // the photo reveal (reveal.js): straight from the front, so the photo lies on the head; afterwards a slow look round it
  reveal: { at: 1.63, far: 1.3, up: 0.02, round: 0, sway: 0, push: 0 },
  revealed: { at: 1.63, far: 1.2, up: 0.03, round: 0, sway: 0.45, push: 0 },
  shoes: { at: 0.2, far: 1.5, up: 0.32, round: 0.2, sway: 0.03, push: 0 },
};
/** What the open section of Dress up is about. */
const SECTIONS = { looks: 'outfit', clothes: 'outfit', hair: 'hair', extras: 'face', jewels: 'jewels', pet: 'pet', face: 'face', top: 'top', bottom: 'bottom', shoes: 'shoes' };
export const DANCES = new Set(['dance', 'disco', 'robot']);

/** Shots the person asked for by touching a part: they are followed even right after turning the view. */
const PART_SHOTS = new Set([...PARTS, 'outfit', 'reveal', 'revealed']);
const AFTER = 1.4; // seconds a shot is held after its reason ended, so the camera does not swing back between two sentences
const REST = 6; // seconds after the person moved the view before a new scene may move it again
const SPEED = 2.6; // of the spring: about 1.5 s for a move

/** What the camera should show, most important first. */
export function sceneOf({ part = null, section = null, gesture = null, speaking = false, writing = false } = {}) {
  if (part) return part;
  if (DANCES.has(gesture)) return 'dance';
  if (speaking) return 'talk';
  return writing ? 'listen' : SECTIONS[section] ?? null;
}

/** A spring without overshoot; [value, velocity] is changed in place. Exact for any step, so a slow computer gets the same move. */
export function springTo(state, goal, dt, speed = SPEED) {
  const away = state[0] - goal, push = state[1] + speed * away, fade = Math.exp(-speed * dt);
  state[0] = goal + (away + push * dt) * fade;
  state[1] = (state[1] - speed * push * dt) * fade;
}
const turnOf = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // the short way round

/** The angles and distance the camera has from a point it looks at. */
export function readView(position, target) {
  const d = new THREE.Vector3().subVectors(position, target), far = d.length();
  return { x: target.x, at: target.y, z: target.z, far, up: Math.asin(THREE.MathUtils.clamp(d.y / (far || 1), -1, 1)), round: Math.atan2(d.x, d.z) };
}
export function writeView(v, position, target) {
  target.set(v.x, v.at, v.z);
  position.set(v.x + v.far * Math.cos(v.up) * Math.sin(v.round), v.at + v.far * Math.sin(v.up), v.z + v.far * Math.cos(v.up) * Math.cos(v.round));
}
const KEYS = ['x', 'at', 'z', 'far', 'up', 'round'];

const SWING = { dance: 0.55, revealed: 0.9 }; // how fast it sways
/** The pose of a shot after `time` seconds in it. scale: the body's height scale; aspect: a narrow picture needs a little more distance. */
export function shotPose(name, { scale = 1, time = 0, aspect = 1.5 } = {}) {
  const s = SHOTS[name], ease = 1 - Math.exp(-time / 4), narrow = Math.max(1, Math.min(1.5, 0.8 / aspect));
  return { x: s.x ?? 0, z: 0, at: s.at * scale, up: s.up, far: s.far * narrow * (1 - s.push * ease), round: s.round + s.sway * Math.sin(time * (SWING[name] ?? 0.22)) };
}

/**
 * @param stage { camera, controls, gliding }
 * @param allowed() false while something else owns the view: a recording, two avatars, the mirror, auto-rotate
 */
export function createFilmCamera(stage, { allowed = () => true, enabled = true } = {}) {
  const { camera, controls } = stage;
  let on = enabled, scene = null, time = 0, since = Infinity, home = null, spring = null, returning = false;
  let shown = false, ignored = null, touchedAgo = Infinity; // the scene the person turned away from, and how long ago

  const view = () => readView(camera.position, controls.target);
  function drop() { scene = home = spring = null; returning = false; }
  function move(goal, dt) {
    controls.minDistance = Math.min(controls.minDistance, 0.3); controls.maxDistance = Math.max(controls.maxDistance, 8);
    for (const k of KEYS) springTo(spring[k], k === 'round' ? spring[k][0] + turnOf(goal[k] - spring[k][0]) : goal[k], dt);
    writeView(Object.fromEntries(KEYS.map((k) => [k, spring[k][0]])), camera.position, controls.target);
    return KEYS.every((k) => Math.abs((k === 'round' ? turnOf(goal[k] - spring[k][0]) : goal[k] - spring[k][0])) < 0.002 && Math.abs(spring[k][1]) < 0.004);
  }
  return {
    get on() { return on; },
    /** On, and nothing else owns the view. */
    get working() { return on && allowed(); },
    /** The shot being held, or null. */
    get scene() { return scene; },
    setOn(v) { on = !!v; ignored = null; touchedAgo = Infinity; if (!on) drop(); },
    /** The person turned, zoomed or reset the view, or something else moved it. */
    release() { touchedAgo = 0; if (scene) ignored = scene; drop(); },
    /** Before stage.render. want: from sceneOf. */
    update(dt, want, { scale = 1 } = {}) {
      touchedAgo += dt;
      if ((!on && !want?.startsWith('reveal') && !shown) || !allowed() || stage.gliding) { drop(); return; }
      shown = want?.startsWith('reveal') || (shown && (scene !== null || returning)); // a reveal is shown and left again with the film camera off, too
      if (want !== ignored) ignored = null; // that scene is over
      if (want && SHOTS[want] && want !== ignored && (PART_SHOTS.has(want) || touchedAgo > REST)) {
        since = 0;
        if (want !== scene) {
          home ??= view();
          if (!spring) { const v = view(); spring = Object.fromEntries(KEYS.map((k) => [k, [v[k], 0]])); }
          scene = want; time = 0; returning = false;
        }
      } else since += dt;
      if (scene) {
        const hold = PART_SHOTS.has(scene) ? 0.05 : AFTER;
        if (since > hold) { scene = null; returning = true; } else { time += dt; move(shotPose(scene, { scale, time, aspect: camera.aspect }), dt); }
      }
      if (returning && home && move(home, dt)) drop();
    },
  };
}
