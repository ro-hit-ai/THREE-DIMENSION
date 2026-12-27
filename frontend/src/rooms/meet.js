// Live rooms, the heart of it: the pages in a room, each showing everyone else's avatar (docs/ROOMS.md). Two people, or a group.
//
// Ours: the avatar on the stage is listened in on (tap.js); what it does goes to every other page 20 times a second (mouth, talking, mirror
// mode's face) and as events (gestures, moods). How it looks (body, colours, clothes, a name, and the photo face if the person allows it)
// goes when it changes, and to each newcomer. Theirs: one avatar per person (the `remote` part, three.js), each moved by their own frames,
// played back as late as their own voice is heard here (timeline.js: one clock and one buffer per person), so the lips match the sound.
//
// Lines: a full mesh. Every page holds a direct line (WebRTC, peer.js) to every other page; whoever was in the room first makes the offer to
// a newcomer, so two pages never both offer. While the direct line to someone is not up, or cannot be made, the room server carries all
// but the voice to them (one message for everyone without a line, `to` naming them), and their speech (the Speak button) is said here by
// our own speech voices instead, from its text.
//
// No DOM and no three.js here: the room server connection, WebRTC, the other avatars and the sound are all passed in, so the tests run
// several of these against each other in node.
import { createSignal } from './signal.js';
import { createPeer } from './peer.js';
import { tapAvatar } from './tap.js';
import { byArrival, cleanName, createFocus, labelFor } from './group.js';
import { RELAY_HZ, STATE_HZ, checkEvent, createAssembler, decodeFrame, encodeFrame, photoParts } from './protocol.js';
import { DEFAULT_LAG, createClockSync, createEventQueue, createFrameBuffer, inboundAudio, lagFromStats, playoutDelay } from './timeline.js';

const PET_EVERY = 0.3; // seconds between two things someone does with a pet, at least
const PROFILE_SECONDS = 1; // how often our look is compared with what was sent
const RELAY_PROFILE_MAX = 60000; // characters: what the room server takes in one message, with room to spare
const RETRIES = 2; // new handshakes after a direct connection failed
export const ME = 'me'; // our own avatar, among the ids handed to the stage

/**
 * @param url room server address (protocol.js roomServerUrl)
 * @param getAvatar () -> our avatar on the stage
 * @param describe () -> { kind, spec, look, hair, photo: { id, options } | null }: how our avatar looks
 * @param name () -> the name we go by in the room ('': "Guest N")
 * @param photoData async () -> base64 JPEG of our photo face, or null
 * @param sharePhoto () -> whether the person allows their photo face to be shown to the others
 * @param pet () -> our pet (pets/pet.js) or null; what is done with one goes to remote.pet?.(who, act, whose): 'me' or an id
 * @param remote { show(id, profile, photo|null, label) -> Promise, hide(id), hideAll(), avatarOf(id), update(dt, ours, focus), panOf(id) -> -1..1 }
 * @param voice { current(), setOnTrack(fn), lipDelay(), micMouth(dt) -> 0..1 | null, micTalking?() -> boolean, playRemote(id, stream|null), place?(id, pan),
 *   speak(text, gender) -> {tick(dt) -> frame|null, stop()}, outputDelay() }
 * @param onChange (view) -> for the panel; onDate (id, data) -> what a date's other page sends (dating/date.js)
 */
export function createMeet({ url, iceServers = [], getAvatar, describe, name = () => '', photoData = async () => null, sharePhoto = () => false, remote, voice, onChange = () => {}, onDate = () => {}, onGroup = () => {}, pet = () => null,
  now = () => performance.now() / 1000, WebSocketImpl = globalThis.WebSocket, RTCPeerConnectionImpl = globalThis.RTCPeerConnection, isSpeaking = () => false }) {
  const view = { server: 'off', room: null, me: null, peers: [], peer: null, link: null, error: '', log: [], here: [], group: null }; // here: the others who are windows on this computer, as the room server says
  const members = new Map(); // id -> everything about one other person in the room
  const focus = createFocus();
  const besideUs = new Set(), hushed = new Set(); // hushed: whom we muted, here only
  const silent = (id) => hushed.has(id) || !!view.group?.muted.includes(id);
  const hush = () => voice.setSilent?.([...members.keys()].filter(silent));
  let signal = null, tapped = null, tappedAvatar = null, myId = null;
  let micWas = false, sendClock = 0, relayClock = 0, profileClock = PROFILE_SECONDS, lastFrameKey = '', lastDirectAt = -Infinity, lastRelayAt = -Infinity;
  let photoCache = { id: null, data: null };
  const counts = { framesIn: 0, framesOut: 0, applied: 0, lastOpenIn: 0, lastOpenOut: 0 }; // for checks, all people together

  const label = (id) => labelFor(id, view.group?.names[id] ?? members.get(id)?.profile?.name); // in a group hangout the name the server knows
  function refreshView() {
    const ids = [...members.keys()].sort(byArrival);
    view.peers = ids.map((id) => ({ id, label: label(id), link: members.get(id).link, ...(members.get(id).mirror && { live: true }) })); // live: their avatar shows their own face just now
    view.here = ids.filter((id) => besideUs.has(id));
    view.peer = ids[0] ?? null; // the first other person (in a room of two: the other person)
    const links = new Set(view.peers.map((p) => p.link));
    view.link = !ids.length ? null : links.size === 1 ? [...links][0] : links.has('connecting') ? 'connecting' : 'mixed';
  }
  const copy = () => ({ ...view, peers: view.peers.map((p) => ({ ...p })), log: [...view.log], here: [...view.here] });
  const changed = () => { refreshView(); onChange(copy()); };
  const note = (who, text, from = null) => {
    view.log.push({ who, text, at: now(), ...(from && { from, name: label(from) }) });
    if (view.log.length > 100) view.log.shift();
    changed();
  };

  // ---- lines to the others: direct where it is up, else through the room server ----
  /** Sends to everyone (or only to member `only`); false when it could not go to all of them. */
  function post(obj, channel = 'events', only = null) {
    const viaServer = [];
    for (const m of only ? [only] : members.values()) if (!m.peer?.send(channel, obj)) viaServer.push(m.id);
    if (!viaServer.length) return true;
    if (!signal?.open) return false;
    signal.relay(obj, !only && viaServer.length === members.size ? null : viaServer);
    return true;
  }

  function onServer(msg) {
    switch (msg.type) {
      case 'joined':
        view.room = msg.room; view.error = ''; myId = msg.you ?? myId; view.me = myId;
        besideUs.clear(); for (const id of msg.here ?? []) besideUs.add(id);
        for (const id of [...members.keys()]) if (!msg.peers.includes(id)) partWays(id, true); // back after a dropped connection: whoever left meanwhile
        for (const id of msg.peers) if (!members.has(id)) meet(id, false);
        if (msg.peers.length) note('note', msg.peers.length === 1 ? 'One person was already here.' : `${msg.peers.length} people were already here.`);
        else if (!view.group) note('note', `Room ${msg.room} is open. Give the code to the others.`);
        else changed();
        break;
      case 'peer-joined':
        if (msg.id === myId) break;
        if (msg.here) besideUs.add(msg.id);
        meet(msg.id, true); note('note', `${label(msg.id)} joined.`); break;
      case 'peer-left':
        if (members.has(msg.id)) { const who = label(msg.id); partWays(msg.id); note('note', members.size ? `${who} left.` : `${who} left. The room stays open for others to come.`); }
        break;
      case 'left': view.room = null; changed(); break;
      case 'group': { // a group hangout (backend/app/groups.py): what it is, who runs it, who is muted
        const names = {}, ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 20) : []);
        for (const [id, n] of Object.entries(msg.names ?? {}).slice(0, 20)) names[id] = cleanName(n);
        view.group = { label: cleanName(msg.label), place: String(msg.place), size: Number(msg.size) || 0, host: typeof msg.host === 'string' ? msg.host : null, names, muted: ids(msg.muted) };
        hush(); changed(); break;
      }
      case 'group-out': api.leave(); onGroup('out', msg); break;
      case 'group-blocked': onGroup('blocked', msg); break;
      case 'ride-with': onGroup('beside', msg); break; // who hopped into our car (backend/app/cars.py)
      case 'error': view.error = msg.message ?? 'Something went wrong.'; changed(); break;
      case 'relay': {
        const d = msg.data, m = members.get(msg.from);
        if (!d || !m) break;
        if (d.rtc) { if (!d.rtc.for || d.rtc.for === myId) onRtc(m, d.rtc); }
        else onData(m, d);
        break;
      }
      default: break;
    }
  }

  // ---- one other person ----
  function meet(id, offerer) {
    partWays(id, true);
    const m = {
      id, offerer, peer: null, link: 'connecting', retries: 0, retryTimer: null,
      clock: createClockSync(), frames: createFrameBuffer(), events: createEventQueue(), photos: createAssembler(),
      profile: null, photo: null, photoId: null, building: Promise.resolve(), mirror: false, speech: null,
      lag: null, prevStats: null, statsClock: 0, videoOut: null, videoIn: null, petAt: -Infinity, sentKey: null, sentPhotoId: null,
    };
    members.set(id, m);
    profileClock = PROFILE_SECONDS; // our look goes to them on the next frame
    openPeer(m);
    changed();
  }
  function partWays(id, quiet = false) {
    const m = members.get(id);
    if (!m) return;
    clearTimeout(m.retryTimer); closePeer(m);
    m.speech?.stop();
    members.delete(id);
    remote.hide(id);
    if (!quiet) changed();
  }
  function partWithAll() { for (const id of [...members.keys()]) partWays(id, true); remote.hideAll?.(); focus.reset(); changed(); }

  /** A WebRTC handshake message, to that one person only. */
  function rtcTo(m, rtc) { signal?.relay({ rtc: { ...rtc, for: m.id } }, [m.id]); }
  function onRtc(m, data) {
    if (data.none) { closePeer(m); m.link = 'relay'; changed(); return; } // their browser has no WebRTC: through the room server
    if (!RTCPeerConnectionImpl) { if (data.sdp?.type === 'offer') rtcTo(m, { none: true }); return; }
    if (data.restart && !m.offerer) { closePeer(m); openPeer(m); return; } // the other side starts the handshake again
    if (!m.peer && data.sdp?.type === 'offer') openPeer(m);
    m.peer?.signal(data);
  }
  function openPeer(m) {
    if (!RTCPeerConnectionImpl) { m.link = 'relay'; if (m.offerer) rtcTo(m, { none: true }); changed(); return; } // tell them, so they stop waiting for an offer
    const mine = createPeer({
      offerer: m.offerer, iceServers, RTCPeerConnectionImpl,
      send: (rtc) => rtcTo(m, rtc),
      on: {
        state(s) {
          if (m.peer !== mine || members.get(m.id) !== m) return;
          m.link = s === 'direct' ? 'direct' : s === 'failed' ? 'relay' : m.link;
          changed();
          if (s === 'direct') { m.sentKey = null; m.sentPhotoId = null; profileClock = PROFILE_SECONDS; if (m.speech) { m.speech.stop(); m.speech = null; } } // the look again, now with the photo on the direct line
          if (s === 'failed' && m.offerer && m.retries < RETRIES) {
            m.retries++; clearTimeout(m.retryTimer);
            m.retryTimer = setTimeout(() => { if (m.peer === mine && members.get(m.id) === m) { rtcTo(m, { restart: true }); closePeer(m); openPeer(m); } }, 2000);
          }
        },
        message(obj) { if (m.peer === mine) onData(m, obj); },
        track(stream) { if (m.peer === mine) { voice.playRemote(m.id, stream); if (silent(m.id)) hush(); } },
        video(stream) { if (m.peer === mine) { m.videoIn = stream; changed(); } },
      },
    });
    m.peer = mine;
    mine.setAudioTrack(voice.current());
    if (m.videoOut) mine.setVideoTrack(m.videoOut);
    mine.start();
  }
  function closePeer(m) { m.peer?.close(); m.peer = null; m.videoIn = null; voice.playRemote(m.id, null); }

  // ---- what comes from the others ----
  function onData(m, d) {
    if (d.k === 'f') {
      const f = decodeFrame(d);
      if (!f) return;
      m.clock.observe(f.t, now());
      m.frames.push(f);
      counts.framesIn++; counts.lastOpenIn = f.open;
      return;
    }
    const e = checkEvent(d);
    const seat = e?.type === 'date' && Object.keys(e.data ?? {}).join() === 'sit'; // where someone muted sits is still seen
    if (!e || (silent(m.id) && !seat && ['chat', 'speech', 'date', 'gesture', 'pet'].includes(e.type))) return;
    switch (e.type) {
      case 'profile': {
        const p = e.profile, renamed = p.name !== m.profile?.name;
        m.profile = p;
        if (!p.photo) { m.photo = m.photoId = null; } else if (p.photo.id !== m.photoId) m.photo = null; // a new photo: wait for its parts
        show(m);
        if (renamed) changed();
        break;
      }
      case 'photo-part': {
        const whole = m.photos.push(e);
        if (whole && e.id === m.profile?.photo?.id) { m.photo = whole; m.photoId = e.id; show(m); }
        break;
      }
      case 'gesture': case 'mood': case 'feel':
        if (e.t === null) apply(m, e); else m.events.push(e);
        break;
      case 'pet': {
        const of = e.of === null ? m.id : e.of === myId ? 'me' : e.of;
        if ((of !== 'me' && !members.has(of)) || now() - m.petAt < PET_EVERY) break;
        m.petAt = now(); remote.pet?.(m.id, e.act, of); break;
      }
      case 'date': onDate(m.id, e.data); break;
      case 'chat': note('them', e.text, m.id); break;
      case 'speech':
        note('them-said', e.text, m.id);
        if (m.link !== 'direct') { m.speech?.stop(); m.speech = voice.speak(e.text, e.gender); } // no voice line from them: say it here
        break;
      default: break;
    }
  }
  function show(m) {
    const p = m.profile;
    if (!p) return;
    const photo = p.photo && m.photoId === p.photo.id ? m.photo : null;
    m.building = m.building.then(() => (members.get(m.id) === m ? remote.show(m.id, p, photo, label(m.id)) : null)).catch((err) => console.warn('rooms: their avatar', err));
  }
  function apply(m, e) {
    const a = remote.avatarOf(m.id);
    if (!a) return;
    if (e.type === 'gesture') a.play(e.name, { strength: e.strength, quiet: e.quiet })?.catch?.(() => {});
    if (e.type === 'feel') a.feel?.(e.name, e.seconds);
    if (e.type === 'mood') a.setMood?.(e.name, { gesture: e.gesture });
  }

  // ---- what goes from us ----
  function report(kind, detail) {
    if (!members.size) return;
    post({ k: 'e', type: kind, t: now(), ...detail });
  }
  function wireProfile(p, share) {
    const photo = share && p.photo ? { id: String(p.photo.id).replace(/[^\w-]/g, '').slice(0, 64), options: p.photo.options } : null;
    const own = pet();
    return { kind: p.kind, name: cleanName(name()), spec: p.spec, look: p.look, hair: p.hair ?? null, photo, ...(own && { pet: own }) };
  }
  function ourPhoto(id) {
    if (photoCache.id !== id) photoCache = { id, data: Promise.resolve().then(photoData).catch(() => null) }; // read once, sent to each who needs it
    return photoCache.data;
  }
  async function sendProfile() {
    const p = describe();
    if (!p) return;
    const wired = wireProfile(p, !!sharePhoto()), key = JSON.stringify(wired);
    for (const m of [...members.values()]) {
      if (key === m.sentKey) continue;
      let w = wired;
      if (!m.peer?.open && key.length > RELAY_PROFILE_MAX && w.photo) { // through the room server: the 3D points of the face are left out (the face still shows)
        const { faceMesh, fit, ...lighter } = w.photo.options;
        w = { ...w, photo: { ...w.photo, options: lighter } };
      }
      if (!post({ k: 'e', type: 'profile', profile: w }, 'events', m)) continue;
      m.sentKey = key;
      if (w.photo && w.photo.id !== m.sentPhotoId) {
        m.sentPhotoId = w.photo.id;
        const b64 = await ourPhoto(w.photo.id);
        if (!b64 || m.sentPhotoId !== w.photo.id || members.get(m.id) !== m) continue;
        for (const part of photoParts(w.photo.id, b64)) post(part, 'events', m);
      }
    }
  }
  /** Our live state: 20 times a second on the direct lines, 10 times through the room server, and now and then when nothing moves. */
  function sendFrames(direct, relay) {
    const s = tapped.state, t = now(), f = encodeFrame({ t, ...s.mouth, speaking: s.speaking, lipDelay: voice.lipDelay(), mirror: s.mirror });
    const key = JSON.stringify({ ...f, t: 0 }), still = key === lastFrameKey && !s.speaking && !s.mirror && f.m[0] === 0;
    lastFrameKey = key;
    const sendDirect = direct && !(still && t - lastDirectAt < 0.5), sendRelay = relay && !(still && t - lastRelayAt < 0.5);
    const viaServer = [];
    let sent = 0;
    for (const m of members.values()) {
      if (m.peer?.open) { if (sendDirect && m.peer.send('state', f)) sent++; }
      else if (sendRelay) viaServer.push(m.id);
    }
    if (sendDirect) lastDirectAt = t;
    if (viaServer.length && signal?.open) { signal.relay(f, viaServer.length === members.size ? null : viaServer); lastRelayAt = t; sent++; }
    if (sent) { counts.framesOut++; counts.lastOpenOut = f.m[0]; }
  }

  function retap() {
    const a = getAvatar();
    if (a === tappedAvatar) return;
    tapped?.untap();
    tappedAvatar = a;
    tapped = a ? tapAvatar(a, report) : null;
    for (const m of members.values()) m.sentKey = null;
  }

  function ensureSignal() {
    if (signal) return signal;
    signal = createSignal(url, {
      message: onServer,
      state(s, detail) {
        view.server = s;
        if (s === 'lost') { view.error = detail ?? ''; partWithAll(); }
        if (s === 'open') view.error = '';
        changed();
      },
    }, { WebSocketImpl });
    return signal;
  }

  /** One other person's avatar, as it was `delay` seconds ago on their clock. Returns whether they are talking. */
  function playThem(m, dt) {
    const a = remote.avatarOf(m.id);
    if (!a) return false;
    let talking = false;
    if (m.speech) { // their speech said here by our voices
      const fr = m.speech.tick(dt);
      if (fr) { a.setMouth(fr); a.setSpeaking(fr.active); talking = !!fr.active; } else { m.speech = null; a.setMouth({ open: 0 }); a.setSpeaking(false); }
    }
    const off = m.clock.offset;
    if (off !== null) {
      const delay = m.link === 'direct' ? playoutDelay(m.lag ?? DEFAULT_LAG, m.frames.last?.lipDelay ?? 0) : DEFAULT_LAG;
      const t = now() - off - delay, now_ = m.frames.sample(t), s = now_ && silent(m.id) ? { ...now_, open: 0, speaking: false, mirror: null } : now_;
      if (s && !m.speech) { a.setMouth(s); a.setSpeaking(s.speaking); talking = s.speaking && !s.stale; counts.applied++; }
      if (s?.mirror && !s.stale) { a.setMirror?.(s.mirror); if (!m.mirror) { m.mirror = true; changed(); } } else if (m.mirror) { a.setMirror?.(null); m.mirror = false; changed(); }
      for (const e of m.events.due(t)) apply(m, e);
    }
    return talking;
  }

  const api = {
    create() { ensureSignal().create(); },
    join(code, ticket = null) { view.group = null; view.error = ''; /* of an earlier try */ hushed.clear(); ensureSignal().join(code, ticket); },
    leave() { if (!signal) return; signal.leave(); partWithAll(); view.room = view.group = null; hushed.clear(); changed(); },
    /** In a group hangout: mute { id, on } and remove { id } by who runs it, block { id } by anyone. The server decides. */
    group(what, detail) { signal?.send({ type: `group-${what}`, ...detail }); },
    ride(what) { signal?.send({ type: `ride-${what}` }); },
    /** Not to hear or read someone, on this page only. */
    hush(id, on) { if (on) hushed.add(id); else hushed.delete(id); hush(); changed(); },
    hushed: (id) => hushed.has(id),
    chat(text) { const t = String(text ?? '').trim().slice(0, 500); if (!t) return false; note('me', t); return post({ k: 'e', type: 'chat', text: t }); },
    /** A trick of our own pet, or stroking one: ours, or that of the person with this id. */
    pet(act, of = 'me') { if (of !== 'me' && !members.has(of)) return; if (!view.group?.muted.includes(myId)) post({ k: 'e', type: 'pet', act, ...(of !== 'me' && { of }) }); remote.pet?.('me', act, of); },
    /** For a date (dating/date.js): sent to everyone in the room. */
    date(data) { return members.size > 0 && post({ k: 'e', type: 'date', data }); },
    /** Our camera to this one person (a MediaStreamTrack), or null: nothing more goes out. For a date (dating/video.js), which asks both first. */
    video(id, track) { const m = members.get(id); if (!m) return false; m.videoOut = track; m.peer?.setVideoTrack(track); return true; },
    /** The line their video comes on, or null. It is there from the start and black until they send. */
    videoOf: (id) => members.get(id)?.videoIn ?? null,
    /** Our avatar began to say this (the Speak button): the others see the words, and say them themselves when they have no voice line from us. */
    spoke(text, gender) { if (text && members.size) post({ k: 'e', type: 'speech', t: now(), text: String(text).slice(0, 1000), gender }); },
    /** Every frame, after our avatar's update. */
    tick(dt) {
      retap();
      let meTalking = !!tapped?.state.speaking;
      if (tapped && !isSpeaking()) { // talking into the microphone: our own avatar's lips follow it (the Speak button's speech comes first)
        const open = voice.micMouth(dt);
        if (open !== null) { const a = getAvatar(); a.setMouth({ open }); meTalking = voice.micTalking?.() ?? open > 0.05; a.setSpeaking(meTalking); }
        else if (micWas) { const a = getAvatar(); a.setMouth({ open: 0 }); a.setSpeaking(false); meTalking = false; } // just turned off, maybe mid-word
        micWas = open !== null;
      }
      if (!members.size) return;
      sendClock += dt; relayClock += dt;
      const direct = sendClock >= 1 / STATE_HZ, relay = relayClock >= 1 / RELAY_HZ;
      if (tapped && (direct || relay)) sendFrames(direct, relay);
      if (direct) sendClock = 0;
      if (relay) relayClock = 0;
      profileClock += dt;
      if (profileClock >= PROFILE_SECONDS) { profileClock = 0; sendProfile(); }
      const talking = new Map([[ME, meTalking]]);
      for (const m of members.values()) {
        m.statsClock += dt;
        if (m.statsClock >= 1 && m.peer?.open) {
          m.statsClock = 0;
          const peer = m.peer;
          peer.stats().then((r) => {
            if (m.peer !== peer) return;
            const cur = inboundAudio(r), l = lagFromStats(m.prevStats, cur, voice.outputDelay());
            m.prevStats = cur;
            if (l !== null) m.lag = m.lag === null ? l : m.lag + (l - m.lag) * 0.3;
          }).catch(() => {});
        }
        talking.set(m.id, playThem(m, dt));
      }
      remote.update(dt, getAvatar(), focus.update(talking, now()));
      for (const m of members.values()) voice.place?.(m.id, remote.panOf?.(m.id) ?? 0);
    },
    get view() { return copy(); },
    /** Who is talking as the avatars see it (they turn to them): ME, someone's id, or null. */
    get speaker() { return focus.speaker; },
    /** How long the moves of the first other person (or of `id`) wait for their voice (seconds), for the panel and the tests. */
    get lag() { return members.get(view.peer)?.lag ?? null; },
    lagOf: (id) => members.get(id)?.lag ?? null,
    /** WebRTC's statistics of the direct line to the first other person (or to `id`), or null (for checks). */
    peerStats: (id = view.peer) => members.get(id)?.peer?.stats() ?? Promise.resolve(null),
    counts,
    /** What our avatar is doing as the room sees it (for checks). */
    ours: () => (tapped ? { ...tapped.state, same: tappedAvatar === getAvatar() } : null),
    close() { api.leave(); signal?.close(); signal = null; tapped?.untap(); tapped = tappedAvatar = null; },
  };
  voice.setOnTrack((track) => { for (const m of members.values()) m.peer?.setAudioTrack(track); });
  return api;
}
