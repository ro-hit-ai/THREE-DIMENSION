// The way into the wonders (docs/GRAVITY_RING.md): small worlds with one strange rule each. Everything behind the door is loaded when it is first opened.
const ALL = { gravity: () => import('./gravity/index.js').then((m) => m.initGravity) };

/** o: what the pages need; allowed () -> why one cannot go now, or null; tell (words) shows them for a moment */
export function createWonders(o, all = ALL) {
  const made = {}; let now = null, coming = false;
  async function open(name) {
    const no = o.allowed(); if (no) { o.tell(no); return no; } if (now?.on || coming || !Object.hasOwn(all, name)) return null; coming = true;
    try { made[name] ??= (await all[name]())(o); } catch (e) { console.warn('wonder', e); const why = 'It could not be loaded. Please try again.'; o.tell(why); return why; } finally { coming = false; }
    const late = o.allowed(); if (late) { o.tell(late); return late; } now = made[name]; now.enter(); return null; // something else was begun meanwhile
  }
  document.addEventListener('open-wonder', (e) => open(e.detail));
  return { open, get on() { return !!now?.on; }, tick(dt) { now?.tick(dt); }, late(dt) { now?.late(dt); }, leave() { now?.leave(); } };
}
