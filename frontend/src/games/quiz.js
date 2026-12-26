// Quiz night (docs/GAMES.md): eight questions, everyone answers at once, the quicker the more points. The leader's page asks and counts; the questions are our
// own (questions.js), and a host may add a sentence about the answer: that one can come from the AI on the leader's computer. No DOM.
import { QUIZ } from './questions.js';
import { ID, createLead, numbers, whole } from './lead.js';

export const ASK = 20, SHOW = 7, ROUNDS = 8;
export const mixed = (m) => Array.isArray(m) && m.length === 4 && [0, 1, 2, 3].every((i) => m.includes(i));
/** One line of plain words, or ''. */
export const line = (t) => (typeof t === 'string' ? t.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 180) : '');
const RIGHT = ['Right!', 'Exactly.', 'That was it.', 'Well known by some!'], NONE = ['That was a hard one!', 'Nobody? The next one is yours.', 'Now you know.'];

/** comment ({ question, answer }) -> Promise of a sentence of the host. The AI is slow, so it is asked one question after the other, ahead of the game. */
export function createQuiz({ send, me, others, able, random = Math.random, comment = null, onStep = () => {}, onChange = () => {}, onTell }) {
  let note = '', mine = null, list = [], lines = new Map(), run = 0, clock = 0;
  const lead = createLead({
    key: 'quiz', alone: true, send, me, others, able, onTell,
    check: (v) => (['ask', 'show', 'end'].includes(v.step) && whole(v.q, 0, QUIZ.length - 1) && mixed(v.mix) && whole(v.turns, 1, 50) ? { step: v.step, q: v.q, mix: v.mix, turns: v.turns, score: numbers(v.score), told: numbers(v.told, 1), got: numbers(v.got), host: line(v.host) } : null),
    onState(fresh) { if (fresh) { note = ''; if (lead.state.step === 'ask') mine = null; onStep(lead.state); } onChange(); }, onOver(why) { note = why; onChange(); }, onAsk: (id, m) => answer(id, m),
  });
  const s = () => lead.state, pick = (list) => list[Math.floor(random() * list.length)];
  function next() {
    if (s().turn >= s().turns) { lead.set({ step: 'end', left: 0 }); return; }
    const q = list[s().turn], from = [0, 1, 2, 3], mix = []; while (from.length) mix.push(from.splice(Math.floor(random() * from.length), 1)[0]);
    lead.set({ step: 'ask', q, mix, turn: s().turn + 1, told: {}, got: {}, host: '', left: ASK });
  }
  /** Asks the host for the questions to come, never for one that is already being asked, but the first. Three failures and it is left alone. */
  async function prepare() {
    const n = ++run; let failed = 0, ahead = 0; // ahead: how many questions pass while the AI thinks
    for (let k = 0; k < list.length && failed < 3; k++) {
      if (k && k + 1 <= s()?.turn + ahead) continue; const q = list[k], from = clock, t = line(await comment({ question: QUIZ[q][0], answer: QUIZ[q][1] }).catch(() => (failed++, '')));
      if (n !== run || !lead.running) return; if (t) lines.set(q, t); ahead = Math.floor((clock - from) / (ASK + SHOW));
    }
  }
  function show() { const coming = lines.get(s().q) ?? '', any = Object.keys(s().got).length; lead.set({ step: 'show', host: coming || pick(any ? RIGHT : NONE), left: coming ? SHOW + 2 : SHOW }); }
  /** The leader's page: someone has chosen. */
  function answer(id, m) {
    const v = s(); if (!lead.leads || v?.step !== 'ask' || m.n !== v.turn || !whole(m.a, 0, 3) || v.told[id] || !lead.here().includes(id) || !lead.able(id)) return;
    const right = v.mix[m.a] === 0, points = right ? (v.left > (ASK * 2) / 3 ? 5 : v.left > ASK / 3 ? 4 : 3) : 0;
    const told = { ...v.told, [id]: 1 }; lead.set({ told, ...(right && { got: { ...v.got, [id]: points }, score: { ...v.score, [id]: (v.score[id] ?? 0) + points } }) });
    if (lead.here().every((x) => told[x] || !lead.able(x))) show();
  }
  const api = {
    lead, get state() { return s(); }, get note() { return note; }, clearNote() { note = ''; onChange(); },
    /** { text, choices: four, right: which, or null while it is asked } */
    get question() { const v = s(); if (!v) return null; const q = QUIZ[v.q]; return { text: q[0], choices: v.mix.map((i) => q[1 + i]), right: v.step === 'ask' ? null : v.mix.indexOf(0) }; },
    /** What we chose, 0..3, or null. */
    get mine() { return mine; },
    choose(a) { const v = s(); if (v?.step !== 'ask' || mine !== null || !whole(a, 0, 3)) return; mine = a; lead.did(); const m = { a, n: v.turn }; if (lead.leads) answer(me(), m); else lead.say(m); onChange(); },
    start(own) { if (lead.begin({ step: 'show', q: 0, mix: [0, 1, 2, 3], turns: ROUNDS, score: {}, told: {}, got: {}, host: '' }, own)) { const from = QUIZ.map((_, i) => i).filter((i) => !list.includes(i)); list = Array.from({ length: ROUNDS }, () => from.splice(Math.floor(random() * from.length), 1)[0]); lines.clear(); next(); if (comment) prepare(); } },
    stop() { lead.stop(); }, close() { lead.close(); }, take(id, data) { lead.take(id, data); }, hello() { lead.hello(); }, end() { lead.end(); note = ''; run++; },
    tick(dt) { clock += dt; if (!lead.tick(dt)) return; if (s().step === 'ask') show(); else next(); },
  };
  return api;
}
