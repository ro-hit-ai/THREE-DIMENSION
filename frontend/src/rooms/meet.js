// Live rooms, the heart of it: two pages in a room, each showing the other's avatar (docs/ROOMS.md).
//
// Ours: the avatar on the stage is listened in on (tap.js); what it does goes to the other page 20 times a second (mouth, talking, mirror
// mode's face) and as events (gestures, moods). How it looks (body, colours, clothes, and the photo face if the person allows it) goes when
// it changes. Theirs: built from what they send (the `remote` part, three.js), moved by their frames, played back as late as their voice
// is heard here (timeline.js), so the lips match the sound.
//
// Lines: the direct one (WebRTC, peer.js) for everything; while it is not up, or cannot be made, the room server carries all but the voice,
// and the other page's speech (the Speak button) is then said here by our own speech voices instead, from its text.
//
// No DOM and no three.js here: the room server connection, WebRTC, the other avatar and the sound are all passed in, so the tests run two of
// these against each other in node.
import { createSignal } from './signal.js';
import { createPeer } from './peer.js';
import { tapAvatar } from './tap.js';
import { RELAY_HZ, STATE_HZ, checkEvent, createAssembler, decodeFrame, encodeFrame, photoParts } from './protocol.js';
import { DEFAULT_LAG, createClockSync, createEventQueue, createFrameBuffer, inboundAudio, lagFromStats, playoutDelay } from './timeline.js';

const PROFILE_SECONDS = 1; // how often our look is compared with what was sent
const RELAY_PROFILE_MAX = 60000; // characters: what the room server takes in one message, with room to spare
const RETRIES = 2; // new handshakes after a direct connection failed

/**
 * @param url room server address (protocol.js roomServerUrl)
 * @param getAvatar () -> our avatar on the stage
 * @param describe () -> { kind, spec, look, hair, photo: { id, options } | null }: how our avatar looks
 * @param photoData async () -> base64 JPEG of our photo face, or null
 * @param sharePhoto () -> whether the person allows their photo face to be shown to the other one
 * @param remote { show(profile, photoBase64|null) -> Promise, hide(), update(dt, ours), avatar }: the other avatar on our stage
 * @param voice { current(), setOnTrack(fn), lipDelay(), micMouth(dt) -> 0..1 | null, playRemote(stream|null), speak(text, gender) -> {tick(dt) -> frame|null, stop()}, outputDelay() }
 * @param onChange (view) -> for the panel
 */
export function createMeet({ url, iceServers = [], getAvatar, describe, photoData = async () => null, sharePhoto = () => false, remote, voice, onChange = () => {},
  now = () => performance.now() / 1000, WebSocketImpl = globalThis.WebSocket, RTCPeerConnectionImpl = globalThis.RTCPeerConnection, isSpeaking = () => false }) {
  const view = { server: 'off', room: null, peer: null, link: null, error: '', log: [] };
  const changed = () => onChange({ ...view, log: [...view.log] });
  const note = (who, text) => { view.log.push({ who, text, at: now() }); if (view.log.length > 100) view.log.shift(); changed(); };

  let signal = null, peer = null, peerId = null, offerer = false, retries = 0, retryTimer = null;
  let tapped = null, tappedAvatar = null;
  let sendClock = 0, profileClock = PROFILE_SECONDS, lastSentKey = null, sentPhotoId = null, statsClock = 0, prevStats = null, lag = null;
  let theirProfile = null, theirPhoto = null, theirPhotoId = null, building = Promise.resolve();
  let lastFrameKey = '', lastFrameAt = -Infinity, theirMirror = false, theirSpeech = null;
  const clock = createClockSync(), frames = createFrameBuffer(), events = createEventQueue(), photos = createAssembler();
  const counts = { framesIn: 0, framesOut: 0, applied: 0, lastOpenIn: 0, lastOpenOut: 0 }; // for checks

  // ---- the line to the other page: direct when it is up, else through the room server ----
  function post(obj, channel = 'events') {
    if (peer?.send(channel, obj)) return true;
    if (!peerId || !signal?.open) return false;
    signal.relay(obj);
    return true;
  }

  function onServer(msg) {
    switch (msg.type) {
      case 'joined':
        view.room = msg.room; view.error = '';
        if (msg.peers.length) { peerId = msg.peers[0]; offerer = false; meetPeer(); note('note', 'You are in the room with the other person.'); }
        else note('note', `Room ${msg.room} is open. Give the code to the other person.`);
        changed(); break;
      case 'peer-joined':
        peerId = msg.id; offerer = true; meetPeer(); note('note', 'The other person joined.'); break;
      case 'peer-left':
        if (msg.id === peerId) { partWays(); note('note', 'The other person left. The room stays open for them to come back.'); }
        break;
      case 'left': view.room = null; changed(); break;
      case 'error': view.error = msg.message ?? 'Something went wrong.'; changed(); break;
      case 'relay': {
        const d = msg.data;
        if (!d || (peerId && msg.from !== peerId)) break;
        if (d.rtc) onRtc(d.rtc);
        else onData(d);
        break;
      }
      default: break;
    }
  }

  function onRtc(data) {
    if (data.restart && !offerer) { closePeer(); openPeer(); return; } // the other side starts the handshake again
    if (!peer && data.sdp?.type === 'offer') openPeer();
    peer?.signal(data);
  }

  // ---- WebRTC ----
  function openPeer() {
    if (!RTCPeerConnectionImpl) { view.link = 'relay'; changed(); return; }
    const mine = createPeer({
      offerer, iceServers, RTCPeerConnectionImpl,
      send: (rtc) => signal?.relay({ rtc }),
      on: {
        state(s) {
          if (peer !== mine) return;
          view.link = s === 'direct' ? 'direct' : s === 'failed' ? 'relay' : view.link;
          changed();
          if (s === 'direct') { lastSentKey = null; profileClock = PROFILE_SECONDS; if (theirSpeech) { theirSpeech.stop(); theirSpeech = null; } } // send the look again, now with the photo on the direct line
          if (s === 'failed' && offerer && retries < RETRIES) { retries++; clearTimeout(retryTimer); retryTimer = setTimeout(() => { if (peer === mine && peerId) { signal?.relay({ rtc: { restart: true } }); closePeer(); openPeer(); } }, 2000); }
        },
        message(obj) { if (peer === mine) onData(obj); },
        track(stream) { if (peer === mine) voice.playRemote(stream); },
      },
    });
    peer = mine;
    view.link = view.link ?? 'connecting';
    mine.setAudioTrack(voice.current());
    mine.start();
  }
  function closePeer() { peer?.close(); peer = null; voice.playRemote(null); }
  function meetPeer() {
    closePeer(); retries = 0; view.peer = peerId; view.link = 'connecting';
    clock.reset(); frames.reset(); events.reset(); lastSentKey = null; sentPhotoId = null; profileClock = PROFILE_SECONDS; lag = null; prevStats = null;
    openPeer(); changed();
  }
  function partWays() {
    clearTimeout(retryTimer); closePeer();
    peerId = null; view.peer = null; view.link = null; theirProfile = null; theirPhoto = theirPhotoId = null;
    theirSpeech?.stop(); theirSpeech = null; theirMirror = false;
    remote.hide();
    changed();
  }

  // ---- what comes from the other page ----
  function onData(d) {
    if (d.k === 'f') {
      const f = decodeFrame(d);
      if (!f) return;
      clock.observe(f.t, now());
      frames.push(f);
      counts.framesIn++; counts.lastOpenIn = f.open;
      return;
    }
    const e = checkEvent(d);
    if (!e) return;
    switch (e.type) {
      case 'profile': {
        const p = e.profile;
        theirProfile = p;
        if (!p.photo) { theirPhoto = theirPhotoId = null; } else if (p.photo.id !== theirPhotoId) theirPhoto = null; // a new photo: wait for its parts
        show();
        break;
      }
      case 'photo-part': {
        const whole = photos.push(e);
        if (whole && e.id === theirProfile?.photo?.id) { theirPhoto = whole; theirPhotoId = e.id; show(); }
        break;
      }
      case 'gesture': case 'mood':
        if (e.t === null) apply(e); else events.push(e);
        break;
      case 'chat': note('them', e.text); break;
      case 'speech':
        note('them-said', e.text);
        if (view.link !== 'direct') { theirSpeech?.stop(); theirSpeech = voice.speak(e.text, e.gender); } // no voice line: say it here
        break;
      default: break;
    }
  }
  function show() {
    const p = theirProfile;
    if (!p) return;
    const photo = p.photo && theirPhotoId === p.photo.id ? theirPhoto : null;
    building = building.then(() => remote.show(p, photo)).catch((err) => console.warn('rooms: the other avatar', err));
  }
  function apply(e) {
    const a = remote.avatar;
    if (!a) return;
    if (e.type === 'gesture') a.play(e.name, { strength: e.strength, quiet: e.quiet })?.catch?.(() => {});
    if (e.type === 'mood') a.setMood?.(e.name, { gesture: e.gesture });
  }

  // ---- what goes from us ----
  function report(kind, detail) {
    if (!peerId) return;
    post({ k: 'e', type: kind, t: now(), ...detail });
  }
  function wireProfile(p, share) {
    const photo = share && p.photo ? { id: String(p.photo.id).replace(/[^\w-]/g, '').slice(0, 64), options: p.photo.options } : null;
    return { kind: p.kind, spec: p.spec, look: p.look, hair: p.hair ?? null, photo };
  }
  async function sendProfile() {
    const p = describe();
    if (!p) return;
    const share = !!sharePhoto();
    let wired = wireProfile(p, share);
    const key = JSON.stringify(wired);
    if (key === lastSentKey) return;
    if (!peer?.open && key.length > RELAY_PROFILE_MAX && wired.photo) { // through the room server: the 3D points of the face are left out (the face still shows)
      const { faceMesh, fit, ...lighter } = wired.photo.options;
      wired = { ...wired, photo: { ...wired.photo, options: lighter } };
    }
    if (!post({ k: 'e', type: 'profile', profile: wired })) return;
    lastSentKey = key;
    if (wired.photo && wired.photo.id !== sentPhotoId) {
      sentPhotoId = wired.photo.id;
      const b64 = await photoData().catch(() => null);
      if (!b64 || sentPhotoId !== wired.photo.id) return;
      for (const part of photoParts(wired.photo.id, b64)) post(part);
    }
  }
  function sendFrame() {
    const s = tapped.state, t = now(), f = encodeFrame({ t, ...s.mouth, speaking: s.speaking, lipDelay: voice.lipDelay(), mirror: s.mirror });
    const key = JSON.stringify({ ...f, t: 0 }), still = key === lastFrameKey && !s.speaking && !s.mirror && f.m[0] === 0;
    lastFrameKey = key;
    if (still && t - lastFrameAt < 0.5) return; // nothing moves: a frame now and then keeps the clocks matched
    if (post(f, 'state')) { lastFrameAt = t; counts.framesOut++; counts.lastOpenOut = f.m[0]; }
  }

  function retap() {
    const a = getAvatar();
    if (a === tappedAvatar) return;
    tapped?.untap();
    tappedAvatar = a;
    tapped = a ? tapAvatar(a, report) : null;
    lastSentKey = null;
  }

  function ensureSignal() {
    if (signal) return signal;
    signal = createSignal(url, {
      message: onServer,
      state(s, detail) {
        view.server = s;
        if (s === 'lost') { view.error = detail ?? ''; partWays(); }
        if (s === 'open') view.error = '';
        changed();
      },
    }, { WebSocketImpl });
    return signal;
  }

  const api = {
    create() { ensureSignal().create(); },
    join(code) { ensureSignal().join(code); },
    leave() { if (!signal) return; signal.leave(); partWays(); view.room = null; changed(); },
    chat(text) { const t = String(text ?? '').trim().slice(0, 500); if (!t) return false; note('me', t); return post({ k: 'e', type: 'chat', text: t }); },
    /** Our avatar began to say this (the Speak button): their page shows the words, and says them itself when there is no voice line. */
    spoke(text, gender) { if (text && peerId) post({ k: 'e', type: 'speech', t: now(), text: String(text).slice(0, 1000), gender }); },
    /** Every frame, after our avatar's update. */
    tick(dt) {
      retap();
      if (tapped && !isSpeaking()) { // talking into the microphone: our own avatar's lips follow it (the Speak button's speech comes first)
        const open = voice.micMouth(dt);
        if (open !== null) { const a = getAvatar(); a.setMouth({ open }); a.setSpeaking(open > 0.05); }
      }
      if (!peerId) return;
      sendClock += dt;
      if (tapped && sendClock >= 1 / (view.link === 'direct' ? STATE_HZ : RELAY_HZ)) { sendFrame(); sendClock = 0; }
      profileClock += dt;
      if (profileClock >= PROFILE_SECONDS) { profileClock = 0; sendProfile(); }
      statsClock += dt;
      if (statsClock >= 1 && peer?.open) {
        statsClock = 0;
        peer.stats().then((r) => { const cur = inboundAudio(r); const l = lagFromStats(prevStats, cur, voice.outputDelay()); prevStats = cur; if (l !== null) lag = lag === null ? l : lag + (l - lag) * 0.3; }).catch(() => {});
      }
      // their avatar: as it was `delay` seconds ago on their clock
      const a = remote.avatar;
      if (!a) return;
      const off = clock.offset;
      if (theirSpeech) { // their speech said here by our voices
        const fr = theirSpeech.tick(dt);
        if (fr) { a.setMouth(fr); a.setSpeaking(fr.active); } else { theirSpeech = null; a.setMouth({ open: 0 }); a.setSpeaking(false); }
      }
      if (off !== null) {
        const delay = view.link === 'direct' ? playoutDelay(lag ?? DEFAULT_LAG, frames.last?.lipDelay ?? 0) : DEFAULT_LAG;
        const t = now() - off - delay, s = frames.sample(t);
        if (s && !theirSpeech) { a.setMouth(s); a.setSpeaking(s.speaking); counts.applied++; }
        if (s?.mirror && !s.stale) { a.setMirror?.(s.mirror); theirMirror = true; } else if (theirMirror) { a.setMirror?.(null); theirMirror = false; }
        for (const e of events.due(t)) apply(e);
      }
      remote.update(dt, getAvatar());
    },
    get view() { return { ...view, log: [...view.log] }; },
    /** How long their moves wait for their voice (seconds), for the panel and the tests. */
    get lag() { return lag; },
    /** WebRTC's statistics of the direct line, or null (for checks). */
    peerStats: () => peer?.stats() ?? Promise.resolve(null),
    counts,
    /** What our avatar is doing as the room sees it (for checks). */
    ours: () => (tapped ? { ...tapped.state, same: tappedAvatar === getAvatar() } : null),
    close() { api.leave(); signal?.close(); signal = null; tapped?.untap(); tapped = tappedAvatar = null; },
  };
  voice.setOnTrack((track) => peer?.setAudioTrack(track));
  return api;
}
