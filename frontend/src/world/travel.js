// "Where to?" on the square (docs/WORLD.md): one asks for a place or a person, by typing or with a press, and the avatar gets there or the other one is asked.
// What was typed is read by askedFor below, in this page; nothing of it is sent anywhere.
import { icon, label, iconWords } from '../ui/icons.js';
import { GROUP_PLACES, WHERE } from './lobby.js';

const PLACES = [['drive', /\b(car|drive|driving|ride|road trip)\b/], ['beach', /\b(beach|sea|seaside|ocean|sand)\b/], ['mountains', /\b(mountains?|hills?|camp ?fire)\b/], ['rooftop', /\b(roof ?top|roof)\b/]];
export const TOGETHER = ['beach', 'mountains', 'drive']; // where two can go when one asks the other
export const placeName = (k) => WHERE[k] ?? GROUP_PLACES[k];
const plain = (t) => String(t ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** 'a ride with Ravi' -> { who: his id, place: 'drive' }; also { place }, { who }, { sit }, { fountain }, { groups }; null when nothing was understood. people: [{ id, name }] */
export function askedFor(text, people = []) {
  const said = ` ${plain(text)} `;
  if (!said.trim()) return null;
  const has = (words) => words && said.includes(` ${words} `), full = people.filter((p) => has(plain(p.name)));
  const first = full.length ? [] : people.filter((p) => { const w = plain(p.name).split(' ')[0]; return w.length > 1 && has(w); });
  const found = (full.length ? full : first).sort((a, b) => b.name.length - a.name.length), who = found[0]?.id ?? null, place = PLACES.find(([, words]) => words.test(said))?.[0] ?? null;
  if (who && place && TOGETHER.includes(place)) return { who, place };
  if (who) return { who };
  if (place) return { place };
  if (/\b(sit|seat|bench|couch|sofa|rest)\b/.test(said)) return { sit: true };
  if (/\b(fountain|middle|centre|center|water)\b/.test(said)) return { fountain: true };
  if (/\b(groups?|hangouts?|everyone|others)\b/.test(said)) return { groups: true };
  return null;
}

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };
const closeBtn = (act) => { const b = button('✕', act, 'world-x'); b.setAttribute('aria-label', 'Close'); return b; };

/** ideas () -> what ABIA suggests now, see noted.js; onIdea (idea, taken): it was pressed, or put away.
 * sit () -> whether there is a free seat to walk to; groups (place | null) opens the hangouts; onOpen () folds the rest away. */
export function createTravel({ lobby, sit, groups, onOpen = () => {}, ideas = () => [], onIdea = () => {} }) {
  let picked = null, drawn = ''; // picked: null | { who } | { place }
  const line = el('input', { type: 'text', maxLength: 120, placeholder: 'Type a place or a name', autocomplete: 'off' }); line.setAttribute('aria-label', 'Where do you want to go?');
  const form = el('form', { className: 'world-row' }, line, el('button', { type: 'submit', className: 'primary', textContent: 'Go' })), said = el('p', { className: 'world-trouble' }), body = el('div', { className: 'travel-body' }), title = el('h3', { tabIndex: -1 });
  said.setAttribute('role', 'status');
  const box = el('div', { className: 'world-report world-travel', role: 'dialog', hidden: true }, el('div', { className: 'world-head' }, title, closeBtn(() => close())), form, said, body); box.setAttribute('aria-label', 'Where to?');
  const opener = label(button('', () => (box.hidden ? open() : close()), 'world-travel-open'), 'compass', 'Places');
  function open(what = null) { onOpen(); picked = what; said.textContent = ''; line.value = ''; box.hidden = false; drawn = ''; draw(); (matchMedia('(pointer: coarse)').matches ? title : line).focus({ preventScroll: true }); } // on a phone the keyboard would cover the choices
  function close() { box.hidden = true; picked = null; }
  const done = (act) => { close(); act(); };
  const nameOf = (id) => lobby.people.find((p) => p.id === id)?.name;
  function ask(id, place) { done(() => lobby.invite(id, place)); }
  function go(to) {
    if (!to) { said.textContent = 'I did not get that. Name a place or someone here, or press one below.'; return; }
    if (to.who && to.place) { const p = lobby.people.find((x) => x.id === to.who); if (p.open) ask(to.who, to.place); else said.textContent = `${p.name} does not want to be asked now.`; return; }
    if (to.sit) { if (sit()) close(); else said.textContent = 'Every seat is taken just now.'; return; }
    if (to.fountain) { done(() => lobby.go(0, 0)); return; }
    if (to.groups) { done(() => groups(null)); return; }
    picked = to; said.textContent = ''; drawn = ''; draw();
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); go(askedFor(line.value, lobby.people)); });
  const tile = (sign, name, act) => { const b = button('', act); b.append(icon(sign), name); return b; };
  const tiles = (...b) => el('div', { className: 'world-places' }, ...b), head = (t) => el('h4', { textContent: t }), upper = (t) => t[0].toUpperCase() + t.slice(1), hint = (t) => el('p', { textContent: t });
  function idea(i) {
    const b = button('', () => { onIdea(i, true); if (i.go.pet) close(); else go(i.go); }, 'travel-idea'), no = button('✕', () => { onIdea(i, false); drawn = ''; draw(); body.querySelector('button')?.focus({ preventScroll: true }); }, 'travel-no');
    b.append(icon('idea'), el('span', {}, el('strong', { textContent: i.title }), el('small', { textContent: i.why }))); no.setAttribute('aria-label', `Do not suggest this: ${i.title}`); return el('div', { className: 'travel-ideas' }, b, no);
  }
  function draw() {
    opener.hidden = !lobby.state.ready;
    if (box.hidden) return;
    if (!lobby.state.ready || lobby.state.ask) { close(); return; }
    const people = lobby.people, key = JSON.stringify([picked, people.map((p) => [p.id, p.name, p.open, p.met]), lobby.state.groups]);
    if (key === drawn) return;
    drawn = key;
    if (picked?.who && !nameOf(picked.who)) { said.textContent = 'They have just left.'; picked = null; }
    const back = picked && button('← Somewhere else', () => { picked = null; said.textContent = ''; draw(); }, 'travel-back');
    if (picked?.who) {
      const p = people.find((x) => x.id === picked.who); title.textContent = `With ${p.name}`;
      body.replaceChildren(...(p.open ? [tiles(tile('walk', 'Walk to them', () => done(() => lobby.goTo(p.id))), ...TOGETHER.map((k) => tile(placeName(k)[0], upper(placeName(k)[1]), () => ask(p.id, k)))), hint(`${p.name} is asked first and can say no.`)] : [hint(`${p.name} does not want to be asked now.`)]), back);
    } else if (picked?.place) {
      const k = picked.place, [, name] = placeName(k), open_ = people.filter((p) => p.open), there = lobby.state.groups.filter((g) => g.place === k); title.textContent = upper(name);
      const list = there.map((g) => { const full = g.names.length >= g.size, b = button(full ? 'Full' : 'Join', () => done(() => lobby.joinGroup(g.room)), 'primary'); b.disabled = full; b.setAttribute('aria-label', full ? `${g.label} is full` : `Join ${g.label}`); return el('li', {}, el('span', {}, el('strong', { textContent: g.label }), el('small', { textContent: `${g.names.length} of ${g.size}: ${g.names.join(', ')}` })), b); });
      body.replaceChildren(...[
        k === 'drive' ? button('[car] Drive off now', () => done(() => lobby.drive()), 'primary') : button('[people] Hang out there', () => done(() => lobby.hangout(k)), 'primary'),
        hint(k === 'drive' ? 'Others in the World can hop in on the way.' : 'With whoever is there. If you are the first, the others see it and can join you.'),
        ...(TOGETHER.includes(k) ? [head('Or ask someone'), open_.length ? el('div', { className: 'travel-people' }, ...open_.map((p) => button(p.name, () => ask(p.id, k)))) : hint('Nobody here can be asked just now.')] : []),
        ...(GROUP_PLACES[k] ? [list.length && head('Already there'), list.length && el('ul', { className: 'world-people world-groups' }, ...list), button('Start one about something', () => done(() => groups(k)), 'travel-back')] : []), back].filter(Boolean));
    } else {
      title.textContent = 'Where to?';
      body.replaceChildren(...[
        ...ideas().map(idea),
        tiles(...['drive', 'beach', 'mountains', 'rooftop'].map((k) => tile(placeName(k)[0], upper(placeName(k)[1]), () => go({ place: k }))), tile('sofa', 'Sit down', () => go({ sit: true })), tile('people', 'By topic', () => go({ groups: true }))),
        people.length ? head('Or go to someone') : null, people.length ? el('div', { className: 'travel-people' }, ...people.map((p) => button(p.met ? `${p.name} · met before` : p.name, () => go({ who: p.id })))) : null].filter(Boolean));
    }
  }
  return { box, opener, open, close, draw };
}
