// The dating profile panel (docs/DATING_PROFILES.md): sign up in six short steps, then come back to change or delete the profile. The panel is
// made here and put in the drawer by src/ui/shell.js; its menu button is in index.html. Everything is saved on this computer's backend; the key
// that opens the profile stays in this browser (localStorage), so the profile can be changed only from here.
import './dating.css';
import { askVideo, blockPerson, deleteProfile, getDatingOptions, getProfile, meetAgain, reportPerson, saveProfile, signUpProfile, tellDate } from '../api.js';
import { FRIENDS, consentText, storedOn } from '../friends.js';
import { createDateView } from './dateView.js';
import { createFigure } from './figure.js';
import { createIntro } from './intro.js';
import { buildControls } from './build.js';
import { lookFromStage, lookToAvatar, sameLook } from './look.js';
import { createPeople } from './people.js';
import { createPortraits } from './portrait.js';
import { invitation } from './talk.js';
import { STEPS, checkDraft, countAnswered, dropDraft, emptyDraft, forgetMe, fromProfile, introProblem, keepDraft, keptDraft, loadMe, saveMe, setAnswer, stepOf, toBody, toggle } from './profile.js';

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return e;
}
const field = (label, input, note) => el('label', { className: 'dating-field' }, el('span', { textContent: label }), input, note ? el('small', { className: 'hint', textContent: note }) : null);
const select = (choices, value, blank) => {
  const s = el('select');
  if (blank) s.append(el('option', { value: '', textContent: blank }));
  for (const c of choices) s.append(el('option', { value: c.id, textContent: c.label }));
  s.value = value ?? '';
  return s;
};

/** Checkbox chips for picking several of a list. */
function chips(choices, list, { max = Infinity, onChange = () => {}, name }) {
  const box = el('div', { className: 'dating-chips', role: 'group' });
  box.setAttribute('aria-label', name);
  const sync = () => { for (const i of box.querySelectorAll('input')) i.disabled = !i.checked && list.length >= max; };
  for (const c of choices) {
    const input = el('input', { type: 'checkbox', checked: list.includes(c.id) });
    input.addEventListener('change', () => { input.checked = toggle(list, c.id, input.checked, max); sync(); onChange(); });
    box.append(el('label', { className: 'dating-chip' }, input, el('span', { textContent: c.label })));
  }
  sync();
  return box;
}

/** The answer, the answers accepted and how much it matters, for one question (or one private field). */
function answerBlock(q, entries, options, onChange = () => {}) {
  const wrap = el('div', { className: 'dating-question' });
  const draw = () => {
    const e = entries[q.id];
    const mine = select(q.answers, e?.answer, 'Skip this one');
    mine.setAttribute('aria-label', `Your answer: ${q.text}`);
    mine.addEventListener('change', () => { setAnswer(entries, q, mine.value); draw(); wrap.querySelector('select').focus(); onChange(); });
    wrap.replaceChildren(el('p', { className: 'dating-q-text', textContent: q.text }), field('Your answer', mine));
    if (!e?.answer) return;
    const imp = select(options.importance, e.importance);
    imp.addEventListener('change', () => { e.importance = imp.value; draw(); wrap.querySelector('.dating-importance select')?.focus(); onChange(); }); // drawn again: the Dealbreaker note
    const matters = field('How much it matters', imp, e.importance === 'dealbreaker' ? 'Dealbreaker: you and someone whose answer you do not accept are never suggested to each other.' : null);
    matters.classList.add('dating-importance');
    wrap.append(
      el('p', { className: 'dating-sub', textContent: 'Answers you accept from a friend' }),
      chips(q.answers, e.accepted, { name: `Answers you accept: ${q.text}`, onChange }),
      matters,
    );
  };
  draw();
  return wrap;
}

/**
 * @param rooms rooms/panel.js, say (words), stage and body: for a date with a match (dateView.js)
 * @param currentAvatarId () -> id of the avatar built from a photo that is on the stage now, or null
 * @param view { stage, reducedMotion, hush, lipDelay }: for the avatars on the cards (portrait.js) and what they say (intro.js); onStage () -> { kind, spec, look } of the avatar on the stage
 */
export function initDating({ currentAvatarId = () => null, rooms = null, say: speak = () => {}, stage = null, body: avatarBody = null, view = null, onStage = null, storage = window.localStorage, session = window.sessionStorage } = {}) {
  const status = el('p', { id: 'dating-status', className: 'hint' });
  status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const stepsNav = el('ol', { id: 'dating-steps' });
  const body = el('div', { id: 'dating-body' });
  const back = el('button', { type: 'button', textContent: 'Back' });
  const next = el('button', { type: 'button', className: 'primary', textContent: 'Next' });
  const tabs = el('div', { id: 'dating-tabs', role: 'group', hidden: true });
  tabs.setAttribute('aria-label', 'Friends');
  const peopleBox = el('div', { id: 'dating-people', hidden: true });
  const dateBox = el('div', { id: 'dating-date', hidden: true });
  const about = el('p', { className: 'dating-step-of' });
  // what somebody new reads first: what this is and what one gets, before anything is asked
  const begin = el('button', { type: 'button', className: 'primary', textContent: 'Create my profile' }), around = el('button', { type: 'button', textContent: 'Look around the square first' });
  const point = (sign, title, words) => el('li', {}, el('span', { textContent: sign, ariaHidden: 'true' }), el('div', {}, el('strong', { textContent: title }), el('p', { textContent: words })));
  const greet = el('div', { id: 'dating-greet', hidden: true },
    el('h3', { textContent: 'Make friends as your avatar' }),
    el('ul', {},
      point('🧩', 'Find people who fit you', 'Answer a few questions and see who shares your interests, and why.'),
      point('👋', 'Say hello your way', 'Your avatar speaks for you. No photo is needed.'),
      point('🏖️', 'Hang out together', 'Connect, write, then meet as avatars at the beach, in the mountains or by candlelight.')),
    begin, around,
    el('p', { className: 'hint', textContent: 'Six short steps; one of them is optional. In the square you can walk about without a profile.' }));
  const form = el('div', { id: 'dating-form' }, stepsNav, about, body, el('div', { className: 'row dating-nav' }, back, next));
  const panel = el('aside', { id: 'dating-panel', hidden: true },
    el('h2', { textContent: 'Friends' }),
    el('p', { className: 'hint help', textContent: 'Make friends as avatars. Others will first meet your avatar, and no photo is needed. '
      + 'It is kept on this computer only, for testing with friends; nothing goes online. No question asks how you look.' }),
    dateBox, tabs, peopleBox, greet, form, status);
  document.body.appendChild(panel);

  let options = null, draft = emptyDraft(), me = loadMe(storage), step = 0, q = 0, problems = {}, saving = false, confirmDelete = false, tab = 'people', fresh = false; // fresh: nothing was filled in yet, so the welcome shows
  const say = (text, kind = '') => {
    status.textContent = text; status.dataset.kind = kind;
    if (kind) requestAnimationFrame(() => status.scrollIntoView({ block: 'nearest' })); // on a phone it is below what shows of the panel
  };

  const portraits = view && createPortraits(view), intro = view && createIntro({ hush: view.hush, lipDelay: view.lipDelay });
  let mine = null; // the figure of their own card in step 6
  view?.stage.drawing.onChange(() => { if (panel.hidden) return; if (tab === 'profile') draw(); if (me) people.refresh(); }); // realistic or stylized: the cards as the stage

  // ---- people, matches, my profile: once there is a profile ----
  const TABS = [['people', 'People'], ['matches', 'Connected'], ['profile', 'My profile']];
  const dates = rooms && stage && createDateView({
    box: dateBox, rooms, name: () => draft.display_name, say: speak, stage,
    body: { wanted: () => ({ woman: 'female', man: 'male' })[draft.gender] ?? null, now: () => avatarBody?.now() ?? null, use: (kind) => avatarBody?.use(kind),
      /** The avatar on our card, when the one on the stage is another and not made from a photo: how to put it on. */
      card: () => (avatarBody?.wear && draft.show_look && draft.look && !currentAvatarId() && !sameLook(draft.look, lookFromStage(onStage())) ? () => avatarBody.wear(lookToAvatar(draft.look)) : null) },
    invite: (id, code) => people.write(id, invitation(code)),
    async again(id, yes) { const r = await meetAgain(me, id, yes); return r.ok ? r.body : null; },
    dated: (id, date) => { tellDate(me, id, date); }, // only for the suggestions: nothing to say when it fails
    photo: (id) => people.photoStep(id) >= 3 && !!draft.avatar_id && currentAvatarId() === draft.avatar_id, // the photo they said yes for, not another on the stage
    async video(id, word) { const r = await askVideo(me, id, word); return r.ok ? r.body : r.status ? { ready: false, mine: false, both: false } : null; }, // refused: no match any more, or the photos are hidden
    async block(id) { const r = await blockPerson(me, id); return r.ok || r.status === 404; }, // 404: they blocked first, or are gone
    async report(id, report) { const r = await reportPerson(me, id, report); return r.ok ? null : r.body?.error?.message ?? 'The report could not be saved. Is the backend running?'; },
    reasons: () => options?.report_reasons ?? [],
    onEnd: () => { people.gone(); people.show(); panel.scrollTop = 0; },
  });
  const people = createPeople({ box: peopleBox, dates, portraits, intro, say, me: () => me, options: () => options, shown: () => !panel.hidden && tab !== 'profile' && !dates?.on, view: () => tab, go: (t) => showTab(t), onCount: drawTabs });
  function drawTabs() {
    tabs.hidden = !me || !options;
    const news = people.news;
    for (const b of tabs.children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
      if (b.dataset.tab === 'matches') { b.dataset.news = news || ''; b.setAttribute('aria-label', news ? `Connected, ${news} new` : 'Connected'); }
    }
    const nav = document.getElementById('nav-dating');
    if (nav) { nav.dataset.news = me && news ? String(news) : ''; nav.title = me && news ? `${news} new in Connected` : ''; }
    greet.hidden = !fresh || !!me || !options; form.hidden = !greet.hidden || (!!me && tab !== 'profile'); peopleBox.hidden = !me || !form.hidden;
  }
  function showTab(t) { tab = t; say(''); confirmDelete = false; draw(); people.show(); panel.scrollTop = 0; }
  for (const [id, label] of TABS) {
    const b = el('button', { type: 'button', textContent: label });
    b.dataset.tab = id;
    b.addEventListener('click', () => showTab(id));
    tabs.append(b);
  }

  async function start() {
    say('Loading…'); body.replaceChildren(); form.classList.add('waiting');
    const o = await getDatingOptions();
    if (!o.ok) { away(o.body?.error?.message ?? 'The backend did not give the profile questions. Start it again (it has them since this version).'); return; }
    options = o.body;
    if (me) {
      const r = await getProfile(me.id, me.key);
      if (r.ok) { draft = fromProfile(r.body); say(''); }
      else if (r.status === 403 || r.status === 404) { forgetMe(storage); me = null; say('Your saved profile is no longer on this computer, so you can sign up again.'); }
      else { options = null; away(r.body?.error?.message ?? 'Your profile could not be loaded.'); return; }
    } else say('');
    form.classList.remove('waiting');
    const kept = !me && keptDraft(session);
    fresh = !me && !kept;
    if (kept) { ({ draft, step } = kept); q = Math.max(0, options.questions.findIndex((x) => !draft.answers[x.id]?.answer)); say('Welcome back. What you filled in is still here.'); }
    draw();
    people.show();
  }

  begin.addEventListener('click', () => { fresh = false; say(''); goto(0); body.querySelector('input')?.focus({ preventScroll: true }); });
  around.addEventListener('click', () => document.getElementById('nav-world')?.click());

  /** Nothing can be shown yet: says why, and the way on. */
  function away(why) { say(why, 'error'); const again = el('button', { type: 'button', className: 'primary', textContent: 'Try again' }); again.addEventListener('click', start); body.replaceChildren(again); }
  const keep = () => { if (options && !me) keepDraft(session, draft, step); };
  for (const type of ['input', 'change', 'click']) form.addEventListener(type, () => setTimeout(keep));

  function goto(i) { step = Math.max(0, Math.min(STEPS.length - 1, i)); confirmDelete = false; draw(); panel.scrollTop = 0; }

  function draw() {
    if (!options) return;
    drawTabs();
    if (form.hidden) return;
    const all = checkDraft(draft, options, { signingUp: !me });
    stepsNav.replaceChildren(...STEPS.map((s, i) => {
      const b = el('button', { type: 'button', textContent: `${i + 1}`, title: s.title });
      b.setAttribute('aria-label', `Step ${i + 1}: ${s.title}`);
      if (i === step) b.setAttribute('aria-current', 'step');
      if (Object.keys(all).some((f) => stepOf(f) === s.id)) b.dataset.todo = 'true';
      b.addEventListener('click', () => goto(i));
      return el('li', {}, b);
    }));
    const id = STEPS[step].id;
    body.replaceChildren(el('h3', { textContent: STEPS[step].title }), ...DRAW[id](), ...errorsFor(id));
    about.textContent = `Step ${step + 1} of ${STEPS.length}`;
    back.disabled = step === 0;
    next.hidden = step === STEPS.length - 1; next.textContent = next.hidden ? 'Next' : `Next: ${STEPS[step + 1].title}`;
  }

  const errorsFor = (id) => {
    const list = Object.entries(problems).filter(([f]) => stepOf(f) === id).map(([, m]) => el('li', { textContent: m }));
    return list.length ? [el('ul', { className: 'dating-errors' }, ...list)] : [];
  };
  const text = (key, props = {}) => {
    const i = el('input', { type: 'text', value: draft[key] ?? '', ...props });
    i.addEventListener('input', () => { draft[key] = i.value; });
    return i;
  };
  const number = (key, min, max) => {
    const i = el('input', { type: 'number', min, max, step: 1, value: draft[key] });
    i.addEventListener('input', () => { draft[key] = i.value === '' ? '' : Number(i.value); });
    return i;
  };
  const pick = (key, choices, blank) => {
    const s = select(choices, draft[key], blank);
    s.addEventListener('change', () => { draft[key] = s.value; });
    return s;
  };

  const DRAW = {
    about() {
      const L = options.limits;
      const birth = el('input', { type: 'date', value: draft.birth_date, max: new Date().toISOString().slice(0, 10) });
      birth.addEventListener('input', () => { draft.birth_date = birth.value; });
      const cities = el('datalist', { id: 'dating-cities' }, ...options.cities.map((c) => el('option', { value: c })));
      const city = text('city', { maxLength: 60, autocomplete: 'off' });
      city.setAttribute('list', 'dating-cities');
      const out = [
        field('Your name', text('display_name', { maxLength: 40, autocomplete: 'off' }), 'What others see: a first name or a nickname is enough.'),
        field('Birth date', birth, `You must be ${L.min_age} or older. Others see only your age.`),
        field('Gender', pick('gender', options.genders, 'Pick one')),
        field('City', city, 'Pick from the list to find people by distance; any other city is kept as you write it.'), cities,
        el('p', { className: 'dating-sub', textContent: `Languages you speak (up to ${L.max_languages})` }),
        chips(options.languages, draft.languages, { max: L.max_languages, name: 'Languages you speak' }),
      ];
      if (!me) {
        const consent = el('input', { type: 'checkbox', checked: draft.consent });
        consent.addEventListener('change', () => { draft.consent = consent.checked; });
        out.push(el('label', { className: 'consent' }, consent, el('span', { textContent: consentText() })));
      }
      return out;
    },
    wants() {
      const L = options.limits;
      const ages = el('div', { className: 'row' }, number('age_min', L.min_age, L.max_age), el('span', { textContent: 'to' }), number('age_max', L.min_age, L.max_age));
      ages.setAttribute('role', 'group'); ages.setAttribute('aria-label', 'Ages you would like to meet');
      const intent = el('div', { className: 'dating-chips', role: 'radiogroup' });
      intent.setAttribute('aria-label', 'What you are looking for');
      for (const c of options.intents) {
        const r = el('input', { type: 'radio', name: 'dating-intent', value: c.id, checked: draft.intent === c.id });
        r.addEventListener('change', () => { if (r.checked) draft.intent = c.id; });
        intent.append(el('label', { className: 'dating-chip' }, r, el('span', { textContent: c.label })));
      }
      return [
        el('p', { className: 'dating-sub', textContent: 'I would like to meet' }),
        chips(options.genders, draft.wants_genders, { name: 'Genders you would like to meet' }),
        el('p', { className: 'dating-sub', textContent: 'Aged' }), ages,
        field('How far you would travel (km)', number('travel_km', 1, L.max_travel_km)),
        el('p', { className: 'dating-sub', textContent: 'Looking for' }), intent,
      ];
    },
    questions() {
      const all = options.questions, L = options.limits;
      q = Math.max(0, Math.min(all.length - 1, q));
      const count = el('p', { className: 'hint', id: 'dating-count' });
      const showCount = () => { const n = countAnswered(draft); count.textContent = `Question ${q + 1} of ${all.length}. ${n} answered, ${n >= L.min_answers ? 'enough' : `${L.min_answers - n} more needed`}.`; };
      showCount();
      const prev = el('button', { type: 'button', textContent: '‹ Previous question', disabled: q === 0 });
      const after = el('button', { type: 'button', textContent: 'Next question ›', disabled: q === all.length - 1 });
      prev.addEventListener('click', () => { q -= 1; draw(); });
      after.addEventListener('click', () => { q += 1; draw(); });
      return [
        el('p', { className: 'hint', textContent: `Answer at least ${L.min_answers}; skip any you would rather not. Your answers are used only to suggest people: nobody else sees them.` }),
        count, answerBlock(all[q], draft.answers, options, showCount), el('div', { className: 'row' }, prev, after),
      ];
    },
    interests() {
      const n = el('p', { className: 'hint' }), L = options.limits;
      const show = () => { n.textContent = `${draft.interests.length} of up to ${L.max_interests} picked.`; };
      show();
      return [n, chips(options.interests, draft.interests, { max: L.max_interests, name: 'Interests', onChange: show })];
    },
    private() {
      const out = [el('p', { className: 'hint', textContent: 'Optional, and off unless you turn one on. When on, it is used only to suggest people and never shown to anyone. Turning it off deletes your answer.' })];
      const entries = draft.sensitive, fresh = (sq, on) => ({ on, accepted: sq.answers.map((a) => a.id), importance: 'somewhat' });
      for (const sq of options.sensitive) {
        entries[sq.id] ??= fresh(sq, false);
        const on = el('input', { type: 'checkbox', checked: !!entries[sq.id].on });
        const inner = el('div', { hidden: !on.checked });
        const fill = () => inner.replaceChildren(answerBlock(sq, entries, options));
        on.addEventListener('change', () => { entries[sq.id] = fresh(sq, on.checked); inner.hidden = !on.checked; fill(); }); // off: the answer is dropped
        inner.addEventListener('change', () => { entries[sq.id] ??= fresh(sq, true); entries[sq.id].on = true; }); // after answerBlock's own handler
        fill();
        out.push(el('label', { className: 'consent' }, on, el('span', { textContent: `Use ${sq.text.toLowerCase().replace(/^your /, 'my ')} to suggest people` })), inner);
      }
      return out;
    },
    save() {
      const out = [];
      mine = null;
      if (portraits && onStage) out.push(...cardAvatar());
      if (intro) out.push(...cardHello());
      out.push(photoAvatar());
      const { intro: hello, ...left } = checkDraft(draft, options, { signingUp: !me }); // the hello is still being typed here: it is checked on saving
      if (Object.keys(left).length) out.push(el('p', { className: 'hint', textContent: 'Still to do before saving:' }), el('ul', { className: 'dating-errors' }, ...Object.values(left).map((m) => el('li', { textContent: m }))));
      const save = el('button', { type: 'button', className: 'primary', textContent: me ? 'Save changes' : 'Create my profile', disabled: saving || !!Object.keys(left).length });
      save.addEventListener('click', submit);
      out.push(el('div', { className: 'row' }, save));
      if (me) {
        const del = el('button', { type: 'button', className: 'dating-delete', textContent: confirmDelete ? 'Press again to delete it for good' : 'Delete my profile' });
        del.addEventListener('click', remove);
        out.push(el('div', { className: 'row' }, del), el('p', { className: 'hint', textContent: `Deleting removes your profile, answers and messages from ${storedOn()}; reports about anyone stay for whoever runs this test.${FRIENDS ? '' : ' Your avatar stays; delete it in the Photo panel.'}` }));
      }
      return out;
    },
  };

  /** The avatar on their card: whether it is there, how it looks, and changing it. */
  function cardAvatar() {
    const take = () => { draft.look = lookFromStage(onStage(), draft.gender); };
    if (draft.show_look && !draft.look) take();
    const show = el('input', { type: 'checkbox', checked: draft.show_look });
    show.addEventListener('change', () => { draft.show_look = show.checked; draw(); });
    const out = [el('label', { className: 'consent' }, show, el('span', { textContent: 'Show my avatar on my card. Others see its body, colours, hair and clothes; never your photo or anything measured on your face.' }))];
    if (!draft.show_look) return out;
    const hue = me ? parseInt(me.id.slice(0, 4), 16) % 360 : 255;
    mine = createFigure({ portraits, hue, name: 'How your avatar looks on your card', press: false });
    const redraw = () => mine.set(draft.look);
    const build = buildControls({ look: () => draft.look, set(l) { draft.look = l; redraw(); } });
    const copy = el('button', { type: 'button', textContent: 'Copy the avatar on the stage' });
    copy.addEventListener('click', () => { take(); draw(); });
    const wear = avatarBody?.wear && !currentAvatarId() ? el('button', { type: 'button', textContent: 'Show it on the stage' }) : null;
    wear?.addEventListener('click', () => avatarBody.wear(lookToAvatar(draft.look)));
    redraw();
    return [...out, mine.box, build.box, el('div', { className: 'row' }, copy, wear), el('p', { className: 'hint', textContent: 'For hats, jewellery and more, use Dress up first, then copy it here. On a hangout the avatar on the stage is seen; the hangout offers you this one.' })];
  }

  /** The avatar from a photo: an extra, never needed to join. */
  function photoAvatar() {
    const current = currentAvatarId(), have = current ?? draft.avatar_id;
    const box = el('details', { className: 'dating-photo-extra', open: !!have }, el('summary', { textContent: 'Optional: an avatar from your photo' }));
    if (have) {
      const link = el('input', { type: 'checkbox', checked: draft.link_avatar });
      link.addEventListener('change', () => { draft.link_avatar = link.checked; });
      const which = current && draft.avatar_id && current !== draft.avatar_id ? 'Link the avatar on the stage now (in place of the one linked before)'
        : current ? 'Link the avatar on the stage now' : 'Keep my linked avatar';
      box.append(el('label', { className: 'consent' }, link, el('span', { textContent: `${which}. Others see the avatar first; your photo stays on this computer.` })));
    } else box.append(el('p', { className: 'hint', textContent: 'You can join, connect and hang out without a photo. With one you can later show someone you are connected with your photo step by step, only when you both say yes. To add it now or any time later: build an avatar in the Photo panel, then come back here to link it.' }));
    return box;
  }

  /** What their avatar says on the card, the voice, and hearing it. */
  function cardHello() {
    const most = options.limits.max_intro ?? 160;
    const words = el('textarea', { rows: 3, maxLength: most, value: draft.intro, placeholder: 'Hi, I\u2019m \u2026 I love \u2026' });
    const voice = el('select', {}, el('option', { value: '', textContent: 'One that fits my avatar' }));
    const left = el('small', { className: 'hint' }), hear = el('button', { type: 'button', textContent: '\u25B6 Hear it' });
    const count = () => { const wrong = introProblem(draft.intro, most); left.textContent = wrong ?? `${[...draft.intro].length} of ${most}. Everyone who sees your card can read and hear it. The voices speak English.`; hear.disabled = !draft.intro.trim() || !!wrong; };
    words.addEventListener('input', () => { draft.intro = words.value; count(); });
    voice.addEventListener('change', () => { draft.intro_voice = voice.value; });
    intro.voices().then((list) => { for (const v of list) voice.append(el('option', { value: v.id, textContent: `${v.name} (${v.gender.toLowerCase()})` })); voice.value = draft.intro_voice; if (voice.selectedIndex < 0) voice.value = ''; });
    hear.addEventListener('click', async () => {
      if (hear.dataset.on) { intro.stop(); return; }
      hear.dataset.on = 'yes'; hear.textContent = '\u25A0 Stop'; say('');
      const wrong = await intro.say({ text: draft.intro.trim(), voice: draft.intro_voice, kind: draft.show_look ? draft.look?.kind : null, gender: draft.gender, figure: mine, anchor: hear });
      delete hear.dataset.on; hear.textContent = '\u25B6 Hear it';
      if (wrong) say(wrong, 'error');
    });
    count();
    return [field('Say hello (optional): your avatar says it on your card', words), left, field('Voice', voice), el('div', { className: 'row' }, hear)];
  }

  async function submit() {
    if (saving) return;
    problems = checkDraft(draft, options, { signingUp: !me });
    if (Object.keys(problems).length) { goto(STEPS.findIndex((s) => s.id === stepOf(Object.keys(problems)[0]))); return; }
    saving = true; draw(); say('Saving…');
    const sent = toBody(draft, options, { currentAvatar: currentAvatarId(), signingUp: !me });
    const r = me ? await saveProfile(me.id, me.key, sent) : await signUpProfile(sent);
    saving = false;
    if (r.ok) {
      const made = !me, profile = made ? r.body.profile : r.body;
      if (made) { me = { id: profile.id, key: r.body.key }; saveMe(storage, me); dropDraft(session); }
      draft = fromProfile(profile); problems = {};
      if (made) { tab = 'people'; step = 0; }
      people.refresh();
      say(made ? 'Your profile is made. Here is who fits you; change your profile in My profile.' : 'Saved.', 'good');
    } else {
      problems = r.body?.fields ?? {};
      say(r.body?.error?.message ?? 'The profile could not be saved.', 'error');
      if (r.status === 403 || r.status === 404) { forgetMe(storage); me = null; }
      const first = Object.keys(problems)[0];
      if (first) { step = STEPS.findIndex((s) => s.id === stepOf(first)); }
    }
    draw();
  }

  async function remove() {
    if (!me) return;
    if (!confirmDelete) { confirmDelete = true; draw(); return; }
    const r = await deleteProfile(me.id, me.key);
    if (r.ok || r.status === 404) {
      forgetMe(storage); me = null; people.clear(); tab = 'people'; draft = emptyDraft(); dropDraft(session); step = 0; q = 0; problems = {}; confirmDelete = false; fresh = true;
      say(`Your profile is deleted from ${storedOn()}.`, 'good');
    } else say(r.body?.error?.message ?? 'The profile could not be deleted.', 'error');
    draw();
  }

  back.addEventListener('click', () => goto(step - 1));
  next.addEventListener('click', () => goto(step + 1));
  if (me) people.refresh(); // so the menu shows new matches and messages before the panel is opened
  let started = false;
  new MutationObserver(() => { if (!panel.hidden && !started) { started = true; start(); } else if (!panel.hidden) { draw(); if (me) people.show(); } })
    .observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  return {
    panel,
    /** Our profile, { id, key }, or null. */
    get me() { return me; },
    /** A date with someone who became a match in the avatar world: opens the panel. from: see dateView.js join. */
    async meet(who, code, from) {
      if (!dates || !me) return false;
      if (!started) { started = true; await start(); }
      if (panel.hidden) document.getElementById('nav-dating')?.click();
      dates.join(who, code, from);
      return dates.on;
    },
  };
}
