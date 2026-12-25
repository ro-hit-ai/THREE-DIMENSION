// Truth or dare (docs/GAMES.md): the leader's page picks who is next; that person chooses, may swap the question once, and may always pass. No DOM and no three.js.
import { DARES, TRUTHS } from './truths.js';
import { ID, createLead, numbers, whole } from './lead.js';

export const ENOUGH = 2; // truths or dares of one's own, after which it counts as played
export const SPIN = 3.2, PICK = 25, DO = 120; // seconds: the bottle turns; to choose; to answer or do it
const LISTS = { truth: TRUTHS, dare: DARES };

export function createTruthDare({ send, me, others, able, random = Math.random, onStep = () => {}, onChange = () => {}, onTell }) {
  let note = '', used = new Set();
  const lead = createLead({
    key: 'tod', send, me, others, able, onTell,
    check: (v) => (['spin', 'pick', 'do'].includes(v.step) && typeof v.by === 'string' && ID.test(v.by) && (v.step !== 'do' || (Object.hasOwn(LISTS, v.kind) && whole(v.n, 0, LISTS[v.kind].length - 1))) ? { step: v.step, by: v.by, kind: v.step === 'do' ? v.kind : null, n: v.step === 'do' ? v.n : 0, swapped: v.swapped === true, turns: numbers(v.turns) } : null),
    onState(fresh) { if (fresh) { note = ''; onStep(lead.state); } onChange(); }, onOver(why) { note = why; onChange(); }, onAsk: (id, m) => ask(id, m),
  });
  const s = () => lead.state;
  /** Whoever had the fewest turns, but not twice running unless there is nobody else. */
  function next() {
    const t = s().turns, can = lead.here().filter((id) => lead.able(id)), rest = can.length > 1 ? can.filter((id) => id !== s().by) : can, few = Math.min(...rest.map((id) => t[id] ?? 0)), from = rest.filter((id) => (t[id] ?? 0) === few), by = from[Math.floor(random() * from.length)];
    lead.set({ step: 'spin', by, turn: s().turn + 1, kind: null, n: 0, swapped: false, left: SPIN, turns: { ...t, [by]: (t[by] ?? 0) + 1 } });
  }
  function draw(kind) { const all = LISTS[kind].map((_, i) => i), left = all.filter((i) => !used.has(kind + i)), from = left.length ? left : all, n = from[Math.floor(random() * from.length)]; used.add(kind + n); return n; }
  /** The leader's page: what whoever has the turn wants. */
  function ask(id, m) {
    if (!lead.leads || !s() || id !== s().by) return;
    if (m.pick && s().step === 'pick' && Object.hasOwn(LISTS, m.pick)) lead.set({ step: 'do', kind: m.pick, n: draw(m.pick), left: DO });
    else if (m.swap && s().step === 'do' && !s().swapped) lead.set({ n: draw(s().kind), swapped: true }); else if (m.done && (s().step === 'do' || s().step === 'pick')) next();
  }
  const act = (m) => { if (!api.mine) return; lead.did(m.done && s().step === 'do' ? ENOUGH : 0); if (lead.leads) ask(me(), m); else lead.say(m); };
  const api = {
    lead, get state() { return s(); }, get note() { return note; }, get mine() { return !!s() && s().by === me(); },
    /** The question or the dare, with what the avatar can do for it. */
    get card() { const v = s(); if (v?.step !== 'do') return null; const c = LISTS[v.kind][v.n]; return Array.isArray(c) ? { text: c[0], act: c[1] ?? null } : { text: c, act: null }; },
    start(own) { if (lead.begin({ step: 'spin', by: null, kind: null, n: 0, swapped: false, turns: {} }, own)) next(); },
    pick(kind) { act({ pick: kind }); }, swap() { act({ swap: 1 }); }, done() { act({ done: 1 }); },
    stop() { lead.stop(); }, take(id, data) { lead.take(id, data); }, hello() { lead.hello(); }, end() { lead.end(); note = ''; used = new Set(); },
    clearNote() { note = ''; onChange(); },
    tick(dt) {
      const up = lead.tick(dt); if (!lead.leads || !s()) return;
      if (!lead.here().includes(s().by) || !lead.able(s().by)) next(); else if (up) { if (s().step === 'spin') lead.set({ step: 'pick', left: PICK }); else next(); }
    },
  };
  return api;
}
