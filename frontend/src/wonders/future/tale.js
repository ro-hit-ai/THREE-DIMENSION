// What is said at the Future Gate (docs/FUTURE_GATE.md), where one can land, and what one asks one's future self to remember. No DOM, no three.js.
export const YEAR = 2090;
export const WORLDS = [
  { id: 'clouds', name: 'Cloud City', mission: 'light',
    where: 'Cloud City. We moved up here when the sea came in. You get used to the height.', task: 'The gate has lost its light. Turn the mirrors until the beam reaches the crystal.', how: 'Touch a mirror to turn it.', did: 'There! The whole city saw that.' },
  { id: 'sea', name: 'The Glass Reef', mission: 'song',
    where: 'The Glass Reef, two hundred metres down. The whales come by on Thursdays.', task: 'The gate opens to a song, and only the light-jellyfish still know it. Listen, then touch them in the same order.', how: 'Watch which ones light up, and in what order.', did: 'You have a better ear than I remember.' },
  { id: 'mars', name: 'Red Garden', mission: 'garden',
    where: 'Red Garden, on Mars. That blue dot over there is home. Yes, really.', task: 'The gate runs on the air of these plants, and the dust has dried them out. Water whichever hangs its head, before it wilts.', how: 'Touch a plant when it turns orange.', did: 'Look at that. The first green gate on Mars.' },
];
/** Somewhere, but not where one was the last time. */
export function landing(last = null, r = Math.random) { const list = WORLDS.filter((w) => w.id !== last); return list[Math.min(list.length - 1, Math.floor(r() * list.length))]; }

/** What the older one says when one arrives: [line, line, ...]. kept: { text, at } or null, the promise of the last time. */
export function hello(world, kept = null) {
  const first = kept ? ['There you are again. I have been waiting for this day for a long time.', `Last time you asked me to remember something: “${kept.text}” I never forgot it.`] : [`Don't be afraid. It is me. Well, you. In ${YEAR}.`, 'I remember standing right where you stand now, and staring just like that.'];
  return [...first, `This is ${world.where}`, 'And now the gate has gone dark behind you. It did for me, too. You have to mend it to get home.', world.task];
}
export const farewell = (world) => [world.did, 'The gate is open. Before you go: is there something I should remember for you, all these years?'];
export const answerTo = (text) => (text ? `“${text}” I will keep it. Go now, and live it.` : 'Then surprise me. Go now. You have so much ahead of you.');

export const PROMISE_MOST = 80;
const KEEP = 'future-gate';
/** What is kept, in this browser only: the promise, and where one was the last time. */
export function createMemory(storage = globalThis.localStorage) {
  const read = () => { try { const m = JSON.parse(storage.getItem(KEEP) ?? '{}'); return m && typeof m === 'object' ? m : {}; } catch { return {}; } }, write = (m) => { try { storage.setItem(KEEP, JSON.stringify(m)); return true; } catch { return false; } };
  const tidy = (t) => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, PROMISE_MOST).join('');
  return {
    get promise() { const p = read().promise, text = tidy(p?.text); return text ? { text, at: String(p.at ?? '') } : null; }, get last() { const l = read().last; return WORLDS.some((w) => w.id === l) ? l : null; },
    been(id) { write({ ...read(), last: id }); }, /** '' forgets it. Returns what is kept. */ keep(said, at = new Date().toISOString()) { const text = tidy(said), { promise, ...rest } = read(); write(text ? { ...rest, promise: { text, at } } : rest); return text; },
  };
}
