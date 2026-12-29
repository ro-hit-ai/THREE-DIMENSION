// The rules of a story (docs/STORY.md): scenes one after the other, in each something to do and something to choose, alone or for two. The words and scenes themselves are data (lastCircus.js).
// No DOM and no three.js, so the tests play whole stories, and two pages against each other. What arrives from the other page is checked here.
//
// For two, one page leads: it alone says how far the story is. The other one sends what it found and what it wants, again and again until it is heard, so a lost message does no harm.
// How far one has read is one's own: nobody turns the page for the other. The next scene waits until both have read to the end, but not for ever.

export const AGAIN = 2, PAUSE = 2.5, TALK = 45, LONE = 60, SLOW = 60; // seconds: all is said again; before the next scene; to agree when both want something else; until one voice is enough; how long the next scene waits for a slow reader

/** Whether a condition holds. when: { choice: option } of choices made before; nothing: always. */
export const holds = (when, picks) => Object.entries(when ?? {}).every(([k, v]) => picks[k] === v);
const first = (list, picks) => list.find((x) => holds(x.when, picks));
/** The lines, options and so on that count after these choices; a plain text counts always. */
export const those = (list, picks) => (list ?? []).filter((x) => typeof x === 'string' || holds(x.when, picks));
/** How many of a scene's things have to be found. need: a number, or [{ when, n }, …]. */
export const needs = (task, picks) => (!task ? 0 : typeof task.need === 'number' ? task.need : first(task.need, picks).n);
const nextOf = (scene, picks) => (typeof scene.next === 'string' ? scene.next : first(scene.next, picks).go);

/**
 * @param story { id, first, scenes: { name: { place, says, task?: { kind, ids, need }, choice?: { id, ask, options }, next | end } } }
 * @param from { name, picks }: begins in the middle, for trying a scene
 * @param leader whether this page says how far it is (alone: true); two: whether somebody else plays along
 * @param send (data) to the other page; onScene (name): it has just begun, also the first one; onFound (id, who); onPick (choice, option, how), how: 'both' | 'one' | 'coin'
 */
export function createTale({ story, send = () => {}, leader = true, two = false, from = null, onChange = () => {}, onScene = () => {}, onFound = () => {}, onPick = () => {}, random = Math.random }) {
  let name = from?.name ?? story.first, n = 0, read = 0, wait = 0, rest = 0, clock = 0, found = [], picks = { ...from?.picks }, votes = { me: null, them: null }, theyRead = false, shown = false, told = false; // theyRead: the other one is through with this scene's words; shown: something is being shown here; told: what we said about that last
  const scene = () => story.scenes[name], task = () => scene().task, choice = () => scene().choice;
  const options = () => (choice() ? those(choice().options, picks) : []), may = (o) => options().some((x) => x.id === o);
  const worked = () => found.length >= needs(task(), picks), chosen = () => !choice() || Object.hasOwn(picks, choice().id);
  const done = () => !shown && read >= those(scene().says, picks).length;
  const say = () => { wait = AGAIN; told = done(); if (two) send({ tale: leader ? { n, name, found, picks, vote: votes.me } : { n, found, vote: votes.me, read: told } }); };
  const slow = () => two && !theyRead && rest >= PAUSE && rest < SLOW; // everything is done here, only the other one still reads
  function enter(to, at) { name = to; n = at; read = rest = clock = 0; theyRead = false; found = []; votes = { me: null, them: null }; onScene(name); }
  function find(id, who) { if (!task()?.ids.includes(id) || found.includes(id) || worked()) return false; found = [...found, id]; onFound(id, who); return true; }
  function pick(option, how) { picks = { ...picks, [choice().id]: option }; onPick(choice().id, option, how); }
  /** The leading page: does what was chosen count now? */
  function count() {
    if (!leader || !choice() || chosen() || !worked()) return;
    const { me, them } = votes;
    if (!two ? me : me && me === them) pick(me, two ? 'both' : 'one');
    else if (two && me && them && clock >= TALK) pick(random() < 0.5 ? me : them, 'coin'); else if (two && (me || them) && !(me && them) && clock >= LONE) pick(me ?? them, 'one');
  }
  onScene(name);
  return {
    get scene() { return name; }, get place() { return scene().place; }, get picks() { return picks; }, get found() { return found; }, get votes() { return votes; }, get two() { return two; }, get end() { return scene().end ?? null; },
    /** What the page shows: one line to read, then what to do, then what to choose, then a moment's rest. */
    get now() {
      const lines = those(scene().says, picks);
      if (read < lines.length) { const l = lines[read]; return { step: 'read', by: l.by ?? null, text: l.text ?? l, cue: l.cue ?? null, left: lines.length - read - 1 }; }
      if (scene().end) return { step: 'end', end: scene().end };
      if (!worked()) return { step: 'do', kind: task().kind, ask: task().ask, found: found.length, need: needs(task(), picks) };
      if (!chosen()) return { step: 'choose', ask: choice().ask, options: options(), ...votes, split: !!(votes.me && votes.them && votes.me !== votes.them), left: Math.max(0, Math.ceil(TALK - clock)) };
      return { step: 'rest', slow: slow() };
    },
    /** The next line. */
    next() { if (read < those(scene().says, picks).length) { read++; onChange(); } },
    /** Something of the scene was found or lit. */
    find(id) { if (!find(id, 'me')) return; say(); onChange(); },
    vote(option) { if (!worked() || chosen() || !may(option)) return; if (votes.them === null || votes.me === null) clock = 0; votes = { ...votes, me: option }; count(); say(); onChange(); },
    /** The other one has gone: the story goes on alone, from here. */
    left() { if (!two) return; two = false; leader = true; votes = { ...votes, them: null }; count(); onChange(); },
    take(data) {
      const t = data?.tale; if (!two || !t || typeof t !== 'object' || !Number.isInteger(t.n) || t.n < 0 || t.n > 99 || !Array.isArray(t.found) || t.found.length > 40) return;
      let news = false;
      if (!leader && t.n >= n && Object.hasOwn(story.scenes, t.name) && t.picks && typeof t.picks === 'object') {
        const known = allPicks(story), now = Object.fromEntries(Object.entries(t.picks).filter(([k, v]) => known[k]?.includes(v)));
        for (const [k, v] of Object.entries(now)) if (picks[k] !== v) { picks = { ...picks, [k]: v }; onPick(k, v, 'both'); news = true; }
        if (t.n > n) { enter(t.name, t.n); news = true; }
      }
      if (t.n !== n) { if (news) onChange(); return; } // of a scene that is over, or not ours yet
      if (leader) theyRead = t.read !== false; // a page from before this was told does not say it: then nobody waits
      for (const id of t.found) if (find(id, 'them')) news = true;
      if ((t.vote === null || may(t.vote)) && t.vote !== votes.them && !chosen()) { if (votes.them === null) clock = 0; votes = { ...votes, them: t.vote }; news = true; }
      count(); if (news) { if (leader) say(); onChange(); }
    },
    /** Every frame. here: the other one is in the room; still: something is being shown, so the next scene waits. */
    tick(dt, { here = true, still = false } = {}) {
      shown = still; if (two && here && ((wait -= dt) <= 0 || (!leader && done() !== told))) say();
      if (scene().end) return;
      const before = Math.ceil(clock); clock += dt; const had = picks; count(); if (picks !== had) { say(); onChange(); } else if (votes.me && votes.them && Math.ceil(clock) !== before) onChange();
      if (!leader || !worked() || !chosen() || read < those(scene().says, picks).length || still) return;
      const waited = slow(); rest += dt; if (here && slow()) { if (!waited) onChange(); return; }
      if (rest >= PAUSE) { enter(nextOf(scene(), picks), n + 1); say(); onChange(); }
    },
  };
}

const allPicks = (story) => Object.fromEntries(Object.values(story.scenes).filter((s) => s.choice).map((s) => [s.choice.id, s.choice.options.map((o) => o.id)]));

/** Every way through a story: [{ picks, path: [scene names], end }]. For the tests, and for "two of four endings found". */
export function waysThrough(story) {
  const out = [];
  (function go(name, picks, path) {
    const s = story.scenes[name]; path = [...path, name]; if (path.length > 40) throw new Error(`${story.id} goes in circles: ${path.join(' ')}`);
    if (s.end) { out.push({ picks, path, end: s.end }); return; }
    for (const p of s.choice ? those(s.choice.options, picks).map((o) => ({ ...picks, [s.choice.id]: o.id })) : [picks]) go(nextOf(s, p), p, path);
  })(story.first, {}, []);
  return out;
}
