// Which activities to suggest (docs/ABIA.md). A plain weighted sum, so that every suggestion can say why it is there.
import { ACTIVITIES } from './events.js';
import { DAY, NEUTRAL } from './learn.js';

export const WEIGHTS = { preference: 0.4, context: 0.2, novelty: 0.15, friends: 0.15, feedback: 0.1 };
export const CURIOUS = 0.1; // the most that not knowing adds, so that now and then something else comes up
export const SURE = 0.25; // below this confidence an estimate is not used
const AGAIN = 14; // days until something done before is as good as new
const HIDE = [7, 14, 28, 56]; // days an activity stays away after it was dismissed once, twice, ... in a row

const unit = (v, otherwise = NEUTRAL) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : otherwise);
const DONE = { walk_completed: 'walk', ride_completed: 'ride', hangout_joined: 'hangout', avatar_customised: 'dressup', pet_interaction: 'pet', place_visited: 'newplace' };
const does = (e) => DONE[e.name] ?? (e.name === 'game_joined' || e.name === 'game_completed' ? e.activity : null);

/** For each activity when it was last done, and until when it stays away. Doing it of one's own will brings it back. */
export function traces(events) {
  const out = {};
  const of = (id) => (out[id] ??= { last: null, no: 0, until: 0 });
  for (const e of events) {
    const id = does(e);
    if (id) { const t = of(id); t.last = e.at; if (e.chosen !== false) { t.no = 0; t.until = 0; } }
    if (e.name === 'suggestion_dismissed') { const t = of(e.activity); t.until = e.at + HIDE[Math.min(t.no, HIDE.length - 1)] * DAY; t.no++; }
  }
  return out;
}

/** 0..1 how much somebody seems to like an activity: from itself, else from what it belongs to, else neutral. */
export function preference(id, known) {
  if (known[id]?.confidence >= SURE) return known[id].estimate;
  const near = ACTIVITIES[id].learns.map((d) => known[d]).filter((p) => p?.confidence >= SURE);
  return near.length ? near.reduce((s, p) => s + p.estimate, 0) / near.length : NEUTRAL;
}

/**
 * offers: [{ id, context, friends }], what can be done now; context and friends (0..1) are what the page knows: how well it fits here, whether anyone is free for it.
 * people: how many there are. known: from learn(); feedback: { id: 0..1 }, what they said themselves. -> the best few: [{ id, label, score, why }]
 */
export function suggest(offers, { known = {}, feedback = {}, events = [], people = 1, now, most = 3 }) {
  const past = traces(events), seen = new Set();
  return offers.filter(({ id }) => {
    const a = Object.hasOwn(ACTIVITIES, id) ? ACTIVITIES[id] : null;
    if (!a || seen.has(id) || people < a.people[0] || people > a.people[1] || feedback[id] === 0 || (past[id]?.until ?? 0) > now) return false;
    seen.add(id); return true;
  }).map(({ id, context, friends }) => {
    const last = past[id]?.last ?? null;
    const parts = { preference: preference(id, known), context: unit(context), novelty: last === null ? 1 : Math.min(1, Math.max(0, now - last) / DAY / AGAIN), friends: unit(friends), feedback: unit(feedback[id]) };
    const score = Object.entries(WEIGHTS).reduce((s, [k, w]) => s + w * parts[k], 0) + CURIOUS * (1 - (known[id]?.confidence ?? 0));
    return { id, label: ACTIVITIES[id].label, score, why: why(parts, last) };
  }).sort((a, b) => b.score - a.score).slice(0, most);
}

/** One plain reason, about this person only and never about anyone else. */
function why(p, last) {
  if (p.feedback === 1) return 'You said you like this';
  if (p.preference >= 0.65) return last === null ? 'Like other things you choose' : 'You often choose this';
  if (last === null) return 'Something you have not tried yet';
  if (p.novelty === 1) return 'You have not done this for a while';
  return 'Possible right now';
}
