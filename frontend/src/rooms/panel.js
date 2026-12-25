// Live rooms: the panel (docs/ROOMS.md). Start a room or join one with its code; then everyone else's avatar stands with yours, and each
// sees the others move, talk (the Speak button, or the microphone) and type. Up to six people in one room. The panel and its button are
// made here, so the page itself (index.html) is not changed.
import { iconWords } from '../ui/icons.js';
import './rooms.css';
import { createMeet } from './meet.js';
import { createRemoteStage } from './remote.js';
import { createRoomVoice } from './voice.js';
import { createNear } from './near.js';
import { recordRoomVoices } from './record.js';
import { normalizeCode, roomServerUrl, showCode, validCode } from './protocol.js';

const KEEP = { server: 'roomServer', stun: 'roomStun', photo: 'roomSharePhoto', name: 'roomName', mic: 'roomMicrophone', spatial: 'roomPlaceVoices' };

/** A picture (an image element, canvas or bitmap) as base64 JPEG. */
async function jpegOf(image, quality = 0.9) {
  if (!image?.width) return null;
  const c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  c.getContext('2d').drawImage(image, 0, 0);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
  if (!blob) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

/**
 * @param stage createStage's; speech the speech panel; getAvatar () -> our avatar
 * @param describe () -> { kind, spec, look, hair, photo: { id, options, image } | null }
 * @param reducedMotion () -> boolean; pets () -> pets/index.js, our own pet
 * @returns { tick(dt) } to call every frame
 */
export function initRooms({ stage, speech, getAvatar, describe, reducedMotion = () => false, pets = () => null, storage = window.localStorage }) {
  // ---- the button and the panel ----
  const toggle = el('button', { type: 'button', id: 'rooms-toggle', textContent: 'Live room' });
  toggle.setAttribute('aria-controls', 'rooms-panel'); toggle.setAttribute('aria-expanded', 'false');
  document.querySelector('#panel .hint')?.before(toggle) ?? document.getElementById('panel')?.append(toggle);

  const status = el('p', { id: 'rooms-status', className: 'hint' }); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const codeOut = el('p', { id: 'rooms-code', hidden: true });
  const startBtn = el('button', { type: 'button', className: 'primary', textContent: 'Start a room' });
  const codeIn = el('input', { id: 'rooms-code-in', type: 'text', maxLength: 9, placeholder: 'Code', autocomplete: 'off', spellcheck: false });
  codeIn.setAttribute('aria-label', 'Room code you were given');
  const joinBtn = el('button', { type: 'button', textContent: 'Join' });
  const leaveBtn = el('button', { type: 'button', textContent: 'Leave the room', hidden: true });
  const share = el('input', { type: 'checkbox', checked: storage.getItem(KEEP.photo) === 'true' });
  const nameIn = el('input', { id: 'rooms-name', type: 'text', maxLength: 24, value: storage.getItem(KEEP.name) ?? '', placeholder: 'Guest', autocomplete: 'off', spellcheck: false });
  const spatial = el('input', { type: 'checkbox', checked: storage.getItem(KEEP.spatial) !== 'false' });
  const people = el('ul', { id: 'rooms-people', hidden: true });
  const micBtn = el('button', { type: 'button', textContent: 'Talk with my microphone' });
  micBtn.setAttribute('aria-pressed', 'false');
  const micNote = el('p', { id: 'rooms-mic-note', className: 'hint', hidden: true });
  const micPick = el('select', { id: 'rooms-mic-pick' }), micRow = el('label', { className: 'rooms-field', hidden: true }, el('span', { textContent: 'Microphone' }), micPick);
  const log = el('ul', { id: 'rooms-log' }); log.setAttribute('aria-live', 'polite');
  const chatIn = el('input', { type: 'text', maxLength: 500, placeholder: 'Write to everyone in the room', autocomplete: 'off' });
  chatIn.setAttribute('aria-label', 'Message');
  const sendBtn = el('button', { type: 'submit', textContent: 'Send' });
  const server = el('input', { type: 'text', value: storage.getItem(KEEP.server) ?? '', placeholder: 'This computer', spellcheck: false });
  const stun = el('input', { type: 'text', value: storage.getItem(KEEP.stun) ?? '', placeholder: 'None', spellcheck: false });
  const reach = el('p', { className: 'hint' });

  const panel = el('aside', { id: 'rooms-panel', hidden: true },
    el('h2', { textContent: 'Live room' }),
    el('p', { className: 'hint help', textContent: 'Meet other people\u2019s avatars: each of you runs Avatar Studio on your own computer, one starts a room and the others join with its code (up to six of you). You see each other\u2019s avatars move, talk and react, live.' }),
    el('label', { className: 'rooms-field' }, el('span', { textContent: 'Your name' }), nameIn),
    el('div', { className: 'rooms-ways' },
      el('div', { className: 'rooms-way first' }, el('strong', { textContent: 'Start a room' }), el('p', { textContent: 'You get a code for up to five others.' }), startBtn),
      el('div', { className: 'rooms-way' }, el('strong', { textContent: 'I have a code' }), el('p', { textContent: 'Type it and you are in.' }), el('div', { className: 'row' }, codeIn, joinBtn))),
    codeOut, status, people,
    el('div', { className: 'row rooms-inside' }, micBtn, leaveBtn),
    micRow, micNote, log,
    el('form', { className: 'row rooms-inside', id: 'rooms-chat' }, chatIn, sendBtn),
    el('label', { className: 'consent' }, share, el('span', { textContent: 'Show my photo face (it is sent to the others while we are in the room)' })),
    el('details', {},
      el('summary', { textContent: 'More settings' }),
      el('label', { className: 'rooms-field' }, el('span', { textContent: 'Room server' }), server),
      el('p', { className: 'hint', textContent: 'Empty: the room server of this computer. To join a room on someone else\u2019s computer, put the address they give you here, for example 192.168.1.20.' }),
      reach,
      el('label', { className: 'rooms-field' }, el('span', { textContent: 'STUN server' }), stun),
      el('p', { className: 'hint', textContent: 'Only for meeting across the internet, rarely needed at home or in an office. Empty: none (nothing outside your network is asked). For example stun:stun.example.org:3478.' }),
      el('label', { className: 'consent' }, spatial, el('span', { textContent: 'Play each voice from the side its avatar stands on' })),
      el('p', { className: 'hint', textContent: 'Headphones make the sides clearest. While your microphone is on, all voices play in the middle.' })));
  document.body.appendChild(panel);
  toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) refreshReach(); });

  // where others can join this computer's rooms
  async function refreshReach() {
    if (server.value.trim()) { reach.textContent = ''; return; }
    try {
      const r = await fetch('/rooms/info', { cache: 'no-store' });
      const info = r.ok ? await r.json() : null;
      if (!info?.rooms) throw new Error();
      reach.textContent = info.open_to_network && info.addresses.length
        ? `Others on your network can join rooms on this computer with the address ${info.addresses.map((a) => `${a}:${info.port}`).join(' or ')}.`
        : 'Rooms on this computer are for this computer only. To let others on your network join, set ROOMS_HOST=0.0.0.0 in the .env file and start the backend again (see docs/ROOMS.md).';
    } catch { reach.textContent = 'The room server of this computer does not answer. Start the backend again (it runs the room server since this version).'; }
  }

  // ---- the parts ----
  const voice = createRoomVoice({ spatial: spatial.checked });
  const remote = createRemoteStage({ stage, reducedMotion, pets });
  let meet = null, view = null;

  // other windows on this computer in the same room (near.js)
  let photoRule = null; // () -> whether our photo face may be shown, on a date; null: the tick decides
  const listeners = []; // on() below
  let nearIds = [], found = []; // found: by near.js; a private window or another browser only the room server knows
  const setNear = () => { const ids = [...new Set([...found, ...(view?.here ?? [])])]; if (ids.join() === nearIds.join()) return; nearIds = ids; voice.setNear(ids); showMic(); };
  const near = createNear({
    near(ids) { found = ids; setNear(); },
    micElsewhere() { voice.setMic(false); showMic(); },
  });
  window.addEventListener('pagehide', (e) => { if (!e.persisted) near.close(); });
  function showMic() {
    const on = voice.micOn;
    micBtn.setAttribute('aria-pressed', String(on));
    iconWords(micBtn, on ? '[mic] Microphone on' : '[mic] Talk with my microphone');
    const text = nearIds.length ? 'Another window on this computer is in this room too. Its voice is not played here, so you do not hear yourself. Use the microphone in one window only.'
      : on ? 'If you hear an echo, or the other person is in the same room as you, use headphones.' : '';
    micNote.hidden = !text; micNote.textContent = text;
    for (const l of listeners) l.mic?.();
  }

  /** The microphones to choose from: their names are only given once the microphone was allowed. */
  async function listMics() {
    const all = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? []).filter((d) => d.kind === 'audioinput' && d.label);
    micRow.hidden = all.length < 2;
    micPick.replaceChildren(...all.map((d) => el('option', { value: d.deviceId === 'default' ? '' : d.deviceId, textContent: d.label })));
    const kept = storage.getItem(KEEP.mic) ?? '';
    micPick.value = all.some((d) => d.deviceId === kept) ? kept : '';
  }
  micPick.addEventListener('change', async () => {
    storage.setItem(KEEP.mic, micPick.value);
    if (!voice.micOn) return;
    voice.setMic(false);
    try { await voice.setMic(true, micPick.value); } catch { status.textContent = 'That microphone could not be used.'; status.dataset.kind = 'error'; }
    showMic();
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (!micRow.hidden) listMics(); });

  function render(v) {
    view = v;
    near.set(v.room, v.me); setNear();
    const inRoom = !!v.room;
    codeOut.hidden = !inRoom || !!v.group; // a group hangout opens with a ticket, not with its code
    codeOut.textContent = inRoom ? `Room code: ${showCode(v.room)}` : '';
    panel.classList.toggle('inside', inRoom); leaveBtn.hidden = !inRoom; startBtn.disabled = inRoom; joinBtn.disabled = inRoom; codeIn.disabled = inRoom;
    const n = v.peers.length, one = n === 1;
    const line = v.error ? v.error
      : !inRoom ? (v.server === 'connecting' ? 'Connecting to the room server...' : '')
        : !n ? 'Waiting for others to join with the code.'
          : v.link === 'direct' ? `Connected directly with ${one ? 'the other person' : `all ${n} others`}: moves, face and voice.`
            : v.link === 'relay' ? `Connected through the room server: moves and text, no voice line (their Speak button is said here with your voices).`
              : v.link === 'mixed' ? `Connected: ${v.peers.filter((p) => p.link === 'direct').length} of ${n} directly with voice, the others through the room server (moves and text only).`
                : one ? 'Connecting to the other person...' : 'Connecting to the others...';
    status.textContent = line; status.dataset.kind = v.error ? 'error' : '';
    people.hidden = !inRoom || n < 2; // a list is for a group; with one other person the line above says it all
    const linkText = { direct: 'direct, with voice', relay: 'through the room server, no voice', connecting: 'connecting' };
    const peopleKey = JSON.stringify(v.peers);
    if (people.dataset.key !== peopleKey) {
      people.dataset.key = peopleKey;
      people.replaceChildren(el('li', { textContent: 'You' }), ...v.peers.map((p) => el('li', { textContent: `${p.label} (${linkText[p.link] ?? p.link})` })));
    }
    if (log.childElementCount !== v.log.length || log.dataset.last !== String(v.log.at(-1)?.at)) {
      log.dataset.last = String(v.log.at(-1)?.at);
      const who = (l) => (l.name && (n > 1 || !/^Guest\b/.test(l.name)) ? l.name : 'Them'); // with one other person and no name: Them, as before
      log.replaceChildren(...v.log.map((l) => el('li', { className: `from-${l.who}`, textContent: l.who === 'me' ? `You: ${l.text}` : l.who === 'them' ? `${who(l)}: ${l.text}` : l.who === 'them-said' ? `${who(l)} said: \u201c${l.text}\u201d` : l.text })));
      log.scrollTop = log.scrollHeight;
    }
    for (const l of listeners) l.view?.(v);
  }

  function open() {
    const url = roomServerUrl(server.value);
    if (!url) { status.textContent = 'That room server address does not look right. Use something like 192.168.1.20.'; status.dataset.kind = 'error'; return null; }
    if (meet && meet.url === url) return meet;
    meet?.close();
    const stunUrl = stun.value.trim();
    const m = createMeet({
      url, iceServers: /^stuns?:/i.test(stunUrl) ? [{ urls: stunUrl }] : [],
      getAvatar, remote, voice, pet: () => pets()?.pet ?? null, onChange: render, onDate: (id, data) => { for (const l of listeners) l.date?.(id, data); }, onGroup: (what, msg) => { for (const l of listeners) l.group?.(what, msg); }, isSpeaking: () => speech.speaking, name: () => nameIn.value,
      describe() { const d = describe(); return d && { ...d, photo: d.photo ? { id: d.photo.id, options: d.photo.options } : null }; },
      sharePhoto: () => (photoRule ? photoRule() : share.checked),
      photoData: () => jpegOf(describe()?.photo?.image),
    });
    m.url = url;
    return (meet = m);
  }

  startBtn.addEventListener('click', () => { voice.unlock(); open()?.create(); });
  const join = (ticket = null) => {
    const code = normalizeCode(codeIn.value);
    if (!validCode(code)) { status.textContent = 'A room code is 6 letters and digits, like K7P 2QX.'; status.dataset.kind = 'error'; return; }
    voice.unlock();
    open()?.join(code, ticket);
  };
  joinBtn.addEventListener('click', () => join());
  codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  leaveBtn.addEventListener('click', () => { meet?.leave(); setRule(null); });
  share.addEventListener('change', () => storage.setItem(KEEP.photo, String(share.checked)));
  nameIn.addEventListener('change', () => storage.setItem(KEEP.name, nameIn.value.trim()));
  spatial.addEventListener('change', () => { storage.setItem(KEEP.spatial, String(spatial.checked)); voice.unlock(); voice.setSpatial(spatial.checked); });
  server.addEventListener('change', () => { storage.setItem(KEEP.server, server.value.trim()); refreshReach(); });
  stun.addEventListener('change', () => storage.setItem(KEEP.stun, stun.value.trim()));
  micBtn.addEventListener('click', async () => {
    const on = micBtn.getAttribute('aria-pressed') !== 'true';
    try {
      await voice.setMic(on, storage.getItem(KEEP.mic) ?? '');
      if (voice.micOn) { near.micOn(); listMics(); }
      showMic();
    } catch (e) {
      status.textContent = e?.name === 'NotAllowedError' ? 'The browser was not allowed to use the microphone.' : 'No microphone could be used here.';
      status.dataset.kind = 'error';
    }
  });
  panel.querySelector('#rooms-chat').addEventListener('submit', (e) => { e.preventDefault(); if (meet?.chat(chatIn.value)) chatIn.value = ''; });

  recordRoomVoices(voice); // the others' voices go into a video being recorded (record/hooks.js)

  // the Speak button: its sound goes on the voice line, its words to the other page
  const before = speech.onPlay;
  speech.onPlay = (audio, delay, said) => {
    before?.(audio, delay, said);
    if (!view?.peer) return;
    voice.fromSpeech(audio, delay);
    meet?.spoke(said?.text, getAvatar().kind === 'female' ? 'female' : 'male');
  };

  /** Opens the panel, as its button does. */
  const showPanel = () => { if (panel.hidden) toggle.click(); };
  const callMe = (name) => { if (name && !nameIn.value.trim()) nameIn.value = name.slice(0, nameIn.maxLength); }; // a name given here before stays
  /** On a date the photo face follows the photo steps of the two (dating/photos.js), not the tick here. */
  const setRule = (fn) => { photoRule = fn; share.disabled = !!fn; };
  return {
    /** For a date (dating/dateView.js): starts a room of its own, leaving another one. -> its code, or null. */
    async start(name = '', photo = null) {
      callMe(name);
      if (view?.room) meet?.leave();
      setRule(photo);
      startBtn.click();
      for (let i = 0; i < 80 && !view?.room; i++) await new Promise((r) => setTimeout(r, 100));
      return view?.room ?? null;
    },
    /** Joins the room with this code, leaving another one. */
    join(code, name = '', photo = null, ticket = null) {
      callMe(name);
      if (view?.room === normalizeCode(code)) return;
      if (view?.room) meet?.leave();
      setRule(photo);
      codeIn.value = showCode(normalizeCode(code)); join(ticket);
    },
    leave() { if (voice.micOn) { voice.setMic(false); showMic(); } meet?.leave(); setRule(null); },
    /** The microphone on or off, as its button does; the panel's line says why when it cannot. */
    mic() { micBtn.click(); },
    get micOn() { return voice.micOn; },
    open: showPanel,
    /** In a group hangout of the avatar world (world/groups.js). */
    group(what, detail) { meet?.group(what, detail); },
    hush(id, on) { meet?.hush(id, on); },
    hushed: (id) => meet?.hushed(id) ?? false,
    chat(text) { return meet?.chat(text) ?? false; },
    date(data) { return meet?.date(data) ?? false; },
    /** Something done with a pet: act, and whose it is ('me' or an id). */
    pet(act, of) { meet?.pet(act, of); },
    /** Whether someone else's avatar stands on the stage, so ours has its place beside them. */
    get together() { return remote.ids.length > 0; },
    /** Whose pet a ray meets: { id, far }, or null. */
    petOn: (ray) => remote.petOn(ray),
    video(id, track) { return meet?.video(id, track) ?? false; },
    videoOf(id) { return meet?.videoOf(id) ?? null; },
    /** on({ view(v), date(id, data), mic() }): told of changes in the room. */
    on(listener) { listeners.push(listener); },
    tick(dt) { meet?.tick(dt); },
    get view() { return view; },
    /** Who is talking: 'me', someone's id, or null. */
    get speaker() { return meet?.speaker ?? null; },
    /** For the test page: the parts inside. */
    debug: { voice, remote, get meet() { return meet; } },
  };
}
