// Puts what two do together (doing.js) on the stage: the table and the cups (places/doingView.js), both on their seats (sitting.js), and their hands (avatar/hold.js).
import * as THREE from 'three';
import { MOMENTS } from '../avatar/hold.js';
import { createDoingView } from '../places/doingView.js';

/** @param ground () -> the group of the place; avatars () -> { me, them }; first () -> whether we have the first seat; sit (plan, n): both sit down, plan null: as usual again */
export function createDoingStage({ doing, ground, avatars, first, sit, calm = () => false, later = setTimeout }) {
  let view = null, scene = null, held = new Map(), leaning = false;
  const seat = (who) => ((who === 'me') === first() ? 0 : 1), act = (who, name) => { avatars()[who]?.play?.(name)?.catch?.(() => {}); };
  function off() {
    for (const a of held.keys()) { a.setHold?.(null); a.setLean?.(false); } held.clear(); leaning = false;
    if (view) { const own = view.cups.length; view.dispose(); view = null; if (own) sit(null); }
  }
  /** Whoever is on their seat gets their cup; an avatar that comes later or changes too. */
  function hands() {
    const all = avatars(), on = doing.state.phase === 'on'; if (!on || !view) return;
    for (const [a] of held) if (a !== all.me && a !== all.them) { a.setHold?.(null); held.delete(a); }
    for (const who of ['me', 'them']) {
      const a = all[who]; if (!a || held.has(a)) continue; held.set(a, who);
      if (view.cups.length) { const [p, q] = view.rest, g = view.group; g.updateWorldMatrix(true, false); a.setHold?.(view.cups[seat(who)], { meet: g.localToWorld(new THREE.Vector3((p.x + q.x) / 2, p.y + 0.29, (p.z + q.z) / 2)) }); } else a.setLean?.(true);
    }
  }
  return {
    get on() { return !!view; },
    /** There is a table to be seen between the two. */
    get table() { return !!view?.cups.length; },
    /** After every change. */
    draw(where) {
      const s = doing.state, wanted = s.phase === 'on' || (s.phase === 'choose' && where === 'cafe');
      if (!wanted || !ground()) { off(); return; }
      if (view && (scene !== where || !view.group.parent)) off();
      if (!view) { scene = where; view = createDoingView({ scene, calm }); ground().add(view.group); sit(view.cups.length ? { middle: view.middle, seats: view.seats, stand: view.seats } : undefined, first() ? 0 : 1); }
      view.set(s, first()); hands();
    },
    /** The moments of doing.js. */
    step(what, who) {
      if (what === 'sip' || what === 'raise') act(who, what);
      if (what === 'toast') for (const w of ['me', 'them']) { if (avatars()[w]?.holding === 'up') later(() => act(w, 'toast'), 1000 * (MOMENTS.toastFromTable - MOMENTS.toast)); else act(w, 'toast'); } // whose cup is up waits for the other one, so that they touch
    },
    /** A cup that was raised and not answered goes down again. */
    lower(who) { if (avatars()[who]?.holding === 'up') act(who, 'lower'); },
    tick(dt) { if (view) { view.tick(dt); hands(); } },
    end: off,
  };
}
