// Undo and redo for how the avatar looks. It watches instead of being told: whatever changed the look (touch, the panels, a slider, words)
// is one step once it has stood still for a moment. Pure logic.
const CALM = 0.45, MOST = 60; // seconds; steps kept
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * @param read () -> how it looks now ({ kind, spec, look }: new objects whenever something changed), or null while that cannot be said
 * @param write (state) -> shows it again; may return a promise
 */
export function createHistory({ read, write, onChange = () => {} }) {
  let now = null, seen = null, calm = 0, back = [], forth = [], writing = false;
  const changed = (a, b) => a.kind !== b.kind || !same(a.spec, b.spec) || !same(a.look, b.look);
  const moved = (a, b) => a.kind !== b.kind || a.spec !== b.spec || a.look !== b.look; // cheap: asked for every picture
  function settle(s) {
    if (now && changed(now, s)) { back.push(now); if (back.length > MOST) back.shift(); forth = []; now = s; onChange(); } else now = s;
    seen = s; calm = 0;
  }
  async function go(from, to) {
    if (writing) return false;
    const s = read(); if (s && now && moved(now, s)) settle(s); // a change of this very moment is a step too
    const next = from().pop(); if (!next) return false;
    to().push(now); now = next; writing = true; onChange();
    try { await write(next); } finally { writing = false; now = seen = read() ?? next; calm = 0; onChange(); }
    return true;
  }
  return {
    get canUndo() { return !writing && back.length > 0; }, get canRedo() { return !writing && forth.length > 0; }, get steps() { return back.length; },
    undo: () => go(() => back, () => forth), redo: () => go(() => forth, () => back),
    /** Another person's photo, or none: the steps before belong to something else. */
    forget() { back = []; forth = []; now = seen = null; onChange(); },
    update(dt) {
      if (writing) return;
      const s = read(); if (!s) return;
      if (!now) { now = seen = s; return; }
      if (moved(seen, s)) { seen = s; calm = 0; return; }
      if (moved(now, s) && (calm += dt) >= CALM) settle(s);
    },
  };
}
