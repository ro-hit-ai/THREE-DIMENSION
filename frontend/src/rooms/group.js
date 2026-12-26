// Live rooms with more than two people (docs/ROOMS.md): where everyone stands, who is talking, where each one looks, and from which side
// each voice comes. Pure functions, no DOM and no three.js: shared by the page and the tests.
//
// Everyone stands on a shallow arc that opens toward the camera, ours first on the left, then the others in the order they came into the
// room (the room server numbers people as they connect: p3 came before p7). With two the old places stay: side by side, turned toward each
// other. Whoever talks is looked at by everyone else; the one talking looks at whoever talked before them. Their voice is played from the
// side of the picture their avatar stands on.

export const PAIR = { gap: 0.45, turn: 0.5 }; // two people: metres from the middle, radians each turns toward the other
const SPACING = 0.8; // metres between neighbours on the arc
const MIN_RADIUS = 1.3;
const MAX_SPAN = 2.0; // radians of the arc at most (115 degrees): wider and the ones at the ends turn their backs on the camera
const TURN_SHARE = 0.75; // how far each body turns toward the middle of the group (1: fully; less keeps faces toward the camera)

/** The order people are placed in: the room server's ids are p1, p2, ... in the order they connected. */
export function byArrival(a, b) {
  const n = (id) => { const m = /(\d+)$/.exec(String(id)); return m ? Number(m[1]) : Infinity; };
  return n(a) - n(b) || String(a).localeCompare(String(b));
}

/** Places for n people: [{ x, z, yaw }], slot 0 (ours) on the left as the camera sees it. yaw turns a body that faces +z (the camera). */
export function placeAll(n) {
  if (n <= 1) return [{ x: 0, z: 0, yaw: 0 }];
  if (n === 2) return [{ x: -PAIR.gap, z: 0, yaw: PAIR.turn }, { x: PAIR.gap, z: 0, yaw: -PAIR.turn }];
  const r = Math.max(MIN_RADIUS, ((n - 1) * SPACING) / MAX_SPAN), span = ((n - 1) * SPACING) / r;
  const raw = Array.from({ length: n }, (_, i) => { const phi = -span / 2 + (i * span) / (n - 1); return { phi, x: r * Math.sin(phi), z: -r * Math.cos(phi) }; });
  const mid = raw.reduce((s, p) => s + p.z, 0) / n; // the group's middle where the single avatar used to stand
  return raw.map((p) => ({ x: p.x, z: p.z - mid, yaw: -p.phi * TURN_SHARE }));
}

/** Who of a large group stands on the stage, so an ordinary laptop keeps up: whoever talks comes up, for the one who has been quiet longest. ids: all others, as they came; spoke: id -> a number that grows. */
export function pickFront(ids, front, { speaker = null, spoke = new Map(), most }) {
  if (ids.length <= most) return [...ids];
  const up = front.filter((id) => ids.includes(id)).slice(0, most);
  for (const id of ids) if (up.length < most && !up.includes(id)) up.push(id);
  if (ids.includes(speaker) && !up.includes(speaker)) {
    const quietest = up.reduce((a, b) => ((spoke.get(b) ?? 0) < (spoke.get(a) ?? 0) ? b : a));
    up[up.indexOf(quietest)] = speaker;
  }
  return up.sort(byArrival);
}

/**
 * Where the pet of number i of n people belongs, as pets/follow.js besides() reads it. Two in a wide picture have theirs on the outside; on a narrow one,
 * and in a group, a pet stands before its owner.
 */
export function petSpot(i, n, tall = false) {
  if (n === 2 && !tall) return { side: i ? 1 : -1, gap: 0.62, ahead: 0.2 };
  const x = placeAll(n)[i].x;
  return n === 2 ? { side: i ? 1 : -1, gap: 0.2, ahead: 0.62 } : { side: x > 0.05 ? 1 : -1, gap: 0.24, ahead: 0.55 };
}

/** The same while someone sits (world/sitting.js): beside its owner, on the side away from the others, so not in the fire or on the table between them. */
export function petAside(i, places) {
  const p = places[i], x = places.reduce((t, o) => t + p.x - o.x, 0), z = places.reduce((t, o) => t + p.z - o.z, 0);
  return { side: x * Math.cos(p.yaw) - z * Math.sin(p.yaw) >= 0 ? 1 : -1, gap: 0.68, ahead: 0.35 };
}

/** Where the camera stands to see n people from the knees up: { target: [x, y, z], position: [x, y, z] }. */
export function frameFor(n) {
  const places = placeAll(n), width = Math.max(...places.map((p) => Math.abs(p.x)));
  const back = Math.max(3.3, 2.4 + width * 2.3);
  return { target: [0, 1.2, 0], position: [0, 1.42 + 0.06 * Math.max(0, n - 2), back] };
}

/** Upright on a phone the picture is narrow, and whoever sits down leaves its middle: how far it moves aside (x) and back (z) so that both are in it from shoulder to shoulder. half: half the picture's width one metre before the camera; back: how far the camera is. */
export function keepBoth(places, half, back) {
  const xs = places.map((p) => p.x), left = Math.min(...xs) - 0.42, right = Math.max(...xs) + 0.42, near = Math.max(...places.map((p) => p.z));
  return { x: (left + right) / 2, z: Math.max(0, (right - left) / 2 / half + near - back) };
}

/** -1 (left) .. 1 (right): from which side a voice of someone standing at x is played, for the places of n people. */
export function panFor(x, n) {
  if (n <= 1) return 0;
  const width = Math.max(...placeAll(n).map((p) => Math.abs(p.x)), 0.1);
  return Math.max(-1, Math.min(1, (x / width) * 0.8)); // never fully in one ear
}

/**
 * Who is talking. Speaking comes and goes between words (a microphone's loudness, the lips' frames), so someone counts as talking until
 * `release` seconds after their last sound. Of those talking, the one who began last is the speaker (people turn to a new voice). After
 * everyone falls silent the last speaker stays looked at for `hold` seconds.
 */
export function createFocus({ release = 0.6, hold = 2.5 } = {}) {
  const heard = new Map(); // id -> { last: time of the last sound, since: when this stretch of talking began }
  let speaker = null, previous = null, quietSince = null;
  return {
    /** speaking: Map or entries of id -> boolean, now in seconds. Returns { speaker, previous }. */
    update(speaking, now) {
      const ids = new Set();
      for (const [id, on] of speaking) {
        ids.add(id);
        const h = heard.get(id);
        if (on) { if (!h || now - h.last > release) heard.set(id, { last: now, since: now }); else h.last = now; }
      }
      for (const id of heard.keys()) if (!ids.has(id)) heard.delete(id); // gone from the room
      let best = null;
      for (const [id, h] of heard) if (now - h.last <= release && (!best || h.since > best.since)) best = { id, since: h.since };
      if (best) {
        if (best.id !== speaker) { if (speaker && ids.has(speaker)) previous = speaker; speaker = best.id; }
        quietSince = null;
      } else if (speaker) {
        quietSince ??= now;
        if (now - quietSince > hold || !ids.has(speaker)) { if (ids.has(speaker)) previous = speaker; speaker = null; quietSince = null; }
      }
      if (previous && !ids.has(previous)) previous = null;
      return { speaker, previous };
    },
    get speaker() { return speaker; },
    reset() { heard.clear(); speaker = previous = quietSince = null; },
  };
}

/**
 * Where each one looks: id -> the id they look at, or null (ahead, toward the middle of the group). ids: everyone on the stage, ours
 * included. Two always look at each other, as before. In a group, with a speaker, all others look at them, and the speaker looks at whoever
 * talked before (or ahead, toward the middle).
 */
export function looksFor(ids, { speaker = null, previous = null } = {}) {
  const out = new Map();
  for (const id of ids) {
    if (ids.length === 2) out.set(id, ids.find((x) => x !== id)); // two: always each other
    else if (speaker && ids.includes(speaker)) out.set(id, id !== speaker ? speaker : previous && previous !== speaker && ids.includes(previous) ? previous : null);
    else out.set(id, null);
  }
  return out;
}

/** A name someone typed, as shown to others: plain text, one line, at most 24 characters; '' when there is none. */
export function cleanName(text) {
  return typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '';
}

/** How someone is called on this page: their name, or "Guest 7" from the room server's id (the same number on every page). */
export function labelFor(id, name) {
  const n = cleanName(name);
  if (n) return n;
  const m = /(\d+)$/.exec(String(id ?? ''));
  return m ? `Guest ${m[1]}` : 'Guest';
}
