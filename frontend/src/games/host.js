// The host of a group hangout (docs/GAMES.md): greets who comes, breaks the ice when it goes quiet, and brings up the next game. The page of whoever runs the hangout
// decides; all pages show the same. What is said comes from the AI on that person's computer when it is ready in time, else from hostWords.js. The AI is told where the
// group is and what it is about, never who is there or what anyone said. No DOM.
import { AFTER, GAME_NAMES, HELLOS, ICE, INVITES, JOINS, THEMES } from './hostWords.js';
import { line } from './quiz.js';

export const QUIET = 35; // seconds without a word, a sticker or a game before the host helps
export const OFFER = 30, REST = 9; // how long a game stays on offer; least time between two things the host says
export const SLOW = 45; // seconds after which the AI's words come too late: a busy computer is not asked again
export const TIRED = 3; // so often in a row without any answer, and the host waits for the others
const GAMES = Object.keys(GAME_NAMES);
const NO = /\b(sex\w*|kiss\w*|in love|lovers?|dat(e|es|ing)|romantic\w*|crush\w*|boyfriend|girlfriend|husband|wife|marri\w+|single|flirt\w*|naked|drunk\w*|alcohol\w*|drug\w*|god|religio\w*|politic\w*|vote\w*|salary|money|rich|address|phone number|password|real name|where (do|are) you (live|from)|die|dead|death|kill\w*|suicid\w*)\b/i;
/** Words that make one of the group look bad ("who's the worst singer here?"). */
const UNKIND = /\b(worst|ugl(y|ier|iest)|stupid\w*|dumb\w*|idiot\w*|loser\w*|lam(e|er|est)|fat(ter|test)?|skinn(y|ier|iest)|lazy|lazi(er|est)|smell(s|y|ier|iest)|stink\w*|pathetic|useless|hat(e|es|ed)|hideous|annoying|boring|embarrass\w*|asham\w*|humiliat\w*|mak(e|es|ing) fun of|least (attractive|popular|talented|smart|funny|liked|likely)|bad(dest)? (at|singers?|dancers?|cooks?|drivers?))\b/i;

/** What the AI wrote, when it can be said to people who just met; else ''. want: a game it has to name. */
export function fits(text, want = null) {
  const t = line(text).replace(/^["“”']+|["“”']+$/g, ''); if (String(text ?? '').trim().length > 180 || t.length < 12 || NO.test(t) || UNKIND.test(t) || /https?:|www\.|@|\bAI\b|language model/i.test(t)) return '';
  if (want) return t.toLowerCase().includes(GAME_NAMES[want]) ? t : '';
  if (/\bready (for|to)\b/i.test(t)) return ''; // asks nothing
  return t.endsWith('?') && (t.match(/\?/g) ?? []).length === 1 ? t : '';
}
/** What the AI is asked. */
export function promptFor({ kind, theme, game, about, place }) {
  const who = `You are the cheerful host of a hangout of friends in a virtual world. They are at ${place} and like ${about}.`;
  return kind === 'ice' ? `${who} It has gone quiet. Ask the whole group one short, light, funny question about ${theme}. Only the question, under 20 words. Nothing private.`
    : `${who} Say one short, cheerful sentence, under 20 words, that invites everyone to play "${GAME_NAMES[game]}" now. Name the game exactly like that. Do not explain rules.`;
}

/**
 * @param send (data) to all others; me () -> our id; leads () -> whether we run the hangout; boss () -> id of who does; others () -> ids; name (id); able (id) -> false for someone muted
 * playing () -> a game is going on; can (game) -> it can begin now; start (game) begins it, on the leader's page; about () -> { about, place }; write (prompt) -> Promise of the AI's words, or null
 */
export function createHost({ send, me, leads, boss, others, name, able = () => true, playing, can = () => true, start, about = () => ({ about: 'good company', place: 'the beach' }), write = null, random = Math.random, onChange = () => {} }) {
  let time = 0, on = true, shown = null, n = 0, quietFrom = 0, saidAt = -99, alone = 0, turn = 0, greeted = null, joined = new Map(), was = false, last = null, asking = false, failed = 0, seen = '', off = 0, after = false; // alone: how often in a row nobody answered; off: seconds until the next look at what to write; after: a game has just ended
  const used = new Set(), stock = { ice: null, invite: null }; // written ahead, because the AI takes its time
  const say = (m) => send({ host: m }), any = (list) => list[Math.floor(random() * list.length)];
  const fresh = (list) => { const left = list.filter((t) => !used.has(t)), t = any(left.length ? left : list); used.add(t); return t; };
  function show(v) { shown = v && { ...v, from: time }; onChange(); }
  function tell(text, game = null) { n = (n + 1) % 1e6; saidAt = quietFrom = time; const m = { n, text, game }; say({ say: m }); show(m); }
  const nextGame = () => { const free = GAMES.filter((g) => can(g) && g !== last); return free.length ? free[turn % free.length] : null; };
  const ice = () => { const t = stock.ice; stock.ice = null; if (t) { used.add(t); return t; } return fresh(ICE); };
  const invite = (g) => { const s = stock.invite; if (s?.game === g) { stock.invite = null; return s.text; } return fresh(INVITES[g]); };
  function offer(before = '') { const g = nextGame(); if (!g) { tell(ice()); return; } tell(line(before + invite(g)), g); }
  /** One thing at a time is written ahead: a question, and the words for the game that comes next. Three failures and the AI is left alone. */
  async function prepare() {
    if (!write || asking || failed >= 3 || playing()) return; const g = nextGame(), kind = !stock.ice ? 'ice' : g && stock.invite?.game !== g ? 'invite' : null; if (!kind) return;
    asking = true; const from = time, text = fits(await Promise.resolve(write(promptFor({ kind, game: g, theme: any(THEMES), ...about() }))).catch(() => ''), kind === 'invite' ? g : null); asking = false;
    if (!text || used.has(text)) { failed = time - from > SLOW ? 3 : failed + 1; return; } failed = 0; if (kind === 'ice') stock.ice = text; else stock.invite = { game: g, text };
  }
  function yes(id, k) { if (!leads() || shown?.n !== k || !shown.game || !able(id) || playing() || !can(shown.game)) return; const g = shown.game; last = g; turn++; alone = 0; say({ done: 1 }); show(null); start(g); }
  function asked(id) { if (!leads() || !on || !able(id) || playing() || time - saidAt < REST) return; alone = 0; tell(ice()); }
  function turnTo(v) { on = v; if (!on) show(null); else { quietFrom = time; alone = 0; } onChange(); }
  return {
    get on() { return on; }, get leads() { return leads(); }, get shown() { return shown; }, get left() { return shown?.game ? Math.max(0, OFFER - (time - shown.from)) : 0; },
    /** Someone wrote, talked, or sent something. */
    heard() { quietFrom = time; alone = 0; after = false; },
    /** Yes to the game on offer: one is enough, as with the Games button. */
    yes() { if (!shown?.game || !able(me())) return; if (leads()) yes(me(), shown.n); else say({ yes: shown.n }); },
    /** Put away, on this page only. */
    hide() { show(null); },
    ask() { if (leads()) asked(me()); else say({ ask: 1 }); },
    set(v) { if (!leads()) return; say({ on: v }); turnTo(v); },
    take(id, data) {
      const m = data?.host; if (!m || typeof m !== 'object' || Array.isArray(m)) return;
      if (m.yes !== undefined) { yes(id, m.yes); return; } if (m.ask) { asked(id); return; }
      if (id !== boss()) return; // the rest only from whoever runs the hangout
      if (typeof m.on === 'boolean') { if (m.on !== on) turnTo(m.on); return; } if (m.done) { show(null); return; }
      const s = m.say, text = line(s?.text); if (!on || !text || !Number.isInteger(s.n)) return; n = s.n; show({ n: s.n, text, game: GAMES.includes(s.game) ? s.game : null });
    },
    end() { show(null); on = true; greeted = null; joined = new Map(); used.clear(); stock.ice = stock.invite = null; alone = turn = failed = off = 0; was = after = false; last = null; seen = ''; saidAt = -99; },
    tick(dt) {
      time += dt; const here = others(), busy = playing(); if (busy) { quietFrom = time; if (shown) show(null); }
      if (shown && time - shown.from > (shown.game ? OFFER : 14)) show(null);
      const ended = was && !busy; was = busy;
      const key = here.join(); if (key !== seen) { if (leads() && !on) say({ on: false }); seen = key; } // whoever comes later has to know
      greeted ??= new Set(); if (!leads()) { here.forEach((id) => greeted.add(id)); joined.clear(); return; } // when we begin to run it, nobody is greeted twice
      if (!here.length) { quietFrom = time; return; } if (!on) { here.forEach((id) => greeted.add(id)); return; }
      for (const id of here) if (!greeted.has(id) && !joined.has(id)) joined.set(id, time); for (const id of joined.keys()) if (!here.includes(id)) joined.delete(id);
      if ((off -= dt) <= 0) { off = 4; prepare(); }
      if (busy) return; if (ended) { after = true; alone = 0; quietFrom = time - QUIET + 12; saidAt = Math.max(saidAt, time - REST); } // the next one while they are warm
      if (time - saidAt < REST || shown?.game) return;
      const first = [...joined].find(([, at]) => time - at > 3); // their name and avatar have come
      if (first) { const all = greeted.size === 0; for (const id of joined.keys()) greeted.add(id); const names = [...joined.keys()].map(name); joined.clear(); tell(all ? any(HELLOS) : line(any(JOINS).replace('{name}', () => names.join(' and ')))); return; }
      if (alone >= TIRED || time - quietFrom < QUIET) return; alone++;
      if (after) { after = false; offer(any(AFTER)); } else if (alone % 2) tell(ice()); else offer();
    },
  };
}
