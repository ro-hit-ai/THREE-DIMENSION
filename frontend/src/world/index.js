// The avatar world on the stage (docs/WORLD.md): the square, everyone's avatars, walking with keys or by touching the ground, the questions when two meet,
// and the small bar while the two are away together. Our avatar stays in the middle of the stage and the square moves under it, so the camera, the light
// and the shadow need nothing new. The rules are in lobby.js and on the server.
import { createWorldPhone } from '../phone/index.js';
import { icon, label as withIcon, iconWords } from '../ui/icons.js';
import * as THREE from 'three';
import './world.css';
import { createLobby, EDGE, GROUP_PLACES, leavesSquare, onGround, SIGNS, nameList, nobodyHere, turnTo, WHERE, whoIsHere } from './lobby.js';
import { createGroupList, createGroupRoom } from './groups.js';
import { STICKERS, createTogether } from './together.js';
import { createDanceMusic } from './danceMusic.js';
import { createRadio } from './radio.js';
import { createCarScreen } from './carScreen.js';
import { createDoing } from './doing.js';
import { createDoingStage } from './doingStage.js';
import { wordsOf } from './doingWords.js';
import { createSitting } from './sitting.js';
import { SITS } from '../places/sits.js';
import { playable, recordNote } from './voiceNote.js';
import { SEAT } from './seats.js';
import { CARS, PAINTS, saveCar, savePaint, savedCar, savedPaint } from './paints.js';
import { createRideView } from './rideView.js';
import { GIFTS } from '../home/gifts.js';
import { SAMPLES } from '../home/samples.js';
import { keepPlan, keptPlan } from '../home/plan.js';
import { GOALS, toGoal } from './goals.js';
import { createVisit, visitWords } from './visit.js';
import { createVisitStage } from './visitStage.js';
import { createMap, metres } from './map.js';
import { askAt } from './stops.js';
import { EVENINGS, createEvening, eveningWords } from './evening.js';
import { createMeter } from '../dating/date.js';
import { createRevealView } from '../dating/revealView.js';
import { cleanName } from '../rooms/group.js';
import { sitPose } from '../avatar/sit.js';
import { createBubbles, overHeads } from './bubbles.js';
import { createSquareChat } from './squareChat.js';
import { createTravel } from './travel.js';
import { createLiveFace } from '../mirror/liveFace.js';
import { taken } from './beside.js';
import { createDuo } from '../games/duo.js';
import { createSignal } from '../rooms/signal.js';
import { roomServerUrl } from '../rooms/protocol.js';
import { breath, createQueue } from '../avatar/inSteps.js';
import { clothesHere } from '../avatar/outfit.js';
import { buildBody, dropTag, lookToward, nameTag } from '../rooms/remote.js';
import { forbidRecording } from '../record/hooks.js';
import { linesOf, reportForm } from '../dating/report.js';
import { blockPerson, getDatingOptions } from '../api.js';
import { normalizeSpec } from '../avatar/spec.js';
import { createCompanion, TURN } from '../pets/companion.js';
import { clearOfButtons } from '../pets/follow.js';
import { ANIMALS, LOVE, normalizePet, tricksOf } from '../pets/pet.js';
import { createPetPlay } from '../pets/play.js';
import { createNoted, ideas } from './noted.js';
import { normalizeLook } from '../avatar/wardrobe.js';
import { YEARS, keepYear, keptYear, yearOf } from './years.js';
import { createYearLook } from './yearsLook.js';

const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const EYES = 1.686, ALONE_AFTER = 8000; // milliseconds without an answer from the room server before the line says one is alone here

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };

/**
 * @param place (name | null) shows a place, ground () -> its group; describe () -> { kind, spec, look }; rooms rooms/panel.js
 * @param dating dating/panel.js: me, and meet () for a date
 * @param pets pets/index.js: our own pet
 * @param abia () -> the engine that learns what this person likes (abia/), or null: then nothing is noted or suggested
 * @param allowed () -> why one cannot go now, or null; say (words) -> our avatar says them; onEnter () puts everything else away
 */
export function initWorld({ stage, opener, getAvatar, describe, rooms, place, prepare = () => {}, ahead = null, ground, sunset = () => {}, mood = () => {}, say, pets = null, dating = null, abia = () => null, allowed = () => null, onEnter = () => {}, reducedMotion = () => false, storage = window.localStorage }) {
  const bodies = new Map(), held = new Set(), canvas = stage.renderer.domElement;
  const noted = createNoted(abia), hidden = new Set(); // hidden: suggestions put away in this visit
  let away = null, down = null, floats = [], allow = null;
  const ownServer = () => !storage.getItem('roomServer'); // the key of our profile goes to our own backend only
  const lobby = createLobby({
    storage, onChange: draw, onGo: goTogether, onGroup: goToGroup, onSaid: (id, text) => clouds.say(id, text), onSign: showSign, onPet: showPet,
    connect: (on) => createSignal(roomServerUrl(storage.getItem('roomServer') ?? '') ?? roomServerUrl(''), on),
    describe: () => { const d = describe(); return { name: storage.getItem('roomName') ?? '', avatar: { kind: d.kind, spec: d.spec, look: d.look, ...(pets?.pet && { pet: pets.pet }) }, profile: ownServer() ? dating?.me ?? null : null }; },
  });

  // ---- the screen ----
  const count = el('span', { className: 'world-count' }), note = el('p', { className: 'world-note' }); note.setAttribute('role', 'status');
  const nameIn = el('input', { type: 'text', maxLength: 24, placeholder: 'Your name', value: storage.getItem('roomName') ?? '', autocomplete: 'off' }); nameIn.setAttribute('aria-label', 'Your name');
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { nameIn.blur(); unfold(false); } });
  nameIn.addEventListener('change', () => { storage.setItem('roomName', nameIn.value.trim()); if (lobby.state.on) { lobby.leave(); lobby.enter(); } });
  const openIn = el('input', { type: 'checkbox', checked: !lobby.state.open }); openIn.addEventListener('change', () => lobby.setOpen(!openIn.checked));
  const list = el('ul', { className: 'world-people' }), kept = el('ul', { className: 'world-people' }), keptBox = el('details', { hidden: true }, el('summary', { textContent: 'Blocked' }), kept);
  const join = el('div', { className: 'world-join', hidden: true }, el('p', { textContent: 'With a Friends profile you can stay in touch with people you meet here.' }), button('Make a profile', () => { leave(); document.getElementById('nav-dating')?.click(); }));
  // who is here: a small line at the edge that opens the list; the square itself stays in sight
  const more = button('', () => { unfold(true); fold.focus({ preventScroll: true }); }, 'world-more'), fold = button('✕', () => { unfold(false); more.focus({ preventScroll: true }); }, 'world-x'); more.append(icon('people'), count); more.setAttribute('aria-expanded', 'false'); fold.setAttribute('aria-label', 'Close the list of people');
  /** The list covers part of the square, so it folds: with its cross, and by itself on touching the ground, after the name, and when someone is met. */
  function unfold(on) { if (!on && side.contains(document.activeElement) && document.activeElement !== more) document.activeElement.blur(); side.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); }
  const groupList = createGroupList({ lobby, options: getDatingOptions, onOpen: () => { unfold(false); travel.close(); } });
  const travel = createTravel({
    ideas: () => ideas(abia(), { people: lobby.people, groups: lobby.state.groups, pet: !!pets?.pet, hidden }),
    onIdea(i, taken) { try { abia()?.record({ name: taken ? 'suggestion_accepted' : 'suggestion_dismissed', activity: i.id }); } catch { /* it may never get in the way */ } if (!taken) hidden.add(i.id); else if (i.go.pet) pets?.act(LOVE); },
    lobby, groups: (at) => groupList.open(at), onOpen: () => { unfold(false); groupList.close(); showTricks(false); },
    sit() { const me = lobby.state.me, n = me && lobby.seatBy(me.x, me.z, 99); if (n === null || !me) return false; lobby.sit(n); return true; },
  });
  const friendsBtn = withIcon(button('', () => (glass ? glass.toggle() : document.getElementById('nav-dating')?.click()), 'world-friends-open'), 'friends', 'Friends'); friendsBtn.hidden = true;
  const hopIn = button('', () => lobby.rejoin(), 'world-hop-in primary'); hopIn.hidden = true;
  // what one can do at once, and what goes on now: nobody has to fill in anything or go looking
  const hangBtn = withIcon(button('', () => lobby.hangout(), 'primary'), 'smile', 'Hang out'), driveBtn = withIcon(button('', () => lobby.drive(), 'primary'), 'car', 'Drive'), storyBtn = withIcon(button('', () => document.dispatchEvent(new Event('open-story'))), 'story', 'Story'), wondersBtn = withIcon(button('', () => document.dispatchEvent(new CustomEvent('open-wonder'))), 'orbit', 'Wonders'); wondersBtn.title = 'Small worlds with one strange rule each'; wondersBtn.setAttribute('aria-haspopup', 'dialog');
  hangBtn.title = 'To the rooftop, with whoever is there'; driveBtn.title = 'Off in a car. Others can hop in';
  const going = el('ul', { className: 'world-going', hidden: true }); going.setAttribute('aria-label', 'Going on now'); let goingKey = '';
  function drawGoing() {
    const s = lobby.state, open = s.groups.filter((g) => g.names.length < g.size), all = [...open.map((g) => ({ sign: GROUP_PLACES[g.place][0], who: nameList(g.names), what: `${g.label === 'Hangout' ? 'Hanging out' : g.label} at ${GROUP_PLACES[g.place][1]}`, act: 'Join', go: () => lobby.joinGroup(g.room) })), ...s.cars.map((c) => ({ sign: 'car', who: c.name, what: 'Out for a drive, a seat is free', act: 'Hop in', go: () => lobby.hop(c.room) }))];
    const key = JSON.stringify(all); if (key === goingKey) return; const more = goingKey !== '' && all.length > going.childElementCount; goingKey = key; going.hidden = !all.length;
    going.replaceChildren(...all.slice(0, 4).map((x) => { const b = button(x.act, x.go, 'primary'); b.setAttribute('aria-label', `${x.act}: ${x.who}`); return el('li', {}, icon(x.sign), el('span', {}, el('strong', { textContent: x.who }), el('small', { textContent: x.what })), b); }));
    going.classList.toggle('news', more);
  }
  const can = (sign, title, words) => el('li', {}, icon(sign), el('div', {}, el('strong', { textContent: title }), ` ${words}`));
  const guide = el('ul', { className: 'world-guide' },
    can('walk', 'Walk', matchMedia('(pointer: coarse)').matches ? 'by touching the ground.' : 'by clicking the ground, or with the arrow keys.'),
    can('smile', 'Hang out', 'takes you to where the others are. If nobody is out yet, they see that you are.'),
    can('car', 'Drive', 'goes off at once. Others can hop in.'),
    can('meet', 'Meet', 'by walking up to someone. One suggests a place, the other says yes or not.'),
    can('map', 'Places', 'has all the rest. Type it: “the beach”, “a ride with Asha”.'),
    can('sofa', 'Sit', 'by clicking a couch or a bench.'),
    ...(dating ? [can('friends', 'Friends', 'shows who of yours is here. You can write to them from here.')] : []),
    can('wave', 'Say hello', 'with a sign below.'),
    can('paw', 'Pets', 'can be stroked. Choose your own in My avatar.'));
  const how = el('details', { className: 'world-how' }, el('summary', { textContent: 'How it works' }), guide);
  const nameRow = el('label', { className: 'world-name' }, el('span', { textContent: 'Your name, for the others here' }), nameIn);
  const side = el('aside', { className: 'world-side' }, more, el('div', { className: 'world-head' }, el('h2', { textContent: 'On the square' }), button('Leave', () => { leave(); document.getElementById('nav-home')?.click(); }, 'world-leave'), fold), hopIn, going, list, nameRow,
    el('label', { className: 'world-check' }, openIn, el('span', { textContent: 'Don’t approach me' })), keptBox, join, how);
  side.setAttribute('aria-label', 'World');
  // ---- the years (years.js): the same World under the street lights of another year, with a few lines about it; only this browser sees it ----
  let year = yearOf(keptYear(storage));
  const yearLook = createYearLook(), yearBtn = withIcon(button('', () => showYears(yearsBox.hidden), 'world-years-open'), 'lamp', 'Year');
  yearBtn.setAttribute('aria-expanded', 'false'); yearBtn.title = 'See the World under the street lights of another year';
  const yearTitle = el('h3', {}), yearStory = el('p', { className: 'world-years-story' }), yearChips = el('div', { className: 'world-years-pick', role: 'group' });
  yearChips.setAttribute('aria-label', 'Which year');
  const yearsBox = el('section', { className: 'world-years', hidden: true }, el('div', { className: 'world-years-head' }, yearTitle, button('✕', () => { showYears(false); yearBtn.focus({ preventScroll: true }); }, 'world-x')), yearChips, yearStory);
  yearsBox.setAttribute('aria-label', 'Years');
  function showYears(open) { yearsBox.hidden = !open; yearBtn.setAttribute('aria-expanded', String(open)); if (open) { drawYears(); travel.close(); unfold(false); } }
  function drawYears() {
    yearTitle.textContent = year ? `${year.id}: ${year.title}` : 'The World as it is';
    yearStory.textContent = year ? year.story : 'A warm evening on the square, as we made it. Pick a year to see the same streets under the lights of that time.';
    yearChips.replaceChildren(...[null, ...YEARS].map((y) => { const b = button(y ? y.id : 'As it is', () => pickYear(y)); b.dataset.year = y?.id ?? ''; b.setAttribute('aria-pressed', String((y?.id ?? null) === (year?.id ?? null))); return b; }));
  }
  function pickYear(y) { year = y; keepYear(storage, y?.id ?? null); if (y) document.body.dataset.year = y.id; else delete document.body.dataset.year; drawYears(); }
  if (year) document.body.dataset.year = year.id;
  const ways = el('div', { className: 'world-ways', role: 'group' }, hangBtn, driveBtn, storyBtn, wondersBtn, yearBtn, travel.opener, friendsBtn); ways.setAttribute('aria-label', 'What to do'); // round buttons at the other edge; shown with the panel (world.css)
  const signs = el('div', { className: 'world-signs', role: 'group' }, ...Object.entries(SIGNS).map(([k, sign]) => { const b = button('', () => lobby.sign(k)); b.append(el('span', { textContent: sign, ariaHidden: 'true' }), k[0].toUpperCase() + k.slice(1)); return b; })); signs.setAttribute('aria-label', 'Signs');
  const sitBtn = button('', () => { const me = lobby.state.me; if (!me) return; if (me.seat !== null) lobby.stand(); else { const n = lobby.seatBy(me.x, me.z, 3); if (n !== null) lobby.sit(n); } }, 'world-sit'), sitWord = document.createTextNode('Sit'); sitBtn.append(icon('sofa'), sitWord); sitBtn.hidden = true; signs.append(sitBtn);
  const petRow = el('div', { className: 'world-pet', role: 'group', hidden: true }); petRow.setAttribute('aria-label', 'Your pet');
  const petBtn = button('', () => showTricks(petRow.hidden), 'world-pet-open'); petBtn.append(icon('paw'), el('b')); petBtn.setAttribute('aria-expanded', 'false'); signs.append(petBtn);
  function showTricks(on) { petRow.hidden = !on; petBtn.setAttribute('aria-expanded', String(on)); }
  const hint = el('p', { className: 'world-hint', textContent: matchMedia('(pointer: coarse)').matches ? 'Touch the ground to walk, or a couch to sit. Or press Hang out.' : 'Click the ground to walk, or a couch to sit. Or press Hang out.' });
  const card = el('div', { className: 'world-card', role: 'dialog', hidden: true });
  const trip = el('div', { className: 'world-trip', hidden: true });
  // sitting down at the beach, in the mountains and on the rooftop: on a walk for two and in a group (sitting.js)
  const sitting = createSitting({ me: () => rooms.view?.me, send: (d) => rooms.date(d), onChange: () => { drawTrip(); groupRoom.draw(); } });
  const seatBtn = () => { const b = button('', () => sitting.toggle(), 'world-seat'); b.show = (here) => { b.hidden = !here || !sitting.can || rooms.debug.remote.riding || doingStage.on; iconWords(b, sitting.seated ? '[walk] Stand' : '[sofa] Sit'); b.title = sitting.seated ? 'Stand up' : 'Sit down'; }; b.show(false); return b; };
  function settle(go) { sitting.begin(go && !go.date ? SITS[go.place] : null); rooms.debug.remote.lay(go && !go.date ? (dt, ids, places) => doingStage.lay(dt, ids, places) ?? sitting.tick(dt, ids, places) : null); ground()?.position.set(0, 0, 0); }
  let staged = false; // a ride or a game has the stage: everyone gets up
  function seats() {
    if (!SITS[spot()] || away.date) return;
    const r = rooms.debug.remote.riding; if (r !== staged) { staged = r; drawTrip(); groupRoom.draw(); }
    if (r || !rooms.view?.peers.length) { if (sitting.any || sitting.middle[0] || sitting.middle[1]) { sitting.clear(); ground()?.position.set(0, 0, 0); } return; }
    const [x, z] = sitting.middle; ground()?.position.set(-x, 0, -z);
  }
  const face = createLiveFace({ getAvatar }); // only while away with others: it ends with that
  const tellGame = (activity, what, info) => noted.game(activity, what, info, { people: 1 + (rooms.view?.peers.length ?? 0) });
  const groupRoom = createGroupRoom({ tell: tellGame, rooms, stage, calm: reducedMotion, sit: seatBtn(), pets, face, say, getAvatar, float, leave: (why) => { if (away?.group) backToSquare(why); }, blocked: (m) => lobby.blockTag(String(m.tag), m.name, m.profile), report: (name, whom, lines, block) => askReport(name, whom, lines, block) });
  const chat = createSquareChat({ lobby: { get state() { return lobby.state; }, get people() { return lobby.people; }, say: (t) => lobby.say(t) } });
  const root = el('div', { id: 'world', hidden: true }, side, ways, yearsBox, chat.box, signs, petRow, hint, note, card, groupList.box, travel.box, trip, groupRoom.box);
  document.body.append(root);

  /** Suggesting a place to someone: one press, and they are asked. */
  const placeButtons = (a, but = null) => el('div', { className: 'world-places' }, ...Object.keys(WHERE).filter((k) => k !== but && (a.date || k !== 'candle')).map((k) => { const [sign, name] = WHERE[k], b = button('', () => lobby.invite(a.id, k)); b.append(icon(sign), name[0].toUpperCase() + name.slice(1)); return b; }));
  let cardKey = '';
  function drawCard() {
    const a = lobby.state.ask, people = lobby.people, key = a && JSON.stringify({ ...a, left: 0 });
    if (key === cardKey) return;
    cardKey = key; card.hidden = !a; if (a) { showTricks(false); unfold(false); groupList.close(); travel.close(); }
    if (!a) { card.replaceChildren(); return; }
    const title = (t, sign) => { const h = el('h3', { textContent: t }); if (sign) h.prepend(icon(sign)); return h; }, p = (t) => el('p', { textContent: t }), row = (...b) => el('div', { className: 'world-row' }, ...b), later = () => button('Not now', () => lobby.answer(false));
    if (a.step === 'near') card.replaceChildren(title(`You met ${a.name}`), p(a.date ? 'Go somewhere together? If you do, you become friends and find each other again in Friends.' : 'Go somewhere together?'), placeButtons(a), row(later()));
    if (a.step === 'invite') {
      const [sign, name] = WHERE[a.place], ride = a.place === 'drive', what = ride ? 'a car ride' : name;
      card.replaceChildren(...(a.mine ? [title(`You asked ${a.name}: ${what}?`, sign), p('Waiting for an answer…'), row(button('Never mind', () => lobby.answer(false)))]
        : [title(`${a.name} asks you: ${what}?`, sign), p(a.date && !people.find((x) => x.id === a.id)?.friend ? 'If you go, you become friends and find each other again in Friends.' : ride ? 'Hop in for a while. You can get out whenever you like.' : 'You go there together, and can come back whenever you like.'),
          row(later(), button(ride ? 'Yes, hop in' : 'Yes, let’s go', () => lobby.answer(true), 'primary')), p('Or suggest something else:'), placeButtons(a, a.place)]));
    }
    card.setAttribute('aria-label', card.querySelector('h3').textContent);
    if (!a.mine) card.querySelector('.primary, .world-places button')?.focus({ preventScroll: true });
  }
  // the friends of our profile: the same panel as in the menu, opened beside the square
  let friendsKey = '';
  const theirFriend = (id) => lobby.people.find((p) => p.friend === id);
  function drawFriends() {
    const n = lobby.people.filter((p) => p.friend).length, news = dating?.news ?? 0;
    friendsBtn.hidden = !dating?.me || !ownServer(); withIcon(friendsBtn, 'friends', `Friends${n ? ` · ${n} here` : ''}`); friendsBtn.dataset.news = news || ''; friendsBtn.setAttribute('aria-label', `Friends${n ? `, ${n} here` : ''}${news ? `, ${news} new` : ''}`);
    const key = lobby.people.map((p) => p.friend).filter(Boolean).sort().join(); if (key !== friendsKey) { friendsKey = key; dating?.here(); }
  }
  const closeFriends = () => { if (document.body.dataset.panel === 'dating-panel') document.getElementById('drawer-close')?.click(); };
  dating?.connect({
    get on() { return lobby.state.on; }, here: (id) => !!theirFriend(id), blocked(id) { const p = theirFriend(id); if (p) lobby.block(p.id); }, leave: () => leave(), home: (go) => goHome(go), evening: (go) => goOut(go),
    go(id) { const p = theirFriend(id); if (p) { closeFriends(); travel.open({ who: p.id }); } },
  }, () => { if (lobby.state.on) { drawFriends(); glass?.news(); } });
  const glass = dating?.phone ? createWorldPhone({ root, getAvatar, calm: reducedMotion, friends: dating.phone, here: (id) => !!theirFriend(id), go(id) { const p = theirFriend(id); if (p) travel.open({ who: p.id }); } }) : null; // a friend's message lights it up in our hand
  let cameIn = 0; // when we came onto the square, for what the line says while the room server does not answer
  let listKey = '', unfolded = null; // whose Mute, Block and Report are open
  function personRow(p) {
    const named = (b, words) => { b.setAttribute('aria-label', words); return b; }, open = unfolded === p.id;
    const acts = el('div', { className: 'world-row world-safety', hidden: !open }, named(button(p.muted ? 'Unmute' : 'Mute', () => lobby.mute(p.id, !p.muted)), `${p.muted ? 'Unmute' : 'Mute'} ${p.name}`), named(button('Block', () => lobby.block(p.id)), `Block ${p.name}`),
      named(button('Report', () => askReport(p.name, { id: p.id }, lobby.linesWith(p.id), () => lobby.block(p.id))), `Report ${p.name}`));
    const fold = named(button('⋯', () => { acts.hidden = !acts.hidden; unfolded = acts.hidden ? null : p.id; for (const x of list.querySelectorAll('.world-dots')) if (x !== fold) { x.setAttribute('aria-expanded', 'false'); x.parentElement.lastChild.hidden = true; } fold.setAttribute('aria-expanded', String(!acts.hidden)); }, 'world-dots'), `Mute, block or report ${p.name}`);
    fold.title = 'Mute, block or report'; fold.setAttribute('aria-expanded', String(open));
    return el('li', {}, el('span', { textContent: p.name }, el('small', { textContent: [!p.open && 'not now', p.friend ? 'friend' : p.met && 'met before', with_(p)].filter(Boolean).join(' · ') })),
      named(button('[compass] Go', () => travel.open({ who: p.id })), `Go to ${p.name}, or somewhere with them`), fold, acts);
  }
  function draw() {
    const s = lobby.state, people = lobby.people;
    if (!s.on) { note.textContent = ''; return; }
    sync();
    count.textContent = s.error ? s.error : !s.ready ? (performance.now() - cameIn > ALONE_AFTER ? 'Just you here for now' : 'Coming in…') : people.length ? whoIsHere(people.map((p) => p.name)) : nobodyHere(s.cars, s.groups.filter((g) => g.names.length < g.size));
    count.dataset.kind = s.error ? 'error' : '';
    drawFriends(); hopIn.hidden = !s.ride; if (s.ride) iconWords(hopIn, `[car] Hop back in with ${s.ride.with}`);
    note.textContent = s.note; nameRow.hidden = s.dating; join.hidden = !s.ready || s.dating || !dating || !ownServer();
    const key = JSON.stringify([people.map((p) => [p.id, p.name, p.open, p.muted, p.met, p.friend]), lobby.blocked]);
    if (key !== listKey) {
      listKey = key;
      if (!people.some((p) => p.id === unfolded)) unfolded = null;
      list.replaceChildren(...[...people].sort((a, b) => !!b.friend - !!a.friend).map(personRow));
      keptBox.hidden = !lobby.blocked.length;
      kept.replaceChildren(...lobby.blocked.map((x) => el('li', {}, el('span', { textContent: x.name }), button('Unblock', () => lobby.unblock(x.tag)))));
    }
    hangBtn.disabled = driveBtn.disabled = !s.ready; if (s.refused && groupList.box.hidden) { s.note = s.refused; s.refused = ''; note.textContent = s.note; } drawGoing(); drawCard(); groupList.draw(); travel.draw();
  }

  /** Whose pet is which, in the list. */
  function with_(p) { const pet = normalizePet(p.avatar.pet); return pet ? `with ${ANIMALS[pet.animal].icon} ${pet.name}` : ''; }

  /** The form of Dating (dating/report.js), over the stage. whom: { id } on the square, { room } on a walk. */
  async function askReport(name, whom, lines, block) {
    const o = await getDatingOptions(); if (root.hidden || root.querySelector('.world-report-form')) return;
    const close_ = () => box.remove(), box = el('div', { className: 'world-report world-report-form', role: 'dialog' }); box.setAttribute('aria-label', `Report ${name}`);
    box.append(o.ok ? reportForm({ name, lines, chat: false, reasons: o.body.report_reasons, back: close_, async send(r) {
      if (!await (whom.send ? whom.send(r) : lobby.report(whom, r))) return 'The report could not be saved. Please try again.';
      box.replaceChildren(el('h3', { textContent: 'Thank you for telling us' }), el('p', { textContent: r.block ? `Your report is saved, and you and ${name} no longer see each other.` : 'Your report is saved.' }), button('Done', close_, 'primary'));
      if (r.block) block();
      return null;
    } }) : el('p', { textContent: 'Reports cannot be sent just now. Please try again in a moment. You can still block them.' }), ...(o.ok ? [] : [button('OK', close_)]));
    root.append(box); box.querySelector('h3')?.focus();
  }

  // ---- everyone's avatars ----
  const inTurn = createQueue();
  function sync() {
    const here = new Set(lobby.people.map((p) => p.id));
    for (const [id, b] of bodies) if (!here.has(id)) { bodies.delete(id); b.gone = true; if (b.avatar) stage.scene.remove(b.avatar.object3d); dropTag(b.tag); b.pet?.dispose(); }
    for (const p of lobby.people) {
      if (bodies.has(p.id)) continue;
      const b = { avatar: null, tag: null, pet: null, gone: false }; bodies.set(p.id, b);
      const spec = normalizeSpec(p.avatar.spec);
      // one person after the other, each a piece at a time, and drawn once the graphics chip has them ready: all at once held the page up for many seconds
      inTurn(async () => {
        if (b.gone) return null;
        const look = normalizeLook(p.avatar.look), kind = ['male', 'female', 'styled'].includes(p.avatar.kind) ? p.avatar.kind : 'male', [a] = await Promise.all([buildBody(kind, spec, stage.renderer), clothesHere(kind, look)]);
        if (b.gone) return null;
        a.wear(look); await breath(); await stage.renderer.compileAsync(a.object3d, stage.camera, stage.scene).catch(() => {}); return a;
      }).then((a) => {
        if (b.gone || !a) return;
        a.setReducedMotion(reducedMotion());
        b.avatar = a; b.tag = nameTag(p.name); b.tag.scale.multiplyScalar(0.75); b.tag.position.set(0, EYES + 0.36, 0); a.object3d.add(b.tag); stage.scene.add(a.object3d);
        const pet = normalizePet(p.avatar.pet); // after their avatar: making both at once would hold up the picture
        if (pet) setTimeout(() => { if (b.gone) return; b.pet = createCompanion(pet, { ground: onGround, named: true }); b.pet.rig.setReducedMotion(reducedMotion()); stage.scene.add(b.pet.object3d); }, 60);
      }).catch((e) => console.warn('world: their avatar', e));
    }
  }
  function showSign(id, sign) {
    const a = id === 'me' ? getAvatar() : bodies.get(id)?.avatar;
    if (!a) return;
    if (sign === 'smile' || sign === 'heart') a.feel?.('glad', 2.5); else a.play(sign).catch(() => {});
    float(a, SIGNS[sign]);
    if (id !== 'me') bodies.get(id).pet?.react(sign); else if (sign === 'smile' || sign === 'heart') pets?.own?.react(sign); // our own sees the other signs in what our avatar does
  }
  // ---- pets: one's own does tricks, and anyone near may stroke one ----
  const petOf = (id) => (id === 'me' ? pets?.own : bodies.get(id)?.pet);
  let toStroke = null; // someone's pet we walk to: { id, left }
  function showPet(who, act, of) {
    const pet = petOf(of), a = who === 'me' ? getAvatar() : bodies.get(who)?.avatar; if (!pet) return;
    if (who === 'me' && of === 'me') { pets.show(act); noted.pet(); return; }
    pet.act(act, { own: who === of });
    if (act === LOVE) a?.play('stroke', { low: ANIMALS[pet.rig.animal].low, turn: who === of ? -TURN : 0 }).catch(() => {});
    if (of === 'me') { lobby.state.note = `${lobby.people.find((p) => p.id === who)?.name ?? 'Someone'} strokes ${pet.pet.name}`; draw(); clearTimeout(noteEnds); noteEnds = setTimeout(() => { lobby.state.note = ''; draw(); }, 6000); }
  }
  let noteEnds = 0;
  function strokeNear(dt) {
    const pet = toStroke && petOf(toStroke.id), me = lobby.state.me; if (!toStroke) return;
    if (!pet || (toStroke.left -= dt) < 0 || held.size || lobby.state.ask) { toStroke = null; return; }
    const s = pet.follow.state, d = Math.hypot(s.x - me.x, s.z - me.z);
    if (d < 0.95 && Math.hypot(me.x, me.z) < EDGE + 0.05) { lobby.face(s.x, s.z); if (me.speed < 0.1 && Math.abs(turnTo(me.yaw, Math.atan2(s.x - me.x, s.z - me.z))) < 0.3) { const { id } = toStroke; toStroke = null; lobby.pet(LOVE, id); } } else if (!toStroke.going) { toStroke.going = true; /* off a seat first, too */ lobby.go(s.x + ((me.x - s.x) / d) * 0.66, s.z + ((me.z - s.z) / d) * 0.66); }
  }
  /** An emoji rising over a head. */
  function float(a, emoji) { const t = nameTag(emoji); t.scale.multiplyScalar(away ? 1.25 : 1.7); a.object3d.add(t); floats.push({ t, at: 0 }); }

  // ---- walking ----
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '');
  addEventListener('keydown', (e) => { if (!(lobby.state.on || drive.on) || !KEYS[e.code] || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; held.add(e.code); e.preventDefault(); });
  addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (e) => { if (lobby.state.on) unfold(false); down = lobby.state.on && e.isPrimary && !e.button ? [e.clientX, e.clientY, performance.now()] : null; });
  canvas.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    const near = (list) => list.filter((x) => x[1] !== null).sort((x, y) => x[1] - y[1])[0]?.[0];
    if (!d || !lobby.state.me || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 7 || performance.now() - d[2] > 500) return; // that was turning the camera
    const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), stage.camera);
    const on = near([['me', petOf('me')?.touched(ray.ray) ?? null], ...[...bodies.keys()].map((id) => [id, petOf(id)?.touched(ray.ray) ?? null])]);
    if (on === 'me') { pets.act(LOVE); return; }
    toStroke = on ? { id: on, left: 8 } : null; if (on) return;
    const me = lobby.state.me, { origin: o, direction: w } = ray.ray, seat = lobby.seatAt([o.x + me.x, o.y, o.z + me.z], w.toArray()); // any part of a couch means sitting on it
    if (seat !== null) { lobby.sit(seat); return; }
    const them = [...bodies].map(([id, b]) => b.avatar && [id, ray.ray.distanceSqToPoint(b.avatar.object3d.position.clone().setY(1))]).filter((x) => x && x[1] < 0.12).sort((x, y) => x[1] - y[1])[0]; if (them) { travel.open({ who: them[0] }); return; } // touching someone: what one can do together
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (at) lobby.go(at.x + lobby.state.me.x, at.z + lobby.state.me.z);
  });
  function push() {
    if (!held.size) return null;
    let x = 0, z = 0; for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; }
    const l = Math.hypot(x, z); if (!l) return null;
    const c = stage.camera.position, a = Math.atan2(c.x - stage.controls.target.x, c.z - stage.controls.target.z); // forward is away from the camera
    return [(x * Math.cos(a) + z * Math.sin(a)) / l, (z * Math.cos(a) - x * Math.sin(a)) / l];
  }

  // ---- coming, going, being away together ----
  const nearest = () => { const m = lobby.state.me; return m ? [...lobby.people].sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0] ?? null : null; };
  function look(m = lobby.state.me) { stage.controls.target.set(0, 1.15, 0); const p = nearest(), far = p ? Math.max(1.5, Math.hypot(p.x - m.x, p.z - m.z)) : 0, a = (p ? Math.atan2(p.x - m.x, p.z - m.z) + Math.asin(Math.min(0.5, 0.105 * (4.6 + far) / far)) : m?.yaw ?? 0) + Math.PI; if (p && !lobby.state.ask) lobby.face(p.x, p.z); /* toward whoever is there, and a little to the side: our own back does not hide them */ stage.camera.position.set(4.6 * Math.sin(a), 2.15, 4.6 * Math.cos(a)); stage.controls.update(); }
  let looked = false, waited = false; // waited: the view while the room server has not answered
  let noAway = 0;
  function tellNo(text) { // why not, for a moment, where it is seen
    let p = document.getElementById('world-no'); if (!p) { p = el('p', { id: 'world-no' }); p.setAttribute('role', 'status'); document.body.append(p); }
    p.textContent = text; p.hidden = false; clearTimeout(noAway); noAway = setTimeout(() => { p.hidden = true; }, 4000);
  }
  function enter() {
    const no = allowed(); if (no) { opener.title = no; tellNo(no); return no; }
    if (away?.date && !rooms.view?.room) away.done(); // the date is over, only its last question is still open
    if (lobby.state.on || away) return null;
    allow ??= forbidRecording('Nobody is recorded in the World');
    onEnter(); root.hidden = false; document.body.classList.add('in-world', 'on-square'); side.hidden = signs.hidden = hint.hidden = false; chat.show(true); trip.hidden = true;
    unfold(false); looked = false; waited = false; cameIn = performance.now(); setTimeout(draw, ALONE_AFTER + 100); openIn.checked = !lobby.state.open; place('plaza'); showTricks(false); toStroke = null; petBtn.hidden = !pets?.pet;
    if (pets?.pet) { petBtn.lastChild.textContent = pets.pet.name; petBtn.setAttribute('aria-label', `${pets.pet.name}: tricks`); petRow.replaceChildren(...[[LOVE, 'Stroke'], ...tricksOf(pets.pet.animal)].map(([k, label]) => button(label, () => pets.act(k)))); } pets?.onSquare((act) => lobby.pet(act), onGround);
    opener.setAttribute('aria-pressed', 'true'); lobby.enter();
    if (document.activeElement !== opener) more.focus({ preventScroll: true }); // what was pressed is gone: the keyboard goes on here
    return null;
  }
  function still() { chat.show(false); clouds.clear(); const a = getAvatar(); a.setWalk?.(0); a.setSit?.(null); a.setLookAt?.(null); a.object3d.rotation.y = 0; held.clear(); pets?.onSquare(null, null); showTricks(false); toStroke = null; floats.forEach((f) => dropTag(f.t)); floats = []; sync(); }
  let coming = false; // the streets and the car are on their way
  function close() { coming = false; prepare(null); allow?.(); allow = null; root.querySelector('.world-report-form')?.remove(); root.hidden = true; document.body.classList.remove('in-world', 'on-square'); dating?.here(); opener.setAttribute('aria-pressed', 'false'); place(null); stage.resetView(); }
  function leave() { lobby.leave(); still(); travel.close(); groupList.close(); card.hidden = true; cardKey = ''; close(); }
  function goTogether(go) {
    still(); closeFriends(); document.body.classList.remove('on-square'); card.hidden = true; cardKey = ''; travel.close(); groupList.close(); lastStop = drove = 0; heardAt = performance.now() / 1000; side.hidden = signs.hidden = hint.hidden = true;
    endTogether(); away = { ...go, met: go.open === true && go.driver }; noted.begin({ kind: go.place === 'drive' ? 'ride' : 'walk', room: go.room, place: go.date ? null : go.place === 'drive' ? 'streets' : go.place, chosen: go.chosen }); root.querySelector('.world-report-form')?.remove(); stage.resetView(); place(go.place === 'drive' ? 'streets' : go.place); if (go.place === 'drive') coming = false; settle(go);
    if (go.place === 'drive') drive.begin(go.driver);
    if (go.date) { onDate(); return; }
    drawTrip(); rooms.join(go.room, storage.getItem('roomName') ?? '', () => false, go.ticket ?? null); // no photo face with someone just met
  }
  function goToGroup(go) {
    still(); closeFriends(); document.body.classList.remove('on-square'); card.hidden = true; cardKey = ''; travel.close(); side.hidden = signs.hidden = hint.hidden = true; groupList.close();
    endTogether(); away = { ...go, group: true }; noted.begin({ kind: 'hangout', room: go.room, place: go.place, started: go.started }); root.querySelector('.world-report-form')?.remove(); stage.resetView(); place(go.place); settle(go);
    groupRoom.begin(go); rooms.join(go.room, storage.getItem('roomName') ?? '', () => false, go.ticket);
  }
  /** The date itself is Dating's (dating/dateView.js), in its panel; stickers, voice messages and the selfie go with it. */
  function onDate() {
    const a = away;
    trip.hidden = true; root.classList.add('on-date'); document.body.classList.remove('in-world'); opener.setAttribute('aria-pressed', 'false');
    const done = a.done = () => { if (away !== a) return; endTogether(); noted.end(); away = null; root.classList.remove('on-date'); trip.insertBefore(rig, petPlay.row); close(); };
    dating.meet({ id: a.date, display_name: a.with }, a.room, { place: a.place, extra: rig, done, blocked: () => { noted.end({ blocked: true }); lobby.blockTag(a.tag, a.with, a.date); } }).then((ok) => { if (!ok) done(); });
  }
  function backToSquare(why = '') { inside = null; map.tick(0, false); drive.end(); stick.end(); held.clear(); endTogether(); groupRoom.end(); noted.end(); root.querySelector('.world-report-form')?.remove(); rooms.leave(); away = null; trip.hidden = true; enter(); if (why) { lobby.state.note = why; draw(); } }
  // ---- at home with a friend, straight from the chat in Friends (dating/panel.js): the same visit as from the car, without the car ----
  /** go: { code: of their invitation, or null: we invite; with, profile, name, photo, invite (code) -> whether it went, report (r) -> whether it is saved, back () to the chat } -> null, or why not. */
  async function goHome(go) {
    const no = away ? 'Come back from where you are first.' : allowed(); if (no) return no;
    if (lobby.state.on) leave();
    allow ??= forbidRecording('Nobody is recorded in the World'); onEnter(); root.hidden = false; document.body.classList.add('in-world'); document.body.classList.remove('on-square'); side.hidden = signs.hidden = hint.hidden = true; trip.classList.remove('open'); heardAt = performance.now() / 1000;
    const a = away = { ...go, place: 'home', home: go.code ? 'theirs' : 'mine', room: go.code, met: false, trouble: '' };
    if (go.code) { place('rooftop'); visit.come(); rooms.join(go.code, go.name, go.photo); drawTrip(); return null; }
    visit.host(); try { await visitStage.prepare(); } catch { if (away === a) goBack(); return 'Your place could not be opened. Please try again in a moment.'; }
    if (away !== a) return null; comeIn();
    a.room = await rooms.start(go.name, go.photo); if (away !== a) { if (!away) rooms.leave(); return null; }
    if (!a.room) a.trouble = 'The invitation could not be made. Please go back and try again in a moment.'; else if (!await go.invite(a.room)) a.trouble = 'The invitation could not be sent. Please go back and try again.';
    if (away === a) drawTrip(); return null;
  }
  // ---- a date, asked for in Friends (evening.js): a drive, a place, a quiet moment, goodbye ----
  let reveal = null; // showing one's face, when both want to (dating/revealView.js): from the quiet moment on
  function dropReveal() { reveal?.end(); reveal?.row.remove(); reveal?.faces.remove(); reveal = null; }
  function drawReveal(here) {
    if (!reveal && here && evening?.step === 'quiet' && dating?.me) {
      reveal = createRevealView({ me: () => dating.me, other: { id: away.profile, name: away.with, demo: / \(demo\)$/.test(away.with) }, rooms, stage, avatars: () => ({ me: getAvatar(), them: rooms.debug.remote.avatarOf(rooms.view?.peer) }), calm: reducedMotion, onChange: () => drawTrip() });
      trip.insertBefore(reveal.row, rig); root.insertBefore(reveal.faces, trip);
    }
    if (!reveal) return; const busy = doing.state.phase !== 'none', none = reveal.state === 'none'; reveal.row.hidden = !here || (none && (busy || evening?.step !== 'quiet')); if (!none) { eveRow.hidden ||= evening?.step === 'quiet'; doingRow.hidden ||= !busy; } // an offer of the other one is always seen
  }
  let evening = null, choosing = false, told = null; // choosing: where to; told: our answer to whether we would meet again
  /** go: as for goHome, with over () -> our place, when the code may be of an evening that is over: then we ask them out ourselves; sooner (code) -> { code, place } | null: theirs, when they asked a moment before us; place (evening.js EVENINGS), again (yes) -> { both } | null, begun (): they are together, dated (times). */
  async function goOut(go) {
    const no = away ? 'Come back from where you are first.' : allowed(); if (no) return no;
    if (lobby.state.on) leave();
    allow ??= forbidRecording('Nobody is recorded in the World'); onEnter(); root.hidden = false; document.body.classList.add('in-world'); document.body.classList.remove('on-square'); side.hidden = signs.hidden = hint.hidden = true; trip.classList.remove('open'); heardAt = performance.now() / 1000; lastStop = drove = 0;
    const a = away = { ...go, place: 'drive', room: go.code, met: false, trouble: '', meter: createMeter(), out: true }; choosing = false; told = null;
    const set = (code, where) => { a.code = a.room = code; evening = createEvening({ send: (d) => rooms.date(d), first: !code, place: where, onChange: () => drawTrip(), onBegin: () => go.begun?.(), onStep: (s) => {
      if (s === 'drive' && drive.ride?.driving) drive.ride.head(null, true); if (s === 'way') toPlace();
      if (s === 'goodbye') { for (const b of [getAvatar(), rooms.debug.remote.avatarOf(rooms.view?.peer)]) b?.feel?.('glad', 4); if (rooms.view?.peers.length) getAvatar().play?.('wave')?.catch?.(() => {}); }
    } }); if (drive.ride) drive.end(); drive.begin(!code); drawTrip(); };
    stage.resetView(); place('streets'); settle(null); set(go.code, go.place);
    if (go.code) {
      rooms.join(go.code, go.name, go.photo); if (!go.over) return null;
      for (let i = 0; i < 80 && away === a && !rooms.view?.room && !rooms.view?.error; i++) await new Promise((r) => setTimeout(r, 100));
      if (away !== a || rooms.view?.room) return null; set(null, go.over());
    }
    a.room = await rooms.start(go.name, go.photo); if (away !== a) { if (!away) rooms.leave(); return null; }
    if (!a.room) a.trouble = 'The invitation could not be made. Please go back and try again in a moment.'; else if (!await go.invite(a.room)) a.trouble = 'The invitation could not be sent. Please go back and try again.';
    else { const first = await go.sooner?.(a.room); if (first && away === a && !a.met && !rooms.view?.peers.length) { set(first.code, first.place); rooms.join(first.code, go.name, go.photo); } }
    if (away === a) drawTrip(); return null;
  }
  function toPlace() { const r = drive.ride; if (r?.driving && !r.inside && evening && ['way', 'there'].includes(evening.step)) r.head(EVENINGS[evening.place].goal, true); }
  const eveSays = el('p'), eveBtns = el('div', { className: 'world-row' }), eveRow = el('div', { className: 'world-doing world-evening', hidden: true }, eveSays, eveBtns); eveSays.setAttribute('role', 'status'); let eveKey = '', headed = '';
  function drawEvening(here) {
    eveRow.hidden = !evening; if (!evening) return '';
    if (evening.step === 'way' && headed !== evening.place) { if (headed) toPlace(); headed = evening.place; } if (evening.step === 'pickup') headed = '';
    if (inside) evening.arrived();
    const d = doing.state.phase, w = eveningWords(evening, away.with, { mine: !away.code, here, met: away.met, choosing, room: away.room, trouble: away.trouble, over: !!rooms.view?.error, again: told }), does = d === 'none' || evening.step === 'goodbye' ? w.does : [], key = JSON.stringify([w.says, does]);
    if (key !== eveKey) { eveKey = key; eveSays.textContent = w.says; eveSays.hidden = !w.says; eveBtns.hidden = !does.length; eveBtns.replaceChildren(...does.map(([words, what, value, primary]) => button(words, () => eveningDoes(what, value), primary ? 'primary' : ''))); } eveRow.hidden = eveSays.hidden && eveBtns.hidden; return w.title;
  }
  async function eveningDoes(what, value) {
    if (what === 'places') { choosing = true; drawTrip(); return; } if (what === 'back') { goBack(); return; }
    if (what === 'again') { const a = away, r = await a.again(value); if (away !== a) return; told = r ? r.both ? 'both' : value ? 'yes' : 'no' : 'failed'; if (told === 'both') stage.confetti?.(); drawTrip(); return; }
    choosing = false; evening[what](value); drawTrip();
  }
  function comeIn() { inside = 'home'; visitStage.ready(); staged = false; stage.resetView(); place('visit'); visitStage.begin(); drawTrip(); }
  /** Who is there, who has gone. */
  function atHome(here) {
    if (here) { if (visit.state.phase === 'none' && away.home === 'theirs') visit.come(); return; }
    if (!away.met) return; if (away.home === 'mine') visit.alone(); else if (visit.state.phase !== 'none') { visitStage.end(); inside = null; stage.resetView(); place('rooftop'); visit.end(); }
  }
  const homeWords = (here, error) => (away.trouble || (here ? visitStage.on && visit.state.phase === 'on' ? away.home === 'mine' ? `${away.with} is at your place` : `At ${away.with}’s place` : `On the way to ${away.home === 'mine' ? 'you' : `${away.with}’s place`}…`
    : away.home === 'mine' ? away.met ? `${away.with} has left. They can come back with the same invitation.` : away.room ? `The invitation is in your chat. Waiting for ${away.with}…` : 'Your door opens…'
      : error ? `This invitation is over. Ask ${away.with} for a new one.` : away.met ? `${away.with} is not at home any more.` : `On the way to ${away.with}’s place…`));
  function goBack() { const a = away; if (evening) { if (a.met) a.dated(a.meter.total); evening = null; dropReveal(); map.tick(0, false); drive.end(); } inside = null; stick.end(); held.clear(); endTogether(); noted.end(); root.querySelector('.world-report-form')?.remove(); rooms.leave(); away = null; trip.hidden = true; close(); a.back(); }
  /** A drive with someone from Friends: blocked there as well, as at any other hangout. */
  function blockInFriends({ profile, with: name }) { if (profile && dating?.me) blockPerson(dating.me, profile).then((r) => r.ok || r.status === 404, () => false).then((ok) => { if (!ok) { lobby.state.note = `${name} could not be blocked in Friends. Please block them there too.`; draw(); } }); }
  function blockThem() { const a = away; if (a.back) { blockInFriends(a); goBack(); return; } if (a.open) rooms.ride('block'); noted.end({ blocked: true }); lobby.blockTag(a.tag, a.with, a.profile ?? null); blockInFriends(a); backToSquare(); } // gone at once, and unseen in the square from now on
  const heard = el('p', { className: 'world-heard' }); heard.setAttribute('aria-live', 'polite');
  const words = el('input', { type: 'text', maxLength: 300, placeholder: 'Write a message', autocomplete: 'off', enterKeyHint: 'send' }); words.setAttribute('aria-label', 'Your message');
  const speak = el('form', { className: 'world-row' }, words, el('button', { type: 'submit', className: 'primary', textContent: 'Send' })); speak.addEventListener('submit', (e) => { e.preventDefault(); const t = words.value.trim(); if (!t || !rooms.chat(t)) return; words.value = ''; bubbles.say('me', t); if (drive.on) words.blur(); }); // blur: the arrow keys drive again
  const mic = button('', () => rooms.mic()), where = el('p', { className: 'world-where' }); where.setAttribute('role', 'status');
  // stickers, voice messages and the selfie
  let smiled = false, note_ = null, starting = false, theirs = null, shot = null;
  const together = createTogether({
    send: (d) => rooms.date(d), onChange: drawTrip, onPhoto: takeSelfie,
    onSticker(who, s) { const a = who === 'me' ? getAvatar() : rooms.debug.remote.avatarOf(rooms.view?.peer); if (a) float(a, s); },
    onVoice(v) { theirs?.free(); theirs = playable(v); theirs.seconds = v.seconds; theirs.audio.onended = drawTrip; theirs.audio.onerror = () => { theirs?.free(); theirs = null; drawTrip(); }; },
  });
  const stickers = el('div', { className: 'world-stickers', hidden: true, role: 'group' }, ...STICKERS.map((s) => button(s, () => together.sticker(s)))); stickers.setAttribute('aria-label', 'Stickers');
  const stickerBtn = button('[smile] Stickers', () => { stickers.hidden = !stickers.hidden; stickerBtn.setAttribute('aria-expanded', String(!stickers.hidden)); }); stickerBtn.setAttribute('aria-expanded', 'false');
  const voiceBtn = button('', async () => {
    if (note_) { note_.stop(); return; }
    if (starting) return;
    starting = true;
    try { const trip_ = away, n = await recordNote({ deviceId: storage.getItem('roomMicrophone') ?? '', onStop(v) { if (note_ === n) note_ = null; if (v && away && away === trip_) together.voice(v); drawTrip(); } }); if (away !== trip_ || !trip_) n.stop(false); else note_ = n; } catch { trouble.textContent = 'The microphone could not be used.'; }
    starting = false; drawTrip();
  });
  const play = button('', () => { if (theirs.audio.paused) theirs.audio.play().catch(() => {}); else { theirs.audio.pause(); theirs.audio.currentTime = 0; } drawTrip(); });
  const selfieBtn = button('[camera] Selfie', () => together.wantSelfie()), selfieAsk = el('div', { className: 'world-row' }), trouble = el('p', { className: 'world-trouble' }); trouble.setAttribute('role', 'status');
  const picture = el('div', { className: 'world-photo', hidden: true });
  function takeSelfie() {
    if (visitStage.on && !duo.on && !visitStage.selfieFor) return;
    const size = 1080, cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60), c = document.createElement('canvas'); c.width = c.height = size; // its own camera: both of them, whatever the window's shape
    const both = [getAvatar(), rooms.debug.remote.avatarOf(rooms.view?.peer)].filter(Boolean), high = both.reduce((t, a) => t + EYES * a.viewScale, 0) / both.length;
    if (rooms.debug.remote.withPets) { cam.position.set(0, high - 0.1, 4.7); cam.lookAt(0, high - 0.72, 0); } else { cam.position.set(0, high + 0.02, 3.15); cam.lookAt(0, high - 0.3, 0); } // with their pets: down to the ground
    if (sitting.any) { // seated heads are lower, and one of the two may stand beside the seat
      const xs = both.map((a) => a.object3d.position.x), mid = xs.reduce((t, x) => t + x, 0) / xs.length, far = Math.max(3.15, (Math.max(...xs) - Math.min(...xs) + 1) / 0.536), low = sitting.seated && both.length ? high - 0.3 : high - 0.15;
      cam.position.set(mid, low + 0.1, far); cam.lookAt(mid, low - 0.25, 0);
    }
    if (drive.on) drive.aim(cam); else if (duo.on) duo.aim(cam);
    cam.updateMatrixWorld(); floats.forEach((f) => { f.t.visible = false; }); rooms.debug.remote.plainPets(true); let taken = true;
    stage.picture(size, size, (renderer, scene) => { const draw = () => { renderer.render(scene, cam); c.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size); }; if (visitStage.on && !duo.on) taken = visitStage.photo(cam, draw); else draw(); }); floats.forEach((f) => { f.t.visible = true; }); rooms.debug.remote.plainPets(false); drive.plain(false); if (!taken) { trouble.textContent = 'There is no room for a selfie here. Try another spot.'; return; }
    c.toBlob((blob) => {
      if (!blob || !away) return;
      dropPhoto(); shot = URL.createObjectURL(blob);
      const save = el('a', { href: shot, download: 'our-selfie.png', textContent: 'Save', className: 'world-save' });
      picture.replaceChildren(el('img', { src: shot, alt: `You and ${away.with}` }), el('div', { className: 'world-row' }, button('Throw away', dropPhoto), save)); picture.hidden = false;
    }, 'image/png');
  }
  function dropPhoto() { if (shot) URL.revokeObjectURL(shot); shot = null; picture.hidden = true; picture.replaceChildren(); }
  function endTogether() { radio.end(); carScreen.end(); drive.look(false); visitStage.end(); visit.end(); doing.at(null); doingStage.end(); bubbles.clear(); face.stop(); duo.end(); settle(null); note_?.stop(false); note_ = null; theirs?.free(); theirs = null; together.noSelfie(); dropPhoto(); stickers.hidden = true; stickerBtn.setAttribute('aria-expanded', 'false'); trouble.textContent = ''; }
  /** They ask something: the panel of a hangout goes back to its top, where the question is. */
  function showAsk() { if (away?.date) requestAnimationFrame(() => { const p = rig.closest('#dating-panel'); if (p) p.scrollTop = 0; }); }
  function drawTogether(here) {
    const game = here && (duo.on || duo.ttt.stage === 'asks'); if (game && !gameSeen) showAsk(); gameSeen = game;
    const them = away.with, k = together.selfie;
    if (k === 'count' && !smiled) for (const a of [getAvatar(), rooms.debug.remote.avatarOf(rooms.view?.peer)]) a?.feel?.('glad', 4);
    smiled = k === 'count';
    duo.draw(here && !drive.on); tools.hidden = !here; seat.show(here && !away.date); if (!here) { stickers.hidden = true; if (k !== 'none') together.noSelfie(); if (note_) { note_.stop(false); note_ = null; } }
    iconWords(voiceBtn, note_ ? '[stop] Send' : together.sending ? 'Sending…' : '[mic] Voice'); voiceBtn.title = 'Send a voice message'; voiceBtn.disabled = together.sending; voiceBtn.classList.toggle('recording', !!note_);
    play.hidden = !theirs; if (theirs) iconWords(play, theirs.audio.paused || theirs.audio.ended ? `▶ ${them}’s voice message, ${theirs.seconds} s` : '[stop] Stop');
    selfieBtn.disabled = k !== 'none'; selfieBtn.hidden = visitStage.on && !duo.on && !visitStage.selfieFor;
    const key = `${k} ${k === 'count' ? together.count : ''}`;
    if (selfieAsk.dataset.key !== key) {
      if (k === 'asks') showAsk();
      selfieAsk.dataset.key = key; selfieAsk.hidden = k === 'none';
      selfieAsk.replaceChildren(...(k === 'asks' ? [el('p', { textContent: `${them} would like a selfie of you both.` }), button('No', () => together.noSelfie()), button('Yes', () => together.wantSelfie(), 'primary')]
        : k === 'asked' ? [el('p', { textContent: `Waiting for ${them}’s yes…` }), button('Never mind', () => together.noSelfie())] : k === 'count' ? [el('p', { className: 'world-counting', textContent: String(together.count) }), button('Stop', () => together.noSelfie())] : []));
    }
  }
  const seat = seatBtn(), tools = el('div', { className: 'world-row world-tools' }, stickerBtn, voiceBtn, selfieBtn, seat, face.button());
  rooms.on({ date(id, data) { if (away && !away.date) sitting.take(id, data); if (away && !away.group && id === rooms.view?.peer) { together.take(data); doing.take(data); evening?.take(data); visit.take(data); visitStage.take(data); drive.ride?.take(data); if (drive.ride) radio.take(data); if (!drive.on) duo.take(id, data); } } });
  // the car ride: who drives, and the round pad for thumbs
  const drive = createRideView({ stage, ground, getAvatar, remote: rooms.debug.remote, send: (d) => rooms.date(d), onChange: () => drawTrip(), onStop: reached, ahead, paint: () => savedPaint(window.localStorage), model: () => savedCar(window.localStorage) });
  // going somewhere (goals.js): the map, and being in a place while the car waits
  const map = createMap({ instead: () => { if (!evening) return false; choosing = evening.open && evening.step !== 'pickup' && !choosing; drawTrip(); return true; }, ride: () => drive.ride, them: () => (rooms.view?.peers.length ? away?.with ?? '' : '') });
  let inside = null; // the place that is on the stage now
  const spot = () => (inside ? GOALS[inside].scene : away.place);
  const upper = (s) => s[0].toUpperCase() + s.slice(1);
  // visiting each other (visit.js): whose place, before the door; walking about in it, and a small gift
  const visit = createVisit({
    send: (d) => rooms.date(d), first: () => String(rooms.view?.me) < String(rooms.view?.peer), own: () => keptPlan(storage), keep: (p) => keepPlan(storage, p), prepare: () => visitStage.prepare(), gifts: () => Object.values(GIFTS).map((g) => g.kind), samples: SAMPLES.map((f) => f.plan), onChange: () => drawTrip(),
    onStep(what, piece) { if (what === 'on' && away?.home) { if (away.home === 'mine') visitStage.arrive(); else comeIn(); } else if (what === 'on' && drive.ride?.driving) drive.ride.enter(true); if (what === 'gift') { visitStage.put(piece); for (const a of [getAvatar(), rooms.debug.remote.avatarOf(rooms.view?.peer)]) a?.feel?.('glad', 4); } },
  });
  const visitStage = createVisitStage({ stage, visit, remote: rooms.debug.remote, avatars: () => ({ me: getAvatar(), them: rooms.debug.remote.avatarOf(rooms.view?.peer) }), them: () => rooms.view?.peer ?? null, send: (d) => rooms.date(d), calm: reducedMotion });
  const visitSays = el('p'), visitSit = button('', () => visitStage.sitOrStand()), giftBtn = button('Leave a gift', () => { giving = !giving; drawTrip(); }), visitBtns = el('div', { className: 'world-row' }, visitSit, giftBtn), giftRow = el('div', { className: 'world-row', hidden: true }, ...Object.values(GIFTS).map((g) => button(upper(g.kind), () => { giving = false; visit.give(g.kind); }))), visitRow = el('div', { className: 'world-doing', hidden: true }, visitSays, visitBtns, giftRow); visitSays.setAttribute('role', 'status'); let giving = false;
  function drawVisit(here) {
    visitRow.hidden = !visitStage.on || duo.on || ['choose', 'on'].includes(doing.state.phase); if (visitRow.hidden) { giving = false; return; } const { host, gift } = visit.state, guest = here && host === 'them', named = Object.values(GIFTS).find((g) => g.kind === gift)?.name.toLowerCase();
    visitSays.textContent = gift === 'full' ? 'There is no room left for a gift.' : named ? (guest ? `Your gift stays here: ${named}.` : `${away.with} brought you a gift: ${named}. It stays in your place.`) : coarse ? 'Touch the floor to walk, or a seat to sit down.' : 'Click the floor to walk, or a seat to sit down.';
    iconWords(visitSit, visitStage.seated ? '[walk] Stand' : '[sofa] Sit'); giftBtn.hidden = !guest || !!gift; giving &&= !giftBtn.hidden; giftRow.hidden = !giving; giftBtn.setAttribute('aria-expanded', String(giving)); giftRow.classList.add('four');
  }
  function follow() { // the stage goes where the ride says both are
    const k = drive.ride?.inside ?? null; if (k === inside || !away || away.home) return;
    if (inside === 'home') { visitStage.end(); visit.end(); } if (k === 'home') visitStage.ready();
    inside = k; heardAt = performance.now() / 1000; map.close(); if (trip.classList.contains('open')) moreRide.click(); stick.end(); held.clear(); duo.end(); dropPhoto(); staged = false; drive.inside(!!k); stage.resetView(); place(k ? GOALS[k].scene : 'streets'); settle(k ? { place: GOALS[k].scene } : null); if (k) prepare('streets'); if (k === 'home') visitStage.begin();
  }
  // the stops of a ride (stops.js): which way and how far, and at each something to talk about
  const stopWay = el('strong'), stopAsk = el('p', { className: 'world-ask', hidden: true }), stopRow = el('div', { className: 'world-stop', hidden: true }, stopWay); stopAsk.setAttribute('role', 'status');
  let lastStop = 0, stopIn = 0, drove = 0; // drove: metres we steered on this ride: the words on how to drive go when they are not needed
  function reached(n) { lastStop = n; for (const a of [getAvatar(), rooms.debug.remote.avatarOf(rooms.view?.peer)]) if (a) { a.feel?.('glad', 3); float(a, '★'); } drawTrip(); }
  function drawStop(dt) {
    const r = drive.ride; if (!r) return; if (r.driving && drove < 15) { drove += Math.abs(r.car.rolled); if (drove >= 15) drawTrip(); }
    if ((stopIn -= dt) > 0) return; stopIn = 0.25;
    const { far, way } = r.way(), text = r.near ? `${upper(r.target.name)}: here we are` : way === '↓' ? `↓ Turn round, ${metres(far)}` : `${way} ${upper(r.target.name)}, ${metres(far)}`; if (stopWay.textContent !== text) stopWay.textContent = text;
  }
  // what each of the two typed, beside their heads
  let heardAt = 0;
  const bubbles = createBubbles({ root, heads() {
    const c = canvas.getBoundingClientRect(), r = root.getBoundingClientRect(), out = {};
    for (const [id, a] of [['me', getAvatar()], ['them', rooms.debug.remote.avatarOf(rooms.view?.peer)]]) {
      if (!a) continue;
      const eyes = drive.on ? drive.eyes(a) : headOf(a), at = (y) => new THREE.Vector3(a.object3d.position.x, y, a.object3d.position.z).project(stage.camera), v = at(eyes), down = (p) => c.top - r.top + ((1 - p.y) / 2) * c.height; if (v.z < 1) out[id] = [c.left - r.left + ((v.x + 1) / 2) * c.width, down(v), down(at(eyes + 0.24 * a.viewScale))];
    }
    return out;
  } });
  /** How high the eyes are of somebody who stands, or sits on a seat of the square; over: metres above them. */
  const headOf = (a, over = 0, sits = false) => EYES * a.viewScale + (sits ? sitPose(SEAT, a.viewScale).rootY : 0) + over;
  const clouds = createBubbles({ root, spots(at, w) { const wide = side.offsetWidth > w * 0.6; return overHeads(at, w, wide ? side.offsetTop + side.offsetHeight : undefined); }, heads() {
    const c = canvas.getBoundingClientRect(), r = root.getBoundingClientRect(), out = {};
    for (const [id, a] of [['me', getAvatar()], ...[...bodies].map(([id, b]) => [id, b.avatar])]) {
      if (!a?.object3d) continue; const v = new THREE.Vector3(a.object3d.position.x, headOf(a, 0.3, (id === 'me' ? lobby.state.me?.seat : lobby.people.find((p) => p.id === id)?.seat ?? null) != null), a.object3d.position.z).project(stage.camera);
      if (v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.3) out[id] = [c.left - r.left + ((v.x + 1) / 2) * c.width, c.top - r.top + ((1 - v.y) / 2) * c.height];
    }
    return out;
  } });
  function cloudThem(log) { for (const l of log) if (l.at > heardAt && (l.who === 'them-said' || l.who === 'them')) { heardAt = l.at; bubbles.say('them', l.text); } }
  const wheelSays = el('p'), wheelBtns = [0, 1].map(() => button('', () => {})), wheelRow = el('div', { className: 'world-row world-wheel', hidden: true }, wheelSays, ...wheelBtns); wheelSays.setAttribute('role', 'status');
  const moreRide = button('More', () => { const on = trip.classList.toggle('open'); moreRide.textContent = on ? 'Less' : 'More'; moreRide.setAttribute('aria-expanded', String(on)); }, 'world-ride-more'); moreRide.setAttribute('aria-expanded', 'false'); // on a phone the road needs the room
  // which car, and its paint: two rows, for whoever drives
  const cars = el('div', { className: 'world-row world-cars', hidden: true }, ...Object.entries(CARS).map(([k, name]) => { const b = button(name, () => { drive.ride?.choose(k); if (drive.ride?.model === k) saveCar(window.localStorage, k); }); b.dataset.car = k; return b; })); cars.setAttribute('role', 'group'); cars.setAttribute('aria-label', 'Which car');
  const paints = el('div', { className: 'world-paints', hidden: true }, ...Object.entries(PAINTS).map(([k, [name, c]]) => { const b = button('', () => { drive.ride?.colour(k); if (drive.ride?.paint === k) savePaint(window.localStorage, k); }); b.style.setProperty('--paint', c); b.dataset.paint = k; b.title = name; b.setAttribute('aria-label', name); return b; }));
  paints.setAttribute('role', 'group'); paints.setAttribute('aria-label', 'Colour of the car');
  let painting = false; const colour = withIcon(button('', () => { painting = !painting; if (painting && trip.classList.contains('open')) moreRide.click(); drawPaints(); }, 'world-colour'), 'car', 'Your car');
  function drawPaints() {
    const may = drive.on && !!drive.ride?.driving && away?.met, two = !!rooms.view?.peers.length; painting &&= may && !drive.ride.wish && drive.ride.ask !== 'asks'; colour.hidden = !may; cars.hidden = paints.hidden = !painting; trip.classList.toggle('painting', painting); colour.setAttribute('aria-expanded', String(painting)); // a question of theirs comes first
    const to = two && !painting ? tools : foot; if (colour.parentElement !== to) to.prepend(colour); iconWords(colour, painting ? 'Done' : '[car] Your car'); // with somebody beside us it is under More; while one chooses, only the car and the two rows are seen
    for (const b of cars.children) b.setAttribute('aria-pressed', String(b.dataset.car === drive.ride?.model));
    for (const b of paints.children) b.setAttribute('aria-pressed', String(b.dataset.paint === drive.ride?.paint));
  }
  function drawWheel(here) {
    const r = drive.ride; if (!r || inside) { wheelRow.hidden = true; return; }
    if (here && r.near && GOALS[r.near].door && !r.handing) { // before the house: whoever drives, either may ask
      const w = visitWords(visit.state, away.with); wheelRow.hidden = false; wheelRow.classList.remove('beside'); wheelRow.classList.add('door'); wheelSays.hidden = false; if (wheelSays.textContent !== w.says) wheelSays.textContent = w.says;
      wheelBtns.forEach((b, i) => { const d = w.does[i]; b.hidden = !d; if (d) { b.textContent = d[0]; b.onclick = () => visit[d[1]](d[2]); } }); return;
    }
    wheelRow.classList.remove('door'); const them = away.with, how = drove < 15 ? (coarse ? 'Push the round pad up to go.' : 'Press the up arrow to go, left and right to steer.') : '', own = () => (r.auto ? ['', ['I’ll drive', () => r.takeOver()]] : evening && !r.near ? [how, ['Let it drive', () => r.head(evening.step === 'way' ? EVENINGS[evening.place].goal : null, true)]] : r.near ? GOALS[r.near].door ? ['Visits are for two: wait for someone to hop in.', ['Where to?', () => map.open()]] : ['', ['Go in', () => r.enter()]] : [how, ['Where to?', () => map.open()]]), [says, ...acts] = !here ? own() : r.handing ? [`Stopping, then ${them} drives.`] : r.driving && r.wish ? [`${them} would like to go ${toGoal(GOALS[r.wish])}.`, ['Not now', () => r.grant(false)], ['Take us there', () => r.grant(true)]] : r.driving ? (r.ask === 'asks' ? [`${them} would like to drive.`, ['Not now', () => r.answer(false)], ['Yes', () => r.answer(true)]] : own())
      : r.ask === 'asked' ? [`Waiting for ${them}’s yes…`, ['Never mind', () => r.want(false)]] : [r.ask === 'no' ? `${them} would like to go on driving.` : '', ['May I drive?', () => r.want()]];
    wheelRow.hidden = !away.met || (!says && !acts.length); wheelRow.classList.toggle('beside', !says); wheelSays.hidden = !says; // only the button: beside the first line
    if (wheelSays.textContent !== says) wheelSays.textContent = says;
    wheelBtns.forEach((b, i) => { b.hidden = !acts[i]; if (acts[i]) { [b.textContent, b.onclick] = acts[i]; } });
  }
  const coarse = matchMedia('(pointer: coarse)').matches, knob = el('i'), pad = el('div', { className: 'world-pad', hidden: true }, knob); pad.setAttribute('aria-label', 'Drive: push up to go, down to brake, to the side to steer'); pad.setAttribute('role', 'application'); root.append(pad);
  const stick = {
    at: null, id: null,
    move(e) { const r = pad.getBoundingClientRect(), most = r.width / 2, x = (e.clientX - r.left) / most - 1, y = (e.clientY - r.top) / most - 1, l = Math.max(1, Math.hypot(x, y)); stick.at = [x / l, y / l].map((v) => (Math.abs(v) < 0.18 ? 0 : v)); knob.style.translate = `${(x / l) * 36}px ${(y / l) * 36}px`; },
    end() { stick.at = stick.id = null; knob.style.translate = ''; },
  };
  pad.addEventListener('pointerdown', (e) => { if (stick.id !== null) return; stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); stick.move(e); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) stick.move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, (e) => { if (e.pointerId === stick.id) stick.end(); });
  const steering = () => { if (stick.at) return stick.at; let x = 0, z = 0; for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; } return x || z ? [Math.sign(x), Math.sign(z)] : null; };
  // games for two (games/): the panel gets the buttons, the stage the table
  const duo = createDuo({
    stage, rooms, remote: rooms.debug.remote, getAvatar, theirs: () => rooms.debug.remote.avatarOf(rooms.view?.peer), them: () => away?.with ?? '', send: (d) => rooms.date(d), calm: reducedMotion, tell: tellGame, onChange: () => drawTrip(),
    first: () => String(rooms.view?.me) < String(rooms.view?.peer),
    cover() {
      const c = canvas.getBoundingClientRect(), p = (away?.date ? rig.closest('#dating-panel') ?? trip : trip).getBoundingClientRect(); if (!p.width) return { left: 0, right: 0, bottom: 0 };
      if (Math.abs(p.left + p.width / 2 - c.left - c.width / 2) < c.width * 0.15) return { left: 0, right: 0, bottom: Math.max(0, Math.round((c.bottom - p.top) / 20) * 20) };
      const left = p.left + p.width / 2 < c.left + c.width / 2; return { left: left ? Math.max(0, Math.round(p.right - c.left)) : 0, right: left ? 0 : Math.max(0, Math.round(c.right - p.left)), bottom: 0 };
    },
  });
  tools.append(duo.opener);
  // something to do for two in this place (doing.js): the question, the choice and the buttons, in one row
  const doing = createDoing({ send: (d) => rooms.date(d), onChange: () => drawTrip(), onStep: (what, who) => onDoing(what, who) });
  const doingSays = el('p'), doingAsk = el('p', { className: 'world-ask' }), doingBtns = el('div', { className: 'world-row' }), doingRow = el('div', { className: 'world-doing', hidden: true }, doingSays, doingAsk, doingBtns); doingSays.setAttribute('role', 'status'); let doingKey = '';
  function drawDoing(here, car) {
    doing.at(here && !car && !duo.on && (spot() !== 'visit' || (visitStage.teaFor && visit.state.phase === 'on')) ? spot() : null); doingStage.draw(here && !car ? spot() : null);
    const w = evening && doingStage.dark && doing.state.phase === 'none' ? null : wordsOf(doing.state, away.with, doing.can, doingStage.loud); if (evening && w && doing.state.phase === 'none' && spot() === 'cafe') w.does[0][0] = 'Order a chai'; const key = JSON.stringify(w); doingRow.hidden = !w; if (key === doingKey) return; doingKey = key; // the buttons stay as they are while nothing changed, for a finger may be on one
    if (!w) return; doingSays.textContent = w.says; doingSays.hidden = !w.says; doingAsk.textContent = w.ask; doingAsk.hidden = !w.ask;
    doingBtns.classList.toggle('many', w.does.length > 4); doingBtns.classList.toggle('four', w.does.length === 4); doingBtns.replaceChildren(...w.does.map(([words, what, value, primary, off]) => { const b = button(words, () => { if (what === 'music') { doingStage.toggleMusic(); drawTrip(); } else doing[what](value); }, primary ? 'primary' : ''); b.disabled = !!off; return b; }));
  }
  const doingStage = createDoingStage({
    own: (scene) => (scene === 'visit' ? visitStage.tea() : null), doing, ground, sunset, mood, music: createDanceMusic(), calm: reducedMotion, stays: () => !!evening, first: () => String(rooms.view?.me) < String(rooms.view?.peer), avatars: () => ({ me: getAvatar(), them: rooms.debug.remote.avatarOf(rooms.view?.peer) }),
    sit(plan, n) { if (plan === false) { if (sitting.seated) sitting.toggle(); } else if (plan === null) sitting.begin(away && !away.date && !away.group ? SITS[spot()] : null); else { if (plan) sitting.begin(plan); sitting.sit(n); if (!sitting.seated) sitting.toggle(); if (plan) sitting.take(rooms.view.peer, { sit: 1 - n }); } }, // the table is set for two: both sit down at once. At the beach on the loungers that are there
  });
  function onDoing(what, who) { if (what === 'end' && evening) evening.quiet(); if (what === 'lower') doingStage.lower(who); else doingStage.step(what, who); }
  let gameSeen = false; // a game, or the question for one, has been brought into sight
  const rig = el('div', { className: 'world-rig' }, duo.box, selfieAsk, play, stickers, duo.menu, tools, trouble); tools.append(mic); // text first: the microphone is with the other extras, under More
  root.append(map.corner, map.box, picture, groupRoom.easel, groupRoom.hostCard);
  const petPlay = createPetPlay(() => pets); let lifted = '0 0', rise = 0, signAt = ''; // on a walk; a hangout from Friends has its own (dating/dateView.js)
  const over = (panel) => taken(panel.getBoundingClientRect(), root.getBoundingClientRect());
  let sat = false;
  function visitTick(dt) {
    if (visit.state.phase !== 'none' && !visitStage.on && drive.on && !drive.ride?.near) visit.stop(); // one drove on
    if (!visitStage.on) return; visitStage.play(duo.on); visitStage.tick(dt, steering()); if (sat !== visitStage.seated) { sat = visitStage.seated; drawTrip(); }
  }
  /** The two stand beside a panel at the side; with pets one sees the ground, so they stand above a panel below. */
  function lift(dt) {
    const on = away && !away.group && !away.date && !duo.on, right = on && !trip.classList.contains('beside') ? over(trip).right : 0, b = on && !right && (rooms.debug.remote.withPets || doingStage.on || visitStage.on) ? Math.round((trip.offsetHeight + 24) / 10) * 10 : 0;
    rise = b && rise && doingStage.on && !reducedMotion() && Math.abs(b - rise) > 1 ? rise + (b - rise) * (1 - Math.exp(-dt / 0.14)) : b; const up = Math.round(rise), key = `${right} ${up}`; // at the table the panel often gets another line: the picture glides there
    if (key !== lifted) { lifted = key; rooms.debug.remote.cover(right, up); visitStage.cover(right, up); }
  }
  /** The sign of the live face keeps off the faces. Upright on a phone: a group, or two with pets, stands high, so it goes on top of the panel; two without stand low, and in the car the road is above, so it stays at the top. */
  function putSign() {
    if (face.state === 'off') return;
    const at = away && !away.date ? over(away.group ? groupRoom.box : trip) : { left: 0, right: 0, bottom: 0 }; if (at.bottom && !away.group && !rooms.debug.remote.withPets) at.bottom = 0; else if (away?.place !== 'drive' && at.right && (away?.group || root.offsetHeight < 430)) at.bottom = 2; // below them, beside the panel: in a group the host's card is above, and a phone held sideways is low
    const key = JSON.stringify(at); if (key !== signAt) { signAt = key; face.place(at); }
  }
  /** What was said since the one who is with us now came: several can hop in one after the other. */
  const HEARD = 25; let heardGoes = Infinity; // seconds their words stay in the panel; when they go
  const saidHere = () => (rooms.view?.log ?? []).filter((l) => l.at >= (away?.since ?? 0));
  const backBtn = button('Back', () => { if (rooms.view?.peers.length) duo.left(); if (evening && away.met && evening.step !== 'goodbye') evening.goodbye(); else if (away?.back) goBack(); else backToSquare(); }, 'world-back');
  const radio = createRadio({ send: (d) => rooms.date(d), first: () => String(rooms.view?.me) < String(rooms.view?.peer), storage, trip, button, them: () => away?.with, drawn: () => drawTrip(), chosen: () => carScreen.giveWay() }); // music in the car
  const carScreen = createCarScreen({ button, trip, drawn: () => drawTrip(), screen: (t) => drive.screen(t) }); // the big screen on the dashboard: one's own
  const seatView = withIcon(button('', () => { drive.look(!drive.front); drawTrip(); }, 'world-seat-view'), 'wheel', 'Driver’s seat'); // looking out through the windscreen, or from behind the car
  let safety; const carBack = withIcon(button('', () => drive.ride?.back(), 'primary'), 'car', 'Back to the car');
  // on a phone in the car the line to type in opens only when wanted: the road needs the room
  const write = withIcon(button('', () => { const on = trip.classList.toggle('writes'); write.setAttribute('aria-expanded', String(on)); if (on) words.focus(); }, 'world-write'), 'message', 'Write'); write.setAttribute('aria-expanded', 'false');
  speak.addEventListener('submit', () => { trip.classList.remove('writes'); write.setAttribute('aria-expanded', 'false'); });
  new ResizeObserver(() => root.style.setProperty('--trip', `${trip.offsetHeight}px`)).observe(trip); // the round pad stands on top of the panel
  // the panel is small wherever the two are: the first line, the way on beside it, and one row; all the rest is under More
  const gamesBtn = withIcon(button('', () => { duo.opener.click(); gamesBtn.setAttribute('aria-expanded', duo.opener.getAttribute('aria-expanded')); }), 'games', 'Games'), out = el('div', { className: 'world-row world-out' }, carBack), foot = el('div', { className: 'world-row world-foot' }, petPlay.button, write, gamesBtn, colour, radio.opener, carScreen.opener, seatView, moreRide); duo.opener.classList.add('world-games-open'); gamesBtn.classList.add('world-games-row');
  /** Get out is in the row while driving; on a walk the way back is beside the first line, and in a place that is the car: then the square is under More. */
  function putBack(car) { const to = car || (inside && !away.with) ? foot : inside && !away.back ? safety : out; if (backBtn.parentElement !== to) to.insertBefore(backBtn, to === foot ? moreRide : null); out.hidden = car; }
  trip.append(where, stopRow, stopAsk, wheelRow, cars, paints, radio.row, carScreen.row, out, heard, doingRow, eveRow, visitRow, rig, petPlay.row, speak, foot, safety = el('div', { className: 'world-row world-safety' }, button('Block', blockThem),
    button('Report', () => { const a = away; dropReveal(); if (rooms.micOn) rooms.mic(); askReport(a.with, a.back ? { send: a.report } : { room: a.room, ...(a.open && { tag: a.tag }) }, linesOf(saidHere()), () => { if (away === a) blockThem(); else { lobby.blockTag(a.tag, a.with, a.profile ?? null); blockInFriends(a); } }); })));
  function drawTrip() {
    if (!away || away.group) return;
    if (away.date) { const here = !!rooms.view?.peers.length; if (away.met && !here) face.stop(); away.met ||= here; drawTogether(here); return; }
    trip.hidden = false; petPlay.draw(); if (!rooms.view?.peers.length || drive.on) { petPlay.button.hidden = petPlay.row.hidden = true; petPlay.button.setAttribute('aria-expanded', 'false'); }
    const v = rooms.view, here = !!v?.peers.length, ride = away.place === 'drive'; away.met ||= here; if (away.home) { atHome(here); if (!away) return; } if (ride && away.met && !here) { drive.ride?.alone(); if (inside === 'home') drive.ride?.back(); else visit.end(); } follow(); const car = ride && !inside, r = drive.ride; if (away.met && !here) face.stop();
    trip.classList.toggle('driving', car || duo.on); trip.classList.toggle('beside', !!(car && drive.front && drive.ride?.driving)); trip.classList.toggle('two', here); trip.classList.toggle('goodbye', evening?.step === 'goodbye'); drawWheel(here); drawPaints(); carScreen.draw({ car: car && (away.met || !!evening) }); seatView.hidden = !(car && (away.met || !!evening)); iconWords(seatView, drive.front ? '[car] Behind the car' : drive.ride?.driving ? '[wheel] Driver’s seat' : '[wheel] Front seat'); seatView.setAttribute('aria-pressed', String(drive.front)); radio.draw({ quiet: carScreen.sounds, here, car: car && (away.met || !!evening), may: !(here && (r?.wish || r?.ask === 'asks' || r?.near)) }); pad.hidden = !(car && coarse && drive.ride?.driving && away.met && !(evening && drive.ride.auto)); if (pad.hidden) stick.end();
    const eve = drawEvening(here);
    where.textContent = eve || (away.home ? homeWords(here, v?.error) : v?.error && !here ? v.error : inside === 'home' ? (visit.state.host === 'them' ? `At ${away.with}’s place` : `${away.with} is at your place`) : inside ? `At ${GOALS[inside].name}${here ? ` with ${away.with}` : ''}` : car && r?.auto ? `The car drives by itself${here ? `, with ${away.with}` : ''}` : here ? car ? `${drive.ride?.driving ? `With ${away.with}` : `${away.with} is driving`}${drive.ride?.stops ? ` · ${drive.ride.stops} ${drive.ride.stops === 1 ? 'stop' : 'stops'}` : ''}` : `At ${WHERE[away.place][1]} with ${away.with}${v.peers[0].live ? ' · live face' : ''}` : away.met ? car ? away.open ? `${away.with ? `${away.with} got out. ` : ''}${lobby.state.open ? 'Others in the World can hop in.' : 'You drive alone: “Don’t approach me” is on.'}` : `${away.with} got out. They can hop back in while you drive.` : `${away.with} has left.` : `On the way to ${WHERE[away.place][1]} with ${away.with}…`);
    stopRow.hidden = !(car && away.met) || evening?.step === 'goodbye'; const n = drive.ride?.stops ?? 0; stopAsk.hidden = !(here && car && n); if (n && stopAsk.textContent !== askAt(n)) stopAsk.textContent = askAt(n); safety.hidden = !away.with; carBack.hidden = !inside || !!away.back; moreRide.hidden = !away.with; putBack(car); gamesBtn.hidden = !here || car || duo.on; gamesBtn.disabled = duo.opener.disabled; drawDoing(here, car); drawVisit(here); if (visitStage.on && visit.state.phase !== 'on') gamesBtn.hidden = true; duo.indoors(visitStage.on); if (evening || doing.state.phase !== 'none') gamesBtn.hidden = true; if (evening?.step === 'goodbye') doingRow.hidden = wheelRow.hidden = true; drawReveal(here); if (evening) backBtn.hidden = evening.step === 'goodbye' && ['yes', 'no', 'both'].includes(told);
    drawTogether(here); speak.hidden = mic.hidden = !here; write.hidden = !here; iconWords(mic, rooms.micOn ? car ? '[mic] Mic on' : '[mic] Microphone on' : '[mic] Talk'); mic.setAttribute('aria-pressed', String(!!rooms.micOn));
    const last = here && saidHere().filter((l) => l.at > performance.now() / 1000 - HEARD && (l.who === 'them-said' || l.who === 'them')).at(-1); heard.hidden = !last; heardGoes = last ? last.at + HEARD : Infinity; iconWords(backBtn, evening && away.met && evening.step !== 'goodbye' ? car ? 'Goodbye' : 'Say goodbye' : evening ? 'Back to the chat' : car ? '[exit] Get out' : away.home ? 'Back to the chat' : inside ? 'To the square' : 'Back'); if (here) cloudThem(v.log); if (last) heard.textContent = `${away.with}: “${last.text}”`;
  }
  rooms.on({ view: drawTrip, mic: drawTrip, group(what, m) { if (what !== 'beside' || !away?.open) return; const tag = String(m.tag ?? ''); if (tag !== away.tag) { away.since = performance.now() / 1000; theirs?.free(); theirs = null; } /* what the one before said is not theirs */ away.with = cleanName(m.name) || 'Guest'; away.tag = tag; lobby.remember(away.tag); drawTrip(); } }); // someone hopped in
  opener.addEventListener('click', () => { if (!lobby.state.on) enter(); }); // pressed on the square, one stays: Leave and the rest of the menu lead out
  // on the square the rest of the menu works too: one leaves, and what was pressed opens (Friends stands beside the square)
  document.getElementById('rail')?.addEventListener('click', (e) => { const b = e.target.closest?.('.nav-btn'); if (b && leavesSquare(b.id, lobby.state.on)) leave(); }, true);

  return {
    enter, leave, lobby, tell: tellNo,
    /** The year shown (years.js), and the one laid over the place now; pick (id or null). */
    years: { get chosen() { return year?.id ?? null; }, get shown() { return yearLook.year; }, pick: (id) => pickYear(yearOf(id)) },
    get on() { return lobby.state.on; },
    get away() { return !!away; },
    /** After our avatar has moved. */
    late(dt) { glass?.late(dt); },
    /** Every frame, before the avatars are drawn. */
    tick(dt) {
      for (const f of floats) { f.at += dt; f.t.position.set(0, EYES + (away ? 0.3 : 0.62) + 0.1 * f.at, 0); f.t.material.opacity = Math.min(1, (2.6 - f.at) * 2.5); }
      if (floats.some((f) => f.at > 2.6)) { floats.filter((f) => f.at > 2.6).forEach((f) => dropTag(f.t)); floats = floats.filter((f) => f.at <= 2.6); }
      if (away?.group) groupRoom.tick(dt); else if (away) { if (evening) { const here = !!rooms.view?.peers.length; if (here) evening.met(); evening.tick(dt, { here, busy: doing.state.phase !== 'none' || duo.on }); if (reveal) { reveal.cover(over(trip).right, trip.offsetHeight + 12); reveal.tick(dt); } away.meter.tick(dt, here, rooms.speaker); } together.tick(dt); doing.tick(dt); doingStage.tick(dt); visit.tick(dt); visitTick(dt); duo.tick(dt); if (drive.ride) { drive.tick(dt, away.met ? steering() : null, rooms.debug.remote.avatarOf(rooms.view?.peer)); if (drive.on) drawStop(dt); } carScreen.tick(dt, drive.ride, radio.station); radio.tick(dt, { quiet: carScreen.sounds, ride: !!drive.ride, car: drive.on && (away.met || !!evening), here: !!rooms.view?.peers.length, talking: !!rooms.speaker || !!rooms.micOn, recording: !!note_ }); map.tick(dt, drive.on && away.met); bubbles.tick(dt); if (performance.now() / 1000 > heardGoes) { heardGoes = Infinity; heard.hidden = true; } } if (away) { seats(); noted.tick(dt, 1 + (rooms.view?.peers.length ?? 0)); } lift(dt); putSign();
      glass?.tick(dt, lobby.state.on && !!lobby.state.me && !lobby.state.ask && dating.me != null, lobby.state.me?.seat != null);
      yearLook.tick(dt, document.body.classList.contains('in-world') && !document.body.classList.contains('in-story') ? ground() : null, year); // on the square and the streets of a ride
      if (!lobby.state.on) return;
      chat.tick(dt); clouds.tick(dt); lobby.tick(dt, push()); const asked = lobby.state.ask; if (asked && !asked.date && !coming) { coming = true; prepare('streets'); drive.prepare(); } // a ride may come of it
      const me = lobby.state.me, mine = getAvatar(), g = ground();
      if (!me && g && lobby.where) { // the room server has not answered, or is off: by the fountain, not in it
        const w = lobby.where; g.position.set(-w.x, 0, -w.z); mine.object3d.rotation.y = w.yaw; mine.setWalk?.(0); mine.setSit?.(null);
        if (!waited && !stage.gliding) { waited = true; look(w); }
        return;
      }
      if (!me || !g) return;
      strokeNear(dt); { const own = pets?.own, spot = own?.rig.high > 1 ? clearOfButtons(stage.camera.aspect, me.speed) : null; own?.update(dt, spot ? { ...me, spot } : me, me); }
      if (!looked && !stage.gliding) { looked = true; look(); } // behind us, toward the fountain
      g.position.set(-me.x, 0, -me.z); mine.object3d.rotation.y = me.yaw; mine.setWalk?.(me.speed); mine.setSit?.(me.seat === null ? null : SEAT);
      sitWord.data = me.seat === null ? 'Sit' : 'Stand'; sitBtn.hidden = me.seat === null && lobby.seatBy(me.x, me.z, 3) === null;
      const head = (a) => [a.object3d.position.x, EYES * a.viewScale, a.object3d.position.z];
      const met = lobby.state.ask && bodies.get(lobby.state.ask.id)?.avatar;
      mine.setLookAt?.(met ? lookToward(head(mine), me.yaw, head(met)) : null);
      for (const p of lobby.people) { const a = bodies.get(p.id)?.avatar; if (!a) continue; a.object3d.position.x = p.x - me.x; a.object3d.position.z = p.z - me.z; a.object3d.rotation.y = p.yaw; a.setWalk?.(p.speed); a.setSit?.(p.seat === null ? null : SEAT); a.setLookAt?.(a === met ? lookToward(head(a), p.yaw, head(mine)) : null); a.update(dt); bodies.get(p.id).pet?.update(dt, p, me); }
    },
  };
}
