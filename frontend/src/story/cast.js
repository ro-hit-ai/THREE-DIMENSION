// Who comes on in a story and when (docs/STORY.md): the animals of light in a scene, and the glass phone in our own hand. What they can do is in holo/; which line they wait for is a `cue` in the story's words.
import * as THREE from 'three';
import { createHoloAnimal } from './holo/animals.js';
import { createHoloPhone } from './holo/phone.js';

const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** One step on the ground from `at` towards `to`: { at, yaw, there }. at, to: [x, z]. */
export function stepTo(at, to, by) { const d = far(at, to), k = d > by ? by / d : 1; return { at: [at[0] + (to[0] - at[0]) * k, at[1] + (to[1] - at[1]) * k], yaw: Math.atan2(to[0] - at[0], to[1] - at[1]), there: d <= by }; }
/** Along the points a place gives (spots.run), as one bent line: { long, at (metres) -> { at, yaw, pitch } }. */
export function pathOf(points) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), long = c.getLength();
  return { long, at(s) { const u = Math.max(0, Math.min(1, s / long)), p = c.getPointAt(u), t = c.getTangentAt(u); return { at: p.toArray(), yaw: Math.atan2(t.x, t.z), pitch: -Math.asin(Math.max(-1, Math.min(1, t.y))) }; } };
}
/** What the phone does: it rings at its cue, is open while somebody speaks to us, and is away otherwise, and always in the car. */
export const phoneFor = ({ by = null, cue = null, step }, sits) => (sits || step !== 'read' ? 'close' : by ? 'open' : cue === 'ring' ? 'ring' : 'close');

/** The animals as a story of another year has them. real: no longer light; hide: not there. Their light goes out: an animal shows itself in every frame in which it has any. */
export function ofItsTime(actors, { real = [], hide = [] }) {
  for (const [id, a] of actors) { if (hide.includes(id)) { a.light(0, true); a.object3d.visible = false; } else if (real.includes(id)) a.solid(1, true); }
}

const STANDS = 1.4; // seconds he waits before he runs
const PACE = 7; // metres a second when he runs free
const WAY = 9; // metres he comes out of the dark

export function createCast({ avatar, calm = false }) {
  const actors = new Map(), phone = createHoloPhone(avatar, { calm }); let set = null, name = '', cue = null, time = 0, moves = null, says = 'close';
  const at = (a, [x, y, z, yaw = 0]) => { a.object3d.position.set(x, y, z); a.object3d.rotation.set(0, yaw, 0); };
  function get(id, kind = id) { let a = actors.get(id); if (!a) { a = createHoloAnimal(kind, { calm }); actors.set(id, a); set.group.add(a.object3d); } return a; }
  function clear() { for (const a of actors.values()) a.dispose(); actors.clear(); moves = null; set = null; }

  function circus() {
    const { whale, elephants, lion } = set.spots; if (!whale || !elephants) return null;
    const w = get('whale'), herd = elephants.map((p, i) => { const e = get(`elephant${i}`, 'elephant'); at(e, p); e.look([lion[0], 0.6, lion[2]]); return e; }); w.walk(true);
    return () => { const s = calm ? 0 : time * 0.12; at(w, [whale[0] + 1.6 * Math.sin(s), whale[1] + 0.25 * Math.sin(time * 0.3), whale[2], whale[3] + 0.18 * Math.cos(s)]); return herd; };
  }
  const SCENES = {
    ring: circus,
    news() { const swim = circus(); return () => swim?.()?.forEach((e) => e.listen(true)); },
    home() {
      const swim = circus(), n = get('lion'); at(n, set.spots.lion); n.light(1);
      return () => { const herd = swim?.(), dance = cue === 'dance'; herd?.forEach((e, i) => { e.listen(cue === 'lies'); e.look(dance ? null : [0, 0.6, set.spots.lion[2]]); const p = set.spots.elephants[i]; e.object3d.rotation.y = p[3] + (dance && !calm ? 0.22 * Math.sin(time * 1.1 + i * 2.1) : 0); }); if (cue === 'lies') { n.lie(true); n.listen(true); } };
    },
    noor() {
      const n = get('lion'), [x, y, z, yaw] = set.spots.lion; let p = [x + 0.5, z - WAY]; at(n, [p[0], y, p[1], yaw]); n.light(0.25, true); n.light(0.85);
      return (dt) => {
        const s = stepTo(p, [x, z], n.speed * dt); n.walk(!s.there); p = s.at; n.object3d.position.set(p[0], y, p[1]); n.object3d.rotation.y += ((s.there ? yaw : s.yaw) - n.object3d.rotation.y) * Math.min(1, 2 * dt);
        const hears = cue === 'hears'; n.listen(hears && s.there); n.look(hears ? set.spots.eyes : [0, 1.5, 2]);
      };
    },
    light() { const n = get('lion'); at(n, set.spots.lion); n.light(1); n.look([0, 1.5, 2]); return () => { if (time > 1.2) n.solid(1); }; },
    answer() { const n = get('lion'); at(n, set.spots.lion); n.light(0.8); return () => { const hears = cue === 'answers'; n.listen(true); n.look(hears ? set.spots.eyes : [0, 2.2, 3]); }; },
    free() { // away over the roofs; far off he comes by again, until midnight
      const n = get('lion'), run = pathOf(set.spots.run ?? [set.spots.lion.slice(0, 3), [1, 1, -9], [-3, 3, -18], [3, 7, -26]]); let s = 0; n.object3d.rotation.order = 'YXZ'; n.light(1, true);
      return (dt) => {
        if (time > STANDS) { n.walk(true); s += (calm ? 0.45 : 1) * PACE * dt; } if (s > run.long + 2 * PACE) { s = run.long * 0.25; n.light(0, true); }
        const r = run.at(s); n.object3d.position.set(...r.at); n.object3d.rotation.set(s ? r.pitch * 0.8 : 0, r.yaw, 0); n.light(cue === 'midnight' || s > run.long - PACE ? 0 : 1);
      };
    },
  };
  return {
    /** A scene begins in this place. The animals are made now, while the screen is still dark. */
    begin(scene, place) { if (set !== place) { clear(); set = place; } name = scene; time = 0; cue = null; for (const a of actors.values()) { a.walk(false); a.look(null); } moves = SCENES[scene]?.() ?? null; moves?.(0); },
    /** now: what the tale says (tale.js); sits: in the car. */
    update(dt, now, sits) { time += dt; if (now.cue) cue = now.cue; moves?.(dt); for (const a of actors.values()) a.update(dt); const want = phoneFor(now, sits); if (want !== says) { says = want; phone[want](); } },
    /** After the avatar has moved. */
    late(dt) { phone.update(dt); },
    clear, get scene() { return name; }, get actors() { return actors; }, dispose() { clear(); phone.dispose(); },
  };
}
