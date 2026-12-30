// The avatar world, our side of the lobby (docs/WORLD.md): who is there, where they walk, and what the two who meet are asked. The rules are the
// server's (backend/app/lobby.py); this keeps what it says, checked, and moves us about. No DOM and no three.js, so the tests run it in node.
import { cleanName } from '../rooms/group.js';
import { SEATS, seatAlong, seatNear } from './seats.js';
import { LOVE, TRICKS } from '../pets/pet.js';

export const WALK = 1.7, FOUNTAIN = 1.9, EDGE = 8.02; // metres a second; how near the middle and how far out one can go
const SEND = 0.1, TURN = 9;
/** Where one stands while the room server has not answered, or is off: on the square by the fountain, looking at it, not in its middle. The server's first spot (backend/app/lobby.py enter). */
export const COMING_IN = Object.freeze({ x: 0, z: 6, yaw: Math.PI, speed: 0, seat: null });
export const SIGNS = { wave: '👋', smile: '😊', heart: '❤️', laugh: '😂', dance: '🕺' };
export const WHERE = { beach: ['beach', 'the beach'], mountains: ['mountains', 'the mountains'], candle: ['candle', 'a candlelit table'], drive: ['car', 'a car ride'] };
/** Where a group hangout can be (backend/app/groups.py), and how many it can be for. */
export const GROUP_PLACES = { beach: WHERE.beach, mountains: WHERE.mountains, rooftop: ['city', 'the rooftop'] };
export const GROUP_SIZES = [3, 4, 5, 6, 7, 8, 9, 10];
const KEEP = { key: 'worldKey', blocked: 'worldBlocked', open: 'worldOpen', met: 'worldMet' };
export const SAY_MOST = 200, SAY_EVERY = 1, SAY_BURST = 5, LOG_MOST = 60; // as in lobby.py; lines kept while one is on the square
export const PATIENCE = 45; // seconds an invitation waits for its answer
const BESIDE = 1.1, MET_MOST = 200; // metres from someone we walked to

/** What the server knows this browser by, on the square and on the street of the Whisper City. */
export function browserKey(storage, random = () => crypto.randomUUID()) { let key = storage.getItem(KEEP.key); if (!/^[\w-]{16,64}$/.test(key ?? '')) { key = random(); storage.setItem(KEEP.key, key); } return key; }

const PROFILE = /^[0-9a-f]{32}$/;
const num = (v, most) => (Number.isFinite(v) ? Math.max(-most, Math.min(most, v)) : 0);
export const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Where one can stand: not in the fountain, not outside. */
export function onGround(x, z) {
  const d = Math.hypot(x, z);
  if (d > EDGE) return [(x * EDGE) / d, (z * EDGE) / d];
  if (d < FOUNTAIN) return d > 1e-6 ? [(x * FOUNTAIN) / d, (z * FOUNTAIN) / d] : [0, FOUNTAIN];
  return [x, z];
}
const seatOf = (n) => (Number.isInteger(n) && SEATS[n] ? n : null);
function person(p) {
  if (!p || typeof p !== 'object' || typeof p.id !== 'string') return null;
  const x = num(p.x, 20), z = num(p.z, 20), yaw = num(p.yaw, 7);
  return { id: p.id, name: cleanName(p.name) || 'Guest', avatar: p.avatar && typeof p.avatar === 'object' ? p.avatar : {}, open: p.open === true, x, z, yaw, to: { x, z, yaw }, speed: 0, muted: false, met: p.met === true, friend: PROFILE.test(p.friend) ? p.friend : null, seat: seatOf(p.seat) };
}
function keptJson(storage, key) { try { return JSON.parse(storage.getItem(key)); } catch { return null; } }

/** The line on the square: up to two names, then how many more. */
export const whoIsHere = (names) => (names.length === 1 ? `${names[0]} is here` : names.length === 2 ? `${names[0]} and ${names[1]} are here` : `${names[0]}, ${names[1]} and ${names.length - 2} more are here`);
/** The line over the list on the square when nobody else stands there. cars: out driving with a free seat; groups: hangouts with room. */
export function nobodyHere(cars = [], groups = []) {
  if (cars.length) return `${nameList(cars.map((c) => c.name))} ${cars.length > 1 ? 'are' : 'is'} out for a drive with a free seat. Nobody else is on the square right now.`; // the name first: a phone shows only the first words
  return groups.length ? 'There is a hangout you can join. Nobody else is on the square right now.' : 'Nobody else is here yet. Whoever comes in appears by the fountain.';
}
/** 'Asha', 'Asha and Ravi', 'Asha, Ravi and 2 more' */
export const nameList = (names) => (names.length < 3 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);
/** Whether a press on this button of the menu leaves the square: all but Friends, which stands beside it, and World, which leaves by itself. */
export const leavesSquare = (id, on) => on && id !== 'nav-dating' && id !== 'nav-world';

/**
 * @param connect (on) -> { send(msg), close(), open }: rooms/signal.js
 * @param describe () -> { name, avatar, profile: { id, key } of Dating, or null }; onGo ({ room, place, with, tag, date: their profile's id, or null for a walk }); onSign (id, sign); onPet (who, act, whose pet): 'me' or an id
 */
export function createLobby({ connect, describe, storage, onChange = () => {}, onGo = () => {}, onGroup = () => {}, onSign = () => {}, onPet = () => {}, onSaid = () => {}, now = () => performance.now() / 1000, random = () => crypto.randomUUID() }) {
  let link = null, sendIn = 0, sent = '';
  const people = new Map();
  const s = { on: false, ready: false, error: '', me: null, open: storage.getItem(KEEP.open) !== 'false', ask: null, starting: false, note: '', dating: false, groups: [], cars: [], refused: '', ride: null, log: [] }; // ask: { step: near | invite, id, ... }; ride: { room, with }: the car we got out of, while they still drive it
  let goal = null, toward = null; // the seat we walk to; or the person
  let met = keptJson(storage, KEEP.met); met = (Array.isArray(met) ? met : []).filter((t) => /^[0-9a-f]{32}$/.test(t)).slice(-MET_MOST); // whom we were away with, as the server's tags of them: it says who of those here it is
  const keepMet = () => storage.setItem(KEEP.met, JSON.stringify(met));
  const free = (n) => ![...people.values()].some((p) => p.seat === n);
  let paid = -Infinity, lines = 0; const note = (id, name, text) => { s.log = [...s.log, { n: ++lines, id, name, text, at: now() }].slice(-LOG_MOST); };
  let target = null, faced = null, blocked = (keptJson(storage, KEEP.blocked) ?? []);
  blocked = (Array.isArray(blocked) ? blocked : []).filter((b) => b && /^[0-9a-f]{32}$/.test(b.tag)).map((b) => ({ tag: b.tag, name: cleanName(b.name) || 'Guest', ...(PROFILE.test(b.id) && { id: b.id }) }));
  const keepBlocked = () => storage.setItem(KEEP.blocked, JSON.stringify(blocked.slice(-500)));
  const post = (type, more = {}) => link?.send({ type: `lobby-${type}`, ...more });

  const ourKey = () => browserKey(storage, random);
  function tellWhere() { const { me } = s, at = { x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2) }, key = JSON.stringify(at); if (key !== sent) { sent = key; post('move', at); } }
  function enter() {
    const d = describe();
    post('enter', { key: ourKey(), profile: d.profile ?? null, name: cleanName(d.name), avatar: d.avatar, open: s.open, blocked: blocked.map((b) => b.tag), met });
  }
  function take(m) {
    switch (m.type) {
      case 'lobby': {
        s.ready = true; s.error = ''; s.dating = m.dating === true; s.ask = null; s.ride = null; people.clear();
        const me = person(m.you); if (me) { s.me = { id: me.id, x: me.x, z: me.z, yaw: me.yaw, speed: 0, seat: null }; goal = null; }
        for (const p of Array.isArray(m.people) ? m.people : []) { const q = person(p); if (q) people.set(q.id, q); }
        break;
      }
      case 'lobby-in': { const p = person(m.person), old = p && people.get(p.id); if (old) Object.assign(old, { open: p.open, friend: p.friend }); else if (p) people.set(p.id, p); break; }
      case 'lobby-out': people.delete(m.id); break;
      case 'lobby-at': { const p = people.get(m.id); if (p) p.to = { x: num(m.x, 20), z: num(m.z, 20), yaw: num(m.yaw, 7) }; return; }
      case 'lobby-sit': {
        const n = seatOf(m.seat), p = m.id === s.me?.id ? s.me : people.get(m.id); if (!p) return;
        if (p === s.me && n === null && p.seat === null && m.taken === true) s.note = 'Someone is sitting there. Try another seat.';
        p.seat = n; if (p === s.me) { target = null; goal = null; } else if (n !== null) p.to = { x: SEATS[n].x, z: SEATS[n].z, yaw: SEATS[n].yaw };
        break;
      }
      case 'lobby-sign': if (people.has(m.id) && SIGNS[m.sign]) onSign(m.id, m.sign); return;
      case 'lobby-said': { const p = people.get(m.id), text = typeof m.text === 'string' ? m.text.trim().slice(0, SAY_MOST) : ''; if (!p || p.muted || !text) return; note(p.id, p.name, text); onSaid(p.id, text); break; }
      case 'lobby-pet': { const of = m.of === s.me?.id ? 'me' : m.of; if (people.has(m.id) && (of === 'me' || people.has(of)) && (m.act === LOVE || (of === m.id && Object.hasOwn(TRICKS, m.act)))) onPet(m.id, m.act, of); return; }
      case 'lobby-near': if (people.has(m.id)) { s.ask = { step: 'near', id: m.id, name: people.get(m.id).name, date: m.date === true }; s.note = ''; if (goal === null) target = null; toward = null; } break; // on the way to a seat beside them one goes on
      case 'lobby-invited': if (people.has(m.id) && WHERE[m.place]) { s.ask = { step: 'invite', id: m.id, name: people.get(m.id).name, date: m.date === true, place: m.place, mine: m.mine === true, left: PATIENCE }; s.note = ''; toward = null; } break;
      case 'lobby-no': s.note = m.why === 'car' ? 'Someone else got in first, or that ride is over.' : 'That does not work just now. Try again in a minute, or ask someone else.'; break;
      case 'lobby-ride': { const was = s.ride; s.ride = typeof m.room === 'string' ? { room: m.room, with: cleanName(m.with) || 'Guest' } : null; if (was && !s.ride) s.note = `${was.with} has finished the ride.`; break; }
      case 'lobby-over': s.note = !s.ask ? '' : m.why === 'apart' ? 'You walked on.' : 'Not this time. There are others to meet.'; s.ask = null; break;
      case 'lobby-go': if (WHERE[m.place] && typeof m.room === 'string') { const go = { chosen: s.ask?.step !== 'invite' || s.ask.mine, room: m.room, place: m.place, with: cleanName(m.with) || 'Guest', tag: String(m.tag ?? ''), date: PROFILE.test(m.date) ? m.date : null, ...(m.place === 'drive' && { ...(m.open === true && { open: true, with: cleanName(m.with), ticket: String(m.ticket ?? '') }), driver: m.driver === true, profile: PROFILE.test(m.profile) ? m.profile : null }) }; api.remember(go.tag); api.leave(); onGo(go); return; } break;
      case 'lobby-groups':
        s.groups = (Array.isArray(m.groups) ? m.groups : []).slice(0, 50).filter((g) => g && typeof g.room === 'string' && GROUP_PLACES[g.place] && Array.isArray(g.names))
          .map((g) => ({ room: g.room, label: cleanName(g.label), place: g.place, size: num(g.size, 10), names: g.names.slice(0, 10).map((n) => cleanName(n) || 'Guest') }));
        break;
      case 'lobby-cars': s.cars = (Array.isArray(m.cars) ? m.cars : []).slice(0, 20).filter((c) => c && typeof c.room === 'string').map((c) => ({ room: c.room, name: cleanName(c.name) || 'Guest' })); break;
      case 'lobby-refused': s.refused = typeof m.message === 'string' ? m.message.slice(0, 200) : ''; break;
      case 'lobby-group': if (GROUP_PLACES[m.place] && typeof m.room === 'string' && typeof m.ticket === 'string') { const go = { started: s.starting, room: m.room, ticket: m.ticket, place: m.place, label: cleanName(m.label) }; api.leave(); onGroup(go); return; } break;
      case 'lobby-blocked': api.blockTag(String(m.tag), m.name, m.id); return;
      case 'error': s.error = typeof m.message === 'string' ? m.message.slice(0, 200) : 'Something went wrong.'; break;
      default: return;
    }
    onChange();
  }
  const api = {
    get state() { return s; },
    /** Where we stand: as the server says, or until it says (and while it cannot), COMING_IN; null off the square. */
    get where() { return s.me ?? (s.on ? COMING_IN : null); },
    get people() { return [...people.values()]; },
    get blocked() { return [...blocked]; },
    enter() {
      if (s.on) return;
      Object.assign(s, { on: true, ready: false, error: '', note: '' });
      link = connect({ message: take, state(state, detail) { if (!s.on) return; if (state === 'open') enter(); if (state === 'lost') { people.clear(); Object.assign(s, { ready: false, ask: null, error: detail ?? '' }); onChange(); } } });
      if (link.open) enter();
      onChange();
    },
    leave() {
      if (!s.on) return;
      post('leave'); s.on = s.ready = false; s.ask = null; s.me = null; s.ride = null; target = null; toward = null; sent = ''; s.groups = []; s.cars = []; s.refused = ''; s.log = []; people.clear();
      const l = link; link = null; l?.close(); onChange();
    },
    /** Walk to this spot. */
    go(x, z) { if (s.me) { api.stand(); target = onGround(num(x, 50), num(z, 50)); } },
    /** Walk up to someone, also when they walk on meanwhile. */
    goTo(id) { if (s.me && people.has(id) && !s.ask) { api.stand(); toward = id; faced = null; } },
    /** Suggest a place to someone: from where we stand, on meeting them, or instead of what they suggested. */
    invite(id, place) { if (s.ready && (!s.ask || (s.ask.id === id && !s.ask.mine)) && people.has(id) && WHERE[place]) { toward = null; s.note = ''; post('invite', { id, place }); onChange(); } },
    /** Back into the car we got out of. */
    rejoin() { if (s.ready && s.ride) post('rejoin', { room: s.ride.room }); },
    /** Walk to this seat (seats.js) and sit down, when the server says it is free. */
    sit(n) { if (!s.me || !SEATS[n] || s.me.seat === n) return; api.stand(); toward = null; goal = n; target = [...SEATS[n].front]; s.note = ''; onChange(); },
    stand() { goal = null; toward = null; if (s.me && s.me.seat !== null) { target = [...SEATS[s.me.seat].front]; s.me.seat = null; post('sit', { seat: null }); onChange(); } },
    /** The nearest seat nobody we see sits on, or null. */
    seatBy: (x, z, reach) => seatNear(x, z, reach, free),
    /** The free seat pointed at along a line (seats.js), or null. */
    seatAt: (from, way) => seatAlong(from, way, free),
    /** Turn to this spot, until we walk on. */
    face(x, z) { target = goal = toward = null; faced = { x, z }; },
    /** Every frame. push: [x, z] the way the keys point, up to 1 long, or null. */
    tick(dt, push = null) {
      const me = s.me;
      if (!me || !s.ready) return;
      const facing = (s.ask && people.get(s.ask.id)) || faced;
      let way = null;
      if (s.ask?.step === 'invite' && s.ask.mine && (s.ask.left -= dt) <= 0) { s.ask.left = Infinity; api.answer(false); } // no answer: they are free for others again
      const p = toward !== null && people.get(toward); if (toward !== null && !p) { toward = null; target = null; } else if (p) {
        const dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz) || 1;
        if (d <= BESIDE + 0.08) { toward = null; target = null; faced = { x: p.x, z: p.z }; } else target = onGround(p.x + (dx / d) * BESIDE, p.z + (dz / d) * BESIDE);
      }
      if (push && Math.hypot(...push) > 0.05) api.stand();
      if (push && Math.hypot(...push) > 0.05) { target = null; toward = null; way = push; } else if (target) {
        const dx = target[0] - me.x, dz = target[1] - me.z, d = Math.hypot(dx, dz);
        if (d < 0.06) { target = null; if (goal !== null) { tellWhere(); post('sit', { seat: goal }); goal = null; } } else { const slow = Math.min(1, d / 0.35 + 0.25); way = [(dx / d) * slow, (dz / d) * slow]; }
      }
      const was = [me.x, me.z];
      if (way) {
        const l = Math.max(1, Math.hypot(...way)), step = (WALK * dt) / l;
        const x = me.x + way[0] * step, z = me.z + way[1] * step, far = Math.hypot(x, z), most = Math.max(EDGE, Math.hypot(...was) - WALK * dt); // coming off a seat one is outside the edge, and walks in
        [me.x, me.z] = far > most ? [(x / far) * most, (z / far) * most] : far > EDGE ? [x, z] : onGround(x, z);
        if (target && Math.hypot(...was) < FOUNTAIN + 0.1 && Math.hypot(me.x - was[0], me.z - was[1]) < 0.2 * WALK * dt) { // the fountain is in the way: round it
          const a = Math.atan2(me.x, me.z), side = Math.sign(turnTo(a, Math.atan2(target[0], target[1]))) || 1, b = a + (side * WALK * dt) / FOUNTAIN;
          [me.x, me.z] = [FOUNTAIN * Math.sin(b), FOUNTAIN * Math.cos(b)];
        }
      }
      if (me.seat !== null) { const at = SEATS[me.seat], k = 1 - Math.exp(-6 * dt); me.x += (at.x - me.x) * k; me.z += (at.z - me.z) * k; me.yaw += turnTo(me.yaw, at.yaw) * k; was[0] = me.x; was[1] = me.z; }
      me.speed = dt > 0 ? Math.hypot(me.x - was[0], me.z - was[1]) / dt : 0;
      if (me.speed > 0.1) faced = null;
      const look = me.speed > 0.1 ? Math.atan2(me.x - was[0], me.z - was[1]) : facing && me.seat === null ? Math.atan2(facing.x - me.x, facing.z - me.z) : me.yaw;
      me.yaw += turnTo(me.yaw, look) * (1 - Math.exp(-TURN * dt));
      for (const p of people.values()) {
        const dx = p.to.x - p.x, dz = p.to.z - p.z, d = Math.hypot(dx, dz), go = d > 3 ? d : Math.min(d, dt * Math.max(WALK * 0.9, d * 5)); // a little behind, so the steps are even
        if (d > 1e-4) { p.x += (dx / d) * go; p.z += (dz / d) * go; }
        const v = d > 3 || !dt ? 0 : Math.min(2.2, go / dt); p.speed += ((p.seat === null ? v : 0) - p.speed) * (1 - Math.exp(-dt / 0.12)); if (p.speed < 0.05) p.speed = 0;
        p.yaw += turnTo(p.yaw, p.to.yaw) * (1 - Math.exp(-TURN * dt));
      }
      sendIn -= dt;
      if (sendIn <= 0 && me.seat === null) { sendIn = SEND; tellWhere(); }
    },
    sign(sign) { if (SIGNS[sign] && s.ready) { post('sign', { sign }); onSign('me', sign); } },
    /** A line to everyone here. false: nothing to say, or too much at once. */
    say(text) {
      const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, SAY_MOST), at = now(); if (!t || !s.ready || paid - at > SAY_EVERY * (SAY_BURST - 1) - 0.5) return false;
      paid = Math.max(paid, at) + SAY_EVERY; post('say', { text: t }); note('me', '', t); onSaid('me', t); onChange(); return true;
    },
    /** What somebody here wrote and we did, for a report. */
    linesWith: (id) => s.log.filter((l) => l.id === id || l.id === 'me').slice(-20).map((l) => ({ mine: l.id === 'me', text: l.text })),
    /** A trick of our own pet, or stroking a pet: ours, or that of the person with this id. */
    pet(act, id = 'me') { if (s.ready && (act === LOVE || (id === 'me' && TRICKS[act]))) { post('pet', { act, ...(id !== 'me' && { id }) }); onPet('me', act, id); } },
    startGroup(interest, place, size) { s.refused = ''; s.starting = true; post('start', { interest, place, size }); },
    joinGroup(room) { s.refused = ''; s.starting = false; post('join', { room }); },
    /** One press: into the group where most people are, or a new one. place: beach | mountains | rooftop, or null for any. */
    hangout(place = null) { if (!s.ready) return; s.refused = ''; s.starting = !s.groups.some((g) => g.names.length < g.size && (!place || g.place === place)); post('hangout', { place }); },
    /** One press: off in a car of our own, which others can get into; or into someone's. */
    drive() { if (s.ready) post('drive'); },
    hop(room) { if (s.ready) post('hop', { room }); },
    /** Whom we were away with, by the server's tag of them. */
    remember(tag) { if (/^[0-9a-f]{32}$/.test(tag)) { met = [...met.filter((t) => t !== tag), tag].slice(-MET_MOST); keepMet(); } },
    answer(yes) { if (s.ask) post('answer', { yes: !!yes }); },
    setOpen(open) { s.open = !!open; storage.setItem(KEEP.open, String(s.open)); post('open', { open: s.open }); onChange(); },
    mute(id, on) { const p = people.get(id); if (p) { p.muted = !!on; post('mute', { id, on: !!on }); onChange(); } },
    block(id) { post('block', { id }); },
    /** Someone we were away with, by the tag the server gave us of them. */
    blockTag(tag, name, id = null) { if (!/^[0-9a-f]{32}$/.test(tag)) return; met = met.filter((t) => t !== tag); keepMet(); blocked = [...blocked.filter((b) => b.tag !== tag), { tag, name: cleanName(name) || 'Guest', ...(PROFILE.test(id) && { id }) }]; keepBlocked(); onChange(); },
    unblock(tag) { const id = blocked.find((b) => b.tag === tag)?.id; blocked = blocked.filter((b) => b.tag !== tag); keepBlocked(); post('unblock', { tag, ...(id && { id }) }); onChange(); },
    /** Reports someone on the square ({ id }) or whom we went for a walk with ({ room }). A line of its own, for it also works when we have left. Resolves to whether it is saved. */
    report(whom, { reason, note, lines }) {
      return new Promise((done) => {
        let l = null; const end = (ok) => { clearTimeout(late); l?.close(); l = null; done(ok); }, late = setTimeout(() => end(false), 8000);
        const go = () => l.send({ type: 'lobby-report', key: ourKey(), ...whom, reason, note, lines }); // only once it is open: before, it would be lost
        l = connect({ message(m) { if (m.type === 'lobby-reported') end(m.ok === true); }, state(s_) { if (s_ === 'open') go(); } });
        if (l.open) go();
      });
    },
  };
  return api;
}
