// Holding the frontier with friends (docs/ZOMBIE_FRONTIER.md): a posse is a room on the room server (backend/app/rooms.py) with a code to share. Nothing new on the server: it only passes `relay` messages between the pages.
// Whoever starts the posse is its host and runs the waves (waves.js); the others see what the host sends ten times a second and send their shots to it. Everything that comes in is someone else's page, so it is checked here. No DOM.
import { cleanName } from '../../rooms/group.js';
import { normalizeCode, validCode } from '../../rooms/protocol.js';

export const MOST = 4, SNAP_HZ = 10, ME_HZ = 4; // in one posse; snapshots and one's own place, a second
const PHASES = ['ready', 'wave', 'rest', 'fallen', 'dawn'], HELP = ['lanterns', 'smith', 'bell'], SHIRT = /^#[\da-f]{6}$/i;
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null), int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** What another page sent, checked; null when it is nothing we know. */
export function checkMessage(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  if (d.k === 'shot') { const id = int(d.id, 1, 1e6); return id === null ? null : { k: 'shot', id }; }
  if (d.k === 'ring' || d.k === 'go') return { k: d.k };
  if (d.k === 'me') { const x = num(d.x, -6, 6), aim = num(d.aim, -Math.PI, Math.PI); return x === null ? null : { k: 'me', x, aim: aim ?? 0, name: cleanName(d.name), shirt: SHIRT.test(d.shirt ?? '') ? d.shirt : '#8a5a3a', fired: d.fired === true }; }
  if (d.k === 's') {
    if (!PHASES.includes(d.p) || int(d.w, 0, 20) === null || int(d.town, 0, 99) === null || !Array.isArray(d.z) || d.z.length > 80 || !Array.isArray(d.h)) return null;
    const z = []; for (const q of d.z) { if (!Array.isArray(q) || q.length !== 6) return null; const id = int(q[0], 1, 1e6), x = num(q[1], -20, 20), at = num(q[2], -80, 5), hp = int(q[3], 0, 9), dust = num(q[5], 0, 5); if (id === null || x === null || at === null || hp === null || dust === null) return null; z.push([id, x, at, hp, q[4] ? 1 : 0, dust]); }
    return { k: 's', p: d.p, w: d.w, town: d.town, still: num(d.still, 0, 10) ?? 0, bell: d.bell === true, h: d.h.filter((x) => HELP.includes(x)), z };
  }
  return null;
}

/**
 * connect (on) -> { create (), join (code), leave (), relay (data, to), close () }: rooms/signal.js createSignal, with the server's address.
 * on: { state (words), joined (code, host: whether we are), peers (list of ids), snapshot (s, from), shot (id, from), me (from, info), ring (from), go (from), hostLeft () }
 */
export function createPosse({ connect, on = {} }) {
  let link = null, code = null, you = null, host = null, peers = [];
  const tell = (what, ...a) => on[what]?.(...a), list = () => tell('peers', [...peers]);
  function open() {
    link?.close(); link = connect({
      state(s, why) { if (s === 'lost') tell('state', why || 'The connection dropped. Trying again…'); if (s === 'open' && code) tell('state', ''); },
      message(m) {
        if (m.type === 'joined') { if ((m.peers ?? []).length >= MOST) { tell('state', 'That posse is full.'); link.leave(); return; } code = m.room; you = m.you; peers = (m.peers ?? []).filter((p) => p !== you); if (!peers.length) host = you; tell('joined', code, host === you); list(); }
        else if (m.type === 'peer-joined' && m.id !== you) { if (!peers.includes(m.id)) peers.push(m.id); list(); }
        else if (m.type === 'peer-left') { peers = peers.filter((p) => p !== m.id); list(); if (m.id === host && host !== you) { host = you; tell('hostLeft'); } }
        else if (m.type === 'error') tell('state', m.code === 'room_full' ? 'That posse is full.' : m.code === 'no_room' ? 'No posse has that code. Check it, or start one.' : m.message || 'The room server said no.');
        else if (m.type === 'relay' && peers.includes(m.from)) {
          const d = checkMessage(m.data); if (!d) return;
          if (d.k === 's') { if (host !== you) { host = m.from; tell('snapshot', d, m.from); } } // only a host sends these: the one who did is ours
          else if (d.k === 'me') tell('me', m.from, d); else if (host === you) tell(d.k === 'shot' ? 'shot' : d.k, ...(d.k === 'shot' ? [d.id, m.from] : [m.from]));
        }
      },
    });
  }
  return {
    get code() { return code; }, get you() { return you; }, get host() { return host === you; }, get on() { return !!code; }, get peers() { return [...peers]; },
    /** A posse of one's own: the room server gives it a code. */
    start() { open(); code = null; host = null; link.create(); },
    /** -> words when the code cannot be one. */
    join(text) { const c = normalizeCode(text); if (!validCode(c)) return 'A posse code is six letters and numbers.'; open(); code = null; host = null; link.join(c); return null; },
    /** To the host, or (from the host) to everyone. */
    send(data) { if (!link || !code) return; if (host === you || data.k === 'me' || !host) link.relay(data); else link.relay(data, [host]); /* before the host's first snapshot, to all: only a host listens */ },
    leave() { link?.leave(); link?.close(); link = null; code = you = host = null; peers = []; },
    full: () => peers.length + 1 >= MOST,
  };
}
