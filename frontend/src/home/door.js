// The way into one's own place (docs/MY_PLACE.md). Everything behind it is loaded when it is first opened, so the page starts as fast as before.
/** o: what index.js needs; allowed () -> why one cannot go now, or null. */
export function createDoor(o) {
  let place = null, coming = null, away = 0;
  function say(text, stays = false) {
    let p = document.getElementById('place-says'); if (!p) { p = Object.assign(document.createElement('p'), { id: 'place-says' }); p.setAttribute('role', 'status'); p.style.cssText = 'position:fixed;z-index:14;left:50%;top:76px;transform:translateX(-50%);margin:0;padding:9px 16px;border-radius:99px;background:var(--surface);border:1px solid var(--line);max-width:calc(100% - 24px);text-align:center'; document.body.append(p); }
    p.textContent = text; p.hidden = !text; clearTimeout(away); if (text && !stays) away = setTimeout(() => { p.hidden = true; }, 4000);
  }
  async function open() {
    const no = o.allowed(); if (no) { say(no); return; }
    if (place?.on || coming) return;
    say('Opening the door…', true);
    try { coming = place ?? import('./index.js').then((m) => m.initPlace(o)); place = await coming; } catch { say('Your place could not be loaded. Please try again.'); return; } finally { coming = null; }
    const now = o.allowed(); if (now) { say(now); return; } // something else was begun meanwhile
    say('One moment…', true); await new Promise((go) => setTimeout(go, 30)); // these words are drawn first
    try { place.enter(); say(''); } catch (e) { console.warn('my place', e); place.leave(); say('Your place could not be opened. Please try again.'); }
  }
  document.addEventListener('my-place', open);
  return { open, get on() { return !!place?.on; }, tick(dt) { place?.tick(dt); }, leave() { place?.leave(); } };
}
