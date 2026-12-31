// The way into the wonders (docs/GRAVITY_RING.md, docs/WHISPER_CITY.md, docs/SECOND_SHADOW.md, docs/MEMORY_JAR.md, docs/HEARTBEAT_DOOR.md, docs/FUTURE_SELF.md, docs/SPELL_ACADEMY.md, docs/ZOMBIE_FRONTIER.md): small worlds with one strange rule each. Everything behind the door is loaded when it is first opened.
import { icon } from '../ui/icons.js';

const ALL = { gravity: () => import('./gravity/index.js').then((m) => m.initGravity), whisper: () => import('./whisper/index.js').then((m) => m.initWhisper), shadow: () => import('./shadow/index.js').then((m) => m.initShadow), jar: () => import('./jar/index.js').then((m) => m.initJar), heart: () => import('./heart/index.js').then((m) => m.initHeart), future: () => import('./future/index.js').then((m) => m.initFuture), spells: () => import('./spells/index.js').then((m) => m.initSpells), frontier: () => import('./frontier/index.js').then((m) => m.initFrontier) };
/** What the list says of each. */
export const WONDERS = [
  { id: 'gravity', icon: 'orbit', title: 'The Gravity Ring', says: 'Down is where you point' },
  { id: 'whisper', icon: 'whisper', title: 'The Whisper City', says: 'Whisper a word, and it floats down the street' },
  { id: 'shadow', icon: 'shadow', title: 'The Second Shadow', says: 'Your shadow stops copying you. Catch it' },
  { id: 'jar', icon: 'jar', title: 'The Memory Jar', says: 'Small 3D moments in a glass. Walk inside one' },
  { id: 'heart', icon: 'heart', title: 'The Heartbeat Door', says: 'It opens only when your heart is calm' },
  { id: 'future', icon: 'portal', title: 'Your Future Self', says: 'A portal to the future, where an older you has a mission' },
  { id: 'spells', icon: 'wand', title: 'The Lantern Academy', says: 'A school of magic. Only the right spell opens each door' },
  { id: 'frontier', icon: 'hat', title: 'The Dustwater Frontier', says: 'Hold a cowboy town against the dead until dawn, with friends' },
];

/** The list one chooses from; pick (id) */
function createList(pick) {
  const box = Object.assign(document.createElement('dialog'), { id: 'wonders' }), close = Object.assign(document.createElement('button'), { type: 'button', className: 'wonders-close', textContent: 'Close' }), head = Object.assign(document.createElement('h2'), { id: 'wonders-title', textContent: 'Wonders' }); box.setAttribute('aria-labelledby', head.id);
  const list = WONDERS.map((w) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'wonder' }), words = document.createElement('span'); words.append(Object.assign(document.createElement('strong'), { textContent: w.title }), Object.assign(document.createElement('small'), { textContent: w.says })); b.append(icon(w.icon), words); b.addEventListener('click', () => { box.close(); pick(w.id); }); return b; });
  const top = Object.assign(document.createElement('div'), { className: 'wonders-head' }), all = Object.assign(document.createElement('div'), { className: 'wonders-list' }); top.append(head, close); all.append(...list); // Close at the top: with many worlds the list scrolls, and it is always in reach
  close.addEventListener('click', () => box.close()); box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); box.append(top, all); document.body.append(box); return () => box.showModal();
}

/** o: what the pages need; allowed () -> why one cannot go now, or null; tell (words) shows them for a moment */
export function createWonders(o, all = ALL, list = createList) {
  const made = {}; let now = null, coming = false, show = null;
  async function open(name) {
    const no = o.allowed(); if (no) { o.tell(no); return no; } if (now?.on || coming || !Object.hasOwn(all, name)) return null; coming = true;
    try { made[name] ??= (await all[name]())(o); } catch (e) { console.warn('wonder', e); const why = 'It could not be loaded. Please try again.'; o.tell(why); return why; } finally { coming = false; }
    const late = o.allowed(); if (late) { o.tell(late); return late; } now = made[name]; now.enter(); return null; // something else was begun meanwhile
  }
  function choose() { if (!now?.on) (show ??= list(open))(); }
  document.addEventListener('open-wonder', (e) => (e.detail ? open(e.detail) : choose()));
  return { open, choose, get on() { return !!now?.on; }, tick(dt) { now?.tick(dt); }, late(dt) { now?.late(dt); }, leave() { now?.leave(); } };
}
