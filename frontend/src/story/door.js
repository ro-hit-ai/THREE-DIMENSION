// The way into a story (docs/STORY.md). Everything behind it is loaded when it is first opened, so the page starts as fast as before.
/** o: what index.js needs; allowed () -> why one cannot go now, or null; tell (words) shows them for a moment */
export function createStoryDoor(o) {
  let story = null, coming = null;
  async function open(from = null) {
    const no = o.allowed(); if (no) { o.tell(no); return; }
    if (story?.on || coming) return;
    try { coming = story ?? import('./index.js').then((m) => m.initStory(o)); story = await coming; } catch (e) { console.warn('story', e); o.tell('The story could not be loaded. Please try again.'); return; } finally { coming = null; }
    const now = o.allowed(); if (now) { o.tell(now); return; } // something else was begun meanwhile
    story.enter(from);
  }
  document.addEventListener('open-story', () => open());
  const ask = import.meta.env?.DEV ? new URLSearchParams(location.search) : null, name = ask?.get('story'); // ?story=noor&take=lamp&way=storm: only while developing
  if (name) setTimeout(() => open({ name, picks: Object.fromEntries(['take', 'way', 'fate'].filter((k) => ask.has(k)).map((k) => [k, ask.get(k)])) }), 1500);
  return { open, get on() { return !!story?.on; }, get page() { return story; }, tick(dt) { story?.tick(dt); }, leave() { story?.leave(); } };
}
