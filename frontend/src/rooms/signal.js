// Live rooms: the connection to the room server (backend/app/rooms.py), a WebSocket. Joins and leaves rooms and carries `relay` messages
// to the other pages (all of them, or the ones named). Comes back by itself after a dropped connection and joins the same room again. No DOM: the WebSocket class is
// passed in, so the tests run it against a room server of their own.

const PING_SECONDS = 20;
const BACKOFF = [1, 2, 4, 8, 10]; // seconds before each new try

/**
 * @param url the room server's ws:// address (protocol.js roomServerUrl)
 * @param on { message(msg), state(state, detail) }: every message from the server; state is 'connecting' | 'open' | 'closed' | 'lost'
 */
export function createSignal(url, on, { WebSocketImpl = globalThis.WebSocket, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let ws = null, room = null, ticket = null, wantOpen = true, tries = 0, ping = null, retry = null, ever = false;
  const queue = []; // sent while not connected: goes once the connection is open

  function connect() {
    clearTimer(retry); retry = null;
    on.state?.('connecting');
    let sock;
    try { sock = new WebSocketImpl(url); } catch (e) { on.state?.('lost', e.message); schedule(); return; }
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      tries = 0; ever = true;
      on.state?.('open');
      if (room) raw(joining(room)); // after a dropped connection: back into the same room
      while (queue.length) raw(queue.shift());
      ping = setInterval(() => raw({ type: 'ping' }), PING_SECONDS * 1000);
    };
    sock.onmessage = (ev) => {
      if (ws !== sock) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg?.type === 'joined') room = msg.room;
      if (msg?.type === 'left') room = null;
      if (msg?.type === 'pong') return;
      on.message(msg);
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      clearInterval(ping); ping = null; ws = null;
      if (!wantOpen) { on.state?.('closed'); return; }
      on.state?.('lost', ever ? 'The connection to the room server dropped. Trying again...' : 'Could not reach the room server.');
      schedule();
    };
    sock.onerror = () => {};
  }
  function schedule() { if (wantOpen) retry = setTimer(connect, BACKOFF[Math.min(tries++, BACKOFF.length - 1)] * 1000); }
  function raw(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); }
  function send(msg) { if (ws?.readyState === 1) raw(msg); else if (msg.type !== 'relay' || queue.length < 200) queue.push(msg); }

  const joining = (code) => ({ type: 'join', room: code, ...(ticket && { ticket }) });
  connect();
  return {
    create() { room = ticket = null; send({ type: 'create' }); },
    /** ticket: only for a group hangout of the avatar world, whose room does not open without. */
    join(code, ticket_ = null) { room = null; ticket = ticket_; send(joining(code)); },
    leave() { room = ticket = null; send({ type: 'leave' }); },
    /** to: null for everyone else in the room, or a list of their ids. */
    relay(data, to = null) { send(to ? { type: 'relay', data, to } : { type: 'relay', data }); },
    /** Any other message (the avatar world, world/lobby.js); lost while not connected. */
    send(msg) { raw(msg); },
    get open() { return ws?.readyState === 1; },
    get room() { return room; },
    close() { wantOpen = false; clearTimer(retry); clearInterval(ping); room = null; try { ws?.close(); } catch { /* already */ } if (!ws) on.state?.('closed'); },
  };
}
