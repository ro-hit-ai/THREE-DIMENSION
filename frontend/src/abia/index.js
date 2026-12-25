// ABIA: learns, in this browser only, which activities somebody likes, and suggests some (docs/ABIA.md). Off until they turn it on. Nothing here sends anything
// anywhere, and nothing here may ever get in the way of the page: a call that cannot be done answers false or an empty list and does not throw.
import { ACTIVITIES, DIMENSIONS, EVENTS, clean, isKey, label } from './events.js';
import { DAY, changes, evidence, learn } from './learn.js';
import { SURE, suggest } from './suggest.js';

export const KEEP_DAYS = 90, MOST = 600; // events are kept for so long, and so many
const VISIT = 30 * 60e3; // so long without an event, and the next one belongs to a new visit
const ASK_AGAIN = 30 * DAY; // a change they said no to is not asked about again before
const MODES = ['off', 'on', 'paused']; // paused: suggestions go on, learning does not
const empty = () => ({ v: 1, mode: 'off', events: [], said: {}, since: {}, asked: {} });

/** What was kept, checked: anything odd in it is left out. */
function read(text) {
  let s; try { s = JSON.parse(text); } catch { return empty(); }
  if (!s || s.v !== 1 || !MODES.includes(s.mode)) return empty();
  const numbers = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => isKey(k) && Number.isFinite(v) && ok(v)));
  const events = (Array.isArray(s.events) ? s.events : []).flatMap((e) => { const { at, session, ...rest } = e ?? {}, c = clean(rest); return c && Number.isFinite(at) && Number.isInteger(session) ? [{ ...c, at, session }] : []; });
  return { v: 1, mode: s.mode, events, said: numbers(s.said, (v) => v >= 0 && v <= 1), since: numbers(s.since, () => true), asked: numbers(s.asked, () => true) };
}

/** storage: like localStorage; owner: the id of the profile here, so that two people at one computer do not learn from each other; now () -> milliseconds. */
export function createAbia({ storage, owner = '', now = Date.now }) {
  const place = `abia:${owner}`;
  // Read anew each time: the page may be open in two tabs. What is too old is gone for every use, and from the storage with the next change.
  const load = () => { let t = null; try { t = storage.getItem(place); } catch { /* blocked */ } const s = t ? read(t) : empty(), from = now() - KEEP_DAYS * DAY; s.events = s.events.filter((e) => e.at > from).sort((a, b) => a.at - b.at).slice(-MOST); return s; };
  const save = (s) => { try { storage.setItem(place, JSON.stringify(s)); return true; } catch { return false; } };
  const change = (fn) => { const s = load(); return fn(s) === false ? false : save(s); };
  const seen = (s) => evidence(s.events, s.since);
  /** What is learned, with what they said themselves in its place where they did. */
  const known = (s) => { const k = learn(seen(s), now()); for (const [key, v] of Object.entries(s.said)) k[key] = { estimate: v, confidence: 1, seen: k[key]?.seen ?? 0 }; return k; };
  const feedback = (s) => { const f = {}; for (const e of s.events) if (e.name === 'feedback_given' && e.at >= (s.since[e.activity] ?? 0)) f[e.activity] = e.liked === 0 ? 0.1 : e.liked; for (const id of Object.keys(ACTIVITIES)) if (id in s.said) f[id] = s.said[id]; return f; }; // "not today" is no "never": only what they set to 0 themselves stays away

  return {
    get mode() { return load().mode; },
    setMode(mode) { return MODES.includes(mode) && change((s) => { s.mode = mode; }); },
    /** Something they did. false: learning is off, or it is not on the list. */
    record(event) {
      const e = clean(event); if (!e) return false;
      return change((s) => {
        if (s.mode !== 'on') return false;
        const at = now(), last = s.events.at(-1), session = !last ? 1 : at - last.at > VISIT ? last.session + 1 : last.session, once = EVENTS[e.name].once;
        if (once && s.events.some((x) => x.session === session && x.name === e.name && x[once] === e[once])) return false;
        s.events.push({ ...e, at, session }); if (s.events.length > MOST) s.events.shift();
      });
    },
    /** What to suggest now; offers and people as in suggest.js. While it is off everybody gets the same, neutral list. */
    suggestions(offers, { people = 1, most = 3 } = {}) {
      const s = load(), list = Array.isArray(offers) ? offers.filter((o) => o && typeof o === 'object') : [];
      return s.mode === 'off' ? suggest(list, { people, most, now: now() }) : suggest(list, { known: known(s), feedback: feedback(s), events: s.events, people, most, now: now() });
    },
    /** All that is learned, for them to see: [{ key, label, activity, value, confidence, sure, seen, said }]; value null: not known yet. */
    learned() {
      const s = load(), k = known(s);
      return [...Object.keys(DIMENSIONS), ...Object.keys(ACTIVITIES)].map((key) => ({ key, label: label(key), activity: key in ACTIVITIES, value: k[key]?.estimate ?? null, confidence: k[key]?.confidence ?? 0, sure: (k[key]?.confidence ?? 0) >= SURE, seen: k[key]?.seen ?? 0, said: key in s.said }));
    },
    /** The events themselves, newest first. */
    history() { return load().events.map(({ session, ...e }) => e).reverse(); },
    /** They know better: value 0..1 stands from now on, whatever is seen; null: learn it again. While it is off nothing is kept. */
    correct(key, value) { return isKey(key) && (value === null || (typeof value === 'number' && value >= 0 && value <= 1)) && change((s) => { if (s.mode === 'off') return false; if (value === null) delete s.said[key]; else s.said[key] = value; }); },
    /** Changes to ask them about: [{ key, label, before, recent }]. Nothing follows from one until they answer. */
    changes() { const s = load(); return s.mode === 'on' ? changes(seen(s), now()).filter((c) => !(c.key in s.said) && now() - (s.asked[c.key] ?? -Infinity) > ASK_AGAIN).map((c) => ({ ...c, label: label(c.key) })) : []; },
    /** true: yes, that changed, so what was before the last week no longer counts; false: no, leave it. */
    answerChange(key, yes) { return isKey(key) && typeof yes === 'boolean' && change((s) => { s.asked[key] = now(); if (yes) s.since[key] = now() - 7 * DAY; }); },
    /** Forgets what is learned about one thing, or with no key all of it. The events of one thing also tell of others, so they stay until all is reset. */
    reset(key) { if (key === undefined) return change((s) => { Object.assign(s, empty(), { mode: s.mode }); }); return isKey(key) && change((s) => { delete s.said[key]; delete s.asked[key]; s.since[key] = now() + 1; }); },
    /** Deletes everything, and turns it off. */
    forget() { try { storage.removeItem(place); return true; } catch { return false; } },
  };
}
