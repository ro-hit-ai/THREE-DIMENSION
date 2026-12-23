// Live rooms: the panel (docs/ROOMS.md). Start a room or join one with its code; then the other person's avatar stands next to yours, and
// each sees the other move, talk (the Speak button, or the microphone) and type. The panel and its button are made here, so the page
// itself (index.html) is not changed.
import './rooms.css';
import { createMeet } from './meet.js';
import { createRemoteStage } from './remote.js';
import { createRoomVoice } from './voice.js';
import { recordRoomVoices } from './record.js';
import { normalizeCode, roomServerUrl, showCode, validCode } from './protocol.js';

const KEEP = { server: 'roomServer', stun: 'roomStun', photo: 'roomSharePhoto' };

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
 * @param reducedMotion () -> boolean
 * @returns { tick(dt) } to call every frame
 */
export function initRooms({ stage, speech, getAvatar, describe, reducedMotion = () => false, storage = window.localStorage }) {
  // ---- the button and the panel ----
  const toggle = el('button', { type: 'button', id: 'rooms-toggle', textContent: '🌐 Live room' });
  toggle.setAttribute('aria-controls', 'rooms-panel'); toggle.setAttribute('aria-expanded', 'false');
  document.querySelector('#panel .hint')?.before(toggle) ?? document.getElementById('panel')?.append(toggle);

  const status = el('p', { id: 'rooms-status', className: 'hint' }); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const codeOut = el('p', { id: 'rooms-code', hidden: true });
  const startBtn = el('button', { type: 'button', textContent: 'Start a room' });
  const codeIn = el('input', { id: 'rooms-code-in', type: 'text', maxLength: 9, placeholder: 'Code', autocomplete: 'off', spellcheck: false });
  codeIn.setAttribute('aria-label', 'Room code from the other person');
  const joinBtn = el('button', { type: 'button', textContent: 'Join' });
  const leaveBtn = el('button', { type: 'button', textContent: 'Leave the room', hidden: true });
  const share = el('input', { type: 'checkbox', checked: storage.getItem(KEEP.photo) === 'true' });
  const micBtn = el('button', { type: 'button', textContent: '🎤 Talk with my microphone' });
  micBtn.setAttribute('aria-pressed', 'false');
  const log = el('ul', { id: 'rooms-log' }); log.setAttribute('aria-live', 'polite');
  const chatIn = el('input', { type: 'text', maxLength: 500, placeholder: 'Write to the other person', autocomplete: 'off' });
  chatIn.setAttribute('aria-label', 'Message');
  const sendBtn = el('button', { type: 'submit', textContent: 'Send' });
  const server = el('input', { type: 'text', value: storage.getItem(KEEP.server) ?? '', placeholder: 'This computer', spellcheck: false });
  const stun = el('input', { type: 'text', value: storage.getItem(KEEP.stun) ?? '', placeholder: 'None', spellcheck: false });
  const reach = el('p', { className: 'hint' });

  const panel = el('aside', { id: 'rooms-panel', hidden: true },
    el('h2', { textContent: 'Live room' }),
    el('p', { className: 'hint', textContent: 'Meet someone else\u2019s avatar: each of you runs Avatar Studio on your own computer, one starts a room and the other joins with its code. You see each other\u2019s avatar move, talk and react, live.' }),
    el('div', { className: 'row' }, startBtn, codeIn, joinBtn),
    codeOut, status,
    el('div', { className: 'row' }, micBtn, leaveBtn),
    el('label', { className: 'consent' }, share, el('span', { textContent: 'Show my photo face to the other person (it is sent to their computer while we are in the room; off: they see the avatar without it)' })),
    log,
    el('form', { className: 'row', id: 'rooms-chat' }, chatIn, sendBtn),
    el('details', {},
      el('summary', { textContent: 'Connection settings' }),
      el('label', { className: 'rooms-field' }, el('span', { textContent: 'Room server' }), server),
      el('p', { className: 'hint', textContent: 'Empty: the room server of this computer. To join someone else\u2019s room, put the address they give you here, for example 192.168.1.20.' }),
      reach,
      el('label', { className: 'rooms-field' }, el('span', { textContent: 'STUN server' }), stun),
      el('p', { className: 'hint', textContent: 'Only for meeting across the internet, rarely needed at home or in an office. Empty: none (nothing outside your network is asked). For example stun:stun.example.org:3478.' })));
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
  const voice = createRoomVoice();
  const remote = createRemoteStage({ stage, reducedMotion });
  let meet = null, view = null;

  function render(v) {
    view = v;
    const inRoom = !!v.room;
    codeOut.hidden = !inRoom;
    codeOut.textContent = inRoom ? `Room code: ${showCode(v.room)}` : '';
    leaveBtn.hidden = !inRoom; startBtn.disabled = inRoom; joinBtn.disabled = inRoom; codeIn.disabled = inRoom;
    const line = v.error ? v.error
      : !inRoom ? (v.server === 'connecting' ? 'Connecting to the room server...' : '')
        : !v.peer ? 'Waiting for the other person to join with the code.'
          : v.link === 'direct' ? 'Connected directly: moves, face and voice.'
            : v.link === 'relay' ? 'Connected through the room server: moves and text, no voice line (their Speak button is said here with your voices).'
              : 'Connecting to the other person...';
    status.textContent = line; status.dataset.kind = v.error ? 'error' : '';
    if (log.childElementCount !== v.log.length) {
      log.replaceChildren(...v.log.map((l) => el('li', { className: `from-${l.who}`, textContent: l.who === 'me' ? `You: ${l.text}` : l.who === 'them' ? `Them: ${l.text}` : l.who === 'them-said' ? `They said: \u201c${l.text}\u201d` : l.text })));
      log.scrollTop = log.scrollHeight;
    }
  }

  function open() {
    const url = roomServerUrl(server.value);
    if (!url) { status.textContent = 'That room server address does not look right. Use something like 192.168.1.20.'; status.dataset.kind = 'error'; return null; }
    if (meet && meet.url === url) return meet;
    meet?.close();
    const stunUrl = stun.value.trim();
    const m = createMeet({
      url, iceServers: /^stuns?:/i.test(stunUrl) ? [{ urls: stunUrl }] : [],
      getAvatar, remote, voice, onChange: render, isSpeaking: () => speech.speaking,
      describe() { const d = describe(); return d && { ...d, photo: d.photo ? { id: d.photo.id, options: d.photo.options } : null }; },
      sharePhoto: () => share.checked,
      photoData: () => jpegOf(describe()?.photo?.image),
    });
    m.url = url;
    return (meet = m);
  }

  startBtn.addEventListener('click', () => open()?.create());
  const join = () => {
    const code = normalizeCode(codeIn.value);
    if (!validCode(code)) { status.textContent = 'A room code is 6 letters and digits, like K7P 2QX.'; status.dataset.kind = 'error'; return; }
    open()?.join(code);
  };
  joinBtn.addEventListener('click', join);
  codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  leaveBtn.addEventListener('click', () => { meet?.leave(); });
  share.addEventListener('change', () => storage.setItem(KEEP.photo, String(share.checked)));
  server.addEventListener('change', () => { storage.setItem(KEEP.server, server.value.trim()); refreshReach(); });
  stun.addEventListener('change', () => storage.setItem(KEEP.stun, stun.value.trim()));
  micBtn.addEventListener('click', async () => {
    const on = micBtn.getAttribute('aria-pressed') !== 'true';
    try {
      await voice.setMic(on);
      micBtn.setAttribute('aria-pressed', String(on));
      micBtn.textContent = on ? '🎤 Microphone on' : '🎤 Talk with my microphone';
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

  return {
    tick(dt) { meet?.tick(dt); },
    get view() { return view; },
    /** For the test page: the parts inside. */
    debug: { voice, remote, get meet() { return meet; } },
  };
}
