// Draw and guess for a group (docs/GAMES.md). Goes over the room's line (rooms.date()), and what arrives is checked here. No DOM and no three.js, so the tests
// let several pages play.
//
// Whoever starts the game leads it: their page says whose turn it is, when time is up, and keeps the score. Whoever draws knows the word: their page
// says whether a guess is right. A guess is shown to the others only after that, so a right one gives nothing away. When the leader goes, the game ends.
//   leader -> all   { dg: { state: { game, turn, turns, step: choose | draw | show | end, by, left, letters, score: { id: n }, got: [id], word } } } at every change, and to whoever comes later
//   drawer -> all   { dg: { chosen: [letters of each word] } } | { dg: { ink: [...], from } } | { dg: { wipe: 1 } } | { dg: { heard: { id, n, is: right | close | no } } } | { dg: { word } } at the end of a turn
//   anyone -> all   { dg: { guess, n } } | { dg: { hello: 1 } }: came later, or lost the thread; { dg: { stop: 1 } }: the leader ends it
import { createTeller } from './teller.js';
import { judge, pickThree } from './words.js';

export const CHOOSE = 15, DRAW = 80, SHOW = 6, LATE = 8; // seconds: to choose a word, to draw it, to look at the answer; and how long after its time a silent leader counts as gone
export const COLOURS = ['#1d1f26', '#e23b2e', '#f28c1e', '#f5c928', '#3aa655', '#2f7de1', '#8a4fd0', '#8b5a34', '#ffffff'], WIDTHS = [6, 14, 30]; // in thousandths of the board's width
export const HIGH = 750; // the board is 1000 wide and this high
const MOST = 24000, PART = 300, EVERY = 0.12, TEXT = 60; // numbers in one drawing, and in one message; seconds between two
const ID = /^[\w-]{1,32}$/, whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, num = (v, most) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, v)) : 0);
/** Strokes go as one row of numbers: -1, colour, width begins one, then x, y for each point. */
export function readInk(list, room = MOST) {
  if (!Array.isArray(list) || list.length > PART + 4 || list.length > room) return null;
  for (let i = 0; i < list.length;) { if (list[i] === -1) { if (!whole(list[i + 1], 0, COLOURS.length - 1) || !whole(list[i + 2], 0, WIDTHS.length - 1)) return null; i += 3; } else { if (!whole(list[i], 0, 1000) || !whole(list[i + 1], 0, HIGH)) return null; i += 2; } }
  return list;
}

/**
 * @param send (data) to all others; me () -> our id; others () -> ids of who else is here; able (id) -> false for someone who is muted
 * onInk (numbers), onWipe (): for the board; onLine ({ id, text } | { id, right } | { id: 'me', close }): what goes into the chat; onChange ()
 */
export function createDrawGuess({ send, me, others, able = () => true, random = Math.random, onInk = () => {}, onWipe = () => {}, onLine = () => {}, onChange = () => {}, onTell }) {
  const teller = createTeller(onTell), which = () => `${boss} ${s?.game}`, did = () => { if (s && s.step !== 'end') teller.joined(which()); };
  let s = null, boss = null, order = [], ink = [], out = [], cut = 0, wait = 0, words = null, word = null, games = 0, count = 0, asked = -9, time = 0, note = '';
  const used = new Set(), held = new Map(); // held: "id n" -> what someone guessed, until the drawer says
  const say = (dg) => send({ dg }), leads = () => boss !== null && boss === me(), here = () => [me(), ...others()], drawing = () => s?.step === 'draw' && s.by === me();
  const tell = () => { if (leads()) say({ state: { ...s, left: +s.left.toFixed(1) } }); };
  function wipe() { ink = []; out = []; cut = 0; onWipe(); }
  function over(why = '') { s = null; boss = null; words = word = null; held.clear(); wipe(); note = why; onChange(); }
  // ---- what the leader's page does ----
  function turn() {
    order = order.filter((id) => here().includes(id) && able(id));
    if (!order.length || here().length < 2) { step('end', 0); return; }
    const by = order.shift(), n = s.turn + 1; Object.assign(s, { by, turn: n, turns: n + order.length, letters: null, got: [], word: null }); step('choose', CHOOSE);
  }
  function step(name, left) { s.step = name; s.left = left; if (name === 'end' && others().length) teller.ended(which()); tell(); begun(); onChange(); }
  function right(id) {
    if (!s || s.step !== 'draw' || s.got.includes(id) || id === s.by || !here().includes(id)) return;
    s.score[id] = (s.score[id] ?? 0) + Math.max(1, 5 - s.got.length); s.score[s.by] = (s.score[s.by] ?? 0) + 2; s.got.push(id);
    if (here().every((x) => x === s.by || s.got.includes(x) || !able(x))) step('show', SHOW); else { tell(); onChange(); }
  }
  /** On every page, when a step begins. */
  function begun() {
    if (s.step === 'choose') { wipe(); held.clear(); count = 0; word = null; words = s.by === me() ? pickThree(used, random) : null; }
    if (s.step === 'show' && s.by === me() && word) { say({ word }); s.word = word; flush(true); }
    if (s.step !== 'choose') words = null;
  }
  function chosen(letters) { if (s?.step !== 'choose') return; s.letters = letters; step('draw', DRAW); }
  function flush(all = false) { while (out.length) { let n = Math.min(PART, out.length); while (n < out.length && (n < 3 || out[n] !== -1) && !pointAt(out, n)) n--; say({ ink: out.slice(0, n) }); out = out.slice(n); if (!all) break; } }
  /** Whether a message may end before number n: not inside a point or the beginning of a stroke. */
  function pointAt(list, n) { let i = 0; while (i < n) i += list[i] === -1 ? 3 : 2; return i === n; }
  function draw(list) { ink.push(...list); onInk(list); }

  const letters = (w) => w.split(' ').map((x) => x.length);
  const api = {
    get state() { return s; }, get note() { return note; }, get leads() { return leads(); }, get mine() { return s?.by === me(); }, get words() { return words; }, get word() { return word; }, get ink() { return ink; },
    start(own = true) {
      if (s && s.step !== 'end') return; if (here().length < 2 || !able(me())) return;
      boss = me(); order = here().filter(able); note = ''; s = { game: ++games % 1e6, turn: 0, turns: order.length, step: 'choose', by: null, left: 0, letters: null, score: {}, got: [], word: null }; if (own) teller.joined(which(), true); turn();
    },
    stop() { if (!leads()) return; api.left(); say({ stop: 1 }); over(); },
    /** We press Leave while it goes on. */
    left() { if (s && s.step !== 'end' && others().length) teller.stopped(which()); },
    /** For whoever does not lead: puts an ended game away. */
    close() { if (s?.step === 'end') over(); },
    choose(i, own = true) { if (!words || s.step !== 'choose' || !words[i]) return; if (own) did(); word = words[i]; used.add(word); say({ chosen: letters(word) }); if (leads()) chosen(letters(word)); else onChange(); },
    /** The pen: down starts a stroke with a colour and a width, then the points; 0..1000 by 0..HIGH. */
    pen(x, y, begin = null) {
      if (!drawing() || !word || ink.length > MOST - 10) return;
      const p = [Math.round(Math.max(0, Math.min(1000, x))), Math.round(Math.max(0, Math.min(HIGH, y)))], list = begin ? [-1, begin.colour, begin.width, ...p] : p; if (!begin && !ink.length) return; did();
      if (!begin && ink.at(-2) === p[0] && ink.at(-1) === p[1]) return;
      draw(list); out.push(...list);
    },
    wipe() { if (!drawing()) return; say({ wipe: 1 }); wipe(); },
    /** Takes the last stroke away. */
    undo() { if (!drawing() || !ink.length) return; let i = ink.lastIndexOf(-1); const left = ink.slice(0, Math.max(0, i)); say({ wipe: 1 }); wipe(); if (left.length) { draw(left); out.push(...left); flush(true); } },
    get guesses() { return !!s && s.step === 'draw' && s.by !== me() && !s.got.includes(me()); },
    /** What we write while someone else draws. Returns whether it was taken as a guess. */
    guess(text) { const t = String(text).trim().slice(0, TEXT); if (!api.guesses || !t) return false; did(); const n = ++count; held.set(`${me()} ${n}`, t); say({ guess: t, n }); return true; },
    take(id, data) {
      const d = data?.dg; if (!d || typeof d !== 'object' || Array.isArray(d)) return;
      if (d.state) { state(id, d.state); return; }
      if (d.hello) { if (leads()) tell(); if (drawing() && ink.length && word) { say({ wipe: 1 }); out = [...ink]; flush(true); } return; }
      if (!s) return;
      if (d.stop && id === boss) { over(); return; }
      if (d.guess !== undefined) {
        if (typeof d.guess !== 'string' || !d.guess.trim() || !whole(d.n, 1, 1e6) || s.step !== 'draw' || id === s.by || held.size > 400) return;
        const text = d.guess.trim().slice(0, TEXT); held.set(`${id} ${d.n}`, text);
        if (drawing() && word && !s.got.includes(id)) { const is = judge(text, word); say({ heard: { id, n: d.n, is } }); heard(id, d.n, is); }
        return;
      }
      if (id !== s.by) return;
      if (Array.isArray(d.chosen)) { if (leads() && d.chosen.length <= 3 && d.chosen.length && d.chosen.every((n) => whole(n, 1, 14))) chosen(d.chosen); } else if (d.ink) { const list = readInk(d.ink, MOST - ink.length); if (list && (ink.length || list[0] === -1)) draw(list); } else if (d.wipe) wipe();
      else if (d.heard && typeof d.heard === 'object' && ID.test(d.heard.id) && ['right', 'close', 'no'].includes(d.heard.is)) heard(d.heard.id, d.heard.n, d.heard.is);
      else if (typeof d.word === 'string' && /^[a-z ]{2,24}$/.test(d.word)) { s.word = d.word; if (leads()) tell(); onChange(); }
    },
    tick(dt) {
      time += dt; if (!s) return;
      wait -= dt; if (wait <= 0 && out.length) { wait = EVERY; flush(); }
      if (s.step === 'end') return;
      const was = Math.ceil(s.left); s.left -= dt; if (Math.ceil(s.left) !== was && s.left > -1) onChange();
      if (s.step === 'choose' && s.left <= 0 && words) { api.choose(0, false); return; }
      if (leads() && !able(me())) { over('The game is over.'); return; }
      if (!leads()) { if (!others().includes(boss)) over('The one who led the game has left, so it is over.'); else if (s.left < -LATE) over('The game stopped: nothing more came from the one who led it.'); return; }
      if (!here().includes(s.by)) { turn(); return; } // the drawer left
      if (s.left > 0) return;
      if (s.step === 'choose') { if (s.left < -3) turn(); } else if (s.step === 'draw') step('show', SHOW); else turn();
    },
    /** We came into the room: is there a game? */
    hello() { if (!s && time - asked > 3) { asked = time; say({ hello: 1 }); } },
    end() { if (leads()) say({ stop: 1 }); s = null; boss = null; words = word = null; used.clear(); note = ''; wipe(); held.clear(); },
  };
  function heard(id, n, is) {
    const text = held.get(`${id} ${n}`); held.delete(`${id} ${n}`);
    if (is === 'right') { if (text !== undefined || id === me()) onLine({ id: id === me() ? 'me' : id, right: true }); if (leads()) right(id); return; }
    if (text !== undefined) onLine({ id: id === me() ? 'me' : id, text, close: is === 'close' && id === me() });
  }
  function state(id, v) {
    const before = leads() && s.step !== 'end' ? which() : null;
    if (leads() && s.step !== 'end') { if (others().includes(id) && String(id) < String(me()) && v.step !== 'end') { /* two started at once: the one who came first leads */ boss = null; s = null; } else return; }
    else if (s && s.step !== 'end' && boss !== null && id !== boss && !(String(id) < String(boss) && s.turn < 2 && v.turn === 1)) return;
    if (typeof v !== 'object' || !['choose', 'draw', 'show', 'end'].includes(v.step) || !whole(v.turn, 0, 50) || !whole(v.turns, 0, 50) || !whole(v.game, 0, 1e6)) return;
    if (v.by !== null && !ID.test(v.by ?? '')) return;
    const score = {}; for (const [k, n] of Object.entries(v.score && typeof v.score === 'object' ? v.score : {}).slice(0, 20)) if (ID.test(k) && whole(n, 0, 9999)) score[k] = n;
    const next = { game: v.game, turn: v.turn, turns: v.turns, step: v.step, by: v.by, left: num(v.left, 120), letters: Array.isArray(v.letters) && v.letters.length <= 3 && v.letters.every((n) => whole(n, 1, 14)) ? v.letters : null, score,
      got: (Array.isArray(v.got) ? v.got : []).filter((x) => typeof x === 'string' && ID.test(x)).slice(0, 20), word: typeof v.word === 'string' && /^[a-z ]{2,24}$/.test(v.word) ? v.word : null };
    const fresh = !s || boss !== id || s.game !== next.game || s.turn !== next.turn || s.step !== next.step; boss = id; note = '';
    const joined = !s && next.step === 'draw'; s = next; if (before) teller.moved(before, which()); if (s.step === 'end') teller.ended(which()); if (fresh) begun(); if (joined && time - asked > 1) { asked = time; say({ hello: 1 }); } onChange();
  }
  return api;
}
