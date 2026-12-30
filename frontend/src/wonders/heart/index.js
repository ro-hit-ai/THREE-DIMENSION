// The page of the Heartbeat Door (docs/HEARTBEAT_DOOR.md): three doors that open to a calm heart, two passages in which the dark comes after one as fast as the heart beats. The pulse is read from a fingertip on the camera (pulse.js), on this device, or made up from how one breathes with the ring. Rules in night.js, the picture in place.js.
import '../../story/story.css';
import './heart.css';
import { DATE_PLACES } from '../../party.js';
import { whyNoCamera } from '../../mirror/follow.js';
import { createStorySound } from '../../story/sound.js';
import { DOORS, HALL, breathAt, createHeart, createNight } from './night.js';
import { heartPlace } from './place.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
const AT = ['An old house. This door has no lock. It listens, and opens only to a quiet heart.', 'You are through. This door has heard you run. Let your heart come down again.', 'The last door. The dark is right behind you, and here it waits. Only be calm.'], IN = ['', 'Something put out the lamp behind you. It walks as fast as your heart beats. Go, but do not hurry.', 'It is nearer now, and it knows your pace. Stand still when your heart runs, and it falls back.'];
const SLOW = 18, LOST = 1.4, HOLDS = 4; // seconds until we say what may help the reading; until a lifted finger stops the story; that the last pulse still counts

/** o: { stage, getAvatar, place (name), reducedMotion, onEnter, onOut } */
export function initHeart(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, heart = createHeart(), held = new Set(); let on = false, set = null, body = null, night = null, eye = null, asking = 0, read = null, seen = 0, off = 0, tries = 0, breath = false, walk = false, beat = 0, since = 1, clock = 0, far = 60, close = 0, told = '', wall = 0;
  DATE_PLACES.heart = { real: (options) => (set = heartPlace(options)) };
  const sound = createStorySound(), says = el('p'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low heart-card' }, says, does), note = el('p', { className: 'story-help', hidden: true }), nth = el('span', { className: 'heart-nth' }), loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'); for (const x of [says, note]) x.setAttribute('role', 'status');
  const hold = (text, begin, end) => { const b = button(text, () => {}, 'heart-hold'); b.addEventListener('pointerdown', (e) => { begin(); b.setPointerCapture?.(e.pointerId); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(t, end); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b; };
  const breathe = hold('Hold to breathe in', () => { breath = true; }, () => { breath = false; }), go = hold('Hold to walk', () => { walk = true; }, () => { walk = false; }), own = button('Use my real heartbeat', () => (eye || asking ? shut() : openEye()), 'story-out'), line = el('canvas', { width: 180, height: 48 }), number = el('strong'), what = el('small'), chip = el('div', { className: 'heart-chip' }, line, el('span', {}, number, what)), guide = el('p', { className: 'heart-guide' }); line.setAttribute('aria-hidden', 'true'); guide.setAttribute('aria-hidden', 'true');
  const veil = el('div', { className: 'heart-veil' }), root = el('section', { id: 'heart', hidden: true }, veil, el('header', {}, el('h2', { textContent: 'The Heartbeat Door' }), nth, loud, out), chip, el('div', { className: 'heart-low' }, note, guide, card, breathe, go, own)); root.setAttribute('aria-label', 'The Heartbeat Door'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { if (words === told) return; told = words; note.textContent = words; note.hidden = !words; }, say = (words, ...buttons) => { says.textContent = words; does.replaceChildren(...buttons); };

  // ---- the night ----
  const events = {
    door(n) { walk = false; say(AT[n]); tell(''); sound.play('lamp'); shown(); }, opening(n) { set.open(); sound.play('hinge'); sound.play('light'); tell(''); say(n + 1 < DOORS ? 'It has heard you. It opens.' : 'The last door opens, without a sound.'); shown(); },
    hall(n) { set.hall(n); close = 0; say(IN[n]); tell(''); shown(); }, caught() { walk = false; sound.play('breath'); say('The dark goes through you. It is only cold. A lamp comes on again.'); shown(); },
    end() { set.end(true); getAvatar().setWalk?.(0); sound.play('free'); say('Nobody was after you. Everyone who came through here has left a light that beats as their heart did. Yours hangs here now.', button('Play again', () => start(), 'primary'), button('Leave', () => { leave(); o.onOut?.(); })); tell(''); shown(); does.firstChild.focus({ preventScroll: true }); },
  };
  function start() { night = createNight({ heart, on: events }); set.end(false); set.hall(0); close = 1; clock = 0; tries = 0; breath = walk = false; dress(); say(AT[0]); tell(''); shown(); }
  function shown() { if (!on || !night) return; const p = night.phase; nth.textContent = p === 'end' ? '' : `Door ${Math.min(DOORS, night.n + 1)} of ${DOORS}`; breathe.hidden = !!eye || p !== 'door'; go.hidden = p !== 'hall'; own.hidden = p === 'end' && !eye; own.textContent = asking ? 'Getting ready…' : eye ? 'Stop the camera' : 'Use my real heartbeat'; guide.hidden = p !== 'door'; chip.hidden = p === 'end' && !eye; }

  // ---- one's own pulse ----
  async function openEye() {
    const mine = ++asking; shown(); tell('Your browser asks for the camera. The picture stays on this device, and nothing of your pulse is kept.');
    try { const { openFinger } = await import('./camera.js'); if (asking !== mine) return; const e = await openFinger({ onRead(r) { if (eye !== e && eye) return; read = r; if (r.bpm) { heart.read(r.bpm, performance.now() / 1000); seen = performance.now(); } }, onEnd() { if (on) { shut(); tell('The camera went away. Breathe with the ring instead.'); } } }); if (asking !== mine || !on) { e.stop(); return; } eye = e; asking = 0; heart.forget(); read = null; seen = -Infinity; off = 0; tries = 0; shown(); tell(`Lay a fingertip over the ${e.lamp ? 'back camera and its lamp' : 'camera, in good light'}, without pressing. If it gets warm, take it off. This is play, not a medical measurement.`); } catch (e) { if (asking !== mine) return; asking = 0; shown(); const why = whyNoCamera(e); tell(`${why === 'denied' ? 'The camera was not allowed.' : why === 'busy' ? 'Another app has the camera.' : 'No camera here.'} Breathe with the ring instead: it does the same.`); }
  }
  function shut() { asking = 0; const was = !!eye; eye?.stop(); eye = null; read = null; heart.forget(); if (night) night.held = false; shown(); tell(was ? 'The camera is off. Breathe with the ring instead.' : ''); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden || !on) return; walk = breath = false; held.clear(); if (eye || asking) shut(); });
  /** With the camera: what the finger does, and what we say to it. */
  function follow(dt) {
    if (!read) return; if (!read.finger) { off += dt; tries = 0; if (off > LOST) { night.held = night.phase === 'hall'; if (off - dt <= LOST || !told) tell(night.phase === 'hall' ? 'Everything waits. Lay your fingertip over the camera again.' : 'Lay a fingertip over the camera, without pressing.'); } return; }
    off = 0; night.held = false; if (performance.now() - seen > HOLDS * 1000) { heart.read(null); tries += dt; tell(tries > SLOW ? 'No pulse yet. Press less, keep still, warm your finger, or stop the camera and breathe with the ring.' : `Listening for your heart… ${Math.round(100 * Math.min(0.99, read.filled))}%`); } else if (/^(Listening|No pulse|Lay|Everything)/.test(told)) { tries = 0; tell(''); }
  }
  const g = line.getContext('2d'); let trace = [];
  function draw(dt) {
    if ((wall += dt) < 0.05) return; wall = 0; const fresh = eye ? read?.wave ?? [] : (trace.push(Math.exp(-((since - 0.08) ** 2) / 0.0012) - 0.35 * Math.exp(-((since - 0.16) ** 2) / 0.002) + 0.25 * Math.exp(-((since - 0.34) ** 2) / 0.006)), trace.length > 90 && trace.shift(), trace); g.clearRect(0, 0, 180, 48); const n = fresh.length; if (n > 8) { let low = Infinity, high = -Infinity; for (const x of fresh) { low = Math.min(low, x); high = Math.max(high, x); } const up = eye ? -1 : 1, k = 38 / (high - low || 1); g.strokeStyle = '#ff9a7a'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < n; i++) { const y = (fresh[i] - low) * k; g.lineTo((i / (n - 1)) * 176 + 2, up > 0 ? 43 - y : 5 + y); } g.stroke(); }
    const has = !eye || heart.reads; number.textContent = has ? String(Math.round(heart.bpm)) : '–'; what.textContent = eye ? (has ? 'your pulse' : 'no pulse yet') : 'made-up pulse';
  }

  // ---- the picture ----
  const T = () => Math.tan((camera.fov * Math.PI) / 360);
  function aim() { const tall = camera.aspect < 0.8, aside = innerHeight <= 520 && innerWidth >= 700, k = close * close * (3 - 2 * close), low = aside ? 0 : tall ? 0.42 : 0.25, x = aside ? 0.55 : 0; Object.assign(controls, { minDistance: 0.3, maxDistance: 60 }); if (set.ended) { camera.position.set(0.25 + x, 1.55, Math.max(2.7, 0.95 / (T() * camera.aspect))); controls.target.set(0.25 + x, 1.72 - low * 1.4, -2); return; }
    const near = Math.max(0.78 / (T() * camera.aspect), 0.95 / T()) - 1.15, z = 3.1 + (near - 3.1) * k; camera.position.set(0.12 + (0.0 - 0.12) * k + x * k, 1.75 - 0.1 * k, z); controls.target.set(x * k, 1.3 + 0.3 * k - low * (0.7 + 0.3 * k), -2 + 0.85 * k); }
  function dress() { body = getAvatar(); body.setSit?.(null); body.object3d.visible = true; body.object3d.rotation.set(0, Math.PI, 0); }
  function enter() { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('heart'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; heart.forget(); trace = []; showSound(); start(); aim(); }
  function leave() { if (!on) return; on = false; asking = 0; eye?.stop(); eye = null; read = null; heart.forget(); sound.stop(); held.clear(); walk = breath = false; night = null; root.hidden = true; document.body.classList.remove('in-world', 'in-story'); const a = getAvatar(); a.setWalk?.(0); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); stage.resetView(); }
  addEventListener('keydown', (e) => { if (!on || e.altKey || e.ctrlKey || e.metaKey || !['Space', 'ArrowUp', 'KeyW', 'Enter'].includes(e.code)) return; const b = e.target.closest?.('button, a'); if (b && b !== breathe && b !== go && ['Space', 'Enter'].includes(e.code)) return; e.preventDefault(); held.add(e.code); }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => { held.clear(); walk = breath = false; });
  if (import.meta.env?.DEV) globalThis.__heart = { enter, heart, night: () => night, set: () => set, breathe: (x) => { breath = x; }, walk: (x) => { walk = x; }, ring: () => breathAt(clock), events, look: () => ({ on, eye: !!eye, phase: night?.phase, n: night?.n, full: +(night?.full ?? 0).toFixed(2), s: +(night?.s ?? 0).toFixed(1), bpm: Math.round(heart.bpm), reads: heart.reads, finger: read?.finger ?? null, says: says.textContent, note: note.hidden ? '' : note.textContent }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set || !night) return; if (body !== getAvatar()) dress(); clock += dt; const p = night.phase, ring = breathAt(clock), press = held.size > 0; if (eye) follow(dt); else heart.tick(dt, { walks: night.walks, fear: night.near, breath: p === 'door' ? breath || press : null, ring }); night.tick(dt, { walk: walk || press }); if (!night) return;
      since += dt; beat += (dt * heart.bpm) / 60; if (beat >= 1) { beat %= 1; since = 0; if (!eye || heart.reads) if (night.phase === 'hall' || night.phase === 'door' || night.phase === 'end') sound.play('beat'); }
      const now = night.phase, hall = now === 'hall' || now === 'caught', wide = now === 'opening'; close += ((hall && night.s < HALL - 3 ? 0 : 1) - close) * (1 - Math.exp(-2.2 * dt)); set.walk(hall ? night.s : HALL, hall ? (now === 'caught' ? night.s + 4 : night.dark) : night.n === 0 ? HALL - 20 : HALL - 5.5); set.ring({ full: wide ? 1 : night.full, size: ring.size, asks: now === 'door', beat: Math.exp(-since * 5) });
      const goes = night.walks ? 1.2 : 0; body.setWalk?.(goes); const x = set.ended ? -0.3 : -0.5 * close; body.object3d.position.set(x, 0, wide ? 0 : 0); const turn = body.object3d.rotation; turn.y += ((set.ended ? Math.PI * 0.62 : Math.PI) - turn.y) * (1 - Math.exp(-3 * dt));
      veil.style.opacity = String(now === 'caught' ? 1 : hall ? night.near ** 1.6 : 0); guide.textContent = ring.in ? 'Breathe in…' : 'and slowly out…'; guide.style.opacity = String(0.55 + 0.45 * (ring.in ? ring.size : 1 - ring.size)); breathe.classList.toggle('now', ring.in); breathe.textContent = ring.in ? 'Hold to breathe in' : 'Let go, breathe out'; sound.tick(dt, now === 'end' ? 'dawn' : 'below', hall ? 0.5 : 0.8); draw(dt); aim();
    },
    late() {},
  };
}
