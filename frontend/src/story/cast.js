// Who comes on in a story and when (docs/STORY.md): the animals of light in a scene, and the glass phone in our own hand. What they can do is in holo/; which line they wait for is a `cue` in the story's words.
import * as THREE from 'three';
import { createHoloAnimal } from './holo/animals.js';
import { createHoloPhone } from './holo/phone.js';
import { createKeepsake } from './holo/keepsake.js';
import { WAY } from './meeting.js';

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
const ROARS = 2.1; // seconds his mouth is open, as long as one hears it
const TROT = 2.3; // metres a second when a real lion runs, on the ground
const turned = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // the short way round

/** narrow () -> whether the picture is one of a phone held upright: then a lion that runs stays in front of us, in sight. */
export function createCast({ avatar, calm = false, narrow = () => false }) {
  const actors = new Map(); let phone = createHoloPhone(avatar, { calm }), set = null, name = '', cue = null, heard = 0, time = 0,  moves = null, says = 'close', kept = null, meets = null; // kept: the lamp or the whistle in our hand; meets: meeting.js, while it is played
  const at = (a, [x, y, z, yaw = 0]) => { a.object3d.position.set(x, y, z); a.object3d.rotation.set(0, yaw, 0); };
  function get(id, kind = id) { let a = actors.get(id); if (!a) { a = createHoloAnimal(kind, { calm }); actors.set(id, a); set.group.add(a.object3d); } return a; }
  function clear() { for (const a of actors.values()) a.dispose(); actors.clear(); moves = null; set = null; }

  /** One step of an animal on the ground towards a point, turning as it goes; there: it faces `yaw`. Returns where it is now. */
  function walks(a, p, to, by, dt, yaw = null) {
    const s = stepTo(p, to, by * dt), o = a.object3d; a.walk(!s.there); o.position.x = s.at[0]; o.position.z = s.at[1]; const want = s.there ? yaw : s.yaw; if (want !== null) o.rotation.y += turned(o.rotation.y, want) * Math.min(1, 2 * dt); return s;
  }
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
      return () => { const herd = swim?.(), dance = cue === 'dance'; n.listen(cue === 'roars'); herd?.forEach((e, i) => { e.listen(cue === 'lies'); e.look(dance ? null : [0, 0.6, set.spots.lion[2]]); const p = set.spots.elephants[i]; e.object3d.rotation.y = p[3] + (dance && !calm ? 0.22 * Math.sin(time * 1.1 + i * 2.1) : 0); }); if (cue === 'lies') { n.lie(true); n.listen(true); } };
    },
    noor(stays) { // stays: he has come already, in the scene before
      const n = get('lion'), [x, y, z, yaw] = set.spots.lion; let p = stays ? [n.object3d.position.x, n.object3d.position.z] : [x + 0.5, z - WAY]; if (!stays) { at(n, [p[0], y, p[1], yaw]); n.light(0.25, true); } n.light(0.85);
      return (dt) => {
        const s = stepTo(p, [x, z], n.speed * dt); n.walk(!s.there); p = s.at; n.object3d.position.set(p[0], y, p[1]); n.object3d.rotation.y += ((s.there ? yaw : s.yaw) - n.object3d.rotation.y) * Math.min(1, 2 * dt);
        const hears = cue === 'hears', roars = cue === 'roars'; n.listen((hears || roars) && s.there); n.look(roars ? [0, 3.2, 3] : hears ? set.spots.eyes : [0, 1.5, 2]); if (cue === 'lies') { n.lie(true); n.shut(true); n.look(null); }
      };
    },
    meet() { // he comes as near as we let him, looks at what we touch, and does what we decided
      const n = get('lion'), { lion: [x, y, z, yaw], meet: { car, home, free } } = set.spots, held = new THREE.Vector3(); let p = [x + 0.5, z - WAY], gone = 0; at(n, [p[0], y, p[1], yaw]); n.light(0.2, true);
      const toHand = () => { if (!kept) return [0, 1.3, 1]; kept.at(held); set.group.worldToLocal(held); return held.toArray(); }, looks = { home: () => home, free: () => [free[0], 0.9, 5], light: toHand, call: toHand };
      return (dt) => {
        const m = meets; if (!m) return; const own = kept?.kind === 'whistle' ? 'call' : 'light';
        if (m.decided === 'home' || m.decided === 'free') { gone += dt; const to = m.decided === 'home' ? car.slice(0, 1).concat(car[2]) : [free[0] + 0.1, 7], fast = calm ? n.speed : m.decided === 'home' ? 1.5 : 4.2; n.pace(fast); if (gone > 0.35) p = walks(n, p, to, Math.min(fast, 0.8 + 3 * gone), dt).at; n.look(m.decided === 'home' ? home : null); n.light(m.decided === 'home' && gone > 1.7 ? 0 : 1); return; }
        const k = m.left / WAY, to = [x + 0.5 * k, z - m.left], d = to[1] - p[1], on = Math.abs(d) > 0.004; n.walk(on && m.state !== 'waits'); n.pace(m.state === 'backs' ? -1.1 : n.speed); p = [to[0], p[1] + d * Math.min(1, 9 * dt)]; n.object3d.position.set(p[0], y, p[1]); n.object3d.rotation.y += turned(n.object3d.rotation.y, m.here ? yaw : 0) * Math.min(1, 2 * dt);
        n.light(Math.min(m.here ? 1 : 0.3 + 0.7 * (1 - k), 0.95) * m.light); n.listen(m.state === 'backs' || m.state === 'waits' || !!m.held);
        const wants = m.held ?? m.wish.me ?? m.wish.them ?? (m.here && time > 2 ? [own, null, 'home', null, 'free', null][Math.floor(time / 2.2) % 6] : null); n.look(wants ? looks[wants]() : m.state === 'backs' ? [0.4, 1.2, 6] : [0, 1.55, 2.6]); // by himself he glances at what there is
      };
    },
    light() { const n = get('lion'); at(n, set.spots.lion); n.light(1); n.look([0, 1.5, 2]); return () => { if (time > 1.2) n.solid(1); }; },
    answer() { const n = get('lion'); at(n, set.spots.lion); n.light(0.8); return () => { const hears = cue === 'answers'; n.listen(true); n.look(hears ? set.spots.eyes : [0, 2.2, 3]); }; },
    away() { // past us and down the street, and he does not look back
      const n = get('lion'); let p = [0.05, 2.4]; at(n, [p[0], 0, p[1], Math.PI]); n.light(1, true); return (dt) => { if (time > 0.8) p = walks(n, p, [0.1, -28], n.speed, dt).at; };
    },
    roof() { // a real lion on the terrace: he stands, runs round us, and comes back to where he stood
      const n = get('lion'), run = pathOf(narrow() ? set.spots.close : set.spots.round), by = calm ? n.speed : TROT; let s = 0, stopped = true; at(n, set.spots.lion); n.light(1, true); n.pace(by);
      return (dt) => {
        if (cue === 'runs') stopped = false; if (stopped) { n.look(cue ? [0, 1.6, 5] : [0, 1.8, -20]); n.object3d.rotation.y += turned(n.object3d.rotation.y, set.spots.lion[3]) * Math.min(1, 2 * dt); return; }
        s += by * dt; n.walk(true); n.look(null); if (s >= run.long) { s = 0; if (cue !== 'runs') { stopped = true; n.walk(false); } } const r = run.at(s); n.object3d.position.set(...r.at); n.object3d.rotation.y += turned(n.object3d.rotation.y, r.yaw) * Math.min(1, 6 * dt);
      };
    },
    dawn() { // he lies down beside us; his father comes for him; they go
      const n = get('lion'), father = get('father', 'lion'), { lion, beside, far: end } = set.spots; let p = [lion[0], lion[2]], q = [end[0], end[1] + 14], since = 0; at(n, lion); n.light(1, true); at(father, [q[0], 0, q[1], 0]); father.object3d.scale.setScalar(1.12); father.light(0, true); father.pace(1.4);
      return (dt) => {
        const goes = cue === 'leaves', heard = goes || cue === 'answers'; if (goes) since += dt; if (heard) father.solid(1);
        if (!goes) { const s = walks(n, p, beside, n.speed, dt, beside[2]); p = s.at; n.lie(s.there && !heard); n.shut(s.there && !heard); n.listen(heard); n.look(heard ? [0.3, 1, -20] : null); if (heard) { q = walks(father, q, [0.5, -6.5], 1.4, dt, -0.5).at; father.look([p[0], 0.8, p[1]]); } return; }
        n.lie(false); n.listen(false); n.look(null); father.look(null); q = walks(father, q, [end[0] + 0.5, end[1]], 1.1, dt, Math.PI).at; if (since > 1.8) p = walks(n, p, [end[0] - 0.6, end[1]], n.speed, dt, Math.PI).at;
      };
    },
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
    begin(scene, place, { meeting = null, keeps = null } = {}) { meets = meeting; if (keeps !== kept?.kind) { kept?.dispose(); kept = null; } if (keeps && !kept) { kept = createKeepsake(avatar, keeps, { calm }); phone.drop(); says = 'close'; kept.take(); } const stays = set === place && name === scene; if (set !== place) { clear(); set = place; } name = scene; time = 0; cue = null; for (const a of actors.values()) { a.walk(false); a.look(null); a.listen(false); a.lie(false); a.roar(false); a.shut(false); } moves = SCENES[scene]?.(stays) ?? null; moves?.(0); },
    /** now: what the tale says (tale.js); sits: in the car. */
    update(dt, now, sits) { time += dt; heard += dt; if (now.cue && now.cue !== cue) { cue = now.cue; heard = 0; } actors.get('lion')?.roar(cue === 'roars' && heard < ROARS); moves?.(dt); for (const a of actors.values()) a.update(dt); const want = phoneFor(now, sits);
      if (kept) { const id = kept.kind === 'whistle' ? 'call' : 'light', k = meets ? meets.far(id) : 0; kept.hold(meets ? k : name === 'answer' ? 1 : 0.35); kept.shine(meets ? 0.45 + (meets.here ? 0.2 : 0) + 0.6 * k : name === 'light' ? 0 : name === 'below' ? 0.2 + 0.5 * Math.min(1, time / 9) : 0.4); // in the old street it grows brighter by itself
      if (want !== 'close') { kept.away(); if (!kept.gone) return; } } // the hand is needed for the phone
      if (want !== says) { says = want; phone[want](); } },
    /** After the avatar has moved. */
    late(dt) { phone.update(dt); kept?.update(dt); },
    /** Our body is another one now: it holds what the old one held. */
    wears(a) { avatar = a; phone.dispose(); phone = createHoloPhone(avatar, { calm }); says = 'close'; if (kept) { const { kind } = kept; kept.dispose(); kept = createKeepsake(avatar, kind, { calm }); kept.take(); } },
    /** Where what we hold is, in the world, or null. */
    keeps(v) { return kept && !kept.gone ? kept.at(v) : null; },
    clear, get scene() { return name; }, get actors() { return actors; }, dispose() { clear(); kept?.dispose(); kept = null; phone.dispose(); },
  };
}
