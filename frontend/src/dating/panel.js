// The dating profile panel (docs/DATING_PROFILES.md): what it is for, then the profile itself on the whole screen (guide.js), and
// later changing or deleting it. The panel is
// made here and put in the drawer by src/ui/shell.js; its menu button is in index.html. Everything is saved on this computer's backend; the key
// that opens the profile stays in this browser (localStorage), so the profile can be changed only from here.
import { icon } from '../ui/icons.js';
import './dating.css';
import { askVideo, blockPerson, choosePerson, deleteProfile, getDatingOptions, getProfile, meetAgain, newEvening, reportPerson, saveProfile, signUpProfile, tellDate } from '../api.js';
import { FRIENDS, consentText, keptWhere, storedOn } from '../friends.js';
import { createDateView } from './dateView.js';
import { createFigure } from './figure.js';
import { createGuide } from './guide.js';
import { createIntro } from './intro.js';
import { buildControls } from './build.js';
import { lookFromStage, lookToAvatar, sameLook } from './look.js';
import { createPeople } from './people.js';
import { createPortraits } from './portrait.js';
import { createTonight } from './tonight.js';
import { dateNow, datePlan, storyInvitation, homeInvitation, invitation } from './talk.js';
import { PARTS, preview, progress, screens } from './screens.js';
import { checkDraft, countAnswered, dropDraft, emptyDraft, forgetMe, fromProfile, introProblem, keepDraft, keptDraft, loadMe, saveMe, setAnswer, toBody, toggle } from './profile.js';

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
 * @param pets () -> pets/index.js: our own pet comes along to a hangout
 * @param currentAvatarId () -> id of the avatar built from a photo that is on the stage now, or null
 * @param view { stage, reducedMotion, hush, lipDelay }: for the avatars on the cards (portrait.js) and what they say (intro.js); onStage () -> { kind, spec, look } of the avatar on the stage
 */
export function initDating({ currentAvatarId = () => null, rooms = null, pets = () => null, say: speak = () => {}, stage = null, body: avatarBody = null, view = null, onStage = null, storage = window.localStorage, session = window.sessionStorage } = {}) {
  const status = el('p', { id: 'dating-status', className: 'hint' });
  status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const tabs = el('div', { id: 'dating-tabs', role: 'group', hidden: true });
  tabs.setAttribute('aria-label', 'Friends');
  const peopleBox = el('div', { id: 'dating-people', hidden: true });
  const dateBox = el('div', { id: 'dating-date', hidden: true });
  // what somebody new reads first: what this is and what one gets, before anything is asked
  const begin = el('button', { type: 'button', className: 'primary', textContent: 'Create my profile' }), around = el('button', { type: 'button', textContent: 'Look around the World first' });
  const point = (sign, title, words) => el('li', {}, icon(sign), el('div', {}, el('strong', { textContent: title }), el('p', { textContent: words })));
  const greet = el('div', { id: 'dating-greet', hidden: true },
    el('h3', { textContent: 'Make friends as your avatar' }),
    el('ul', {},
      point('match', 'Find people who fit you', 'Answer a few questions and see who shares your interests, and why.'),
      point('message', 'Say hello your way', 'Your avatar speaks for you. No photo is needed.'),
      point('beach', 'Hang out together', 'Connect, write, then meet as avatars at the beach, in the mountains or by candlelight.')),
    begin, around,
    el('p', { className: 'hint', textContent: 'One question at a time, mostly one tap each; close it when you like and go on later. You can walk about in the World without a profile.' }));
  const form = el('div', { id: 'dating-form', hidden: true });
  const panel = el('aside', { id: 'dating-panel', hidden: true },
    el('h2', { textContent: 'Friends' }),
    el('p', { className: 'hint help', textContent: 'Make friends as avatars. Others will first meet your avatar, and no photo is needed. '
      + `${keptWhere()} No question asks how you look.` }),
    dateBox, tabs, peopleBox, greet, form, status);
  document.body.appendChild(panel);

  let options = null, draft = emptyDraft(), me = loadMe(storage), saving = false, confirmDelete = false, tab = me ? 'matches' : 'people', begun = null, saved = '', joined = null; // begun: the screen a sign-up was left at; saved: what the backend has; joined (): back to the Tonight screen when the profile's screens close
  const say = (text, kind = '', show = true) => { // show: scroll to it
    status.textContent = text; status.dataset.kind = kind;
    if (kind && show) requestAnimationFrame(() => status.scrollIntoView({ block: 'nearest' })); // on a phone it is below what shows of the panel
  };

  const portraits = view && createPortraits(view), intro = view && createIntro({ hush: view.hush, lipDelay: view.lipDelay });
  const wide = matchMedia('(max-width: 560px), (max-width: 1100px) and (orientation: portrait)'); // the same as in the style sheets
  const standAside = () => view?.stage.standAt(wide.matches ? null : { x: -0.21 }); // beside the questions; on a phone they are below
  let mine = null; // the figure of their own card
  view?.stage.drawing.onChange(() => { if (panel.hidden) return; if (tab === 'profile') draw(); if (me) people.refresh(); }); // realistic or stylized: the cards as the stage

  // ---- people, matches, my profile: once there is a profile ----
  const TABS = [['people', 'People'], ['matches', 'My friends'], ['profile', 'My profile']];
  let tales = null, square = null, onNews = () => {}; // the World: { on, here (id), go (id), blocked (id), leave () }
  const offSquare = () => { if (square?.on) square.leave(); }; // a hangout and the profile's screens need the stage
  const dates = rooms && stage && createDateView({
    before: offSquare,
    box: dateBox, rooms, pets, name: () => draft.display_name, say: speak, stage,
    body: { wanted: () => ({ woman: 'female', man: 'male' })[draft.gender] ?? null, now: () => avatarBody?.now() ?? null, use: (kind) => avatarBody?.use(kind),
      /** The avatar on our card, when the one on the stage is another and not made from a photo: how to put it on. */
      card: () => (avatarBody?.wear && draft.show_look && draft.look && !currentAvatarId() && !sameLook(draft.look, lookFromStage(onStage())) ? () => avatarBody.wear(lookToAvatar(draft.look)) : null) },
    invite: (id, code) => people.write(id, invitation(code)),
    async again(id, yes) { const r = await meetAgain(me, id, yes); return r.ok ? r.body : null; },
    begun: (id) => { newEvening(me, id); },
    dated: (id, date) => { tellDate(me, id, date); }, // only for the suggestions: nothing to say when it fails
    photo: (id) => people.photoStep(id) >= 3 && !!draft.avatar_id && currentAvatarId() === draft.avatar_id, // the photo they said yes for, not another on the stage
    async video(id, word) { const r = await askVideo(me, id, word); return r.ok ? r.body : r.status ? { ready: false, mine: false, both: false } : null; }, // refused: no match any more, or the photos are hidden
    async block(id) { const r = await blockPerson(me, id); return r.ok || r.status === 404; }, // 404: they blocked first, or are gone
    async report(id, report) { const r = await reportPerson(me, id, report); return r.ok ? null : r.body?.error?.message ?? 'The report could not be saved. Please try again in a moment.'; },
    reasons: () => options?.report_reasons ?? [],
    onEnd: (id) => { people.gone(); if (id) people.open(id); else people.show(); panel.scrollTop = 0; },
  });
  /** To our own place, or to theirs: on the stage of the World (world/index.js, visitHome). */
  async function visit(c, code) {
    if (dates.on || !square?.home) return;
    const no = await square.home({ code, with: c.display_name, profile: c.id, name: draft.display_name, photo: () => people.photoStep(c.id) >= 3 && !!draft.avatar_id && currentAvatarId() === draft.avatar_id,
      invite: (made) => people.write(c.id, homeInvitation(made)), async report(r) { const a = await reportPerson(me, c.id, r); return a.ok; },
      back() { if (panel.hidden) document.getElementById('nav-dating')?.click(); showTab('matches'); people.open(c.id); } });
    if (no) say(no, 'error');
  }
  /** A story with a friend (story/index.js): we ask them along, or go with the code of their invitation. */
  async function playWith(c, code) {
    if (dates.on || !tales) return;
    const no = await tales.play({ code, with: c.display_name, name: draft.display_name, photo: ourPhoto(c.id), invite: (made, title) => people.write(c.id, storyInvitation(made, title)), back: backTo(c.id) });
    if (no) say(no, 'error');
  }
  const ourPhoto = (id) => () => people.photoStep(id) >= 3 && !!draft.avatar_id && currentAvatarId() === draft.avatar_id;
  const backTo = (id) => () => { if (panel.hidden) document.getElementById('nav-dating')?.click(); showTab('matches'); people.open(id); };
  /** On a date (world/index.js, goOut): with the code of their invitation, or we ask them out. -> null, or why not. */
  async function evening(c, { code = null, place = 'cafe' }) {
    const ours = place, over = []; let found = false; // found: an invitation of theirs that we looked up ourselves: it may be over already
    if (dates?.on || !square?.evening) return 'Come back from where you are first.';
    if (!code) { const theirs = await people.asked(c.id, 15 * 60000); if (theirs) { ({ code, place } = theirs); found = true; } } // they are waiting in the car already
    return square.evening({ code, place, with: c.display_name, profile: c.id, name: draft.display_name, photo: ourPhoto(c.id), invite: (made) => people.write(c.id, dateNow(made, ours)),
      ...(found && { over() { over.push(code); return ours; } }), sooner: (made) => people.asked(c.id, 60000, { not: over, before: made }), // both set out at the same moment: whoever asked later comes along with the other
      async report(r) { return (await reportPerson(me, c.id, r)).ok; },
      async again(yes) { const r = await meetAgain(me, c.id, yes); return r.ok ? r.body : null; }, begun() { newEvening(me, c.id); }, dated(total) { tellDate(me, c.id, total); }, back: backTo(c.id) });
  }
  const outWith = async (c, how) => { const no = await evening(c, how); if (no) say(no, 'error'); };
  const people = createPeople({ evenings: dates && { out: (c, place) => outWith(c, { place }), join: outWith }, box: peopleBox, dates, visits: dates && { invite: (c) => visit(c, null), join: visit }, stories: dates && { ready: () => !!tales, invite: (c) => playWith(c, null), join: playWith }, portraits, intro, say, me: () => me, options: () => options, shown: () => !panel.hidden && tab !== 'profile' && !dates?.on, view: () => tab, go: (t) => showTab(t), change: () => guide.open(1), onCount() { drawTabs(); onNews(); }, square: () => (square?.on ? square : null) });
  function drawTabs() {
    tabs.hidden = !me || !options;
    const news = people.news;
    for (const b of tabs.children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
      if (b.dataset.tab === 'matches') { b.dataset.news = news || ''; b.setAttribute('aria-label', news ? `My friends, ${news} new` : 'My friends'); }
    }
    const nav = document.getElementById('nav-dating');
    if (nav) { nav.dataset.news = me && news ? String(news) : ''; nav.title = me && news ? `${news} new in My friends` : ''; }
    greet.hidden = !!me || !options; begin.textContent = begun ? 'Go on with my profile' : 'Create my profile'; form.hidden = !!options && (!me || tab !== 'profile'); peopleBox.hidden = !me || !form.hidden;
  }
  function showTab(t) { tab = t; say(''); confirmDelete = false; draw(); people.show(); panel.scrollTop = 0; }
  for (const [id, label] of TABS) {
    const b = el('button', { type: 'button', textContent: label });
    b.dataset.tab = id;
    b.addEventListener('click', () => showTab(id));
    tabs.append(b);
  }

  /** Answers to questions that are no longer asked are put aside: neither shown nor counted, but saved again as they are. */
  const ours = (d) => { d.older = { ...d.older }; for (const id of Object.keys(d.answers)) if (!options.questions.some((q) => q.id === id)) { d.older[id] = d.answers[id]; delete d.answers[id]; } return d; };

  async function start() {
    say('Loading…'); form.replaceChildren();
    const o = await getDatingOptions();
    if (!o.ok) { away(o.body?.error?.message ?? 'The questions could not be loaded. Please try again in a moment.'); return; }
    options = o.body;
    if (me) {
      const r = await getProfile(me.id, me.key);
      if (r.ok) { draft = ours(fromProfile(r.body)); saved = asSent(); say(''); }
      else if (r.status === 403 || r.status === 404) { forgetMe(storage); me = null; say('Your saved profile is no longer on this computer, so you can sign up again.'); }
      else { options = null; away(r.body?.error?.message ?? 'Your profile could not be loaded.'); return; }
    } else say('');
    const kept = !me && keptDraft(session);
    if (kept) { draft = ours(kept.draft); draft.intent ||= emptyDraft().intent; begun = kept.at; say('Welcome back. What you filled in is still here.'); }
    draw();
    people.show();
  }

  begin.addEventListener('click', () => { say(''); guide.open(begun); if (!currentAvatarId() && draft.gender !== 'man') avatarBody?.ahead?.(); });
  around.addEventListener('click', () => document.getElementById(square?.on ? 'drawer-close' : 'nav-world')?.click());

  /** Nothing can be shown yet: says why, and the way on. */
  function away(why) { form.hidden = false; say(why, 'error'); const again = el('button', { type: 'button', className: 'primary', textContent: 'Try again' }); again.addEventListener('click', start); form.replaceChildren(again); }
  const asSent = () => JSON.stringify(toBody(draft, options, { currentAvatar: currentAvatarId(), signingUp: false }));
  const problemsNow = () => checkDraft(draft, options, { signingUp: !me });

  const guide = createGuide({
    options: () => options, draft: () => draft, isNew: () => !me, problems: problemsNow, save: submit, changed: () => asSent() !== saved,
    extra: { privately: () => privately(), consent: consentText(), private: privateFields, card: () => [...(portraits && onStage ? cardAvatar() : []), photoAvatar()], hello: () => (intro ? cardHello() : []) },
    /** Signing up, the avatar beside the questions becomes a woman or a man too; one made from a photo stays. */
    become(gender) {
      if (me || currentAvatarId()) return;
      const kind = { woman: 'female', man: 'male' }[gender]; draft.look = null;
      if (kind && avatarBody && avatarBody.now() !== kind) avatarBody.use(kind);
    },
    onKeep(id) { if (!me) { begun = id; keepDraft(session, draft, id); } },
    onClose() { intro?.stop(); draw(); if (me) people.show(); const back = joined; joined = null; back?.(); },
    scene: {
      on() { offSquare(); stage?.body?.(); stage?.place('rooftop', true); standAside(); wide.addEventListener('change', standAside); },
      off() { stage?.place(null); wide.removeEventListener('change', standAside); view?.stage.standAt(null); },
      act: (name) => stage?.act?.(name), place: (name) => stage?.place(name), confetti: () => stage?.confetti?.(), calm: () => !!view?.reducedMotion?.(),
    },
  });

  /** Religion and politics are not asked any more; whoever turned one on before can still see it and turn it off. */
  const privately = () => !!me && Object.values(draft.sensitive).some((s) => s?.on);
  /** Each off until it is turned on. */
  function privateFields() {
    const out = [], entries = draft.sensitive, fresh = (sq, on) => ({ on, accepted: sq.answers.map((a) => a.id), importance: 'somewhat' });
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
  }

  /** My profile: the card, each part with what is in it, saving what was changed, and deleting it. */
  function draw() {
    if (!options) return;
    drawTabs();
    if (guide.on) { guide.redraw(); return; }
    if (form.hidden) return;
    const see = preview(draft, options), list = screens(options, { privately: privately() }), far = progress(list, draft, problemsNow(), list.length, options.limits), dirty = asSent() !== saved;
    const holds = [see.city, options.intents.find((i) => i.id === draft.intent)?.label, `${countAnswered(draft)} of ${options.questions.length} questions answered`, `${draft.interests.length} picked`, draft.intro ? 'Your avatar, and a hello' : 'Your avatar; no hello yet'];
    const out = [];
    mine = null;
    if (portraits && draft.show_look && draft.look) { mine = createFigure({ portraits, look: draft.look, hue: parseInt(me.id.slice(0, 4), 16) % 360, name: draft.display_name, letter: [...draft.display_name][0]?.toUpperCase() ?? '' }); out.push(mine.box); }
    out.push(el('h3', { className: 'dating-mine', textContent: see.age ? `${see.name}, ${see.age}` : see.name }));
    out.push(el('div', { className: 'dating-parts' }, ...PARTS.map((name, i) => {
      const b = el('button', { type: 'button' }, el('strong', { textContent: i === 4 ? 'Card' : name }), el('span', { textContent: holds[i] ?? '' }), el('i', { textContent: far[i] < 1 && i < 2 ? 'To do' : 'Change' }));
      b.addEventListener('click', () => { say(''); guide.open(i); }); return b;
    })));
    if (dirty) { const save = el('button', { type: 'button', className: 'primary', textContent: 'Save changes', disabled: saving }); save.addEventListener('click', async () => { const wrong = await submit(); if (wrong) say(wrong.text, 'error'); }); out.push(el('p', { className: 'hint', textContent: 'Your changes are not saved yet.' }), el('div', { className: 'row' }, save)); }
    const del = el('button', { type: 'button', className: 'dating-delete', textContent: confirmDelete ? 'Press again to delete it for good' : 'Delete my profile' });
    del.addEventListener('click', remove);
    out.push(el('div', { className: 'row' }, del), el('p', { className: 'hint', textContent: `Deleting removes your profile, answers and messages from ${storedOn()}; reports about anyone stay for whoever runs this test.${FRIENDS ? '' : ' Your avatar stays; delete it in the Photo panel.'}` }));
    form.replaceChildren(...out);
  }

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
    return [...out, mine.box, build.box, el('div', { className: 'row' }, copy, wear), el('p', { className: 'hint', textContent: 'For hats, jewellery and more, use Style first, then copy it here. On a hangout the avatar on the stage is seen; the hangout offers you this one.' })];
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
    } else box.append(el('p', { className: 'hint', textContent: 'You can join, connect and hang out without a photo. With one you can later show a friend your photo step by step, only when you both say yes. To add it now or any time later: build an avatar in the Photo panel, then come back here to link it.' }));
    return box;
  }

  /** What their avatar says on the card, the voice, and hearing it. */
  function cardHello() {
    if (draft.show_look && !draft.look && onStage) draft.look = lookFromStage(onStage(), draft.gender);
    const face = portraits && draft.show_look ? createFigure({ portraits, look: draft.look, hue: 255, name: 'Your avatar', press: false }) : null;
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
      const wrong = await intro.say({ text: draft.intro.trim(), voice: draft.intro_voice, kind: draft.show_look ? draft.look?.kind : null, gender: draft.gender, figure: face, anchor: hear });
      delete hear.dataset.on; hear.textContent = '\u25B6 Hear it';
      if (wrong) say(wrong, 'error');
    });
    count();
    return [face?.box, field('What your avatar says', words), left, field('Voice', voice), el('div', { className: 'row' }, hear)].filter(Boolean);
  }

  /** Saves it. null when it is saved, else { text, field }: why not, and what it is about. */
  async function submit() {
    if (saving) return { text: 'Still saving.' };
    if (draft.show_look && !draft.look && onStage) draft.look = lookFromStage(onStage(), draft.gender);
    const [field, text] = Object.entries(problemsNow())[0] ?? [];
    if (field) return { text, field };
    saving = true;
    const sent = toBody(draft, options, { currentAvatar: currentAvatarId(), signingUp: !me });
    const r = me ? await saveProfile(me.id, me.key, sent) : await signUpProfile(sent);
    saving = false;
    if (r.ok) {
      const made = !me, profile = made ? r.body.profile : r.body;
      if (made) { me = { id: profile.id, key: r.body.key }; saveMe(storage, me); dropDraft(session); begun = null; tab = 'people'; stage?.confetti?.(); if (draft.look && avatarBody?.wear && !currentAvatarId() && !sameLook(draft.look, lookFromStage(onStage()))) avatarBody.wear(lookToAvatar(draft.look)); }
      draft = ours(fromProfile(profile)); saved = asSent();
      if (made) await people.load(); else people.refresh(); // new: drawn when the questions are gone, for a portrait takes a moment
      say(!made ? 'Saved.' : people.waiting ? 'Your profile is made. Here is who fits you; change your profile in My profile.' : 'Your profile is made. People who fit you show up here.', 'good', !made);
      draw(); if (made) panel.scrollTop = 0; // the first person, from the beginning
      return null;
    }
    if (me && (r.status === 403 || r.status === 404)) { forgetMe(storage); me = null; }
    const [wrong] = Object.keys(r.body?.fields ?? {});
    return { text: (wrong && r.body.fields[wrong]) || (r.body?.error?.message ?? 'The profile could not be saved.'), field: wrong };
  }

  async function remove() {
    if (!me) return;
    if (!confirmDelete) { confirmDelete = true; draw(); return; }
    const r = await deleteProfile(me.id, me.key);
    if (r.ok || r.status === 404) {
      forgetMe(storage); me = null; people.clear(); tab = 'people'; draft = emptyDraft(); dropDraft(session); confirmDelete = false; begun = null;
      say(`Your profile is deleted from ${storedOn()}.`, 'good');
    } else say(r.body?.error?.message ?? 'The profile could not be deleted.', 'error');
    draw();
  }

  /** A profile from before the body was kept (dressUp.js): once, the body of the card, or of what they said they are. The clothes stay as they are. */
  async function wearMine() {
    if (!me || !avatarBody?.kept || avatarBody.kept() || currentAvatarId()) return;
    const r = await getProfile(me.id, me.key); if (!r.ok || avatarBody.kept() || currentAvatarId()) return;
    const card = lookToAvatar(r.body.avatar_look), kind = { woman: 'female', man: 'male' }[r.body.gender];
    if (card) avatarBody.wear({ kind: card.kind, spec: card.spec }); else if (kind) avatarBody.use(kind);
  }
  wearMine();
  if (me) people.refresh(); // so the menu shows new matches and messages before the panel is opened
  let started = false;
  const ready = async () => { if (!started) { started = true; await start(); } else if (!options) await start(); };
  new MutationObserver(() => { if (!panel.hidden && !started) { started = true; start(); } else if (!panel.hidden) { draw(); if (me) people.show(); } })
    .observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  const api = {
    panel,
    /** Our profile, { id, key }, or null. */
    get me() { return me; },
    /** The World says who stands on its square (world/index.js); news () is called when there is something new here. */
    /** The stories (story/door.js): { play (go) -> null, or why not }. */
    stories(door) { tales = door; },
    connect(world, news) { square = world; onNews = news; },
    /** The glass phone in the World (phone/index.js). open (id): the chat here, or all friends. */
    phone: { look: (ms) => people.lookSoon(ms), list: () => (me ? people.talks() : []), read: (id, after) => people.read(id, after), write: (id, text) => people.write(id, text), open(id) { if (panel.hidden) document.getElementById('nav-dating')?.click(); showTab(id || people.friends ? 'matches' : 'people'); if (id) people.open(id); } },
    here: () => people.here(),
    get news() { return me ? people.news : 0; },
    get friends() { return me ? people.friends : null; },
    /** Asks somebody out (tonight.js). at: ISO string for later, null for now. -> { state: 'going' | 'planned' | 'waiting' | 'no', why }; waiting: they have not said yet that they would like to know us. */
    async askOut(person, { place = 'cafe', at = null } = {}) {
      const no = (why) => ({ state: 'no', why }); if (!dates) return no('Dates are not possible here.'); if (!started) { started = true; await start(); } if (!me) return no('Make your profile first.');
      if (!people.knows(person.id)) {
        const r = await choosePerson(me, person.id, 'like'); if (!r.ok) return no(r.body?.error?.message ?? 'That could not be sent. Please try again in a moment.');
        await people.refresh(); if (!r.body.matched) return { state: 'waiting', why: `We’ll tell you when ${person.display_name} says yes.` };
      }
      if (at) return await people.write(person.id, datePlan(at, place)) ? { state: 'planned', why: '' } : no('The invitation could not be sent. Please try again in a moment.');
      const why = await evening(person, { place }); return why ? no(why) : { state: 'going', why: '' };
    },
    /** A date with someone who became a match in the avatar world: opens the panel. from: see dateView.js join. */
    async meet(who, code, from) {
      if (!dates || !me) return false;
      if (!started) { started = true; await start(); }
      if (panel.hidden) document.getElementById('nav-dating')?.click();
      dates.join(who, code, from);
      return dates.on;
    },
  };
  createTonight({ me: () => me, ready, portraits, label: (list, id) => options?.[list]?.find((x) => x.id === id)?.label ?? id, reasons: () => options?.report_reasons ?? [], around: (id) => !!(square?.on && square.here(id)), ask: api.askOut,
    join(back) { if (!options) { back(); return; } joined = back; guide.open(begun); }, chat(id) { document.getElementById('nav-dating')?.click(); showTab('matches'); people.open(id); } });
  return api;
}
