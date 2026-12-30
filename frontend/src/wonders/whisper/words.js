// The words of the Whisper City (docs/WHISPER_CITY.md): what can be one, where they hang along the street, and which one stands before. No DOM, no three.js. The server checks all of it again (backend/app/whispers.py).
export const LONG = 64, TEXT_MOST = 40, WORDS_MOST = 6; // metres of street; characters and words of a whisper
export const REACH = 2.6, STEP = 1.25; // metres at which a word is read; from one place to the next, which is on the other side
const SIDES = [-1.25, 1.25], HIGH = [1.75, 2.15, 1.95], WALK = 1.9; // where they hang; metres a second

const UNSEEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, CONTACT = /(?:\d[\s().+-]*){7,}|@\S|\S@|https?:|www\./i;
/** What someone said or wrote as a whisper -> { text } or { why }. What was heard ends in no full stop. */
export function whisper(said) {
  const text = String(said ?? '').replace(UNSEEN, ' ').replace(/\s+/g, ' ').trim().replace(/[.。।]+$/u, '');
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text)) return { why: 'I heard no word. Try again, or write it.' };
  if ([...text].length > TEXT_MOST || text.split(' ').length > WORDS_MOST) return { why: `A whisper is short: up to ${WORDS_MOST} words.` };
  if (CONTACT.test(text)) return { why: 'Please leave no phone number, email or link on the street.' };
  return { text };
}

const num = (v, most) => (Number.isFinite(v) ? Math.max(0, Math.min(most, v)) : 0), line = (v, most) => String(v ?? '').replace(UNSEEN, ' ').slice(0, most);
const one = (w) => ({ id: w.id, text: line(w.text, TEXT_MOST), name: line(w.name, 40) || 'Guest', at: String(w.at ?? ''), spot: num(w.spot, LONG), mine: w.mine === true });
/** What the server sent, checked. */
export const wordsOf = (list) => (Array.isArray(list) ? list : []).filter((w) => w && Number.isInteger(w.id) && typeof w.text === 'string').map((w) => ({ ...one(w), answers: (Array.isArray(w.answers) ? w.answers : []).filter((a) => a && Number.isInteger(a.id)).map(one) }));

/** Where each hangs: at the free place nearest to where it was left. The places are one after the other along the street, by turns on its left and right, so no two are equally far on: each can be walked up to, read, answered and reported. -> [{ w, x, y, s }], along the street. */
export function hang(words) {
  const from = 1, to = LONG - 1, step = Math.min(STEP, (to - from) / Math.max(1, words.length - 1)), n = Math.floor((to - from) / step + 1e-6) + 1, taken = new Set(), out = []; // more than the server ever shows: closer together
  for (const w of [...words].sort((a, b) => a.id - b.id)) { // who came first keeps the place when others come
    let best = -1, least = Infinity; for (let k = 0; k < n; k++) { const d = Math.abs(from + k * step - num(w.spot, LONG)); if (!taken.has(k) && d < least) { best = k; least = d; } }
    taken.add(best); out.push({ w, x: SIDES[best % 2], y: HIGH[best % HIGH.length], s: from + best * step });
  }
  return out.sort((a, b) => a.s - b.s);
}
/** The one that stands before someone at `s`, a step ahead of them; or null. */
export function before(hung, s) { let best = null; for (const h of hung) { const d = Math.abs(h.s - s - 1.5); if (d < REACH && (!best || d < Math.abs(best.s - s - 1.5))) best = h; } return best; }
/** Where to walk for the next one, that way on (1) or back (-1); round the ends it begins again. */
export function next(hung, now, way = 1) { if (!hung.length) return null; const i = hung.indexOf(now); if (i < 0) return hung[way > 0 ? 0 : hung.length - 1]; return hung[(i + way + hung.length) % hung.length]; }

/** Walking along the street. */
export function createWalk() {
  const w = { s: 2, speed: 0, back: false, to: null };
  return Object.assign(w, {
    /** push: 1 on, -1 back, 0: stands, or goes on to where it was sent (to). */
    tick(dt, push = 0) {
      if (push) w.to = null; let want = push; if (!push && w.to !== null) { want = Math.sign(w.to - w.s); if (Math.abs(w.to - w.s) < 0.06) { w.s = w.to; w.to = null; w.speed = want = 0; } }
      const quick = w.to !== null && Math.abs(w.to - w.s) > 6 ? 2.2 : 1, aim = Math.abs(want) * WALK * quick, near = w.to === null ? aim : Math.min(aim, 0.25 + 2.5 * Math.abs(w.to - w.s)); w.speed += (near - w.speed) * (1 - Math.exp(-8 * dt)); if (!want && w.speed < 0.03) w.speed = 0; if (want) w.back = want < 0;
      const was = w.s; w.s += (w.back ? -1 : 1) * w.speed * dt; if (w.to !== null && (w.to - was) * (w.to - w.s) <= 0) { w.s = w.to; w.to = null; w.speed = 0; } if (w.s <= 0 || w.s >= LONG) { w.s = Math.max(0, Math.min(LONG, w.s)); if (want && (w.back ? w.s <= 0 : w.s >= LONG)) w.speed = 0; }
    },
  });
}

/** 'today', 'yesterday', '5 days ago'. */
export function ago(at, now = new Date()) { const t = new Date(at); if (Number.isNaN(t.getTime())) return ''; const day = (d) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000), n = day(now) - day(t); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; }
