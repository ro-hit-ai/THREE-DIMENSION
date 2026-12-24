// Live rooms: what the pages in a room say to each other (docs/ROOMS.md). Pure functions, no DOM: shared by the page and the tests.
//
// Through the room server (backend/app/rooms.py) go the room itself (create, join, leave) and `relay` messages for the other pages: first the
// WebRTC handshakes (each to one person), and to anyone without a direct connection, everything else too. Over the direct connection (WebRTC data channels):
//   frames (channel 'state', unreliable, 20 a second): { k: 'f', t, m: [open, width, shape, exact], s: speaking, d: lip delay, mi?: mirror state }
//   events (channel 'events', reliable): { k: 'e', type, t, ... }: profile, photo parts, gesture, mood, feel, chat, speech, date, pet
// Everything that arrives is checked here before the avatar sees it: the other pages are someone else's.
import { LOVE, TRICKS, normalizePet } from '../pets/pet.js';
import { cleanName } from './group.js';

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 6;
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LEN}}$`);

/** A code as typed: any case, spaces and dashes ignored. */
export const normalizeCode = (text) => String(text ?? '').toUpperCase().replace(/[\s-]/g, '');
export const validCode = (code) => CODE_RE.test(code);
/** K7P2QX -> "K7P 2QX", easier to read out. */
export const showCode = (code) => (code ? `${code.slice(0, 3)} ${code.slice(3)}` : '');

/**
 * The WebSocket address of a room server. Empty: this app's own (the dev server passes /rooms on to the backend). Otherwise what the other
 * person gave: "192.168.1.20", "192.168.1.20:8001" or a full ws:// address. null when it cannot be a server address.
 */
export function roomServerUrl(text, loc = globalThis.location) {
  const v = String(text ?? '').trim();
  if (!v) return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/rooms`;
  if (/^[a-z][\w+.-]*:\/\//i.test(v) && !/^wss?:\/\//i.test(v)) return null; // http://, file://: not a room server
  let url;
  try { url = new URL(/^wss?:\/\//i.test(v) ? v : `ws://${v}`); } catch { return null; }
  if (!/^wss?:$/.test(url.protocol) || !url.hostname || url.username || url.password) return null;
  if (!url.port && !/^wss?:\/\//i.test(v)) url.port = '8001';
  if (url.pathname === '/' || url.pathname === '') url.pathname = '/rooms';
  url.search = ''; url.hash = '';
  return url.toString();
}

export const STATE_HZ = 20; // frames a second over the direct connection
export const RELAY_HZ = 10; // ... and through the room server, when there is no direct connection
export const PART = 12000; // characters of a photo in one message (base64), below the server's 64 KB and the data channel's limits

const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const r3 = (v) => Math.round(v * 1000) / 1000;

/** A frame of the avatar's live state (what moves 20 times a second). */
export function encodeFrame({ t, open = 0, widthFactor = 1, shape = 0, exact = false, speaking = false, lipDelay = 0, mirror = null }) {
  const f = { k: 'f', t: r3(t), m: [r3(open), r3(widthFactor), shape | 0, exact ? 1 : 0], s: speaking ? 1 : 0, d: r3(lipDelay) };
  if (mirror) f.mi = cleanMirror(mirror);
  return f;
}

/** A frame from the other page, checked; null when it is not one. */
export function decodeFrame(f) {
  if (!f || f.k !== 'f' || typeof f.t !== 'number' || !Number.isFinite(f.t) || !Array.isArray(f.m)) return null;
  return {
    t: f.t,
    open: num(f.m[0], 0, 1), widthFactor: num(f.m[1], 0.5, 1.5, 1), shape: num(f.m[2], 0, 3) | 0, exact: f.m[3] === 1,
    speaking: f.s === 1, lipDelay: num(f.d, 0, 0.5),
    mirror: f.mi ? cleanMirror(f.mi) : null,
  };
}

/**
 * Mirror mode's state (avatar.setMirror, from the webcam; see mirror mode's docs): plain numbers only, a few dozen at most. The rig
 * reads strength, head, gaze, open, widthFactor and the face's blendshape scores.
 */
export function cleanMirror(m) {
  if (!m || typeof m !== 'object') return null;
  const out = { strength: num(m.strength, 0, 1) };
  if (m.head && typeof m.head === 'object') out.head = { yaw: num(m.head.yaw, -1.5, 1.5), pitch: num(m.head.pitch, -1.5, 1.5), roll: num(m.head.roll, -1.5, 1.5) };
  if (Array.isArray(m.gaze)) out.gaze = [num(m.gaze[0], -1, 1), num(m.gaze[1], -1, 1)];
  if ('open' in m) out.open = num(m.open, 0, 1);
  if ('widthFactor' in m) out.widthFactor = num(m.widthFactor, 0.5, 1.5, 1);
  if (m.face && typeof m.face === 'object') {
    out.face = {};
    for (const [k, v] of Object.entries(m.face).slice(0, 64)) if (/^[A-Za-z_]{1,32}$/.test(k)) out.face[k] = r3(num(v, 0, 1));
  }
  return out;
}

export const BODY_KINDS = ['male', 'female', 'styled', 'mannequin'];
const TEXT_MAX = { chat: 500, speech: 1000 };
const NAME_RE = /^[a-z_][a-z0-9_]{0,31}$/;

/** An event from the other page, checked; null when it is not one we know. */
export function checkEvent(e) {
  if (!e || e.k !== 'e' || typeof e.type !== 'string') return null;
  const t = typeof e.t === 'number' && Number.isFinite(e.t) ? e.t : null;
  switch (e.type) {
    case 'gesture':
      return NAME_RE.test(e.name ?? '') ? { type: 'gesture', t, name: e.name, strength: num(e.strength, 0, 1.5, 1), quiet: !!e.quiet } : null;
    case 'mood':
      return e.name === null || NAME_RE.test(e.name ?? '') ? { type: 'mood', t, name: e.name, gesture: e.gesture !== false } : null;
    case 'feel':
      return e.name === null || NAME_RE.test(e.name ?? '') ? { type: 'feel', t, name: e.name, seconds: num(e.seconds, 0, 10, 2) } : null;
    case 'pet': // a trick of their own pet, or stroking one: `of` is whose, when it is not their own
      return e.act === LOVE || (e.of === undefined && typeof e.act === 'string' && Object.hasOwn(TRICKS, e.act)) ? (e.of === undefined || (typeof e.of === 'string' && /^[\w-]{1,32}$/.test(e.of)) ? { type: 'pet', act: e.act, of: e.of ?? null } : null) : null;
    case 'date': // a date's place and games (dating/date.js checks what is in it)
      return e.data && typeof e.data === 'object' && !Array.isArray(e.data) && JSON.stringify(e.data).length <= 4000 ? { type: 'date', data: e.data } : null;
    case 'chat': case 'speech': {
      if (typeof e.text !== 'string' || !e.text.trim()) return null;
      const text = e.text.slice(0, TEXT_MAX[e.type]);
      return e.type === 'chat' ? { type: 'chat', text } : { type: 'speech', t, text, gender: e.gender === 'female' ? 'female' : 'male' };
    }
    case 'profile': {
      const p = e.profile;
      if (!p || typeof p !== 'object' || !BODY_KINDS.includes(p.kind)) return null;
      const photo = p.photo && typeof p.photo.id === 'string' && /^[\w-]{1,64}$/.test(p.photo.id) && p.photo.options && typeof p.photo.options === 'object'
        ? { id: p.photo.id, options: p.photo.options } : null;
      return { type: 'profile', profile: { kind: p.kind, name: cleanName(p.name), spec: obj(p.spec), look: obj(p.look), hair: obj(p.hair, null), photo, pet: normalizePet(p.pet) } };
    }
    case 'photo-part':
      return typeof e.id === 'string' && /^[\w-]{1,64}$/.test(e.id) && Number.isInteger(e.i) && Number.isInteger(e.n) && e.n > 0 && e.n <= 200 && e.i >= 0 && e.i < e.n && typeof e.data === 'string' && e.data.length <= PART && /^[A-Za-z0-9+/=]*$/.test(e.data)
        ? { type: 'photo-part', id: e.id, i: e.i, n: e.n, data: e.data } : null;
    default:
      return null;
  }
}
const obj = (v, d = {}) => (v && typeof v === 'object' && !Array.isArray(v) ? v : d);

/** Puts a photo back together from its parts, whatever order they come in. push() returns the whole base64 text once every part is there. */
export function createAssembler() {
  const open = new Map();
  return {
    push({ id, i, n, data }) {
      let a = open.get(id);
      if (!a || a.n !== n) { a = { n, parts: new Array(n), got: 0 }; open.set(id, a); }
      if (a.parts[i] === undefined) { a.parts[i] = data; a.got++; }
      if (a.got < a.n) return null;
      open.delete(id);
      return a.parts.join('');
    },
  };
}

/** A photo (base64 text) cut into events of PART characters. */
export function photoParts(id, base64) {
  const n = Math.max(1, Math.ceil(base64.length / PART));
  return Array.from({ length: n }, (_, i) => ({ k: 'e', type: 'photo-part', id, i, n, data: base64.slice(i * PART, (i + 1) * PART) }));
}
