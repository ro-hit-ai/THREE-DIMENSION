// The way into a story (docs/STORY.md). Everything behind it is loaded when it is first opened, so the page starts as fast as before.
/** o: what index.js needs; allowed () -> why one cannot go now, or null; tell (words) shows them for a moment */
export function createStoryDoor(o) {
  let story = null, coming = null;
  /** how: { from } to try a scene, or { friend } (play). -> null, or why not. */
  async function open(how = {}) {
    const no = o.allowed(); if (no) { if (!how.friend) o.tell(no); return no; }
    if (story?.on || coming) return null;
    try { coming = story ?? import('./index.js').then((m) => m.initStory(o)); story = await coming; } catch (e) { console.warn('story', e); const why = 'The story could not be loaded. Please try again.'; if (!how.friend) o.tell(why); return why; } finally { coming = null; }
    const now = o.allowed(); if (now) { if (!how.friend) o.tell(now); return now; } // something else was begun meanwhile
    story.enter(how); return null;
  }
  document.addEventListener('open-story', () => open());
  const ask = import.meta.env?.DEV ? new URLSearchParams(location.search) : null, name = ask?.get('story'); // ?story=noor&in=last-roar&take=lamp&way=storm: only while developing
  if (name) setTimeout(() => open({ from: { name, story: ask.get('in'), picks: Object.fromEntries(['take', 'way', 'fate'].filter((k) => ask.has(k)).map((k) => [k, ask.get(k)])) } }), 1500);
  if (import.meta.env?.DEV) globalThis.__play = (friend) => open({ friend }); // for tries by a script
  return {
    /** friend: { code of their invitation or null, with, name, photo, invite (code, title) -> whether it went, back () to the chat } */
    play: (friend) => open({ friend }),
    /** After everybody has moved, before the picture. */
    late(dt) { story?.late(dt); }, open, get on() { return !!story?.on; }, get page() { return story; }, tick(dt) { story?.tick(dt); }, leave() { story?.leave(); },
  };
}
