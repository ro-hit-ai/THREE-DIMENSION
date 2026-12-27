// Puts what two do together (doing.js) on the stage: the table and the cups (places/doingView.js), both on their seats (sitting.js), and their hands (avatar/hold.js).
import { danceSpots } from '../avatar/dance.js';
import { createDoingView } from '../places/doingView.js';
import { turnTo } from './lobby.js';

const COMES = 0.9, ROUND = 1.8, ASIDE = 0.45; // seconds to one's spot on the dance floor, and back; the same when they change sides, and how far each goes out of the way then, metres

/** @param ground () -> the group of the place; own (scene) -> what is shown there in place of doingView.js, with `mine`: which seat is ours, and ready (): both sit (visitStage.js), or null; avatars () -> { me, them }; first () -> whether we have the first seat; sunset (k): how far the sun is down, 0 to 1; mood (name): how the club is lit; music: danceMusic.js; sit (plan, n): both sit down, plan false: both get up and walk back; plan null: as usual again */
export function createDoingStage({ own = () => null, doing, ground, avatars, first, sit, sunset = () => {}, mood = () => {}, music = null, calm = () => false, stays = () => false }) { // stays (): the sun stays as low as it is when they get up, until they leave
  let view = null, scene = null, held = new Map(), sun = 0, at = null, dance = null, dancing = new Map(), were = new Map(), from = null, near = 1, round = false, loud = true;
  const shine = (k) => { if (k !== sun) { sun = k; sunset(k); } };
  const seat = (who) => (view?.mine === undefined ? ((who === 'me') === first() ? 0 : 1) : who === 'me' ? view.mine : 1 - view.mine), act = (who, name, how) => { avatars()[who]?.play?.(name, how)?.catch?.(() => {}); };
  const scales = () => { const all = avatars(), of = [all.me, all.them].map((a) => a?.viewScale ?? 1); return first() ? of : of.reverse(); };
  /** The dance goes on, changes or ends: the light, and both on their feet. Where they stand says `lay`. */
  function floor(name) {
    if (name !== dance) { dance = name; mood(name); from = new Map(were); near = 0; round = null; for (const a of dancing.keys()) a.setDance?.(null); dancing.clear(); }
    if (!dance || (round && near < 0.6)) return; const all = avatars(); // walking round each other: first there, then the arms
    for (const [a] of dancing) if (a !== all.me && a !== all.them) { a.setDance?.(null); dancing.delete(a); }
    const tall = scales(), key = tall.join();
    for (const who of ['me', 'them']) { const a = all[who]; if (!a || dancing.get(a) === key) continue; dancing.set(a, key); a.setDance?.({ name: dance, role: seat(who), clock: () => doing.state.clock, turn: () => doing.state.turn, scales: tall }); }
  }
  function off() {
    floor(null); music?.tick(null);
    for (const a of held.keys()) { a.setHold?.(null); a.setLean?.(false); } held.clear();
    if (view) { const cups = view.cups.length, at_ = view.mine; view.dispose(); view = null; if (at_ === undefined) sit(cups ? null : false); }
  }
  /** Whoever is on their seat gets their cup; an avatar that comes later or changes too. */
  function hands() {
    const all = avatars(), on = doing.state.phase === 'on'; if (!on || !view || (view.ready && !view.ready())) return;
    for (const [a] of held) if (a !== all.me && a !== all.them) { a.setHold?.(null); held.delete(a); }
    for (const who of ['me', 'them']) {
      const a = all[who]; if (!a || held.has(a)) continue; held.set(a, who);
      if (view.cups.length) { const g = view.group; g.updateWorldMatrix(true, false); const cup = view.cups[seat(who)]; a.setHold?.(cup, { ...cup.userData.shape, meet: (view.meets ? g.parent : g).localToWorld((view.meets?.[seat(who)] ?? view.meet).clone()) }); const t = view.tools[seat(who)]; if (t) a.setBite?.(t.object, t); } else a.setLean?.(true);
    }
  }
  /** Nothing is poured before both sit. */
  const show = () => { const s = doing.state, waits = s.phase === 'on' && view.ready && !view.ready(); view.set(waits ? { ...s, phase: 'choose' } : s, seat('me') === 0); return waits; };
  let waits = false;
  return {
    /** Both sit: the picture goes above the panel. */
    get on() { return !!view || !!dance; },
    get loud() { return loud; },
    toggleMusic() { loud = !loud; },
    /** Where the two are while they dance, and on the way there and back (rooms/remote.js `lay`); null: as usual. */
    lay(dt, ids, places) {
      if (!dance && near >= 1) { were.clear(); return null; }
      const s = doing.state, spots = dance ? danceSpots(dance, s.clock, { turn: s.turn, scales: scales() }) : null; const ways = ids.map((id, i) => [from?.get(id) ?? places[i], spots?.[seat(id === 'me' ? 'me' : 'them')] ?? places[i]]);
      round ??= ways.length === 2 && (ways[0][0].x - ways[1][0].x) * (ways[0][1].x - ways[1][1].x) < 0; // on one of the two pages they stand the other way round: they walk round each other, not through
      if (round && near === 0) { for (const a of dancing.keys()) a.setDance?.(null); dancing.clear(); }
      near = Math.min(1, near + dt / (round ? ROUND : COMES)); const k = near * near * (3 - 2 * near), bow = round ? Math.sin(Math.PI * k) : 0, ahead = Math.min(1, 1.6 * bow);
      return ids.map((id, i) => {
        const [old, to] = ways[i], was = were.get(id) ?? old, yaw = old.yaw + turnTo(old.yaw, to.yaw) * k, p = { x: old.x + (to.x - old.x) * k, z: old.z + (to.z - old.z) * k + (i ? -ASIDE : ASIDE) * bow, yaw: yaw + turnTo(yaw, to.x > old.x ? Math.PI / 2 : -Math.PI / 2) * ahead };
        were.set(id, p); const n = seat(id === 'me' ? 'me' : 'them'), home = dance ? { x: n ? 0.5 : -0.5, z: 0, yaw: n ? -0.28 : 0.28, seat: n } : undefined; // a pet watches from the side, not between their feet
        return { home, ...p, speed: near < 1 && dt > 0 ? Math.hypot(p.x - was.x, p.z - was.z) / dt : 0, sit: null };
      });
    },
    /** After every change. */
    draw(where) {
      if (where && where !== at) { at = where; sun = 0; if (dance) off(); near = 1; } // another place, and its own sun; without a place one is alone there now, and the sun still comes up again
      const s = doing.state, wanted = s.phase === 'on' || (s.phase === 'choose' && !!s.thing.choices);
      if (!wanted || !ground()) { off(); return; }
      if (s.dance) { floor(s.dance); return; }
      if (view && (scene !== where || !view.group.parent)) off();
      if (!view && (view = own(where))) scene = where;
      if (!view) { scene = where; view = createDoingView({ scene, calm }); ground().add(view.group); sit(view.cups.length ? { middle: view.middle, seats: view.seats, stand: view.seats } : undefined, first() ? 0 : 1); }
      waits = show(); hands();
    },
    /** The moments of doing.js. */
    step(what, who) {
      if (what === 'sip') act(who, view?.tools[0] ? 'bite' : 'sip'); // at dinner
      if (what === 'raise') act(who, what);
      if (what === 'toast') { const touch = Math.max(...['me', 'them'].map((w) => avatars()[w]?.toTouch ?? 0)); for (const w of ['me', 'them']) act(w, 'toast', { touch }); } // whose cup is up already waits for the other one, so that they touch
    },
    /** A cup that was raised and not answered goes down again. */
    lower(who) { if (avatars()[who]?.holding === 'up') act(who, 'lower'); },
    tick(dt) {
      if (dance) { floor(dance); music?.tick(loud ? dance : null, doing.state.clock); }
      if (view) { if (waits) waits = show(); view.tick(dt); hands(); }
      if (at !== 'beach') return;
      const to = view ? doing.state.k : 0; if (to === 0) { if (!stays()) shine(Math.max(0, sun - dt / 2.5)); } else if (to - sun > 0.0015 || to === 1) shine(to); // up again within a few seconds when they get up
    },
    /** The sun is gone and the stars are out. */
    get dark() { return sun >= 1; },
    end() { off(); near = 1; if (sun) shine(0); at = null; },
  };
}
