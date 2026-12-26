// "Go on a date tonight" (docs/LAYOUT.md): one person at a time, large, with why you two fit, where to and when; then Ask them out. The first screen (ui/home.js) opens it with the
// event 'tonight' on the document, true or false; the same event tells the menu when it closes by itself. Who fits, and why, comes from the backend; nothing is made up here.
import './tonight.css';
import { blockPerson, getPeople, reportPerson } from '../api.js';
import { OFFLINE } from '../ui/trouble.js';
import { createFigure } from './figure.js';
import { reportForm } from './report.js';

export const PLACES = [['cafe', 'Chai at the café'], ['beach', 'Sunset at the beach'], ['rooftop', 'The rooftop']];
const SOON = 20 * 60000, HALF = 30 * 60000, SKIPPED = 'tonightSkipped', ASKED = 'tonightAsked';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/** One sentence on why the two fit, only from what the backend says of them; '' when it says nothing. label (list, id) -> its words. */
export function whyText(c, label) {
  const likes = c.shared_interests.slice(0, 3).map((i) => label('interests', i).toLowerCase()), km = c.distance_km, near = km === null || km === undefined || km > 50 ? '' : km < 1 ? 'live in the same city' : `live about ${km} km apart`;
  if (likes.length) return `You both like ${and(likes)}${near ? `${likes.length > 1 ? ', and' : ' and'} ${near}` : ''}.`;
  if ((c.fit ?? 0) >= 60) return `Your answers go together: ${/^(8|11|18)/.test(c.fit) ? 'an' : 'a'} ${c.fit}% fit.`;
  if (near) return `You ${near}.`;
  const both = c.shared_languages ?? []; return both.length ? `You both speak ${and(both.slice(0, 2).map((l) => label('languages', l)))}.` : '';
}
/** Whom to show, in this order: who said yes to our asking, friends who are around now, who suits us (today's first), the other friends. skipped: ids put aside this evening; asked: ids asked out this evening. */
export function inLine(data, { skipped = [], asked = [], around = () => false } = {}) {
  const yes = data.matches.filter((m) => asked.includes(m.id)), others = data.matches.filter((m) => !asked.includes(m.id)), here = others.filter((m) => around(m.id)), rest = others.filter((m) => !around(m.id));
  return [...yes.map((c) => ({ c, known: true, here: around(c.id), yes: true })), ...here.map((c) => ({ c, known: true, here: true })), ...data.suggestions.map((c) => ({ c, known: false, here: false })), ...rest.map((c) => ({ c, known: true, here: false }))].filter(({ c }) => !skipped.includes(c.id));
}
/** The half hours one can pick, as dates: 'tonight' from twenty minutes from now until midnight, at the earliest at five; 'tomorrow' from five to half past eleven. */
export function halfHours(day, now = new Date()) {
  const at = (h, m, add) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m), add = day === 'tomorrow' ? 1 : 0, out = [];
  for (let n = 0; n < 14; n++) { const t = at(17 + Math.floor(n / 2), n % 2 ? 30 : 0, add); if (add || t - now >= SOON) out.push(t); }
  return out;
}

/**
 * @param me () -> { id, key } or null; ready () -> Promise: the lists and our profile are loaded; label (list, id) -> words; reasons () -> of a report
 * @param knows (id) -> we are connected, as last heard; around (id) -> a friend is on the square now; ask (person, { place, at }) -> { state, why } (panel.js askOut); join (back): opens the questions of a new profile, then back (); false when it cannot; chat (id): opens the chat
 */
export function createTonight({ me, ready, label, reasons, portraits, knows = () => false, around = () => false, ask, join, chat, doc = document, session = window.sessionStorage, now = () => new Date() }) {
  const body = el('div', { className: 'tonight-in' }), root = el('section', { id: 'tonight', hidden: true }, body); root.setAttribute('aria-label', 'Go on a date tonight'); doc.body.append(root);
  let data = null, turn = 0, busy = false, place = 'cafe', day = 'now', hour = 0, sure = null, first = true, newer = false; // first: the questions of a new profile were not opened yet since the button was pressed; newer: somebody said yes since data came; turn: a newer look wins; hour: ms of the picked half hour
  const today = () => now().toDateString();
  const skipped = () => { try { const s = JSON.parse(session.getItem(SKIPPED)); return s?.day === today() ? s.ids : []; } catch { return []; } };
  const skip = (ids) => { try { session.setItem(SKIPPED, JSON.stringify({ day: today(), ids })); } catch { /* then they come again */ } };
  const asked = () => { try { return JSON.parse(session.getItem(ASKED)) ?? {}; } catch { return {}; } }; // id -> { place, day, on, hour } as they were asked, until it is planned
  const keep = (all) => { try { session.setItem(ASKED, JSON.stringify(all)); } catch { /* then the place and time are picked again */ } };
  const button = (text, act, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', act); return b; };
  function put(kind, ...kids) { sure = null; root.dataset.at = kind; body.replaceChildren(...kids.filter(Boolean)); root.scrollTop = 0; body.querySelector('h2')?.focus({ preventScroll: true }); }
  const title = (text) => el('h2', { textContent: text, tabIndex: -1 });
  const words = (heading, text, ...buttons) => put('words', el('div', { className: 'tonight-words' }, title(heading), el('p', { textContent: text }), el('div', { className: 'tonight-row' }, ...buttons)));
  const world = (className = '') => button('Walk in the World', () => doc.getElementById('nav-world')?.click(), className);

  const back = () => { if (!root.hidden) look(); };
  async function look() {
    const mine = ++turn; if (!data) put('words', el('p', { className: 'tonight-wait', role: 'status', textContent: 'One moment…' }));
    await ready(); if (mine !== turn || root.hidden) return;
    if (!me() && first) { first = false; if (join(back)) return; } // straight to the questions; whoever closes them finds the words below
    if (!me()) { words('First, a little about you', 'Your name, your city, what you like. It takes about a minute, and no photo is needed. Then we show you who fits.', button('Make my profile', () => { if (!join(back)) look(); }, 'primary'), world()); return; }
    const r = await getPeople(me()); if (mine !== turn || root.hidden) return;
    if (!r.ok) { words('That did not work', r.body?.error?.message ?? OFFLINE, button('Try again', look, 'primary')); return; }
    data = r.body; newer = false; next();
  }
  function next() {
    if (newer) { look(); return; }
    const line = inLine(data, { skipped: skipped(), asked: Object.keys(asked()), around }); if (line.length) { person(line[0], line[1]); return; }
    const aside = skipped().length > 0;
    words(aside ? 'That was everyone for tonight' : 'Nobody new tonight', aside ? 'You can look at them once more, or meet whoever is in the World now.' : `${data.liked ? 'Those you asked have not answered yet. ' : ''}New people come every day. Until then, meet whoever is in the World now.`,
      world('primary'), aside && button('Look once more', () => { skip([]); look(); }));
  }

  function person({ c, known, here, yes }, after) {
    const wish = yes && asked()[c.id]; if (wish) { place = wish.place; day = wish.on === today() ? wish.day : 'now'; hour = day === 'now' ? 0 : wish.hour; }
    const hue = (x) => parseInt(x.id.slice(0, 4), 16) % 360, letter = [...c.display_name][0]?.toUpperCase() ?? '?', name = c.display_name, why = whyText(c, label);
    const figure = portraits && c.avatar_look ? createFigure({ portraits, look: c.avatar_look, hue: hue(c), name: `${name}’s avatar`, letter }).box : el('div', { className: 'dating-figure' }, el('b', { textContent: letter, ariaHidden: 'true' }));
    figure.style.setProperty('--hue', String(hue(c)));
    if (portraits && after?.c.avatar_look) portraits.picture(after.c.avatar_look, hue(after.c)).catch(() => {}); // so the next one is there at once
    const said = el('p', { className: 'tonight-said' }); said.setAttribute('role', 'status');
    // where to
    const where = el('div', { className: 'tonight-places', role: 'group', ariaLabel: 'Where to' }, ...PLACES.map(([id, text]) => {
      const b = button('', () => { place = id; mark(); }); b.dataset.place = id; b.append(el('img', { src: `/ui/date-${id}.webp`, alt: '', width: 360, height: 220 }), el('span', { textContent: text })); return b;
    }));
    const mark = () => { for (const b of where.children) b.setAttribute('aria-pressed', String(b.dataset.place === place)); };
    // when
    const time = el('select', { ariaLabel: 'At what time' }), days = el('div', { className: 'tonight-days', role: 'group', ariaLabel: 'When' });
    const evening = halfHours('tonight', now()).length > 0; if (!evening && day === 'tonight') day = 'now';
    for (const [id, text] of [['now', 'Now'], ['tonight', 'Tonight'], ['tomorrow', 'Tomorrow']]) { if (id === 'tonight' && !evening) continue; const b = button(text, () => { day = id; hour = 0; when(); }); b.dataset.day = id; days.append(b); }
    function when() {
      for (const b of days.children) b.setAttribute('aria-pressed', String(b.dataset.day === day)); time.hidden = day === 'now'; if (day === 'now') return;
      const list = halfHours(day, now()); time.replaceChildren(...list.map((t) => el('option', { value: +t, textContent: t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })));
      const seven = list.find((t) => t.getHours() >= 19) ?? list[0]; time.value = list.some((t) => +t === hour) ? hour : +seven; hour = +time.value;
    }
    time.addEventListener('change', () => { hour = +time.value; });
    mark(); when();
    const ASK = yes ? 'Go on the date' : 'Ask them out', go = button(ASK, async () => {
      if (busy) return; busy = true; go.disabled = other.disabled = true; go.textContent = yes ? 'One moment…' : 'Asking…'; said.textContent = '';
      if (day !== 'now' && hour - now() < SOON - HALF) { day = 'now'; hour = 0; } // the page was left open until after that time
      const at = day === 'now' ? null : new Date(hour), mine = turn; let r;
      try { r = await ask(c, { place, at: at && at.toISOString() }); } catch (e) { console.warn('tonight', e); r = { state: 'no', why: OFFLINE }; } finally { busy = false; go.disabled = other.disabled = false; go.textContent = ASK; }
      if (r.state === 'going') { api.close(); return; }
      if (mine !== turn || root.hidden) return;
      if (r.state === 'no') { said.textContent = r.why; said.scrollIntoView({ block: 'nearest' }); return; }
      const all = asked(); if (r.state === 'planned') { delete all[c.id]; skip([...skipped(), c.id]); } else all[c.id] = { name, place, day, on: today(), hour }; // whoever still has to say yes comes back by themselves once they did
      keep(all);
      if (r.state === 'planned') words('It is planned', `${PLACES.find(([id]) => id === place)[1]}, ${day} at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. The invitation is in your chat with ${name}.`, button('Open the chat', () => { api.close(); chat(c.id); }, 'primary'), button('Done', home)), root.dataset.at = 'planned';
      else words(`You asked ${name}`, r.why || `We’ll tell you when ${name} says yes.`, button('Done', home, 'primary'), button('Someone else', look));
    }, 'primary'), other = button('Someone else', () => { if (busy) return; skip([...skipped(), c.id]); next(); });
    // as on every card of somebody: always in sight
    const block = button('Block', async () => {
      if (sure !== block) { sure = block; block.textContent = `Press again to block ${name}`; return; }
      const r = await blockPerson(me(), c.id); if (!r.ok) { said.textContent = r.body?.error?.message ?? OFFLINE; return; } look();
    }), report = button('Report', () => put('report', el('div', { className: 'tonight-words' }, reportForm({ name, reasons: reasons(), chat: false, back: () => person({ c, known, here, yes }, after),
      async send(what) { const r = await reportPerson(me(), c.id, what); if (!r.ok) return r.body?.error?.message ?? 'The report could not be saved. Please try again in a moment.'; if (what.block) look(); else person({ c, known, here, yes }, after); return null; } }))));
    block.addEventListener('blur', () => { if (sure === block) { sure = null; block.textContent = 'Block'; } });
    put('person', el('div', { className: 'tonight-who' }, figure, el('div', { className: 'tonight-name' }, title(`${name}, ${c.age}`), el('p', { textContent: [c.city, here ? 'in the World now' : known ? 'you are connected' : ''].filter(Boolean).join(' · ') }))),
      el('div', { className: 'tonight-plan' }, (why || yes) && el('p', { className: 'tonight-why', textContent: yes ? `${name} said yes. ${why}`.trim() : why }), el('h3', { textContent: 'Where to' }), where, el('h3', { textContent: 'When' }), el('div', { className: 'tonight-when' }, days, time),
        said, el('div', { className: 'tonight-row' }, go, other), el('div', { className: 'tonight-safety' }, block, report)));
  }

  const home = () => doc.getElementById('nav-home')?.click();
  function set(on) { if (root.hidden === !on) return; root.hidden = !on; turn++; doc.body.classList.toggle('at-tonight', on); if (on) { data = null; first = true; look(); } }
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') home(); });
  doc.addEventListener('tonight', (e) => set(!!e.detail));
  const api = {
    root,
    /** The lists were read again (panel.js): whoever has said yes since is shown at once, or told of while another person is looked at. */
    heard() {
      if (root.hidden || busy || !data || newer) return;
      const who = Object.entries(asked()).find(([id]) => knows(id) && !data.matches.some((m) => m.id === id)); if (!who) return;
      newer = true; if (root.dataset.at === 'words') { look(); return; }
      const said = body.querySelector('.tonight-said'); if (said) said.textContent = `${who[1].name} said yes. Press Someone else to see them.`;
    },
    get on() { return !root.hidden; }, close() { doc.dispatchEvent(new CustomEvent('tonight', { detail: false })); } };
  return api;
}
