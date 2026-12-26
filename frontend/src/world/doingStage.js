// Puts what two do together (doing.js) on the stage: the table and the cups (places/doingView.js), both on their seats (sitting.js), and their hands (avatar/hold.js).
import { createDoingView } from '../places/doingView.js';

/** @param ground () -> the group of the place; avatars () -> { me, them }; first () -> whether we have the first seat; sunset (k): how far the sun is down, 0 to 1; sit (plan, n): both sit down, plan false: both get up and walk back; plan null: as usual again */
export function createDoingStage({ doing, ground, avatars, first, sit, sunset = () => {}, calm = () => false }) {
  let view = null, scene = null, held = new Map(), sun = 0, at = null;
  const shine = (k) => { if (k !== sun) { sun = k; sunset(k); } };
  const seat = (who) => ((who === 'me') === first() ? 0 : 1), act = (who, name, how) => { avatars()[who]?.play?.(name, how)?.catch?.(() => {}); };
  function off() {
    for (const a of held.keys()) { a.setHold?.(null); a.setLean?.(false); } held.clear();
    if (view) { const own = view.cups.length; view.dispose(); view = null; sit(own ? null : false); }
  }
  /** Whoever is on their seat gets their cup; an avatar that comes later or changes too. */
  function hands() {
    const all = avatars(), on = doing.state.phase === 'on'; if (!on || !view) return;
    for (const [a] of held) if (a !== all.me && a !== all.them) { a.setHold?.(null); held.delete(a); }
    for (const who of ['me', 'them']) {
      const a = all[who]; if (!a || held.has(a)) continue; held.set(a, who);
      if (view.cups.length) { const g = view.group; g.updateWorldMatrix(true, false); const own = view.cups[seat(who)]; a.setHold?.(own, { ...own.userData.shape, meet: g.localToWorld(view.meet.clone()) }); const t = view.tools[seat(who)]; if (t) a.setBite?.(t.object, t); } else a.setLean?.(true);
    }
  }
  return {
    /** Both sit: the picture goes above the panel. */
    get on() { return !!view; },
    /** After every change. */
    draw(where) {
      if (where && where !== at) { at = where; sun = 0; } // another place, and its own sun; without a place one is alone there now, and the sun still comes up again
      const s = doing.state, wanted = s.phase === 'on' || (s.phase === 'choose' && !!s.thing.choices);
      if (!wanted || !ground()) { off(); return; }
      if (view && (scene !== where || !view.group.parent)) off();
      if (!view) { scene = where; view = createDoingView({ scene, calm }); ground().add(view.group); sit(view.cups.length ? { middle: view.middle, seats: view.seats, stand: view.seats } : undefined, first() ? 0 : 1); }
      view.set(s, first()); hands();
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
      if (view) { view.tick(dt); hands(); }
      if (at !== 'beach') return;
      const to = view ? doing.state.k : 0; if (to === 0) shine(Math.max(0, sun - dt / 2.5)); else if (to - sun > 0.0015 || to === 1) shine(to); // up again within a few seconds when they get up
    },
    end() { off(); if (sun) shine(0); at = null; },
  };
}
