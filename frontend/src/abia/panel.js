// "My preferences" (docs/ABIA.md): turn learning on, see what it learned and from what, correct it, delete it. The panel only shows the engine (index.js) and
// presses its buttons. It is not placed anywhere yet; whoever does gives it an empty box and loads preferences.css.
import { ACTIVITIES, label } from './events.js';

const PLACE = { beach: 'the beach', cafe: 'the café', candle: 'the candlelight café', stage: 'the concert', rooftop: 'the rooftop', disco: 'the disco', festival: 'the festival', mountains: 'the mountains', plaza: 'the plaza', streets: 'the streets' };
const DID = {
  place_visited: (e) => `Went to ${PLACE[e.place]}`, walk_completed: () => 'Went for a walk', ride_completed: () => 'Went for a car ride',
  hangout_joined: (e) => `${e.started ? 'Started' : 'Joined'} a hangout of ${e.people}`,
  game_joined: (e) => `${e.started ? 'Started' : 'Joined'} a game: ${label(e.activity)}`, game_completed: (e) => `Finished a game: ${label(e.activity)}`, game_abandoned: (e) => `Left a game early: ${label(e.activity)}`,
  avatar_customised: () => 'Saved a change to your avatar', pet_interaction: () => 'Played with your pet',
  suggestion_accepted: (e) => `Took a suggestion: ${label(e.activity)}`, suggestion_dismissed: (e) => `Put a suggestion away: ${label(e.activity)}`,
  feedback_given: (e) => `Said about ${label(e.activity)}: ${e.liked === 1 ? 'liked it' : e.liked === 0 ? 'did not like it' : 'it was okay'}`,
};
/** One event in words. */
export const didWhat = (e) => DID[e.name](e) + (e.chosen === false ? ' (others chose it)' : '');
/** What is known about one thing, in words. */
export function howOften(l) {
  if (l.said) return 'You set this yourself';
  if (!l.sure) return l.seen ? 'Still learning' : 'Nothing learned yet';
  return l.value >= 0.65 ? 'You often choose this' : l.value <= 0.35 ? 'You seldom choose this' : 'Now and then';
}
const CHOICES = [['', 'Let it learn'], ['1', 'I like this'], ['0.5', 'It\'s okay'], ['0', 'Not for me']];
const chosen = (l) => (l.said ? (l.value >= 0.75 ? '1' : l.value <= 0.25 ? '0' : '0.5') : '');
const FEW = 10; // events shown at first

const WHAT = 'It notices what you choose here, such as games you finish, walks, hangouts and places, and suggests things you may like.';
const WHERE = 'What it learns stays in this browser. It is not sent to anyone, and the AI does not see it. Anyone who uses this browser could read it.';
const NEVER = 'It never keeps what you write or say, your camera, your photos, how your avatar looks, or who you were with.';
const STATE = { on: 'It is on.', paused: 'It is paused: you still get suggestions, but nothing new is learned.', off: 'It is off: nothing is noted, and everybody gets the same suggestions.' };
const FAILED = 'This browser did not let the page save that. Private browsing or blocked site data can be the reason.';

/** root: an empty box; abia: from createAbia(). -> { refresh } to call when the panel is opened, or after another tab changed something. */
export function createPreferences({ root, abia, doc = document }) {
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(doc.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
  const status = el('p', { className: 'abia-status', tabIndex: -1 }), body = el('div', { className: 'abia-body' }), focusable = {}, open = { usual: true }, folds = {};
  let asking = null, every = false; // asking: 'reset' | 'forget', waiting for a second press; every: the whole list is shown
  status.setAttribute('role', 'status');
  root.classList.add('abia'); root.replaceChildren(status, body);

  const say = (text) => { status.textContent = text; };
  /** Does it, says how it went, shows the rest anew and keeps the keyboard where it was. */
  function act(fn, done, key) {
    const ok = fn() !== false; asking = null; draw(); say(ok ? done : FAILED);
    (focusable[key] ?? status).focus();
  }
  function button(key, text, onClick, className = '') { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', onClick); focusable[key] = b; return b; }
  function fold(key, title, ...kids) { const top = el('summary', { textContent: title }), d = el('details', { open: !!open[key] }, top, ...kids); focusable[key] = top; folds[key] = d; return d; }
  const text = (t, className = 'hint') => el('p', { className, textContent: t });

  function modes(mode) {
    const row = el('div', { className: 'abia-modes' }); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Learning');
    for (const [m, t] of [['on', 'On'], ['paused', 'Paused'], ['off', 'Off']]) {
      const b = button(`mode-${m}`, t, () => { if (abia.mode !== m) act(() => abia.setMode(m), STATE[m], m === 'off' ? 'turn-on' : `mode-${m}`); });
      b.setAttribute('aria-pressed', String(m === mode)); row.append(b);
    }
    return row;
  }

  function question(c) {
    const box = el('div', { className: 'abia-question' }, text(`Lately you choose this ${c.recent > c.before ? 'more' : 'less'} than before: ${c.label}. Has that changed for you?`, ''));
    box.append(el('div', { className: 'row' },
      button(`yes-${c.key}`, 'Yes, it changed', () => act(() => abia.answerChange(c.key, true), `Thanks. Only the last week counts now for: ${c.label}.`)),
      button(`no-${c.key}`, 'No, keep it', () => act(() => abia.answerChange(c.key, false), `Nothing changed for: ${c.label}.`))));
    return box;
  }

  function line(l) {
    const id = `abia-${l.key}`, pick = el('select', { id }, ...CHOICES.map(([value, t]) => el('option', { value, textContent: t })));
    pick.value = chosen(l); focusable[id] = pick;
    pick.addEventListener('change', () => { const v = pick.value; act(() => abia.correct(l.key, v === '' ? null : Number(v)), v === '' ? `Learning again: ${l.label}.` : `Saved: ${l.label}.`, id); });
    const words = el('div', { className: 'abia-words' }, el('label', { htmlFor: id, textContent: l.label }), text(howOften(l)));
    const row = el('li', {}, words, pick);
    if (l.seen || l.said) { const b = button(`forget-${l.key}`, 'Forget', () => act(() => abia.reset(l.key), `Forgotten: ${l.label}. The notes stay in the list until you start from zero.`, id), 'abia-small'); b.setAttribute('aria-label', `Forget what was learned about: ${l.label}`); row.append(b); }
    return row;
  }

  function kept(events) {
    const when = (at) => new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const shown = every ? events : events.slice(0, FEW);
    return fold('kept', `What it noted (${events.length})`, events.length ? text('This is all of it. Notes are deleted after 90 days.') : text('Nothing yet.'),
      el('ul', { className: 'abia-events' }, ...shown.map((e) => el('li', {}, el('span', { textContent: didWhat(e) }), el('time', { textContent: when(e.at) })))),
      events.length > shown.length && button('every', `Show all ${events.length}`, () => { every = true; draw(); say(''); focusable['kept'].focus(); }));
  }

  /** A button that deletes asks once more, in its place. */
  function sure(key, name, question_, yes, fn, done) {
    if (asking !== key) return button(key, name, () => { asking = key; draw(); say(question_); focusable[`${key}-no`].focus(); }, 'abia-delete');
    return el('div', { className: 'abia-question' }, text(question_, ''), el('div', { className: 'row' },
      button(`${key}-no`, 'Keep it', () => { asking = null; draw(); say('Nothing was deleted.'); focusable[key].focus(); }), button(`${key}-yes`, yes, () => act(fn, done), 'abia-delete')));
  }

  function draw() {
    for (const [k, d] of Object.entries(folds)) { open[k] = d.open; delete folds[k]; }
    for (const k of Object.keys(focusable)) delete focusable[k];
    const mode = abia.mode, events = abia.history(), learned = abia.learned(), any = events.length > 0 || learned.some((l) => l.said || l.seen);
    const forget = () => sure('forget', 'Delete everything and turn it off', 'Delete everything it noted and learned, and turn it off? This cannot be undone.', 'Delete everything', () => { every = false; return abia.forget(); }, 'Everything is deleted, and it is off.');
    const parts = [text(WHAT, '')];
    if (mode === 'off') {
      parts.push(text(WHERE), text(NEVER), button('turn-on', 'Turn it on', () => act(() => abia.setMode('on'), STATE.on, 'mode-on'), 'primary'), text('You can pause it, correct it or delete it here at any time.'));
      if (any) parts.push(text('What it learned before is still here. It is used again if you turn it on.', ''), kept(events), forget());
    } else {
      parts.push(modes(mode), text(STATE[mode]), ...abia.changes().map(question),
        fold('usual', 'What you tend to do', el('ul', { className: 'abia-list' }, ...learned.filter((l) => !l.activity).map(line))),
        fold('things', 'Activities', text(`"Not for me" means it is never suggested.`), el('ul', { className: 'abia-list' }, ...learned.filter((l) => l.activity && l.key in ACTIVITIES).map(line))),
        kept(events), fold('about', 'What it keeps, and where', text(WHERE), text(NEVER)));
      if (any) parts.push(sure('reset', 'Start learning from zero', 'Delete everything it noted and learned, and leave it on? This cannot be undone.', 'Start from zero', () => { every = false; return abia.reset(); }, 'It starts from zero.'));
      parts.push(forget());
    }
    body.replaceChildren(...parts);
  }
  const refresh = () => { asking = null; draw(); say(''); };
  refresh();
  return { refresh };
}
