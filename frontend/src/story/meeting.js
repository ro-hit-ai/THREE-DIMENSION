// Meeting Noor (docs/STORY.md, "A scene one plays"): nothing is told that one could do, see or hear. He comes closer while we are quiet and shies when we are not; then what becomes of him
// is decided by what we do: hold the lamp out, blow the whistle, open the car, make way. Only the rules, no DOM and no three.js, so the tests play it.

export const WAY = 9, SHY = 2.4; // metres he comes out of the dark; how far he backs off at most
export const FAST = 0.45; // from here on we are too quick for him: widths of the picture a second
const QUIET = 0.9; // seconds of quiet before he dares
const COMES = 0.95, BACKS = 1.7; // metres a second
const HOLDS = 1.1, FALLS = 0.7; // seconds until something held is done; until it is back
export const LIPS = 0.6; // so far up the whistle is at the lips
export const READY = 9; // seconds it stays there, with the microphone on
export const FADE = 100, LEAST = 0.42; // seconds in which his light gets weak, and how weak at most: there is no time limit
const USED = 40; // seconds after which he is used to us and shies less; after half as many more nothing scares him, so everybody gets there
const LOST = 8, STUCK = 22; // seconds of nothing until there is a hint

/** How long a line is there to be read, seconds. */
export const readFor = (text) => Math.max(2.6, 1.2 + text.length * 0.062);

/**
 * @param words { shy: a line, here: [lines], still, lost, short: hints } (lastCircus.js heard); a line: { by, text }
 * @param onHere () he has come; onWish (id) something was held to its end; onSound (name); onReach () the whistle is at the lips: now the microphone may be asked for
 */
export function createMeeting({ words, onHere = () => {}, onWish = () => {}, onSound = () => {}, onReach = () => {} }) {
  let left = WAY, nerve = 0, speed = 0, quiet = 0, time = 0, state = 'comes', back = 0, shied = 0, dares = true, here = false, decided = null;
  let held = null, since = 0, idle = 0, lips = 0, mic = 'unasked', line = null, shown = 0, hint = ''; const lines = [], p = {}, wish = { me: null, them: null }; // mic: unasked, asked, on, off
  const say = (l) => { lines.push(l); };
  const start = (id) => { p[id] ??= 0; };
  function done(id) { if (held === id) held = null; wish.me = id; onWish(id); }
  return {
    get left() { return left; }, get state() { return state; }, get here() { return here; }, get shied() { return shied; }, get nerve() { return nerve; }, get held() { return held; }, get mic() { return mic; }, get decided() { return decided; }, get wish() { return wish; },
    /** 1: strong … LEAST. */
    get light() { return 1 - (1 - LEAST) * Math.min(1, time / FADE); },
    /** How far each thing is done, 0 to 1; what the other one wants shows itself too. */
    far(id) { return Math.max(p[id] ?? 0, wish.them === id ? 0.45 : 0); },
    /** What is said, and what helps: { by, text } or null; a line passes by itself. */
    get line() { return line; }, get hint() { return hint; },
    /** We moved: so many widths of the picture in a second, now. */
    stir(v) { if (Number.isFinite(v)) speed = Math.max(speed, Math.min(4, v)); },
    /** The other one has him already: he comes to us too, whatever we do. */
    hurry() { if (!here) time = Math.max(time, USED * 1.5 + 0.01); },
    press(id) { if (!here || decided || held === id) return; start(id); held = id; since = 0; idle = 0; hint = ''; onSound(id); },
    release() { if (held && since < 0.45 && (p[held] ?? 0) < 1 && !(held === 'call' && lips > 0)) hint = words.short; held = null; },
    /** What became of the question for the microphone: whether it is on. */
    ears(on) { mic = on ? 'on' : 'off'; hint = on ? words.blow : words.noears; if (on) lips = READY; },
    /** Somebody blows: it has been heard. */
    blown() { if (here && !decided && (p.call ?? 0) >= LIPS - 0.01) { p.call = 1; done('call'); } },
    them(id) { wish.them = id ?? null; },
    decide(id) { decided = id; held = null; hint = ''; line = null; lines.length = 0; for (const k of Object.keys(p)) if (k !== id) p[k] = 0; p[id] = 1; },
    /** The things are out of reach again (nobody blew, or the story goes on). */
    get listens() { return mic === 'on' && lips > 0 && !decided; },
    tick(dt) {
      time += dt; const v = speed; speed *= Math.exp(-6 * dt); if (speed < 0.01) speed = 0; quiet = v > FAST * 0.5 ? 0 : quiet + dt;
      if (!here) {
        const used = time > USED * 1.5 ? 0 : time > USED ? 0.5 : 1; nerve = Math.max(0, Math.min(1, nerve + (v > FAST ? 5 * used * (v - FAST) : -0.45) * dt)); if (!used) nerve = 0;
        if (nerve < 0.3) dares = true; if (nerve > 0.4 && dares && left < WAY) { dares = false; state = 'backs'; back = Math.min(WAY, left + SHY / (1 + 0.5 * shied)); shied++; onSound('shies'); if (shied === 1) say(words.shy); else hint = words.still; }
        if (state === 'backs') { left = Math.min(back, left + BACKS * dt); if (left >= back) state = 'waits'; } else if ((quiet > QUIET && nerve < 0.3) || !used) { state = 'comes'; left = Math.max(0, left - COMES * (left < 1.5 ? 0.6 : 1) * dt); } else if (state === 'comes' && v > FAST * 0.5) state = 'waits';
        if (time > STUCK && left > 5 && !hint) hint = words.still;
        if (left === 0) { here = true; state = 'here'; hint = ''; idle = 0; for (const l of words.here) say(l); onSound('breath'); onHere(); }
      } else if (!decided) {
        since += dt; if (lips > 0 && mic === 'on') { lips -= dt; if (lips <= 0) { mic = 'unasked'; hint = words.short; } }
        for (const id of Object.keys(p)) {
          const top = id === 'call' && mic !== 'off' ? LIPS : 1, stays = wish.me === id || (id === 'call' && (mic === 'on' || mic === 'asked')), was = p[id];
          if (held === id) p[id] = Math.min(Math.max(top, was), was + dt / HOLDS); else if (!stays) p[id] = Math.max(0, was - dt / FALLS);
          if (id === 'call' && held === id && p[id] >= LIPS && mic === 'unasked') { mic = 'asked'; onReach(); }
          if (p[id] >= 1 && was < 1) done(id);
        }
        idle = held || lips > 0 || line || lines.length || wish.me ? 0 : idle + dt; if (idle > LOST && !hint) hint = words.lost;
      }
      if (line && (shown -= dt) <= 0) line = null; if (!line && lines.length) { line = lines.shift(); shown = readFor(line.text); }
    },
  };
}

/** Whether somebody blows, from how loud the microphone is (0 to 1), many times a second: a rush that stands well over the room for a while. A knock is too short, a loud room is the floor itself. */
export function createBlow({ least = 0.05, long = 0.35 } = {}) {
  let floor = null, on = 0, first = 0;
  return {
    /** -> { much: 0 to 1 for the picture, blown } */
    hear(loud, dt) {
      if (floor === null) floor = Math.min(loud, 0.2); first += dt; const over = loud > Math.max(least, floor * 3.2);
      floor += (loud - floor) * Math.min(1, dt * (loud < floor ? 6 : over ? 0.04 : 0.8)); if (first < 0.25) return { much: 0, blown: false }; // it clicks when it comes on
      on = over ? on + dt : Math.max(0, on - 3 * dt); return { much: Math.min(1, on / long), blown: on >= long };
    },
  };
}
