// How ABIA learns (docs/ABIA.md). Everything is worked out anew from the events that are kept, so whatever is deleted is gone from what was learned as well.
import { EVENTS, isKey } from './events.js';

export const DAY = 864e5;
export const RATE = 0.15; // how far one clear choice moves an estimate
export const HALF_LIFE = 30; // days after which an observation counts half
export const EVIDENCE = 10; // observations at which one is half sure
export const NEUTRAL = 0.5;
export const RECENT = 7, BEFORE = 30, CHANGE = 0.25; // days, days, and the difference that counts as a change
const ENOUGH = { events: 5, sessions: 3 }; // in each of the two windows
export const NO_CHANGE = ['creative', 'dressup']; // most people make an avatar once: a drop there means nothing

const clamp = (v) => Math.max(0, Math.min(1, v));
export const fade = (days) => 2 ** (-Math.max(0, days) / HALF_LIFE);
export const confidence = (n) => n / (n + EVIDENCE);
export const step = (estimate, seen, quality) => { const a = RATE * clamp(quality); return a * clamp(seen) + (1 - a) * estimate; };

/** Every event as evidence: { key, value, quality, at, session }. since: { key: time }, from when on a key is learned. */
export function evidence(events, since = {}) {
  const places = new Set(), out = [];
  for (const e of events) {
    const fresh = e.name === 'place_visited' && !places.has(e.place);
    if (fresh) places.add(e.place);
    for (const [key, value, quality] of EVENTS[e.name].says(e, { fresh })) if (isKey(key) && e.at >= (since[key] ?? 0)) out.push({ key, value, quality: e.chosen === false ? quality * 0.3 : quality, at: e.at, session: e.session });
  }
  return out;
}

/** key -> { estimate, confidence, seen }. What was never seen is not there: it is unknown, not disliked. */
export function learn(seen, now) {
  const all = {};
  const age = (p, at) => { const k = fade((at - p.at) / DAY); p.estimate = NEUTRAL + (p.estimate - NEUTRAL) * k; p.n *= k; p.at = Math.max(p.at, at); };
  for (const { key, value, quality, at } of seen) {
    const p = (all[key] ??= { estimate: NEUTRAL, n: 0, seen: 0, at });
    age(p, at); p.estimate = step(p.estimate, value, quality); p.n += quality; p.seen++;
  }
  for (const p of Object.values(all)) age(p, now);
  return Object.fromEntries(Object.entries(all).map(([key, p]) => [key, { estimate: p.estimate, confidence: confidence(p.n), seen: p.seen }]));
}

/** What someone chooses lately against what they chose before: [{ key, before, recent }]. A question to ask them, never a reason or a label. */
export function changes(seen, now) {
  const windows = {};
  for (const e of seen) {
    const days = (now - e.at) / DAY, which = days < 0 ? null : days <= RECENT ? 'recent' : days <= RECENT + BEFORE ? 'before' : null;
    if (!which || NO_CHANGE.includes(e.key)) continue;
    const w = ((windows[e.key] ??= {})[which] ??= { sum: 0, weight: 0, events: 0, sessions: new Set() });
    w.sum += e.value * e.quality; w.weight += e.quality; w.events++; w.sessions.add(e.session);
  }
  const enough = (w) => w && w.events >= ENOUGH.events && w.sessions.size >= ENOUGH.sessions;
  return Object.entries(windows).filter(([, w]) => enough(w.recent) && enough(w.before))
    .map(([key, w]) => ({ key, before: w.before.sum / w.before.weight, recent: w.recent.sum / w.recent.weight })).filter((c) => Math.abs(c.recent - c.before) > CHANGE);
}
