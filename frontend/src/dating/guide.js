// The Friends profile on the whole screen (docs/DATING_PROFILES.md): the avatar stands beside one question at a time, talks to the person, and a small card
// shows what others will see. Which screens there are: screens.js. What is saved, and when: panel.js.
import './guide.css';
import { ROUND, burst, partyAt, placeFor, replyTo } from './lively.js';
import { ageOn, countAnswered, setAnswer, toggle } from './profile.js';
import { PARTS, birthFrom, daysIn, goOnAt, preview, progress, screenOf, screens, signOf, wrongOn } from './screens.js';

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return e;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const KM = [5, 10, 25, 50, 100, 250, 500, 1000];
const ALL = 'everyone', MANY = { woman: 'Women', man: 'Men', nonbinary: 'Non-binary people' };
const TAP = 420, REPLY = 900, PARTY = 1500; // ms before the next screen comes: the choice is seen; the avatar's answer is read; the small party
const ACTS = { name: 'wave', gender: 'nod', intent: 'nod', interests: 'dance', done: 'success' };

/**
 * @param options () -> the lists and limits; draft () -> what is filled in; isNew () -> signing up, not changing; problems () -> what checkDraft says
 * @param extra { card (), hello (), private () } -> elements, made by panel.js; become (gender): the avatar on the stage follows
 * @param save () -> null when saved, else { text, field }; changed () -> whether something is not saved yet; onKeep (id): the draft or the screen changed
 * @param scene { on (), off (), act (gesture), place (name), confetti (), calm () }: the place around the avatar and what it does; calm: the person asked for less motion
 */
export function createGuide({ options, draft, isNew, problems, extra, become, save, changed, onKeep, onClose, scene }) {
  const bar = el('nav', { id: 'guide-bar' }), shut = el('button', { type: 'button', className: 'round', textContent: '✕', title: 'Close. What you filled in stays.' });
  bar.setAttribute('aria-label', 'Parts of your profile'); shut.setAttribute('aria-label', 'Close');
  const bubble = el('p', { id: 'guide-say' }), body = el('div', { id: 'guide-body' }), said = el('p', { id: 'guide-status' });
  said.setAttribute('role', 'status');
  const cardName = el('strong'), cardCity = el('span'), cardTags = el('div'), card = el('aside', { id: 'guide-card' }, el('small', { textContent: 'What others will see' }), cardName, cardCity, cardTags);
  const back = el('button', { type: 'button', textContent: 'Back' }), enough = el('button', { type: 'button', textContent: 'Enough, go on' }), store = el('button', { type: 'button', textContent: 'Save' }), next = el('button', { type: 'button', className: 'primary' });
  const party = el('div', { id: 'guide-party', hidden: true }), flying = el('div', { id: 'guide-flying', ariaHidden: 'true' });
  const root = el('section', { id: 'dating-guide', hidden: true }, bubble, card, el('main', {}, body), el('footer', {}, said, el('div', {}, back, enough, store, next)), el('header', {}, bar, shut), party, flying);
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'guide-title');
  document.body.append(root);

  let list = [], at = 0, timer = 0, busy = false, opener = null, turn = 0, back2 = false, ahead = null; // back2: the screen comes from the left; ahead: where a small party leads, when not to the next screen
  const words = (v) => (typeof v === 'function' ? v(draft()) : v);
  const say = (text, bad = false) => { said.textContent = text; said.classList.toggle('bad', bad); };

  /** What changes with every answer: the card, the bar and the buttons; the screen itself stays. */
  function refresh() {
    const d = draft(), o = options(), s = list[at], p = problems(), see = preview(d, o);
    cardName.textContent = see.age ? `${see.name}, ${see.age}` : see.name; cardCity.textContent = see.city;
    cardTags.replaceChildren(...see.tags.slice(0, 7).map((t) => el('span', { textContent: t })), ...(see.tags.length > 7 ? [el('span', { textContent: `+${see.tags.length - 7}` })] : []));
    const far = progress(list, d, p, at, o.limits);
    [...bar.children].forEach((b, i) => { b.querySelector('b').style.width = `${far[i] * 100}%`; if (i === s.part) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    back.disabled = at === 0 || busy;
    enough.hidden = !s.question || countAnswered(d) < o.limits.min_answers;
    store.hidden = isNew() || s.id === 'done' || !changed(); store.disabled = busy;
    next.textContent = s.id === 'done' ? (busy ? 'Saving…' : isNew() ? 'Create my profile' : 'Save changes') : s.question && !d.answers[s.question.id]?.answer ? 'Skip' : 'Next'; next.disabled = busy;
    onKeep(s.id);
  }
  const touched = () => { say(''); refresh(); };

  function go(i, { quiet = false } = {}) {
    clearTimeout(timer); const to = Math.max(0, Math.min(list.length - 1, i)); back2 = to < at; at = to; ahead = null; say(''); endParty(); draw();
    const s = list[at]; if (s.question) scene.place(placeAt(at)); if (!quiet && ACTS[s.id]) scene.act(ACTS[s.id]);
  }
  const placeAt = (i) => placeFor(i - list.findIndex((x) => x.question));
  function endParty() { party.hidden = true; root.classList.remove('partying'); }
  /** The first screen of a part; among the questions the first one that is still open. */
  const startOf = (part) => { const own = (s) => s.part === part, open = list.findIndex((s) => own(s) && s.question && !draft().answers[s.question.id]?.answer); return open >= 0 ? open : list.findIndex(own); };
  const onward = (ms = TAP) => { clearTimeout(timer); const leave = Math.min(200, ms / 2); timer = setTimeout(() => { body.firstChild?.classList.add('gone'); timer = setTimeout(() => go(at + 1), scene.calm() ? 0 : leave); }, ms - leave); };
  function speak(text) { bubble.textContent = text; bubble.hidden = !text; bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = ''; }
  /** The little picture of the choice flies out of the button. */
  function fly(button, sign) {
    if (!sign || scene.calm()) return;
    const r = button.getBoundingClientRect();
    flying.replaceChildren(...burst(9).map((p) => { const e = el('span', { textContent: sign }); e.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--x:${p.x}px;--y:${p.y}px;--turn:${p.turn}deg;--size:${p.size};animation-delay:${p.late}ms`; return e; }));
  }
  /** An answer to a question: the avatar replies, and after every fourth new one there is a small party. */
  function answered(q, id, first) {
    body.querySelector('.guide-dots i:not(.on)')?.classList.add('on');
    const n = countAnswered(draft()), p = first ? partyAt(n, options().limits.min_answers) : null, r = replyTo(q.id, id, turn++);
    speak(r.say); scene.act(p ? 'dance' : r.act);
    if (!p) { onward(REPLY); return; }
    party.replaceChildren(el('strong', { textContent: p.title }), el('span', { textContent: p.text })); party.hidden = false; root.classList.add('partying'); scene.confetti(); ahead = p.enough ? list.findIndex((s) => s.id === 'interests') : null;
    clearTimeout(timer); timer = setTimeout(() => { // the new place takes a moment to be drawn: behind the party, not while the next question comes in
      if (list[ahead ?? at + 1]?.question) scene.place(placeAt(ahead ?? at + 1));
      timer = setTimeout(() => go(ahead ?? at + 1), 120);
    }, p.enough ? PARTY + 700 : PARTY);
  }
  function forward() {
    const s = list[at], wrong = wrongOn(s, problems());
    if (s.id === 'done') { finish(); return; }
    if (wrong) { say(wrong, true); scene.act('think'); return; }
    go(ahead ?? at + 1);
  }
  async function finish() {
    if (busy) return;
    const first = Object.keys(problems())[0];
    if (first) { if (screenOf(list, first, draft()) === list.length - 1) say(problems()[first], true); else { go(screenOf(list, first, draft())); say(problems()[first], true); } return; }
    busy = true; say(''); refresh();
    const wrong = await save();
    busy = false;
    if (!wrong) { close(); return; }
    if (wrong.field) go(screenOf(list, wrong.field, draft()), { quiet: true }); else refresh();
    say(wrong.text, true);
  }

  // ---- the kinds of screens ----
  /** Buttons to pick one of (tap: goes on by itself) or several of. small: a row of words, not tiles. */
  function choices(items, { has, pick, many = false, small = false, name, then = null }) {
    const box = el('div', { className: small ? 'guide-pills' : 'guide-tiles', role: 'group' });
    box.setAttribute('aria-label', name);
    for (const { id, label, sign } of items) {
      const b = el('button', { type: 'button' }, sign ? el('span', { textContent: sign, ariaHidden: 'true' }) : null, el('span', { textContent: label }));
      b.addEventListener('click', () => {
        if (!many && box.classList.contains('picked') && has(id)) { go(ahead ?? at + 1); return; } // pressed again: no need to wait
        pick(id); for (const [k, x] of [...box.children].entries()) x.setAttribute('aria-pressed', String(has(items[k].id))); touched(); if (small) { if (!many) onward(); return; } fly(b, sign); box.classList.toggle('picked', !many); if (then) then(id); else if (!many) onward(); });
      b.style.setProperty('--n', box.children.length); b.setAttribute('aria-pressed', String(has(id))); box.append(b);
    }
    return box;
  }
  const several = (items, key, max, name, small) => choices(items, { many: true, small, name, has: (id) => draft()[key].includes(id), pick(id) { const l = draft()[key], had = l.includes(id); if (!toggle(l, id, !had, max) && !had) setTimeout(() => say(`You can pick ${max}. Take one away first.`, true)); } });
  const signed = (items) => items.map((x) => ({ ...x, sign: signOf(x.id) }));
  const slider = (label, key, min, max, show) => {
    const d = draft(), out = el('output', { textContent: show(d[key]) }), r = el('input', { type: 'range', min, max, value: d[key] });
    r.setAttribute('aria-label', label); r.addEventListener('input', () => { d[key] = Number(r.value); touched(); });
    return { row: el('label', { className: 'guide-slider' }, el('span', { textContent: label }), out, r), r, sync() { r.value = d[key]; out.textContent = show(d[key]); } };
  };
  const KINDS = {
    name() {
      const i = el('input', { type: 'text', className: 'guide-big', maxLength: 40, autocomplete: 'off', value: draft().display_name, placeholder: 'Your name' });
      i.setAttribute('aria-labelledby', 'guide-title'); i.addEventListener('input', () => { draft().display_name = i.value; touched(); });
      return [i];
    },
    birth() {
      const d = draft(), L = options().limits, now = new Date().getFullYear(), had = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d.birth_date), v = { year: +(had?.[1] ?? 0), month: +(had?.[2] ?? 0), day: +(had?.[3] ?? 0) }, tells = el('p', { className: 'guide-tells' });
      const pick = (name, entries, part) => { const s = el('select', {}, el('option', { value: 0, textContent: name }), ...entries.map(([n, t]) => el('option', { value: n, textContent: t }))); s.setAttribute('aria-label', name); s.value = v[part]; s.addEventListener('change', () => { v[part] = Number(s.value); set(); }); return s; };
      const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
      const day = pick('Day', upTo(31).map((n) => [n, n]), 'day'), month = pick('Month', MONTHS.map((m, i) => [i + 1, m]), 'month'), year = pick('Year', upTo(L.max_age - L.min_age + 2).map((n) => [now - L.min_age - n + 1, now - L.min_age - n + 1]), 'year');
      const tell = () => { const age = ageOn(d.birth_date); tells.textContent = age === null ? '' : age < L.min_age ? `You must be ${L.min_age} or older.` : `You are ${age}. That is all others see.`; };
      function set() { v.day = Math.min(v.day, daysIn(v.year, v.month)); day.value = v.day; for (const o of day.options) o.hidden = o.value > daysIn(v.year, v.month); d.birth_date = birthFrom(v); tell(); touched(); }
      tell();
      return [el('div', { className: 'guide-birth' }, day, month, year), tells];
    },
    gender: () => [choices(signed(options().genders), { name: 'You are a', has: (id) => draft().gender === id, pick(id) { draft().gender = id; become(id); } })],
    city() {
      const d = draft(), i = el('input', { type: 'text', className: 'guide-big', maxLength: 60, autocomplete: 'off', value: d.city, placeholder: 'Type to search' }), room = el('div');
      const show = (all) => { const t = i.value.trim().toLowerCase(), hits = options().cities.filter((c) => all || c.toLowerCase().includes(t)); room.replaceChildren(choices(hits.map((c) => ({ id: c, label: c })), { small: true, name: 'Cities', has: (c) => d.city === c, pick(c) { d.city = c; i.value = c; } })); };
      i.setAttribute('aria-labelledby', 'guide-title');
      i.addEventListener('input', () => { d.city = i.value; show(false); touched(); });
      show(true);
      return [i, room];
    },
    languages: () => [several(options().languages, 'languages', options().limits.max_languages, 'Languages you speak', true)],
    wants() { // Everyone is all of them: no more is saved than before
      const all = options().genders.map((g) => g.id), l = () => draft().wants_genders, whole = () => all.every((id) => l().includes(id));
      return [choices([...signed(options().genders).map((g) => ({ ...g, label: MANY[g.id] ?? g.label })), { id: ALL, label: 'Everyone', sign: signOf(ALL) }], { many: true, name: 'Who you would like to meet',
        has: (id) => (id === ALL ? whole() : l().includes(id)), pick(id) { if (id === ALL) draft().wants_genders = whole() ? [] : [...all]; else toggle(l(), id, !l().includes(id)); } })];
    },
    range() {
      const d = draft(), L = options().limits, years = (n) => `${n}`, a = slider('From age', 'age_min', L.min_age, L.max_age, years), b = slider('To age', 'age_max', L.min_age, L.max_age, years);
      a.r.addEventListener('input', () => { d.age_max = Math.max(d.age_max, d.age_min); a.sync(); b.sync(); refresh(); }); b.r.addEventListener('input', () => { d.age_min = Math.min(d.age_min, d.age_max); a.sync(); b.sync(); refresh(); });
      const km = [...new Set([...KM.filter((n) => n <= L.max_travel_km), Number(d.travel_km)])].filter((n) => n > 0).sort((x, y) => x - y);
      return [el('div', { className: 'guide-sliders' }, a.row, b.row), el('h2', { textContent: 'You would travel up to' }), choices(km.map((n) => ({ id: n, label: `${n} km` })), { many: true, small: true, name: 'How far you would travel', has: (n) => Number(d.travel_km) === n, pick(n) { d.travel_km = n; } })];
    },
    intent: () => [choices(signed(options().intents), { name: 'What you are hoping for', has: (id) => draft().intent === id, pick(id) { draft().intent = id; } })],
    question(s) {
      const d = draft(), q = s.question, more = el('details', { className: 'guide-more' }, el('summary', { textContent: 'Does a friend have to answer the same?' }), el('div'));
      const fill = () => {
        const e = d.answers[q.id]; more.hidden = !e?.answer; if (more.hidden) return;
        const strict = el('p', { textContent: e.importance === 'dealbreaker' ? 'Dealbreaker: you and someone whose answer you do not accept are never suggested to each other.' : '' });
        more.lastChild.replaceChildren(el('h2', { textContent: 'Answers you are fine with' }), choices(q.answers, { many: true, small: true, name: 'Answers you are fine with', has: (id) => e.accepted.includes(id), pick: (id) => toggle(e.accepted, id, !e.accepted.includes(id)) }),
          el('h2', { textContent: 'How much it matters' }), choices(options().importance, { many: true, small: true, name: 'How much it matters', has: (id) => e.importance === id, pick(id) { e.importance = id; fill(); } }), strict);
      };
      more.addEventListener('toggle', () => { if (more.open) { clearTimeout(timer); body.firstChild?.classList.remove('gone'); endParty(); ahead = null; } });
      fill();
      let first = false;
      const box = choices(q.answers.map((a) => ({ ...a, sign: signOf(q.id, a.id) })), { name: q.text, has: (id) => d.answers[q.id]?.answer === id, pick(id) { first = !d.answers[q.id]?.answer; setAnswer(d.answers, q, id); fill(); }, then(id) { if (more.open) speak(replyTo(q.id, id, turn++).say); else answered(q, id, first); } });
      return [box, more];
    },
    interests: () => [several(signed(options().interests), 'interests', options().limits.max_interests, 'Interests', true)],
    card: () => extra.card(), hello: () => extra.hello(), private: () => extra.private(),
    done() {
      const p = problems(), d = draft(), seen = new Set(), todo = [];
      for (const [f, text] of Object.entries(p)) { const i = screenOf(list, f, d); if (f === 'consent' || seen.has(i)) continue; seen.add(i); const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', () => go(i)); todo.push(b); }
      const out = [el('p', { textContent: todo.length ? 'Almost there. Tap to fill in what is missing:' : isNew() ? 'Everything is filled in. Create your profile and see who fits you.' : 'Save, and your card is up to date.' })];
      if (todo.length) out.push(el('div', { className: 'guide-todo' }, ...todo));
      if (isNew()) { const c = el('input', { type: 'checkbox', checked: d.consent }); c.addEventListener('change', () => { d.consent = c.checked; touched(); }); out.push(el('label', { className: 'consent' }, c, el('span', { textContent: extra.consent }))); }
      return out;
    },
  };

  function draw() {
    const s = list[at], title = el('h1', { id: 'guide-title', textContent: words(s.title), tabIndex: -1 }), n = s.question ? countAnswered(draft()) : 0, need = options().limits.min_answers;
    const note = s.question ? `${n >= need ? `${n} of ${options().questions.length} answered. Each one more makes your suggestions better.` : `${n} of ${need} answered.`} Only used to suggest people, never shown.` : words(s.note);
    const dots = s.question ? el('div', { className: 'guide-dots', ariaHidden: 'true' }, ...Array.from({ length: ROUND }, (_, i) => el('i', { className: i < (n % ROUND || (n && draft().answers[s.question.id]?.answer ? ROUND : 0)) ? 'on' : '' }))) : null;
    body.replaceChildren(el('div', { className: `guide-screen guide-${s.kind}${back2 ? ' back' : ''}` }, dots, title, note ? el('p', { className: 'guide-note', textContent: note }) : null, ...KINDS[s.kind](s)));
    if (s.say || !s.question) speak(s.say); // else what it answered stays a while
    root.querySelector('main').scrollTop = 0; root.dataset.kind = s.kind;
    refresh();
    const typed = matchMedia('(pointer: fine)').matches && body.querySelector('.guide-big'); // on a phone the keyboard would cover the question
    (typed || title).focus({ preventScroll: true });
  }

  function close() {
    if (root.hidden) return;
    clearTimeout(timer); endParty(); root.hidden = true; body.replaceChildren(); document.body.classList.remove('dating-full'); scene.off(); onClose();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
  PARTS.forEach((name, i) => { const b = el('button', { type: 'button' }, el('i', {}, el('b')), el('span', { textContent: name })); b.addEventListener('click', () => go(startOf(i))); bar.append(b); });
  shut.addEventListener('click', close); back.addEventListener('click', () => go(at - 1, { quiet: true })); next.addEventListener('click', forward); store.addEventListener('click', finish);
  enough.addEventListener('click', () => go(list.findIndex((s) => s.id === 'interests')));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    if (e.key === 'Enter' && !e.isComposing && e.target.classList?.contains('guide-big')) { e.preventDefault(); forward(); }
    if (e.key !== 'Tab') return; // the page behind is not for now
    const all = [...root.querySelectorAll('button, input, select, textarea, summary')].filter((x) => !x.disabled && x.offsetParent), end = e.shiftKey ? all[0] : all.at(-1);
    if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
  });
  return {
    get on() { return !root.hidden; },
    /** where: the id of a screen, a part (0 to 4), or nothing: the first that misses something. */
    open(where = null) {
      list = screens(options()); opener = document.activeElement;
      const i = typeof where === 'number' ? startOf(where) : list.findIndex((s) => s.id === where);
      root.hidden = false; document.body.classList.add('dating-full'); scene.on();
      go(i >= 0 ? i : goOnAt(list, draft(), problems()));
    },
    close, say,
    /** The screen is made again, for example with the other look of the avatars. */
    redraw() { if (!root.hidden) { const y = root.querySelector('main').scrollTop; draw(); root.querySelector('main').scrollTop = y; } },
  };
}
