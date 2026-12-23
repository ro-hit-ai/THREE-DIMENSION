// Live rooms: other windows of this browser on this computer that are in the same room. Their voices must not be played here: they come
// from the same place, so the microphone would hear itself from the loudspeakers, a moment late, again and again (echo, then howling).
// One microphone is enough too: when one window turns it on, the others turn theirs off. The windows find each other with a
// BroadcastChannel, which never leaves this browser. Another browser, or a private window, is not found this way.

/**
 * @param on { near(ids): the ids in our room that are windows on this computer; micElsewhere(): one of them turned the microphone on }
 * @returns { set(room, me), micOn(), close() }
 */
export function createNear(on = {}, { Channel = globalThis.BroadcastChannel } = {}) {
  let room = null, me = null, ch = null;
  const ids = new Set();
  try { ch = Channel ? new Channel('avatar-live-room') : null; } catch { /* not allowed here: no windows are found */ }
  const say = (type) => { if (ch && room && me) ch.postMessage({ type, room, id: me }); };
  const changed = () => on.near?.([...ids]);
  if (ch) ch.onmessage = ({ data: d }) => {
    if (!d || !room || d.room !== room || typeof d.id !== 'string' || d.id === me) return;
    if (d.type === 'gone') { if (ids.delete(d.id)) changed(); return; }
    if (!ids.has(d.id)) { ids.add(d.id); say('here'); changed(); } // new to us: tell them we are here too
    if (d.type === 'mic') on.micElsewhere?.();
  };
  return {
    /** The room we are in and our id there (null: in none). Call it as often as you like. */
    set(nextRoom, nextMe) {
      const r = nextRoom && nextMe ? nextRoom : null, m = r ? nextMe : null;
      if (r === room && m === me) return;
      say('gone');
      room = r; me = m;
      if (ids.size) { ids.clear(); changed(); }
      say('here');
    },
    /** Our microphone went on. */
    micOn() { say('mic'); },
    close() { say('gone'); ch?.close(); ch = null; },
  };
}
