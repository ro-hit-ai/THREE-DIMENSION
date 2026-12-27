// The date on the screen (docs/DATING_DATE.md): both avatars stand on the stage (rooms/), this part of the Dating panel has the place, the games, a way
// to talk, and at the end the question whether they would meet again. date.js knows the rules.
import { iconWords } from '../ui/icons.js';
import { createPetPlay } from '../pets/play.js';
import { forbidRecording } from '../record/hooks.js';
import { GAMES, PLACES, createDate, createMeter } from './date.js';
import { linesOf, reportForm } from './report.js';
import { videoPart } from './video.js';

const NO_RECORDING = 'Hangouts are not recorded, by either of you';

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
}
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };

/**
 * @param rooms rooms/panel.js; name () -> our name in the room; say (words) -> our avatar says them
 * @param stage { place(name | null), confetti(), glad() }: the picture behind, confetti, our avatar's happy face
 * @param body { wanted() -> 'male' | 'female' | null, from the profile; now() -> what stands on the stage; use(kind); card?() -> puts on the avatar from our card, or null when it is on already }
 * @param invite (matchId, code) -> sends the invitation, resolves to whether it went; again (matchId, yes) -> { both } | null
 * @param begun (matchId): the two are together, so an answer from the last time counts no more
 * @param dated (matchId, { seconds, mine, theirs }): the date is over, how long it was and how long each talked
 * @param photo (matchId) -> whether our avatar may wear its photo face with this match
 * @param video (matchId, word?) -> { ready, mine, both } | null: the two yeses for video (video.js)
 * @param block (matchId) -> whether it went; report (matchId, { reason, note, lines, block }) -> null or why not; reasons () -> [{ id, label }]
 * @param pets () -> pets/index.js, our own pet: its tricks
 * @param onEnd (id | null) the date is over and the panel is free again; id: show the chat with them
 */
export function createDateView({ box, rooms, name, say, stage, body, invite, again, begun = () => {}, dated = () => {}, photo = () => false, video = async () => null, block, report, reasons = () => [], pets = () => null, onEnd, before = () => {} }) {
  let allow = null, allowGuest = null; // allows recording again: after a date, and after a room where someone else is on a date
  let date = null; // { who: { id, display_name }, game: createDate, met, peer, over, code, trouble, reporting }
  const id = () => rooms.view?.me ?? null, peer = () => rooms.view?.peer ?? null;
  const parts = {}, play = createPetPlay(pets);
  let clock = 0;

  function build(who) {
    const line = el('p', { className: 'dating-date-line' }); line.setAttribute('role', 'status');
    const heard = el('p', { className: 'dating-heard', hidden: true }); heard.setAttribute('aria-live', 'polite');
    const places = el('div', { className: 'dating-places', role: 'group' }); places.setAttribute('aria-label', 'Where you are');
    for (const [p, label, sign] of PLACES) { const b = button(`[${sign}] ${label}`, () => date.game.go(p)); b.dataset.place = p; places.append(b); }
    const games = el('div', { className: 'dating-games', role: 'group' }); games.setAttribute('aria-label', 'What to do');
    for (const [g, label] of GAMES) { const b = button(label, () => date.game.play(g)); b.dataset.game = g; games.append(b); }
    const table = el('div', { className: 'dating-table' }); table.setAttribute('aria-live', 'polite');
    const mic = button('', () => rooms.mic());
    const words = el('input', { type: 'text', maxLength: 300, placeholder: 'Type it, your avatar says it', autocomplete: 'off' }); words.setAttribute('aria-label', 'What your avatar says');
    const speak = el('form', { className: 'dating-write' }, words, el('button', { type: 'submit', className: 'primary', textContent: 'Say' }));
    speak.addEventListener('submit', (e) => { e.preventDefault(); const t = words.value.trim(); if (!t) return; words.value = ''; date.own.push({ who: 'me-said', text: t, at: rooms.view?.log.at(-1)?.at ?? 0 }); say(t); });
    const change = el('div', { className: 'dating-body-row', hidden: true }), swap = button('', () => { const wear = body.card?.(); if (wear) wear(); else body.use(body.wanted()); change.hidden = true; });
    change.append(el('span', { className: 'hint' }), swap);
    let to = null; // whom our camera goes to
    const film = videoPart({ name: who.display_name, button, ask: (word) => video(who.id, word), theirs: () => rooms.videoOf(peer()),
      alone: () => { const v = rooms.view; return !!date?.peer && v?.peers.length === 1 && v.link === 'direct'; },
      send(track) { if (track) to = peer(); const went = !!to && rooms.video(to, track); if (!track) to = null; return went; } });
    const during = el('div', { className: 'dating-during' }, film.box, mic, speak, games, table, places, play.button, play.row);
    Object.assign(parts, { film, line, heard, places, games, table, mic, during, change, swap });
    box.replaceChildren(el('div', { className: 'dating-date-head' }, el('h3', { textContent: `Hangout with ${who.display_name}` }), button('Leave the hangout', end)), el('div', { className: 'dating-date-state' }, line, safety(who)), change, heard, during);
    box.hidden = false; box.closest('#dating-panel')?.classList.add('on-date');
  }

  /** Block and Report, during the date and after it. Block asks for a second press. */
  function safety(who) {
    let sure = false;
    const stop = button('Block', async () => {
      if (!sure) { sure = true; stop.textContent = `Press again to block ${who.display_name}`; return; }
      stop.disabled = true;
      leave(); // first out of the room, whatever the backend says
      if (await block(who.id)) { date.blocked?.(); finished('Blocked', `You and ${who.display_name} no longer see each other. They are not told.`); return; }
      box.replaceChildren(el('h3', { textContent: 'You have left the hangout' }), el('p', { className: 'dating-wrong', textContent: `${who.display_name} could not be blocked. Please try again in a moment.` }), safety(who), button('Back to Friends', close));
    }, 'dating-delete');
    stop.addEventListener('blur', () => { if (!stop.disabled) { sure = false; stop.textContent = 'Block'; } });
    return el('div', { className: 'row dating-safety' }, stop, button('Report', () => askReport(who), 'dating-delete'));
  }
  /** The form in place of the date. Its lines are taken now; while it is open the microphone and the camera are off, and the date goes on behind it until it is sent. */
  function askReport(who) {
    if (date.reporting) return;
    const before = [...box.children];
    date.lines = date.over ? date.lines : linesOf(rooms.view?.log, date.own);
    if (!date.over) parts.film.video.stop();
    if (!date.over && rooms.micOn) rooms.mic();
    const form = reportForm({ name: who.display_name, reasons: reasons(), lines: date.lines ?? [],
      back() { date.reporting = false; box.replaceChildren(...before); draw(); },
      async send(r) {
        const why = await report(who.id, r);
        if (why) return why;
        leave(); if (r.block) date.blocked?.();
        finished('Thank you for telling us', r.block ? `Your report is saved, and you and ${who.display_name} no longer see each other.` : 'Your report is saved.');
        return null;
      } });
    date.reporting = true;
    box.replaceChildren(form); form.querySelector('h3').focus();
  }
  function finished(title, text) { box.replaceChildren(el('h3', { textContent: title }), el('p', { className: 'hint', textContent: text }), button('Back to Friends', close, 'primary')); }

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
    parts.during.hidden = !here; play.draw();
    parts.film.video.check(); parts.film.draw();
    const want = body.wanted(), now = body.now(), man = want === 'male';
    const card = !!body.card?.();
    parts.change.hidden = !card && (!want || !['male', 'female'].includes(now) || now === want);
    parts.change.firstChild.textContent = card ? 'This is not the avatar on your card.' : `Your avatar is the ${man ? 'woman' : 'man'} now.`; parts.swap.textContent = card ? 'Wear the one from my card' : `Use the ${man ? 'man' : 'woman'}`;
    iconWords(parts.mic, rooms.micOn ? '[mic] Microphone on' : '[mic] Talk with my microphone'); parts.mic.setAttribute('aria-pressed', String(rooms.micOn));
    const last = v?.log.filter((l) => l.who === 'them-said' || l.who === 'them').at(-1);
    parts.heard.hidden = !last; if (last) parts.heard.textContent = `${them}: \u201c${last.text}\u201d`;
    for (const b of parts.places.children) b.setAttribute('aria-pressed', String(b.dataset.place === date.game.place));
    for (const b of parts.games.children) b.setAttribute('aria-pressed', String(b.dataset.game === date.game.game));
    const table = JSON.stringify([date.game.game, date.game.round, date.game.score]);
    if (here && table !== date.shown) { date.shown = table; drawTable(); } // only when it changed, so a button keeps the focus
    if (date.set !== date.game.place) { date.set = date.game.place; stage.place(date.set); }
    if (here && date.near !== date.game.place) { date.near = date.game.place; const b = parts.places.querySelector(`[data-place='${date.near}']`); parts.places.scrollLeft = b.offsetLeft - parts.places.offsetLeft - 40; }
  }

  function begin(who, host, { place, extra = null, done = null, blocked = null } = {}) {
    before();
    const game = createDate({ place, me: id, them: peer, send: (d) => rooms.date(d), onChange: draw, onAgree: () => stage.glad() });
    allow?.(); allow = forbidRecording(NO_RECORDING);
    date = { who, game, host, met: false, peer: null, code: host ? null : '', over: false, trouble: '', shown: '', set: '', extra, done, blocked, reporting: false, lines: null, own: [], meter: createMeter() };
    const d = date;
    let last = performance.now();
    clearInterval(clock);
    clock = setInterval(() => { const t = performance.now(); d.meter.tick((t - last) / 1000, !!d.peer && peer() === d.peer, rooms.speaker); last = t; }, 250);
    build(who); if (extra) parts.during.prepend(extra); draw();
    return date;
  }
  /** Out of the room, at once. */
  function leave() {
    if (!date || date.over) return;
    date.lines ??= linesOf(rooms.view?.log, date.own);
    parts.film.video.stop(); // the camera first
    date.over = true; clearInterval(clock);
    rooms.leave(); stage.place(null); allow?.(); allow = null;
  }
  /** Over: the room is left, and the question at the end is asked if they did meet. */
  function end() {
    if (!date || date.over) return;
    const { who, met, meter } = date;
    date.lines = linesOf(rooms.view?.log, date.own);
    leave();
    if (!met) { close(); return; }
    dated(who.id, meter.total);
    const answer = async (yes) => {
      const r = await again(who.id, yes);
      if (!r) { ask.textContent = 'That could not be saved. Please try again.'; return; }
      if (r.both) stage.confetti();
      box.replaceChildren(el('h3', { textContent: r.both ? `You both want to meet again` : 'Thank you' }),
        el('p', { className: 'hint', textContent: r.both ? `Write to ${who.display_name} and pick a time.` : yes ? `If ${who.display_name} says yes too, you will both see it in your chat.` : `${who.display_name} is not told. You can end the friendship in the chat, under About ${who.display_name}.` }),
        button('Back to the chat', () => close(who.id), 'primary'));
    };
    const ask = el('p', { className: 'hint', textContent: `Only you see your answer. ${who.display_name} finds out only if you both say yes. It also helps to choose who you see next.` });
    box.replaceChildren(el('h3', { textContent: `Would you like to meet ${who.display_name} again?` }), ask,
      el('div', { className: 'row dating-choose' }, button('No, thank you', () => answer(false)), button('Yes', () => answer(true), 'primary')), button('Not now', close), safety(who));
  }
  /** chat: whose chat to open; a press passes its event instead. */
  function close(chat) { const done = date?.done; date = null; box.hidden = true; box.replaceChildren(); box.closest('#dating-panel')?.classList.remove('on-date'); done?.(); onEnd(typeof chat === 'string' ? chat : null); }

  rooms.on({
    mic: () => draw(),
    date(from, data) {
      if (data?.together) return; // two from the avatar world (world/together.js): no date
      if (!date) { allowGuest ??= forbidRecording(NO_RECORDING); return; } // they came with the code of a date: this page does not record it either
      if (date && !date.over && from === peer()) { date.peer = from; date.game.take(data); }
    },
    view(v) {
      if (allowGuest && !v.room) { allowGuest(); allowGuest = null; }
      if (!date || date.over) return;
      if (v.error && !v.peers.length) date.trouble = !date.host && /^There is no room/.test(v.error) ? `This hangout is over. Ask ${date.who.display_name} for a new invitation, or send one yourself.` : v.error;
      else if (v.room) date.trouble = '';
      const now = v.peer;
      if (now && v.link !== 'connecting' && now !== date.peer) { if (!date.met) begun(date.who.id); date.peer = now; date.met = true; date.shown = ''; date.game.greet(); }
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
      if (!code) { d.trouble = 'The place could not be opened. Please try again in a moment.'; draw(); return; }
      if (await invite(who.id, code)) d.code = code; else d.trouble = 'The invitation could not be sent.';
      draw();
    },
    /** Accepts an invitation. From the avatar world (world/index.js) both come this way: place where it begins, extra something of theirs to show with it, blocked () they are blocked now, done () it is over. */
    join(who, code, from = {}) { if (date && !date.over) return; begin(who, false, from); rooms.join(code, name(), () => photo(who.id)); },
    end,
  };
}
