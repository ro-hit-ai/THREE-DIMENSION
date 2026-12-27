// Group hangouts of the avatar world (docs/WORLD.md): the list on the square with the form to start one, and the panel while one is in it. The rules are
// the server's (backend/app/groups.py): it says who runs the hangout and who is muted, and the pages do as it says.
import { label, iconWords } from '../ui/icons.js';
import { GROUP_PLACES, GROUP_SIZES } from './lobby.js';
import { createPetPlay } from '../pets/play.js';
import { createDrawView } from '../games/drawView.js';
import { createTruthView } from '../games/truthView.js';
import { createBallView } from '../games/ballView.js';
import { createQuizView } from '../games/quizView.js';
import { createHostView } from '../games/hostView.js';
import { STICKERS, createTogether } from './together.js';
import { playable, recordNote } from './voiceNote.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };
const closeBtn = (act) => { const b = button('✕', act, 'world-x'); b.setAttribute('aria-label', 'Close'); return b; };
const upper = (t) => t[0].toUpperCase() + t.slice(1);
export const OUT = { removed: 'You were removed from the hangout.', block: 'You blocked the person who runs the hangout, so you left it.', over: 'That hangout is over.' };

/** On the square. options () -> /api/dating/options, for the interests. */
export function createGroupList({ lobby, options, onOpen }) {
  let interests = null, drawn = '';
  const list = el('ul', { className: 'world-people world-groups' }), none = el('p', { textContent: 'No group hangouts yet. Start the first one.' }), refused = el('p', { className: 'world-trouble' }); refused.setAttribute('role', 'status');
  const pick = (label, items) => { const s = el('select', {}, ...items.map(([v, t]) => el('option', { value: v, textContent: t }))); return [s, el('label', { className: 'world-pick' }, el('span', { textContent: label }), s)]; };
  const [about, aboutRow] = pick('About', []), [where, whereRow] = pick('Where', Object.entries(GROUP_PLACES).map(([k, [, name]]) => [k, upper(name)])), [size, sizeRow] = pick('How many', GROUP_SIZES.map((n) => [n, `Up to ${n} people`]));
  size.value = '6';
  const start = button('Start it', () => lobby.startGroup(about.value, where.value, Number(size.value)), 'primary');
  const form = el('div', { className: 'world-start' }, el('h4', { textContent: 'Start one' }), aboutRow, whereRow, sizeRow, start);
  const box = el('div', { className: 'world-report world-hangouts', role: 'dialog', hidden: true }, el('div', { className: 'world-head' }, el('h3', { textContent: 'Group hangouts', tabIndex: -1 }), closeBtn(() => close())), list, none, refused, form);
  box.setAttribute('aria-label', 'Group hangouts');
  const opener = button('', async () => {
    if (!box.hidden) { close(); return; }
    await open();
  }, 'world-groups-open');
  /** at: where one would like to start one. */
  async function open(at = null) {
    onOpen(); box.hidden = false; if (at) where.value = at; drawn = ''; draw(); box.querySelector('h3').focus({ preventScroll: true });
    if (interests) return;
    const o = await options().catch(() => null);
    if (!o?.ok) { refused.textContent = 'You cannot start one just now. Please try again in a moment.'; return; }
    interests = o.body.interests; about.replaceChildren(...interests.map((i) => el('option', { value: i.id, textContent: i.label }))); draw();
  }
  function close() { box.hidden = true; }
  function draw() {
    const s = lobby.state, n = s.groups.length;
    opener.hidden = !s.ready; label(opener, 'smile', n ? `Group hangouts (${n})` : 'Group hangouts');
    if (box.hidden) return;
    start.disabled = !interests || !s.ready; if (interests) refused.textContent = s.refused;
    const key = JSON.stringify(s.groups);
    if (key === drawn) return;
    drawn = key; none.hidden = n > 0;
    list.replaceChildren(...s.groups.map((g) => {
      const [, name] = GROUP_PLACES[g.place], full = g.names.length >= g.size, b = button(full ? 'Full' : 'Join', () => lobby.joinGroup(g.room), 'primary'); b.disabled = full; b.setAttribute('aria-label', full ? `${g.label} is full` : `Join ${g.label}`);
      return el('li', {}, el('span', {}, el('strong', { textContent: g.label }), el('small', { textContent: `${upper(name)} · ${g.names.length} of ${g.size}` }), el('small', { textContent: g.names.join(', ') })), b);
    }));
  }
  return { box, opener, draw, open, close };
}

/**
 * In a group hangout. float (avatar, emoji); leave (why) -> back to the square; blocked (msg) keeps whom we blocked;
 * report (name, whom, lines, block) opens the form; tell (activity, what, info): games/teller.js, for this person only
 */
export function createGroupRoom({ tell = () => {}, rooms, say, getAvatar, float, leave, blocked, report, sit, stage, calm = () => false, pets = null, face = null }) {
  let on = null, own = [], open = null, note = null, starting = false, sure = null, playing = null, was = '';
  const others = new Map(); // id -> what comes from them: stickers and voice messages
  const now = () => performance.now() / 1000;
  let sent = 0, heard = ''; // for the host: something new from someone
  const add = (l) => { if (l.id !== 'host') sent++; own.push({ at: now(), ...l }); if (own.length > 100) own.shift()?.sound?.free(); draw(); };
  const title = el('h2'), many = el('p', { className: 'world-count' }), people = el('ul', { className: 'world-people' }), log = el('ul', { className: 'world-log' }), muted = el('p', { className: 'world-trouble' }), trouble = el('p', { className: 'world-trouble' });
  log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', 'What was said'); log.tabIndex = 0; muted.setAttribute('role', 'status'); trouble.setAttribute('role', 'status');
  const who = el('details', { className: 'world-who' }, el('summary', { textContent: 'People' }), people);
  const mine = createTogether({ send: (d) => rooms.date(d), onChange: () => draw(), onSticker(_, s) { float(getAvatar(), s); add({ who: 'me', id: 'me', text: s }); } });
  const stickers = el('div', { className: 'world-stickers', hidden: true, role: 'group' }, ...STICKERS.map((s) => button(s, () => mine.sticker(s)))); stickers.setAttribute('aria-label', 'Stickers');
  const stickerBtn = button('[smile] Stickers', () => { stickers.hidden = !stickers.hidden; stickerBtn.setAttribute('aria-expanded', String(!stickers.hidden)); }); stickerBtn.setAttribute('aria-expanded', 'false');
  const voiceBtn = button('', async () => {
    if (note) { note.stop(); return; }
    if (starting) return;
    starting = true; trouble.textContent = '';
    try {
      const here = on, n = await recordNote({ deviceId: localStorage.getItem('roomMicrophone') ?? '', onStop(v) { if (note === n) note = null; if (v && on && on === here && mine.voice(v)) add({ who: 'me', id: 'me', text: `Voice message, ${Math.max(1, Math.round(v.seconds))} s` }); draw(); } });
      if (on !== here || !on) n.stop(false); else note = n;
    } catch { trouble.textContent = 'The microphone could not be used.'; }
    starting = false; draw();
  }); voiceBtn.title = 'Send a voice message';
  const mic = button('', () => rooms.mic()), quizBtn = button('[games] Play a quiz while you wait', () => { quiz.start(); draw(); }, 'primary'), wait = el('div', { className: 'world-wait', hidden: true }, el('p', { textContent: 'You are the first one here. The others in the World can join you.' }), quizBtn);
  let more = false; const moreBtn = button('More', () => { more = !more; draw(); }); moreBtn.setAttribute('aria-expanded', 'false');
  const words = el('input', { type: 'text', maxLength: 300, placeholder: 'Write to everyone', autocomplete: 'off', enterKeyHint: 'send' }); words.setAttribute('aria-label', 'Your message');
  const take = () => { const t = words.value.trim(); words.value = ''; return t; };
  const aloud = button('[message] Say it aloud', () => { const t = take(); if (t) { say(t); add({ who: 'me', id: 'me', text: t }); } else { words.placeholder = 'Type what your avatar says'; words.focus(); } }); aloud.title = 'Your avatar says it out loud'; const send = el('button', { type: 'submit', className: 'primary', textContent: 'Send' });
  const form = el('form', { className: 'world-row' }, words, send); form.addEventListener('submit', (e) => { e.preventDefault(); const t = take(); if (t && !draws.guess(t)) rooms.chat(t); });
  // the games (games/): each has its part of the panel; only one goes on at a time
  const covered = () => { const [r, b] = lies(); return { right: r, bottom: b }; };
  const draws = createDrawView({ tell, stage, rooms, getAvatar, name: (id) => name(id), line: (l) => add(l), onChange: () => draw(), cover: covered });
  const forGames = { stage, rooms, getAvatar, name: (id) => name(id), cover: covered, calm, tell, onChange: () => draw() }, truth = createTruthView(forGames), ball = createBallView(forGames), quiz = createQuizView(forGames);
  const games = [draws, quiz, truth, ball], playing_ = () => games.find((g) => g.on) ?? null;
  const host = createHostView({ rooms, panel: () => box, games, name: (id) => name(id), line: (text) => add({ who: 'them', id: 'host', name: 'Host', text }), onChange: () => draw(), about: () => ({ about: on.label.toLowerCase(), place: GROUP_PLACES[on.place][1] }) });
  const menu = el('div', { className: 'game-menu', hidden: true }, ...games.map((g) => button(g.label, () => { menu.hidden = true; g.start(); draw(); })), ...host.buttons), playBtn = button('[games] Games', () => { menu.hidden = !menu.hidden; playBtn.setAttribute('aria-expanded', String(!menu.hidden)); }, 'game-start'); playBtn.setAttribute('aria-expanded', 'false');
  const play = createPetPlay(() => pets), extra = el('div', { className: 'world-row world-tools', hidden: true }, mic, voiceBtn, aloud, sit, play.button, ...(face ? [face.button()] : [])), tools = el('div', { className: 'world-row world-tools' }, playBtn, stickerBtn, moreBtn);
  const box = el('aside', { className: 'world-group world-rig', hidden: true }, el('div', { className: 'world-head' }, title, button('Leave', () => { for (const g of games) g.left(); leave(); })), many, ...games.map((g) => g.box), wait, menu, who, log, muted, trouble, stickers, play.row, tools, extra, form);
  box.setAttribute('aria-label', 'Group hangout');

  function from(id) {
    if (!others.has(id)) others.set(id, createTogether({
      send() {},
      onSticker(_, s) { const a = rooms.debug.remote.avatarOf(id); if (a) float(a, s); add({ who: 'them', id, name: name(id), text: s }); },
      onVoice(v) { const sound = playable(v); sound.seconds = v.seconds; sound.audio.onended = draw; add({ who: 'them', id, name: name(id), text: '', sound }); },
    }));
    return others.get(id);
  }
  const name = (id) => rooms.view?.peers.find((p) => p.id === id)?.label ?? 'Guest';
  function toggle(sound) { if (playing && playing !== sound) { playing.audio.pause(); playing.audio.currentTime = 0; } if (sound.audio.paused) { playing = sound; sound.audio.play().catch(() => {}); } else { sound.audio.pause(); sound.audio.currentTime = 0; } was = ''; draw(); }
  /** What was said, written, sent and who came and went, in order. */
  const lines = () => [...(rooms.view?.log ?? []).filter((l) => l.at >= on.since).map((l) => ({ who: l.who, id: l.who === 'me' ? 'me' : l.from, name: l.name, text: l.text, at: l.at })), ...own].sort((a, b) => a.at - b.at);
  function person(p, g, runs) {
    const id = p.id, off = g.muted.includes(id), hush = rooms.hushed(id), more = open === id;
    const head = button('', () => { open = more ? null : id; sure = null; draw(); }, 'world-person'); head.setAttribute('aria-expanded', String(more));
    head.append(el('span', { textContent: p.label }), el('small', { textContent: [p.live && 'live face', g.host === id && 'runs this', off && 'muted', hush && !off && 'muted for you', p.link === 'connecting' && 'connecting'].filter(Boolean).join(', ') }));
    if (!more) return el('li', {}, head);
    const acts = el('div', { className: 'world-row world-safety' },
      runs ? button(off ? 'Unmute' : 'Mute for everyone', () => rooms.group('mute', { id, on: !off })) : button(hush ? 'Unmute' : 'Mute for me', () => rooms.hush(id, !hush)),
      runs && button(sure === id ? 'Really remove?' : 'Remove', () => { if (sure !== id) { sure = id; draw(); return; } sure = null; rooms.group('remove', { id }); }),
      button('Block', () => rooms.group('block', { id })),
      button('Report', () => report(p.label, { room: on.room, who: id }, lines().filter((l) => (l.id === id || l.id === 'me') && l.text).slice(-20).map((l) => ({ mine: l.id === 'me', text: l.text.slice(0, 300) })), () => rooms.group('block', { id }))));
    return el('li', { className: 'open' }, head, acts);
  }
  function draw() {
    if (!on) return;
    const v = rooms.view, g = v?.group, here = !!(v?.room && g);
    title.textContent = on.label === 'Hangout' ? upper(GROUP_PLACES[on.place][1]) : on.label; box.setAttribute('aria-label', `Group hangout: ${on.label}`);
    many.textContent = here ? `${v.peers.length + 1} of ${g.size} people` : v?.error || 'On the way…';
    const me = v?.me, hushed = here && g.muted.includes(me), runs = here && g.host === me;
    if (hushed) { if (rooms.micOn) rooms.mic(); note?.stop(false); note = null; stickers.hidden = true; }
    muted.textContent = hushed ? 'You are muted here by the person who runs this hangout. You can still listen and read.' : '';
    sit.show(here && v.peers.length > 0); sit.disabled = hushed; play.draw(); play.button.disabled = !here || hushed; if (hushed) play.row.hidden = true;
    for (const b of [words, ...form.querySelectorAll('button'), aloud, stickerBtn, mic]) b.disabled = !here || hushed;
    iconWords(mic, rooms.micOn ? '[mic] On' : '[mic] Talk'); mic.setAttribute('aria-pressed', String(!!rooms.micOn)); mic.title = rooms.micOn ? 'Turn your microphone off' : 'Talk with your microphone';
    iconWords(voiceBtn, note ? '[stop] Send' : mine.sending ? 'Sending…' : '[mic] Voice note'); voiceBtn.disabled = !here || hushed || mine.sending; voiceBtn.classList.toggle('recording', !!note);
    host.menu(); const game = playing_(); for (const g of games) if (g !== game && g.on) { g.end(); } // two began at once
    const alone = here && !v.peers.length; wait.hidden = !alone || !!game; tools.hidden = form.hidden = who.hidden = !here || alone; if (alone) stickers.hidden = play.row.hidden = true; extra.hidden = tools.hidden || !more; iconWords(moreBtn, more ? 'Less' : 'More'); moreBtn.setAttribute('aria-expanded', String(more));
    box.classList.toggle('playing', !!game); box.classList.toggle('guesses', !!draws.guesses); playBtn.hidden = !here || !!game; playBtn.disabled = !draws.can; if (playBtn.hidden || playBtn.disabled) { menu.hidden = true; playBtn.setAttribute('aria-expanded', 'false'); } playBtn.title = v?.peers.length ? '' : 'It takes two people or more';
    words.placeholder = draws.guesses ? 'What is it? Write your guess' : 'Write to everyone'; send.textContent = draws.guesses ? 'Guess' : 'Send'; aloud.hidden = draws.on && draws.dg.state.step === 'draw'; // the answer is not said out loud
    if (here && !alone && !game) for (const g of games) g.hello(); // we came later: is there a game?
    const all = lines(), key = JSON.stringify([here && v.peers, g, open, sure, here && v.peers.map((p) => rooms.hushed(p.id)), all.length, all.at(-1)?.at, all.map((l) => l.sound && !l.sound.audio.paused)]);
    if (key === was) return;
    was = key;
    who.firstChild.textContent = here ? `People: ${v.peers.length + 1} of ${g.size}` : 'People';
    const kept = document.activeElement?.closest?.('.world-group') ? document.activeElement.textContent : null;
    people.replaceChildren(...(here ? [el('li', {}, el('span', { textContent: runs ? 'You run this hangout' : 'You' })), ...v.peers.map((p) => person(p, g, runs))] : []));
    if (kept && document.activeElement === document.body) [...people.querySelectorAll('button')].find((b) => b.textContent === kept)?.focus();
    log.replaceChildren(...all.map((l) => (l.who === 'note' ? el('li', { className: 'note', textContent: l.text }) : el('li', { className: l.id === 'me' ? 'me' : l.id === 'host' ? 'host' : '' }, l.id !== 'me' && el('small', { textContent: l.name ?? 'Guest' }),
      l.sound ? button(l.sound.audio.paused || l.sound.audio.ended ? `▶ Voice message, ${l.sound.seconds} s` : '[stop] Stop', () => toggle(l.sound)) : el('span', { textContent: l.text })))));
    log.scrollTop = log.scrollHeight;
  }
  /** The avatars stand where the panel is not. */
  let covers = '';
  const lies = () => { const phone = box.offsetLeft < 20; return [phone ? 0 : box.offsetWidth + 16, phone ? Math.round(box.offsetHeight / 20) * 20 : 0]; };
  function cover() {
    const [r, b] = lies(), key = `${r} ${b}`;
    if (key !== covers) { covers = key; rooms.debug.remote.cover(r, b); }
  }
  /** Lights up who is talking. */
  let lit = null;
  function light() { const s = rooms.speaker; if (s === lit) return; lit = s; const ids = [null, ...(rooms.view?.peers ?? []).map((p) => p.id)]; [...people.children].forEach((li, i) => li.classList.toggle('talks', !!s && (i ? ids[i] === s : s === 'me'))); }
  rooms.on({
    view: () => draw(), mic: () => draw(),
    date(id, data) { if (on) { from(id).take(data); for (const g of games) g.take(id, data); host.take(id, data); } },
    group(what, m) { if (!on) return; if (what === 'blocked') blocked(m); if (what === 'out') leave(OUT[m.why] ?? OUT.over); },
  });
  return {
    box, draw, hostCard: host.card, host: host.host, easel: draws.easel, draws, truth, ball, quiz,
    begin(go) { on = { ...go, since: now() }; own = []; others.clear(); more = false; open = sure = null; was = ''; trouble.textContent = ''; who.open = false; box.hidden = false; draw(); },
    end() { host.end(); for (const g of games) g.end(); menu.hidden = true; note?.stop(false); note = null; own.forEach((l) => l.sound?.free()); own = []; playing = null; others.clear(); on = null; covers = ''; rooms.debug.remote.cover(); stickers.hidden = true; box.hidden = true; },
    tick(dt) { mine.tick(dt); if (on) { for (const g of games) g.tick(dt); const now_ = `${sent} ${rooms.view?.log.findLast((l) => l.who !== 'note')?.at}`; if (now_ !== heard || rooms.speaker) { heard = now_; host.heard(); } host.tick(); } for (const o of others.values()) o.tick(dt); light(); cover(); },
  };
}
