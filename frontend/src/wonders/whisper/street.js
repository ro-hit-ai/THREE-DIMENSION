// The street's words on the server (backend/app/whispers.py): fetched while one walks there. A word goes there only from leave(), and only as text. No DOM; `get` is fetch, or a test's.
import { browserKey } from '../../world/lobby.js';
import { wordsOf } from './words.js';

const AWAY = 'The street is out of reach just now, so nothing can be left or found. Your own words still float.';
/** blocked () -> the tags the World keeps of whom one blocked; name () -> what one goes by. Every call says { ok, why }. */
export function createStreet({ storage = globalThis.localStorage, blocked = () => [], name = () => '', get = (...a) => fetch(...a) } = {}) {
  let words = [], here = false, own = null;
  const key = () => { if (own) return own; try { return (own = browserKey(storage)); } catch { return (own = crypto.randomUUID()); } }; // a private window: until the page is closed
  async function ask(path, body) {
    try { const r = await get(`/api/whispers${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key(), ...body }) }); let b = null; try { b = await r.json(); } catch { /* 204, or no answer of ours */ } return { ok: r.ok, status: r.status, body: b, why: r.ok ? '' : r.status === 404 && !b?.error ? AWAY : b?.error?.message ?? AWAY }; } catch { return { ok: false, status: 0, body: null, why: AWAY }; }
  }
  const drop = (id) => { words = words.filter((w) => w.id !== id).map((w) => ({ ...w, answers: w.answers.filter((a) => a.id !== id) })); };
  return {
    get words() { return words; }, /** whether the server was there the last time */ get here() { return here; },
    async look() { const r = await ask('/look', { blocked: blocked().slice(-500) }); here = r.ok; if (r.ok) words = wordsOf(r.body?.whispers); return r; },
    async leave(text, spot, to = null) {
      const r = await ask('', { text, spot, to, name: name() }), [w] = r.ok ? wordsOf([r.body]) : []; if (!w) return r;
      words = to === null ? [w, ...words] : words.map((x) => (x.id === to ? { ...x, answers: [...x.answers, w] } : x)); return { ...r, word: w };
    },
    async takeBack(id) { const r = await ask(`/${id}/take-back`, {}); if (r.ok || r.body?.error?.code === 'gone') drop(id); return r; },
    async report(id) { const r = await ask(`/${id}/report`, {}); if (r.ok || r.body?.error?.code === 'gone') drop(id); return r; },
    /** -> body: { tag, name }, for the World to keep; the words are fetched anew afterwards. */
    async block(id) { return ask(`/${id}/block`, {}); },
  };
}
