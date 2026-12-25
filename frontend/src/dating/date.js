// A date in a live room (docs/DATING_DATE.md): what both pages share (the place, the game, whose turn it is), and the cards. Either page may change
// it; the newest change wins, the same way on both. No DOM and no network here, so the tests play two pages against each other.

/** id, name, sign. candle and mountains are only for dates (party.js DATE_PLACES), the others are Style's backdrops. */
export const PLACES = [['candle', 'Candlelight', 'candle'], ['rooftop', 'Rooftop', 'city'], ['sunset', 'Sunset', 'sunset'], ['beach', 'Beach', 'beach'], ['mountains', 'Mountains', 'mountains'], ['festival', 'Festival', 'lantern'],
  ['forest', 'Forest', 'tree'], ['space', 'Stars', 'stars'], ['disco', 'Disco', 'music']];
export const GAMES = [['cards', 'Question cards'], ['pair', 'This or that'], ['guess', 'Guess me']];

export const QUESTIONS = [
  'What made you laugh this week?', 'What is a small thing that makes your day better?', 'Which food could you eat every day?', 'What did you want to be when you were ten?',
  'What is the best trip you have been on?', 'Which song takes you straight back to a moment?', 'What are you surprisingly good at?', 'What are you surprisingly bad at?',
  'What would you do with a free day tomorrow?', 'Who do you call first with good news?', 'What is a tradition you love?', 'Which film do you know by heart?',
  'What would your friends say about you?', 'What have you changed your mind about?', 'What is something you are proud of?', 'What are you looking forward to?',
  'What does a good Sunday look like?', 'What is the kindest thing someone did for you?', 'If you could learn anything overnight, what would it be?', 'Which place feels like home?',
  'What is worth getting up early for?', 'What makes you feel understood?', 'What do you do when you have had a bad day?', 'What is your most useless talent? Show it if you can.',
  'What is a question you like being asked?', 'Which book, series or film changed how you see something?', 'What would you cook for me?', 'What is the bravest thing you have done?',
  'What do you never get tired of talking about?', 'What are you grateful for right now?', 'Tell the story of your name.', 'What would you put in a time capsule?',
  'What is your favourite thing about your city?', 'What little rule do you live by?', 'What has a friend taught you?', 'What would make next year a good one?',
];
export const PAIRS = [
  ['Mountains', 'Sea'], ['Tea', 'Coffee'], ['Early bird', 'Night owl'], ['Cook at home', 'Eat out'], ['Window seat', 'Aisle seat'], ['Call', 'Text'], ['Sweet', 'Spicy'],
  ['City', 'Village'], ['Book', 'Film'], ['Plan it all', 'See what happens'], ['Dance', 'Watch others dance'], ['Rain', 'Sunshine'], ['Cats', 'Dogs'], ['Museum', 'Market'],
  ['Biryani', 'Dosa'], ['Train', 'Plane'], ['Past', 'Future'], ['Board games', 'Karaoke'], ['Give surprises', 'Get surprises'], ['Big party', 'Dinner for four'],
  ['Hills in winter', 'Beach in summer'], ['Sing in the shower', 'Hum all day'], ['Photo of everything', 'Just remember it'], ['Street food', 'Fine dining'],
];

/** How long the two were together, and how long each talked (seconds). Only the sums are kept, never what was said. */
export function createMeter() {
  const sum = { seconds: 0, mine: 0, theirs: 0 };
  return {
    /** dt seconds have passed; together: both are there; speaker: 'me', the other's id, or null. A page that slept counts for two seconds at most. */
    tick(dt, together, speaker) {
      if (!together || !(dt > 0)) return;
      const t = Math.min(dt, 2);
      sum.seconds += t;
      if (speaker) sum[speaker === 'me' ? 'mine' : 'theirs'] += t;
    },
    get total() { return { seconds: Math.round(sum.seconds), mine: Math.round(sum.mine), theirs: Math.round(sum.theirs) }; },
  };
}

const whole = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const known = (list, id) => (list.some(([x]) => x === id) ? id : null);

/** 0..n-1 in an order that is the same on both pages for the same seed. */
export function shuffled(n, seed) {
  const out = Array.from({ length: n }, (_, i) => i);
  let a = seed >>> 0;
  for (let i = n - 1; i > 0; i--) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; const j = Math.floor((a / 4294967296) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** What the other page says it shares, checked; null when it is not right. */
export function cleanShared(s) {
  if (!s || typeof s !== 'object') return null;
  const rev = whole(s.rev, 1e9), seed = whole(s.seed, 4294967295), place = known(PLACES, s.place), game = known(GAMES, s.game);
  const turn = {};
  for (const [g] of GAMES) { turn[g] = whole(s.turn?.[g], 1e6); if (turn[g] === null) return null; }
  return rev === null || seed === null || !place || !game ? null : { rev, seed, place, game, turn };
}

/**
 * @param me () -> our id in the room, them () -> theirs (null: not here); send (data) to the other page; onChange () when something to show changed
 * @param place where it begins (the same on both pages); seed for the order of the cards; onAgree (game) when a pick turned out the same on both sides, once a round
 */
export function createDate({ me, them, send, onChange = () => {}, onAgree = () => {}, place = 'candle', seed = Math.floor(Math.random() * 4294967296) }) {
  let shared = { rev: 0, seed, place: known(PLACES, place) ?? 'candle', game: 'cards', turn: { cards: 0, pair: 0, guess: 0 } }, from = null; // from: who made the last change
  const picks = { mine: {}, theirs: {} }; // 'pair:3' -> 0 | 1
  const agreed = new Set();
  const key = (g = shared.game) => `${shared.seed}:${g}:${shared.turn[g]}`;

  function change(more) { shared = { ...shared, ...more, rev: shared.rev + 1 }; from = me(); send({ shared, by: from }); onChange(); }
  function look() {
    const k = key();
    if (shared.game === 'cards' || agreed.has(k) || !(k in picks.mine) || !(k in picks.theirs)) return;
    agreed.add(k);
    if (picks.mine[k] === picks.theirs[k]) onAgree(shared.game);
  }
  const api = {
    get place() { return shared.place; },
    get game() { return shared.game; },
    /** What to show of the game now. */
    get round() {
      const n = shared.turn[shared.game], ids = [me() ?? '', them() ?? ''].sort(), mine = ids[n % 2] === me(); // each has every other turn, the same on both pages
      if (shared.game === 'cards') return { n, mine, text: QUESTIONS[shuffled(QUESTIONS.length, shared.seed)[n % QUESTIONS.length]] };
      const order = shuffled(PAIRS.length, shared.seed + (shared.game === 'guess' ? 1 : 0)), k = key(), done = k in picks.mine && k in picks.theirs;
      return { n, mine, pair: PAIRS[order[n % PAIRS.length]], my: picks.mine[k] ?? null, waiting: k in picks.mine && !done, theyPicked: k in picks.theirs, their: done ? picks.theirs[k] : null, done };
    },
    /** Rounds of this game both have picked in, and how many were the same. */
    get score() {
      const of = Object.keys(picks.mine).filter((k) => k.startsWith(`${shared.seed}:${shared.game}:`) && k in picks.theirs);
      return { of: of.length, same: of.filter((k) => picks.mine[k] === picks.theirs[k]).length };
    },
    go(place) { if (known(PLACES, place) && place !== shared.place) change({ place }); },
    play(game) { if (known(GAMES, game) && game !== shared.game) change({ game }); },
    next() { change({ turn: { ...shared.turn, [shared.game]: shared.turn[shared.game] + 1 } }); },
    pick(a) {
      const k = key();
      if (shared.game === 'cards' || (a !== 0 && a !== 1) || k in picks.mine) return;
      picks.mine[k] = a; send({ pick: k, a }); look(); onChange();
    },
    /** The other page is there (again): it gets everything. */
    greet() { send({ shared, by: from ?? me(), picks: Object.fromEntries(Object.entries(picks.mine).slice(-60)) }); },
    /** Something from the other page. */
    take(d) {
      if (!d || typeof d !== 'object') return;
      const s = cleanShared(d.shared), by = typeof d.by === 'string' ? d.by : '';
      if (s && (s.rev > shared.rev || (s.rev === shared.rev && by !== from && by > (from ?? me() ?? '')))) { shared = s; from = by; }
      const add = (k, a) => { if (typeof k === 'string' && /^\d{1,10}:(pair|guess):\d{1,7}$/.test(k) && (a === 0 || a === 1) && !(k in picks.theirs)) picks.theirs[k] = a; };
      add(d.pick, d.a);
      if (d.picks && typeof d.picks === 'object') for (const [k, a] of Object.entries(d.picks).slice(0, 60)) add(k, a);
      look(); onChange();
    },
  };
  return api;
}
