// Meet your future self (docs/FUTURE_SELF.md): where the portal takes one, what the older one asks for, where the things lie, and what follows what. No DOM, no three.js.
import { seeded } from '../../places/kit.js';

export const PLATE = 8.2, NEAR = 1.25, PORTAL = [-5.9, 1.8], ELDER = [0, -3.4]; // metres: how far from the middle one can walk; how near a thing must be to be taken; where the portal (to one side, so that it is never between the camera and oneself) and the older one stand
/** A point k metres from the portal towards the middle: where one steps out. */
export const outOf = (k) => { const l = Math.hypot(...PORTAL); return [+(PORTAL[0] * (1 - k / l)).toFixed(3), +(PORTAL[1] * (1 - k / l)).toFixed(3)]; };
export const SPOTS = 3, ARRIVE = 3, OUT = 4.6; // things to find on each visit; seconds of stepping out of the portal, and how far from it

/** The places of the future the portal opens on: one of them, by chance, each time. tone: the colours of the sky, the floor and the towers. */
export const PLACES = [
  { id: 'sky', year: 2090, name: 'the Sky Street', says: 'A street that floats over the clouds, in 2090.', air: { haze: '#42385c', dark: '#10142a', bright: '#8088b8', clear: 250, moon: 1 }, floor: '#4a4668', rim: '#ffc77c', towers: ['#3a3558', '#2f3a5c', '#443453', '#33405a'], neon: ['#ff8fb8', '#8fd8ff', '#ffd27a'], props: 'lamps' },
  { id: 'garden', year: 2071, name: 'the Garden Terrace', says: 'A terrace of trees high over the clouds, in 2071, at dusk.', air: { haze: '#6a4a5a', dark: '#23182a', bright: '#c89aa0', clear: 210, moon: 0.7 }, floor: '#5a5048', rim: '#ffd9a0', towers: ['#4a3d48', '#3f4a3c', '#55424a', '#3c4652'], neon: ['#ffcf8a', '#b8f0a0', '#ffb0c8'], props: 'trees' },
  { id: 'harbour', year: 2112, name: 'the Glass Harbour', says: 'A harbour for flying ships, made of glass, in 2112.', air: { haze: '#2d4a5c', dark: '#08161f', bright: '#6ea4b8', clear: 260, moon: 0.9 }, floor: '#35506a', rim: '#9ef2ff', towers: ['#29435a', '#2c3f52', '#34506a', '#233a4c'], neon: ['#9ef2ff', '#b8a2ff', '#8ff0cf'], props: 'masts' },
];

/** What the older one asks for. Each thing has a word for when it is found; the end is what they say when all is brought. */
export const MISSIONS = [
  { id: 'letters', ask: 'When I was you, I wrote three letters and never sent them. They blew away over this place. Will you find them for me?', things: [['A letter to an old friend', 'It says: I miss our long walks.'], ['A letter of thanks', 'To a teacher who once believed in us.'], ['A letter to myself', 'It says: be patient. It all comes right.']], end: 'Now I can send them, at last. Some things are never too late.' },
  { id: 'seeds', ask: 'We once planted a tree, you and I. Its last three seeds fell somewhere here. Bring them, and it will grow again.', things: [['A gold seed', 'It is warm, as if it slept in the sun.'], ['A green seed', 'A tiny leaf already peeks out.'], ['A blue seed', 'It hums, very quietly.']], end: 'Thank you. When you are as old as I am, sit under it. I always do.' },
  { id: 'notes', ask: 'There is a song we used to hum. I have forgotten three of its notes. They are hiding here as little lights. Catch them for me?', things: [['The low note', 'It sounds like a cello far away.'], ['The middle note', 'It sounds like laughing.'], ['The high note', 'It sounds like the first morning of a holiday.']], end: 'There it is again, our song. Keep humming it. Do not let it go quiet as I did.' },
  { id: 'lamps', ask: 'Three lamps of this place have gone out. They only light for someone who is still young. Will you light them?', things: [['The lamp of courage', 'It flickers, then burns bright.'], ['The lamp of kindness', 'It glows soft and pink.'], ['The lamp of wonder', 'It sparkles like a sky of stars.']], end: 'Look how it shines. You did that. Remember it, the next time you feel small.' },
];

/** What the older one says on meeting, one line after another. year: of the place; now: the year one comes from. */
export const greeting = (place, now = new Date().getFullYear()) => [
  `Oh. It is you. I knew you would come through that portal one day: I remember it, from when I was you.`,
  `This is ${place.name}. It is ${place.year}, and I am you, ${Math.max(1, place.year - now)} years from now.`,
  'Do not worry. The portal waits for you. But first, I need a little help.',
];
export const PARTING = ['The portal is open again. Go on home.', 'And one more thing: you are doing better than you think.'];

/** Where the things lie: round the middle, never in each other's way, nor at the portal or by the older one. */
export function spotsOf(r, n = SPOTS) {
  const out = []; for (let tries = 0; out.length < n && tries < 400; tries++) {
    const a = r() * Math.PI * 2, d = 3 + (PLATE - 4.2) * Math.sqrt(r()), x = d * Math.sin(a), z = d * Math.cos(a), far = (p) => Math.hypot(p[0] - x, p[1] - z);
    if (far(PORTAL) > 2.6 && far(ELDER) > 2.4 && [1.8, OUT].every((k) => Math.hypot(x - outOf(k)[0], z - outOf(k)[1]) > 2) && out.every((p) => far(p) > 3)) out.push([+x.toFixed(2), +z.toFixed(2)]);
  }
  return out;
}

/** A visit: which place, which mission, where. seed: a number, or by chance. */
export function pickVisit(seed = Math.floor(Math.random() * 1e9)) {
  const r = seeded(seed >>> 0 || 1); r(); const place = PLACES[Math.floor(r() * PLACES.length)], mission = MISSIONS[Math.floor(r() * MISSIONS.length)], spots = spotsOf(r);
  return { seed, place, mission, things: mission.things.map(([name, found], i) => ({ name, found, at: spots[i], taken: false })) };
}

/** The phases: 'arrive' (through the portal), 'meet' (walk to the older one), 'talk', 'search', 'bring' (all found: back to them), 'part' (their last words), 'home' (to the portal), 'done'.
 * on: { phase (name), found (thing), heard (line) }; lines are given to `talk` and `part`, one at a time with next(). */
export function createVisit(visit, on = {}) {
  const v = { phase: 'arrive', time: 0, lines: [], line: 0, ...visit }, tell = (what, ...a) => on[what]?.(...a), to = (p) => { v.phase = p; v.time = 0; tell('phase', p); };
  const near = (at, x, z, d = NEAR) => Math.hypot(at[0] - x, at[1] - z) < d;
  return Object.defineProperties(v, Object.getOwnPropertyDescriptors({
    get left() { return v.things.filter((t) => !t.taken).length; },
    get says() { return v.lines[v.line] ?? ''; },
    /** Where one should go now, [x, z], or null. */
    get goal() { if (v.phase === 'meet' || v.phase === 'bring') return [ELDER[0], ELDER[1] + 1.2]; if (v.phase === 'search') { return v.things.find((t) => !t.taken)?.at ?? null; } if (v.phase === 'home') return PORTAL; return null; },
    /** The next line of what is said; after the last one, the next phase. */
    next() {
      if (v.phase !== 'talk' && v.phase !== 'part') return; if (v.line + 1 < v.lines.length) { v.line++; tell('heard', v.says); return; }
      if (v.phase === 'talk') to('search'); else to('home');
    },
    /** Every frame; x, z: where one stands. */
    tick(dt, x, z) {
      v.time += dt;
      if (v.phase === 'arrive' && v.time > ARRIVE) to('meet');
      else if ((v.phase === 'meet' || v.phase === 'bring') && near([ELDER[0], ELDER[1] + 0.6], x, z, 1.9)) { const was = v.phase; v.lines = was === 'meet' ? [...greeting(v.place), v.mission.ask] : [v.mission.end, ...PARTING]; v.line = 0; to(was === 'meet' ? 'talk' : 'part'); tell('heard', v.says); }
      else if (v.phase === 'search') { for (const t of v.things) if (!t.taken && near(t.at, x, z)) { t.taken = true; tell('found', t); } if (!v.left) to('bring'); }
      else if (v.phase === 'home' && near(PORTAL, x, z, 1.1)) to('done');
    },
  }));
}
