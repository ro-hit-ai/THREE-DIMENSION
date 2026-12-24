// The date on the screen (docs/DATING_DATE.md): both avatars stand on the stage (rooms/), this part of the Dating panel has the place, the games, a way
// to talk, and at the end the question whether they would meet again. date.js knows the rules.
import { GAMES, PLACES, createDate, createMeter } from './date.js';

const REASONS = [['rude', 'Rude or hurtful'], ['fake', 'Not who they say they are'], ['unsafe', 'I felt unsafe'], ['other', 'Something else']];

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
}
const button = (text, act, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', act); return b; };

/**
 * @param rooms rooms/panel.js; name () -> our name in the room; say (words) -> our avatar says them
 * @param stage { place(name | null), confetti(), glad() }: the picture behind, confetti, our avatar's happy face
 * @param body { wanted() -> 'male' | 'female' | null, from the profile; now() -> what stands on the stage; use(kind) }
 * @param invite (matchId, code) -> sends the invitation, resolves to whether it went; again (matchId, yes) -> { both } | null
 * @param dated (matchId, { seconds, mine, theirs }): the date is over, how long it was and how long each talked; report (matchId, reason) -> whether it was saved
 * @param photo (matchId) -> whether our avatar may wear its photo face with this match
 * @param onEnd () the date is over and the panel is free again
 */
export function createDateView({ box, rooms, name, say, stage, body, invite, again, dated = () => {}, report = null, photo = () => false, onEnd }) {
  let date = null; // { who: { id, display_name }, game: createDate, met, peer, over, code, trouble }
  const id = () => rooms.view?.me ?? null, peer = () => rooms.view?.peer ?? null;
  const parts = {};
  let clock = 0;

  function build(who) {
    const line = el('p', { className: 'dating-date-line' }); line.setAttribute('role', 'status');
    const heard = el('p', { className: 'dating-heard', hidden: true }); heard.setAttribute('aria-live', 'polite');
    const places = el('div', { className: 'dating-places', role: 'group' }); places.setAttribute('aria-label', 'Where you are');
    for (const [p, label, sign] of PLACES) { const b = button(`${sign} ${label}`, () => date.game.go(p)); b.dataset.place = p; places.append(b); }
    const games = el('div', { className: 'dating-games', role: 'group' }); games.setAttribute('aria-label', 'What to do');
    for (const [g, label] of GAMES) { const b = button(label, () => date.game.play(g)); b.dataset.game = g; games.append(b); }
    const table = el('div', { className: 'dating-table' }); table.setAttribute('aria-live', 'polite');
    const mic = button('', () => rooms.mic());
    const words = el('input', { type: 'text', maxLength: 300, placeholder: 'Type it, your avatar says it', autocomplete: 'off' }); words.setAttribute('aria-label', 'What your avatar says');
    const speak = el('form', { className: 'dating-write' }, words, el('button', { type: 'submit', className: 'primary', textContent: 'Say' }));
    speak.addEventListener('submit', (e) => { e.preventDefault(); const t = words.value.trim(); if (!t) return; words.value = ''; say(t); });
    const change = el('div', { className: 'dating-body-row', hidden: true }), swap = button('', () => { body.use(body.wanted()); change.hidden = true; });
    change.append(el('span', { className: 'hint' }), swap);
    const during = el('div', { className: 'dating-during' }, places, games, table, mic, speak);
    Object.assign(parts, { line, heard, places, games, table, mic, during, change, swap });
    box.replaceChildren(el('div', { className: 'dating-date-head' }, el('h3', { textContent: `Date with ${who.display_name}` }), button('End the date', end)), line, change, during, heard);
    box.hidden = false; box.closest('#dating-panel')?.classList.add('on-date');
  }

  function drawTable() {
    const r = date.game.round, game = date.game.game, them = date.who.display_name, next = (text) => button(text, () => date.game.next(), 'primary'), s = date.game.score;
    if (game === 'cards') {
      parts.table.replaceChildren(el('p', { className: 'hint', textContent: r.mine ? 'Your turn to answer, then ask it back' : `${them} answers first` }), el('p', { className: 'dating-card-text', textContent: r.text }), next('Next card'));
      return;
    }
    const ask = game === 'pair' ? 'Both pick. You see the other\u2019s choice once you have both picked.'
      : r.mine ? `Pick what you like. ${them} guesses.` : `What would ${them} pick? Guess.`;
    const pick = (a) => {
      const b = button(r.pair[a], () => date.game.pick(a), r.my === a ? 'mine' : ''), marks = [];
      if (r.my === a) marks.push(game === 'guess' && !r.mine ? 'your guess' : 'you');
      if (r.done && r.their === a) marks.push(game === 'guess' && r.mine ? `${them}\u2019s guess` : them);
      b.disabled = r.my !== null; b.setAttribute('aria-pressed', String(r.my === a));
      if (marks.length) b.append(el('small', { textContent: marks.join(' and ') }));
      return b;
    };
    const same = r.my === r.their;
    const result = r.done ? (game === 'pair' ? (same ? 'The same!' : 'Different. Tell each other why!') : same ? 'Right guess!' : 'Wrong guess. Now you know!')
      : r.waiting ? `Waiting for ${them}\u2026` : r.theyPicked ? `${them} has picked.` : '';
    parts.table.replaceChildren(...[el('p', { className: 'hint', textContent: ask }), el('div', { className: 'dating-pair' }, pick(0), pick(1)), el('p', { className: 'dating-result', textContent: result }),
      s.of ? el('p', { className: 'hint', textContent: game === 'pair' ? `The same ${s.same} of ${s.of} times` : `${s.same} of ${s.of} guesses right` }) : null, next(r.done ? 'Next' : 'Skip this one')].filter(Boolean));
  }

  function draw() {
    if (!date || date.over) return;
    const v = rooms.view, here = !!peer() && peer() === date.peer, them = date.who.display_name;
    parts.line.dataset.kind = date.trouble ? 'error' : '';
    parts.line.textContent = date.trouble ? date.trouble : here ? (v.link === 'direct' ? 'You are together.' : v.link === 'relay' ? 'You are together, without a voice line: type what you want to say.' : `${them} is coming in\u2026`)
      : date.met ? `${them} has left. They can come back with the same invitation.` : date.code === null ? 'Getting the place ready\u2026' : date.host ? `The invitation is in your chat. Waiting for ${them}\u2026` : 'Going there\u2026';
    parts.during.hidden = !here;
    const want = body.wanted(), now = body.now(), man = want === 'male';
    parts.change.hidden = !want || !['male', 'female'].includes(now) || now === want;
    parts.change.firstChild.textContent = `Your avatar is the ${man ? 'woman' : 'man'} now.`; parts.swap.textContent = `Use the ${man ? 'man' : 'woman'}`;
    parts.mic.textContent = rooms.micOn ? '🎤 Microphone on' : '🎤 Talk with my microphone'; parts.mic.setAttribute('aria-pressed', String(rooms.micOn));
    const last = v?.log.filter((l) => l.who === 'them-said' || l.who === 'them').at(-1);
    parts.heard.hidden = !last; if (last) parts.heard.textContent = `${them}: \u201c${last.text}\u201d`;
    for (const b of parts.places.children) b.setAttribute('aria-pressed', String(b.dataset.place === date.game.place));
    for (const b of parts.games.children) b.setAttribute('aria-pressed', String(b.dataset.game === date.game.game));
    const table = JSON.stringify([date.game.game, date.game.round, date.game.score]);
    if (here && table !== date.shown) { date.shown = table; drawTable(); } // only when it changed, so a button keeps the focus
    if (date.set !== date.game.place) { date.set = date.game.place; stage.place(date.set); const b = parts.places.querySelector(`[data-place='${date.set}']`); parts.places.scrollLeft = b.offsetLeft - parts.places.offsetLeft - 40; }
  }

  function begin(who, host) {
    const game = createDate({ me: id, them: peer, send: (d) => rooms.date(d), onChange: draw, onAgree: () => stage.glad() });
    date = { who, game, host, met: false, peer: null, code: host ? null : '', over: false, trouble: '', shown: '', set: '', meter: createMeter() };
    const d = date;
    let last = performance.now();
    clearInterval(clock);
    clock = setInterval(() => { const t = performance.now(); d.meter.tick((t - last) / 1000, !!d.peer && peer() === d.peer, rooms.speaker); last = t; }, 250);
    build(who); draw();
    return date;
  }
  /** Over: the room is left, and the question at the end is asked if they did meet. */
  function end() {
    if (!date || date.over) return;
    const { who, met, meter } = date;
    date.over = true; clearInterval(clock);
    rooms.leave(); stage.place(null);
    if (!met) { close(); return; }
    dated(who.id, meter.total);
    const answer = async (yes) => {
      const r = await again(who.id, yes);
      if (!r) { ask.textContent = 'That could not be saved. Please try again.'; return; }
      if (r.both) stage.confetti();
      box.replaceChildren(el('h3', { textContent: r.both ? `You both want to meet again!` : 'Thank you' }),
        el('p', { className: 'hint', textContent: r.both ? `Write to ${who.display_name} and pick a time.` : yes ? `If ${who.display_name} says yes too, you will both see it in your chat.` : `${who.display_name} is not told. You can end the match in the chat, under About ${who.display_name}.` }),
        button('Back to the chat', close, 'primary'));
    };
    const ask = el('p', { className: 'hint', textContent: `Only you see your answer. ${who.display_name} finds out only if you both say yes. It also helps to choose who you see next.` });
    const wrong = report && el('details', { className: 'dating-blocked' }, el('summary', { textContent: 'Something was wrong' }),
      el('p', { className: 'hint', textContent: `Report and block ${who.display_name}: you no longer see each other, and they are not told. The report stays on the computer that runs this app.` }),
      el('div', { className: 'row' }, ...REASONS.map(([reason, text]) => button(text, async () => {
        if (!await report(who.id, reason)) { ask.textContent = 'That could not be saved. Please try again.'; return; }
        box.replaceChildren(el('h3', { textContent: 'Thank you for telling' }), el('p', { className: 'hint', textContent: `${who.display_name} is reported and blocked.` }), button('Back', close, 'primary'));
      }, 'dating-delete'))));
    box.replaceChildren(el('h3', { textContent: `Would you like to meet ${who.display_name} again?` }), ask,
      el('div', { className: 'row dating-choose' }, button('No, thank you', () => answer(false)), button('Yes', () => answer(true), 'primary')), button('Not now', close), ...(wrong ? [wrong] : []));
  }
  function close() { date = null; box.hidden = true; box.replaceChildren(); box.closest('#dating-panel')?.classList.remove('on-date'); onEnd(); }

  rooms.on({
    mic: () => draw(),
    date(from, data) { if (date && !date.over && from === peer()) { date.peer = from; date.game.take(data); } },
    view(v) {
      if (!date || date.over) return;
      if (v.error && !v.peers.length) date.trouble = !date.host && /^There is no room/.test(v.error) ? `This date is over. Ask ${date.who.display_name} for a new invitation, or send one yourself.` : v.error;
      else if (v.room) date.trouble = '';
      const now = v.peer;
      if (now && v.link !== 'connecting' && now !== date.peer) { date.peer = now; date.met = true; date.shown = ''; date.game.greet(); }
      if (!now && date.peer) date.peer = null;
      draw();
    },
  });

  return {
    get on() { return !!date; },
    /** Invites a match: { id, display_name }. */
    async invite(who) {
      if (date) return;
      const d = begin(who, true), code = await rooms.start(name(), () => photo(who.id));
      if (date !== d || d.over) return;
      if (!code) { d.trouble = 'The place could not be opened. Is the backend running?'; draw(); return; }
      if (await invite(who.id, code)) d.code = code; else d.trouble = 'The invitation could not be sent.';
      draw();
    },
    /** Accepts an invitation. */
    join(who, code) { if (date) return; begin(who, false); rooms.join(code, name(), () => photo(who.id)); },
    end,
  };
}
