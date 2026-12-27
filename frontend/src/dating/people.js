// People and matches in the Dating panel (docs/DATING_MATCHES.md): one suggestion at a time to like or pass, then the matches and their chat, with
// an invitation to a date (dateView.js). The backend decides who fits; this file shows it. What is new is looked up now and then while the page is open.
import { OFFLINE } from '../ui/trouble.js';
import { iconWords } from '../ui/icons.js';
import { blockPerson, choosePerson, forgetPasses, getMessages, getPeople, reportPerson, sendMessage, unblockPerson, undoPass } from '../api.js';
import { FRIENDS } from '../friends.js';
import { createFigure } from './figure.js';
import { createPhotos } from './photos.js';
import { reportForm } from './report.js';
import { DATE_NO, DATE_YES, EARLY, INVITED_FOR, LATE, askedFor, askedNow, countNews, dayText, fitText, invitedHome, invitedTo, invitedToStory, openers, planWords, theirInvitation, timeText, turnOf } from './talk.js';
import { EVENINGS } from '../world/evening.js';

const LOOK = 20000, LOOK_CHAT = 4000; // ms between looks for something new: everywhere, and in an open chat
const SEEN = 'datingSeenMatches';

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return e;
}
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };
const p = (text, className = 'hint') => el('p', { textContent: text, className });

/**
 * @param me () -> { id, key } | null; options () -> GET /options; view () -> 'people' | 'matches' | 'profile'; shown () -> whether this is on screen
 * @param stories { invite(match), join(match, code) }: a story to play together (story/); null: none
 * @param visits { invite(match), join(match, code) }: to our own place, or to theirs (world/visit.js); null: none
 * @param dates dateView.js: invite(match), join(match, code); null: none
 * @param portraits portrait.js: draws the avatars; null: only first letters
 * @param intro intro.js: says the hello on a card
 * @param square () -> while we stand on the square of the World, { here (id), go (id), blocked (id) }: which of our friends stand there too; else null
 * @param go (tab) opens a tab; say (text, kind) the line under the panel; onCount () when `news` changed
 */
export function createPeople({ box, me, options, dates, evenings = null, visits = null, stories = null, portraits = null, intro = null, say, view, shown, go, change = () => go('profile'), onCount = () => {}, square = () => null, storage = window.localStorage }) {
  let data = null, chat = null, lastPass = null, busy = false, asked = 0, sure = null, reporting = false, allOn = ''; // allOn: the day on which Show more was pressed; chat: { id, last, list }; sure: the button that waits for a second press
  const seen = () => { try { return JSON.parse(storage.getItem(SEEN) ?? '[]'); } catch { return []; } };
  const label = (list, id) => options()?.[list]?.find((x) => x.id === id)?.label ?? id;
  const problem = (r) => say(r.body?.error?.message ?? OFFLINE, 'error');

  async function load() {
    const who = me();
    if (!who) return false;
    const r = await getPeople(who);
    if (me()?.id !== who.id) return false;
    if (!r.ok) { if (shown()) problem(r); return false; }
    const same = JSON.stringify(r.body) === JSON.stringify(data);
    data = r.body; onCount();
    return !same;
  }
  /** Does one thing at a time: a second press while the first is on its way is ignored. */
  async function once(act) { if (busy) return; busy = true; try { await act(); } finally { busy = false; } }
  /** The first press asks, the second does it. */
  function twice(text, again, act) {
    const b = button(text, () => { if (sure === b) { sure = null; once(act); return; } sure = b; b.textContent = again; }, 'dating-delete');
    b.addEventListener('blur', () => { if (sure === b) { sure = null; b.textContent = text; } });
    return b;
  }

  const top = () => { const s = box.closest('#dating-panel'); if (s) s.scrollTop = 0; }; // a new person or chat is read from its beginning

  // ---- what a person looks like here: their avatar when they put it on their card, else a letter; never the photo ----
  const hueOf = (c) => parseInt(c.id.slice(0, 4), 16) % 360;
  function badge(c) {
    const b = el('span', { className: 'dating-face', textContent: letterOf(c) });
    b.style.setProperty('--hue', String(hueOf(c))); b.setAttribute('aria-hidden', 'true');
    if (portraits && c.avatar_look) {
      portraits.picture(c.avatar_look, hueOf(c), 'face').then((src) => { if (src) b.replaceChildren(el('img', { src, alt: '' })); }).catch((e) => console.warn('dating: avatar picture', e)); // the letter stays
    }
    return b;
  }
  /** Their avatar, large (a press and it waves), and their hello, written and spoken. */
  function hello(c) {
    const figure = portraits && c.avatar_look ? createFigure({ portraits, look: c.avatar_look, hue: hueOf(c), name: `${c.display_name}\u2019s avatar`, letter: letterOf(c) }) : null;
    if (!c.intro || !intro) return [figure?.box];
    const name = c.display_name.replace(' (sample)', ''), hear = button(`\u25B6 Hear ${name}`, async () => {
      if (hear.dataset.on) { intro.stop(); return; }
      hear.dataset.on = 'yes'; hear.textContent = '\u25A0 Stop'; say('');
      const wrong = await intro.say({ text: c.intro, voice: c.intro_voice, kind: c.avatar_look?.kind, gender: c.gender, figure, anchor: hear });
      delete hear.dataset.on; hear.textContent = `\u25B6 Hear ${name}`;
      if (wrong) say(wrong, 'error');
    });
    return [figure?.box, el('div', { className: 'dating-hello' }, el('q', { textContent: c.intro }), hear)];
  }
  /** The card of someone new: the picture first, with the name on it. */
  function front(c) {
    const [picture, words] = hello(c), box_ = picture ?? el('div', { className: 'dating-figure' }, el('b', { textContent: letterOf(c), ariaHidden: 'true' }));
    if (!picture) box_.style.setProperty('--hue', String(hueOf(c)));
    return [el('div', { className: 'dating-front' }, box_, el('div', { className: 'dating-on' }, el('h3', { textContent: `${c.display_name}, ${c.age}` }), p(whereOf(c)))), words];
  }
  const letterOf = (c) => [...c.display_name][0]?.toUpperCase() ?? '?', whereOf = (c) => (c.distance_km ? `${c.city}, about ${c.distance_km} km away` : c.city);
  function about(c) {
    return el('div', { className: 'dating-who' }, badge(c), el('div', {}, el('h3', { textContent: `${c.display_name}, ${c.age}` }), p(whereOf(c))));
  }
  function facts(c) {
    const meter = el('div', { className: 'dating-meter' }, el('span'));
    meter.firstChild.style.width = `${c.fit ?? 0}%`; meter.setAttribute('aria-hidden', 'true');
    const shared = c.shared_interests, rest = c.interests.filter((i) => !shared.includes(i));
    const chip = (i, both) => el('span', { className: both ? 'dating-tag both' : 'dating-tag', textContent: label('interests', i) });
    return [
      el('div', { className: 'dating-fit' }, el('strong', { textContent: fitText(c.fit) }), meter),
      p('How alike your answers are and how many interests you share, and a little how near you live and what you look for. Neither of you sees the other\u2019s answers.'),
      p(label('intents', c.intent), 'dating-intent'),
      shared.length ? el('div', {}, p(shared.length === 1 ? 'You both like' : `You both like these ${shared.length}`, 'dating-sub'), el('div', { className: 'dating-chips' }, ...shared.map((i) => chip(i, true)))) : null,
      rest.length ? el('div', {}, p(shared.length ? 'Also into' : 'Into', 'dating-sub'), el('div', { className: 'dating-chips' }, ...rest.map((i) => chip(i, false)))) : null,
      p(`Speaks ${c.languages.map((l) => label('languages', l)).join(', ')}`),
    ];
  }
  const blockButton = (c) => twice('Block', `Press again to block ${c.display_name}`, async () => {
    const r = await blockPerson(me(), c.id);
    if (!r.ok) { problem(r); return; }
    square()?.blocked(c.id); chat = null; await load(); draw(); say(`${c.display_name} is blocked. You no longer see each other, and they are not told.`, 'good');
  });

  /** The form in place of the card or the chat. */
  function reportButton(c) {
    return button('Report', () => {
      reporting = true; intro?.stop(); chat?.photos?.close();
      box.replaceChildren(reportForm({ name: c.display_name, reasons: options()?.report_reasons ?? [],
        back() { reporting = false; draw(); top(); if (chat) catchUp(); },
        async send(report) {
          const r = await reportPerson(me(), c.id, report);
          if (!r.ok) return r.body?.error?.message ?? 'The report could not be saved. Please try again in a moment.';
          reporting = false; if (report.block) { square()?.blocked(c.id); chat = null; }
          await load(); draw(); if (chat) catchUp();
          say(report.block ? `Thank you. Your report is saved, and ${c.display_name} is blocked.` : 'Thank you. Your report is saved.', 'good');
          return null;
        } }));
      top();
    }, 'dating-delete');
  }

  // ---- People ----
  let asking = ''; // whom one just asked to connect: said above the next card, where one looks
  function drawPeople() {
    return [asking && el('p', { className: 'dating-asked', role: 'status', textContent: `You asked to connect with ${asking}. They only find out if they want to connect too.` }), ...drawPerson()];
  }
  function drawPerson() {
    const day = new Date().toDateString(), { person: c, left, wildcard, hidden } = turnOf(data, allOn === day), next = left ? data.suggestions[1] : null;
    const undo = lastPass && button(`Undo: ${lastPass.name}`, () => once(async () => {
      const r = await undoPass(me(), lastPass.id); if (!r.ok) { problem(r); return; }
      const back = lastPass.id; lastPass = null; await load();
      data.suggestions.sort((a, b) => (b.id === back) - (a.id === back)); draw(); say('');
    }));
    if (!c && hidden) {
      return [el('h3', { textContent: 'That is everyone for today' }), p('Tomorrow there are new suggestions. You can also go on now with the others who suit you.'),
        el('div', { className: 'row' }, button('Show more', () => { allOn = day; say(''); draw(); top(); }, 'primary'), undo), ...blockedList()];
    }
    if (!c) {
      return [el('h3', { textContent: 'Nobody new right now' }),
        p(data.liked ? `You asked to connect with ${data.liked === 1 ? '1 person' : `${data.liked} people`} who ${data.liked === 1 ? 'has' : 'have'} not answered yet. If they want to connect too, they show up in My friends.` : 'People show up here when each of you is what the other is looking for.'),
        p(FRIENDS ? 'To see more people, widen the ages under People in My profile. Or walk in the World: whoever is there now can be met at once.' : 'To see more people, ask a friend to make a profile, or widen the ages or the distance under People in My profile.'),
        el('div', { className: 'row' }, button('Walk in the World', () => document.getElementById('nav-world')?.click(), 'primary'), undo, data.passed ? button(`Show the ${data.passed === 1 ? 'person' : `${data.passed} people`} I passed again`, () => once(async () => {
          const r = await forgetPasses(me()); if (!r.ok) { problem(r); return; } lastPass = null; await load(); draw();
        })) : null, button('Change what I look for', () => change())), ...blockedList()];
    }
    if (portraits && next?.avatar_look) portraits.picture(next.avatar_look, hueOf(next)).catch(() => {}); // so the next one is there at once
    const choose = (choice) => once(async () => {
      const r = await choosePerson(me(), c.id, choice);
      if (!r.ok) { problem(r); await load(); draw(); return; }
      lastPass = choice === 'pass' ? { id: c.id, name: c.display_name } : null; asking = choice === 'like' && !r.body.matched ? c.display_name : '';
      await load(); draw(); top();
      if (r.body.matched) openChat(c.id, true);
      else say('');
    });
    return [
      el('article', { className: 'dating-card' }, ...front(c), el('div', { className: 'dating-facts' }, wildcard ? p('Today\u2019s wildcard: not one of your best fits, but who knows?') : null, ...facts(c))),
      el('div', { className: 'row dating-choose' }, button('Pass', () => choose('pass')), button('Connect', () => choose('like'), 'primary')),
      el('div', { className: 'row' }, undo, blockButton(c), reportButton(c)),
      left ? p(`${left} more ${hidden ? 'today' : ''} after ${c.display_name}`.replace('  ', ' ')) : null, ...blockedList(),
    ];
  }
  function blockedList() {
    if (!data.blocked.length) return [];
    return [el('details', { className: 'dating-blocked' }, el('summary', { textContent: `Blocked (${data.blocked.length})` }),
      ...data.blocked.map((b) => el('div', { className: 'row' }, el('span', { textContent: b.display_name }), button('Unblock', () => once(async () => {
        const r = await unblockPerson(me(), b.id); if (!r.ok) { problem(r); return; } await load(); draw();
      })))))];
  }

  // ---- Matches ----
  function drawMatches() {
    if (!data.matches.length) return [el('h3', { textContent: 'No friends here yet' }), p('When you and someone else both choose Connect, you can write to each other here and meet as avatars in a live room.'), button('See people', () => go('people'), 'primary')];
    return [el('ul', { className: 'dating-matches' }, ...[...data.matches].sort((a, b) => isHere(b.id) - isHere(a.id)).map((m) => {
      const isNew = m.unread || (!m.last && !seen().includes(m.id));
      const line = m.last ? `${m.last.mine ? 'You: ' : ''}${m.last.text}` : 'You are friends now. Say hello.';
      const b = el('button', { type: 'button', className: 'dating-match' }, badge(m),
        el('span', { className: 'dating-match-text' }, el('strong', { textContent: `${m.display_name}, ${m.age}` }), isHere(m.id) ? el('span', { className: 'dating-here', textContent: 'In the World now' }) : null, el('span', { textContent: line })),
        isNew ? el('span', { className: 'dating-new', textContent: m.unread ? String(m.unread) : 'New' }) : el('span', { className: 'hint', textContent: m.last ? timeText(m.last.at) : '' }));
      b.addEventListener('click', () => openChat(m.id));
      return el('li', {}, b);
    }))];
  }

  // ---- on the square of the World ----
  const isHere = (id) => !!square()?.here(id);
  /** In a chat, while we are on the square: go to them there, or ask them to come. */
  function onSquare() {
    const s = square(), box_ = chat?.here; if (!box_) return;
    const at = s ? isHere(chat.id) ? 'here' : 'away' : ''; if (box_.dataset.at === at) return;
    box_.dataset.at = at; box_.hidden = !s; if (!s) return;
    const c = chat.who;
    box_.replaceChildren(...(at === 'here' ? [el('span', { className: 'dating-here', textContent: 'In the World now' }), button('[compass] Go to them', () => square()?.go(c.id), 'primary')]
      : [el('span', { className: 'hint', textContent: 'Not in the World now' }), button('[wave] Call them over', () => once(async () => { if (await chat.post('I\u2019m in the World. Come and join me!')) say(`${c.display_name} finds your message in Friends.`, 'good'); }))]));
  }

  function openChat(id, fresh = false) {
    storage.setItem(SEEN, JSON.stringify([...new Set([...seen(), id])].slice(-200)));
    chat = { id, last: 0, fresh };
    if (view() !== 'matches') go('matches'); else { draw(); top(); }
    look();
  }
  function line(m, c) {
    const still = Date.now() - new Date(m.at) < INVITED_FOR, code = still ? invitedTo(m.text) : null, home = still && !m.mine && visits ? invitedHome(m.text) : null, tale = still && !m.mine && stories ? invitedToStory(m.text) : null, date = still && !m.mine && evenings ? askedNow(m.text) : null, plan = evenings ? askedFor(m.text) : null; // our own place we open anew
    return el('li', { className: m.mine ? 'mine' : 'theirs' }, el('span', { textContent: plan ? planWords(plan) : m.text }), plan ? planned(plan, m, c) : null, date ? button('Go on the date', () => evenings.join(c, date), 'primary dating-go') : null,
      code && dates ? button(m.mine ? 'Go back to the hangout' : 'Go to the hangout', () => dates.join(c, code), 'primary dating-go') : null, home ? button('Go to their place', () => visits.join(c, home), 'primary dating-go') : null, tale ? button('Play the story', () => stories.join(c, tale), 'primary dating-go') : null, el('small', { textContent: timeText(m.at) }));
  }
  /** Under a planned date: yes or no while it is not answered, and when it is time the way there, for either of the two. */
  function planned(plan, m, c) {
    const box = el('div', { className: 'dating-plan' }), draw = () => {
      const left = +plan.at - Date.now(), key = left < -LATE ? 'past' : left < EARLY ? 'now' : !m.mine && !chat?.said ? 'ask' : 'wait'; if (key === box.dataset.key) return; box.dataset.key = key;
      box.replaceChildren(...(key === 'now' ? [button('Go on the date', () => evenings.out(c, plan.place), 'primary')] : key === 'ask' ? [button('Not this time', () => once(() => chat.post(DATE_NO))), button('Yes, gladly', () => once(() => chat.post(DATE_YES)), 'primary')] : key === 'wait' ? [el('small', { textContent: `Come back ${dayText(plan.at)}.` })] : []));
    }; box.draw = draw; draw(); return box;
  }
  function add(list) {
    if (!chat?.list) return;
    const fresh = list.filter((m) => m.id > chat.last); // the answer to sending and a look for new ones may bring the same message
    if (!fresh.length) return;
    chat.last = fresh.at(-1).id; for (const m of fresh) { if (!m.mine && askedFor(m.text)) chat.said = false; else if (m.mine && [DATE_YES, DATE_NO].includes(m.text)) chat.said = true; }
    chat.list.append(...fresh.map((m) => line(m, chat.who)));
    chat.list.querySelectorAll('.dating-plan').forEach((b) => b.draw()); if (fresh.some((m) => invitedTo(m.text) || invitedHome(m.text) || invitedToStory(m.text) || askedNow(m.text))) for (const b of [...chat.list.querySelectorAll('.dating-go')].slice(0, -1)) b.remove(); // an older invitation leads to an empty room
    chat.ideas.hidden = true;
    chat.list.scrollTop = chat.list.scrollHeight;
  }
  function drawChat() {
    const c = data.matches.find((m) => m.id === chat.id);
    if (!c) { chat = null; say('This friendship has ended.'); return drawMatches(); }
    const input = el('input', { type: 'text', maxLength: 1000, placeholder: `Write to ${c.display_name}`, autocomplete: 'off' });
    input.setAttribute('aria-label', `Message to ${c.display_name}`);
    const list = el('ul', { className: 'dating-chat' }); list.setAttribute('aria-live', 'polite'); list.setAttribute('aria-label', 'Messages');
    const post = async (text) => {
      const r = await sendMessage(me(), c.id, text);
      if (!r.ok) { problem(r); return false; }
      await catchUp(); say(''); return true;
    };
    const write = el('form', { className: 'dating-write' }, input, el('button', { type: 'submit', className: 'primary', textContent: 'Send' }));
    write.addEventListener('submit', (e) => { e.preventDefault(); const text = input.value.trim(); if (text) once(async () => { if (await post(text)) input.value = ''; }); });
    const ideas = el('div', { className: 'dating-ideas' }, p('To start:'), ...openers(c, (i) => label('interests', i)).map((t) => button(t, () => { input.value = t; input.focus(); })));
    const again = p('You both would like to meet again.', 'dating-news'); again.hidden = !c.again;
    const here = el('div', { className: 'row dating-square', hidden: true });
    Object.assign(chat, { here, post, list, ideas, last: 0, who: c, again });
    onSquare(); chat.photos?.close();
    chat.photos = createPhotos({ c, photos: c.photos, me, button, twice, once, say, go, suggest(t) { input.value = t; input.focus(); }, onStep(now) { const m = data?.matches.find((x) => x.id === c.id); if (m) m.photos = now; } });
    const out = evenings && button('[car] Go on a date', () => { say(''); choose.hidden = !choose.hidden; out.setAttribute('aria-expanded', String(!choose.hidden)); }, 'primary'), choose = el('div', { className: 'row dating-where', hidden: true }, ...Object.entries(EVENINGS).map(([k, e]) => button(e.name, () => { say(''); choose.hidden = true; evenings.out(c, k); }))); out?.setAttribute('aria-expanded', 'false');
    const meet = dates && button('Invite to hang out', () => { say(''); dates.invite(c); }), over = visits && button('[sofa] Invite to my place', () => { say(''); visits.invite(c); }), play = stories?.ready() ? button('Play a story', () => { say(''); stories.invite(c); }) : null;
    const backBtn = button('\u2039', () => { chat.photos.close(); chat = null; say(''); draw(); }, 'round dating-back'); backBtn.setAttribute('aria-label', 'All my friends'); backBtn.title = 'All my friends';
    return [
      chat.fresh ? el('p', { className: 'dating-news', role: 'status', textContent: `You are friends now! ${c.display_name} wants to connect too.` }) : null,
      el('div', { className: 'dating-top' }, backBtn, about(c)), here,
      chat.again, list, ideas, write, el('div', { className: 'row' }, out), choose, el('div', { className: 'row' }, meet, over, play), chat.photos.box,
      el('details', {}, el('summary', { textContent: `About ${c.display_name}` }), el('div', { className: 'dating-card' }, ...hello(c), ...facts(c)),
        el('div', { className: 'row' }, twice('End this friendship', 'Press again: your messages are deleted', async () => {
          const r = await choosePerson(me(), c.id, 'pass'); if (!r.ok) { problem(r); return; }
          chat = null; await load(); draw(); say(`Your friendship with ${c.display_name} has ended.`, 'good');
        }))),
      el('div', { className: 'row dating-safety' }, blockButton(c), reportButton(c)), // never folded away
    ];
  }
  async function catchUp() {
    const now = chat, who = me();
    if (!now?.list || !who) return;
    const r = await getMessages(who, now.id, now.last);
    if (chat !== now) return;
    if (r.ok) add(r.body.messages);
    else if (r.status === 403 || r.status === 404) { if (await load()) draw(); }
  }

  function draw() {
    if (reporting) return; // the form stays until it is sent or left
    if (!data || !me() || view() === 'profile') return;
    sure = null;
    if (view() === 'people') chat = null;
    box.replaceChildren(...(view() === 'people' ? drawPeople() : chat ? drawChat() : drawMatches()).filter(Boolean));
  }
  /** What the last look changed around an open chat: meeting again, the photo steps, or that the match is over. */
  function news() {
    const m = chat?.list && data?.matches.find((x) => x.id === chat.id);
    if (!m) { if (chat?.list && data) draw(); return; } // the match is over
    chat.again.hidden = !m.again; chat.photos.update(m.photos);
  }
  /** Looks for something new; an open chat only gets its new messages, so what is being typed stays. */
  async function look() {
    asked = Date.now();
    if (chat && shown()) { await catchUp(); await load(); news(); return; }
    if (await load() && shown() && !box.contains(document.activeElement)) draw();
  }
  setInterval(() => { if (me() && !document.hidden && !busy && Date.now() - asked >= (chat && shown() ? LOOK_CHAT : LOOK)) look(); }, 1000);

  return {
    /** The tab was opened, or the panel. */
    async show() { if (!me() || view() === 'profile') return; reporting = false; const had = !!data; if (had) draw(); else box.replaceChildren(p('Looking for people\u2026'));
      const other = await load();
      if (chat?.list) { news(); await catchUp(); } else if (other || !had) draw(); // an open chat is not drawn twice: someone may be typing in it already
    },
    /** Shows the chat with them; a friend made in the World a moment ago is looked up first. */
    async open(id) { if (!data?.matches.some((m) => m.id === id)) await load(); if (data?.matches.some((m) => m.id === id)) openChat(id); else go('people'); },
    /** Whether the open chat is still there is looked up again: a date may have ended with a block. */
    gone() { if (chat) { const id = chat.id; load().then(() => { if (chat?.id === id && !data?.matches.some((m) => m.id === id)) { chat = null; draw(); } }); } },
    /** Someone came to the square or left it, or we did. */
    here() { if (!data || !shown() || view() !== 'matches') return; if (chat) onSquare(); else if (!box.contains(document.activeElement)) draw(); },
    load,
    async refresh() { await load(); if (shown() && !chat) draw(); },
    clear() { data = chat = lastPass = null; box.replaceChildren(); onCount(); },
    /** Writes to a match, from outside the chat. */
    async write(id, text) { const r = await sendMessage(me(), id, text); if (r.ok && chat?.id === id) await catchUp(); return r.ok; },
    /** How far the photos of a match are shown (0 to 3), as far as known here. */
    photoStep: (id) => data?.matches.find((m) => m.id === id)?.photos.step ?? 0,
    /** How many are connected with us, or null while that is not known. */
    /** Whether this person is a friend already: only then one can write to them. */
    knows: (id) => !!data?.matches.some((m) => m.id === id),
    async refresh() { await load(); draw(); },
    /** The newest invitation to a date they sent within so many ms, { code, place }, or null (talk.js `theirInvitation`). */
    async asked(id, within, how) { const r = await getMessages(me(), id); return r.ok ? theirInvitation(r.body.messages, within, how) : null; },
    get friends() { return data ? data.matches.length : null; },
    /** For the phone in the World (phone/): our friends with what was last written, newest first. */
    lookSoon(ms) { if (me() && !busy && Date.now() - asked >= ms) look(); },
    talks: () => (data?.matches ?? []).map((m) => ({ id: m.id, name: m.display_name, unread: m.unread, last: m.last })),
    /** The messages with a friend after this one; theirs count as seen. null: they could not be read. */
    async read(id, after = 0) { const r = await getMessages(me(), id, after); if (r.ok && data?.matches.find((m) => m.id === id)?.unread) load(); return r.ok ? r.body.messages : null; },
    /** How many people are suggested now. */
    get waiting() { return data?.suggestions.length ?? 0; },
    get news() { return data ? countNews(data.matches, seen()) : 0; },
  };
}
