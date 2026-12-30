// The page of the Second Shadow (docs/SECOND_SHADOW.md): one's shadow copies one, comes loose, points at hidden things, and has to be caught. One's own before the camera, or the avatar's without one. Rules in tale.js, the outline in outline.js, the picture in place.js.
import * as THREE from 'three';
import '../../story/story.css';
import './shadow.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { middleOf } from '../gravity/hairFall.js';
import { avatarFilm, outlineFilm } from './film.js';
import { W, overlap } from './outline.js';
import { HOME, WALL, shadowPlace } from './place.js';
import { ROUNDS, SPOTS, THINGS, createTale } from './tale.js';

const MOVES = [['Wave', 'wave'], ['Bow', 'bow'], ['Cheer', 'success']], HELP = 13, CLIP = 3.2, STEP = 1 / 12, AWAY = 5, SHADE = 1.13; // seconds until one is helped; of the film it does again; between two pictures of it; to step out of the picture
const SAYS = { late: 'It has stopped copying you. It does what you did, whenever it likes.', tall: 'There it goes again. It has made itself tall, and it is rather proud of it.', ceiling: 'Now it stands on the ceiling, as if that were nothing.' };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };

/** o: { stage, getAvatar, place (name), reducedMotion, onEnter, onOut } */
export function initShadow(o) {
  const { stage, getAvatar } = o, { camera, controls, scene, renderer } = stage; let on = false, set = null, body = null, tale = null, eye = null, asking = 0, asked = null, out = null, film = null, own = null, idle = 0, helped = false, clip = 0, told = 0, mask = null, freeze = null, still = null, count = 0, step = '';
  DATE_PLACES.shadow = { real: (options) => (set = shadowPlace(options)) };
  const sound = createStorySound(), says = el('p'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low shadow-card' }, says, does), note = el('p', { className: 'story-help', hidden: true }), nth = el('span', { className: 'shadow-nth' }), loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), leaveBtn = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out');
  const moves = el('div', { className: 'shadow-moves' }, ...MOVES.map(([text, name]) => button(text, () => { getAvatar().play?.(name); tale?.did(); idle = 0; }, 'story-out'))), eyeBtn = button('Use my own shadow', () => (eye || asking ? shutEye() : openEye()), 'story-out'), again = button('Step out again', () => begin(), 'story-out'), ways = el('div', { className: 'shadow-ways' }, eyeBtn, again); moves.setAttribute('role', 'group'); moves.setAttribute('aria-label', 'Move, and your shadow moves with you');
  const marks = el('div', { className: 'shadow-marks' }), marked = THINGS.map((t) => { const b = button('', () => pick(t), 'shadow-mark'); b.setAttribute('aria-label', t.name[0].toUpperCase() + t.name.slice(1)); marks.append(b); return { t, b }; }), grab = button('', () => take(), 'shadow-grab'); grab.append(el('span', { textContent: 'Catch it' })); marks.append(grab);
  const root = el('section', { id: 'shadow', hidden: true }, marks, el('header', {}, el('h2', { textContent: 'The Second Shadow' }), nth, loud, leaveBtn), el('div', { className: 'shadow-low' }, note, card, moves, ways)); for (const x of [says, note]) x.setAttribute('role', 'status'); root.setAttribute('aria-label', 'The Second Shadow'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; }, say = (words, ...buttons) => { says.textContent = words; does.replaceChildren(...buttons); idle = 0; helped = false; };
  const frames = () => (eye ? out : own);

  // ---- the tale ----
  const events = {
    loose(trick) { frames().film && (clip = 0); say(SAYS[trick]); tell(''); sound.play('breath'); Object.assign(set.want, { eyes: 1, sway: trick === 'tall' ? 1 : 0.25 }, trick === 'late' ? { x: HOME, w: -SHADE } : trick === 'tall' ? { w: 0.86, h: 1.42 } : { y: 3.12, h: -0.98, w: 0.98 }); shown(); },
    points(t) { still = eye ? calmest(out.film) : null; Object.assign(set.want, { x: HOME - 0.12, y: 0, w: SHADE, h: SHADE, lean: 0, sway: 0.15 }); set.point(t.at, eye ? 0.4 : 0.27); say('It points at something on the wall. What does it want you to see?'); shown(); },
    found(t) { set.lit(t.id); set.point(null); say(t.found); tell(''); sound.play('find'); if (t.id === 'bell') sound.play('spark'); shown(); },
    runs() { say(eye ? 'Now it runs! Touch it while it stands still, or stand just as it stands.' : 'Now it runs! Touch it while it stands still.'); flee(); shown(); }, slips() { sound.play('spark'); tell('It slipped through your fingers!'); flee(); },
    caught(round) { sound.play('light'); tell(''); say(round + 1 < ROUNDS ? 'Caught! It sighs, and lies down at your feet again. For now.' : 'Caught, for the third time. It takes your hand.'); calmDown(); shown(); },
    copies() { say(eye ? 'It copies you again. Move, and watch it well.' : 'It copies you again. Move, and watch it well.'); shown(); }, end() { sound.play('free'); getAvatar().play?.('bow'); say('From tonight on it is yours by its own choice. But now and then, when you are not looking, it waves.', button('Play again', () => start(), 'primary'), button('Leave', () => { leave(); o.onOut?.(); })); shown(); does.firstChild.focus({ preventScroll: true }); },
  };
  const home = () => (eye ? 0.1 : HOME);
  function calmDown() { set.point(null); freeze = null; Object.assign(set.want, { x: home(), y: 0, w: SHADE, h: SHADE, lean: 0, eyes: 0, sway: 0, much: 1 }); }
  function flee() { const [x, y, k] = SPOTS[tale.spot]; set.point(null); freeze = null; if (eye) { const f = out.film.before((0.2 + 0.6 * Math.random()) * out.film.long); freeze = f ? { f, mask: Uint8Array.from(f.mask ?? []), dx: x > 0 ? 0.1 : -0.1 } : null; } Object.assign(set.want, eye ? { x: home() + (x > 0 ? 0.1 : -0.1) * 2 * SHADE, y: 0, w: SHADE, h: SHADE, lean: 0, eyes: 1, sway: 0 } : { x: home() + x, y, w: k, h: k, lean: 0, eyes: 1, sway: 0.4 }); }
  function start() { set.own(!!eye); tale = createTale({ on: events }); set.dim(); calmDown(); told = 0; (own.film.clear(), out.film.clear()); say(eye ? 'This is your own shadow. Move about: lift your arms, lean, turn. It copies you.' : 'A lantern, a wall, and your shadow. Move, and it moves with you.'); tell(''); shown(); }
  function pick(t) { const r = tale?.pick(t.id); if (r === 'no') { set.shake(t.id); sound.play('tick'); tell(`It shakes its head. Not ${t.name}.`); set.want.lean = 0.12; setTimeout(() => { if (on && tale?.points) set.want.lean = 0; }, 260); } }
  function take() { const r = tale?.grab(); if (r === 'missed') { sound.play('tick'); tell('Too soon. Wait until it stands still.'); } }
  function shown() {
    if (!on) return; const learning = step !== '', p = tale?.phase; nth.textContent = p && p !== 'end' ? `${tale.round + 1} of ${ROUNDS}` : ''; moves.hidden = !!eye || learning || p !== 'copy'; for (const { t, b } of marked) b.hidden = learning || !tale?.points || tale.found.includes(t.id); grab.hidden = learning || p !== 'run'; ways.hidden = p === 'end'; again.hidden = !eye || learning; eyeBtn.textContent = asking ? 'Getting ready…' : eye ? 'Stop the camera' : 'Use my own shadow';
  }

  /** Of the camera's pictures the one with the arms nearest to the body: it points with an arm of its own. */
  function calmest(f) { let best = null, least = Infinity; for (const x of f.all) { if (!x?.mask || Math.abs(x.head[0] - 0.5) > 0.17) continue; let wide = 0; for (let i = 0; i < x.mask.length; i++) if (x.mask[i] > 127) wide += Math.abs((i % W) / W - x.head[0]) ** 2; if (wide < least) { least = wide; best = x; } } return best; }

  // ---- one's own shadow ----
  async function openEye() {
    const mine = ++asking; shown(); tell('Your browser asks for the camera. The picture stays on this device.');
    try {
      const { openCamera } = await import('./camera.js'); if (asking !== mine) return;
      const e = await openCamera({ onLearn: learned, onRead: read, onEnd: () => { if (on) { shutEye(); tell('The camera went away. Your avatar\'s shadow plays on.'); } } }); if (asking !== mine || !on) { e.stop(); return; } eye = e; asking = 0; begin();
    } catch (e) { if (asking !== mine) return; asking = 0; console.warn('shadow: camera', e?.message ?? e); shown(); tell('No camera here, or it is not allowed. Your avatar\'s shadow plays instead.'); }
  }
  /** First the room without anybody. */
  function begin() { if (!eye) return; step = 'out'; count = AWAY; mask = null; set.want.much = 0; set.point(null); body.object3d.visible = false; tell(''); say(`Put the device down so that it stands still, and step out of the picture. ${AWAY}…`); shown(); }
  function learned(r) { if (step !== 'learn') return; if (r === 'moved') tell('The picture still moves. Is everyone out of it, and does the device stand still?'); else if (r === 'ready') { step = 'in'; tell(''); say('Good. Now come back, and stand where the camera sees your head and arms.'); sound.play('light'); shown(); } }
  function read(r, dt) {
    if (step === 'out' || step === 'learn' || !on) return; mask = r.mask; asked = r;
    if (step === 'in') { if (r.head && r.much > 0.06 && !r.moved) { if ((told += dt) > 0.6) { step = ''; told = 0; set.want.much = 1; start(); } } else told = 0; return; }
    if (r.moved) { if ((told += dt) > 2) { tell('The camera or the light has moved. Press "Step out again" when it stands still.'); told = 0; } } else told = 0;
    const f = out.film, was = f.long; out.put(r.mask, r.head, dt, tale?.phase === 'copy'); if (f.long !== was || tale?.phase === 'copy') { const n = f.before(0); if (n) n.mask = Uint8Array.from(r.mask); }
  }
  function shutEye() { asking = 0; const was = !!eye; eye?.stop(); eye = null; mask = asked = null; step = ''; if (body) body.object3d.visible = true; if (on && was) start(); shown(); if (!was) tell(''); }
  document.addEventListener('visibilitychange', () => { if (document.hidden && on && (eye || asking)) { shutEye(); tell('The camera is off. Press "Use my own shadow" to go on with yours.'); } });

  // ---- the picture ----
  const v = new THREE.Vector3(), T = () => Math.tan((camera.fov * Math.PI) / 360); let head = new THREE.Vector3();
  function aim() { const tall = camera.aspect < 0.8, aside = innerHeight <= 520 && innerWidth >= 700 ? 0.95 : 0, low = tall ? 0.72 : aside ? 0.1 : 0.62, away = Math.max(1.42 / (T() * camera.aspect), (aside ? 1.75 : 2.1) / T()) + WALL; Object.assign(controls, { minDistance: 0.5, maxDistance: 60 }); controls.target.set(aside, 1.5 - low, WALL); camera.position.set(aside, 1.62 - low, away); }
  function put(b, x, y) { v.set(x, y, WALL + 0.05).project(camera); const r = renderer.domElement.getBoundingClientRect(); b.style.translate = `calc(${(r.left + ((v.x + 1) / 2) * r.width).toFixed(1)}px - 50%) calc(${(r.top + ((1 - v.y) / 2) * r.height).toFixed(1)}px - 50%)`; }
  function dress() { body = getAvatar(); body.setWalk?.(0); body.setSit?.(null); body.object3d.position.set(-0.42, 0, 0); body.object3d.rotation.set(0, 0.12, 0); body.object3d.visible = !eye; }
  function enter() { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('shadow'); controls.enabled = false; own = avatarFilm(); out = outlineFilm(); dress(); aim(); showSound(); start(); }
  function leave() { if (!on) return; on = false; shutEye(); sound.stop(); own.dispose(); out.dispose(); own = out = null; tale = null; root.hidden = true; document.body.classList.remove('in-world', 'in-story'); const a = getAvatar(); body.object3d.visible = a.object3d.visible = true; a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); controls.enabled = true; o.place(null); stage.resetView(); }
  if (import.meta.env?.DEV) globalThis.__shadow = { enter, tale: () => tale, set: () => set, look: () => ({ on, step, eye: !!eye, phase: tale?.phase, round: tale?.round, thing: tale?.thing, says: says.textContent, note: note.hidden ? '' : note.textContent, much: asked?.much ?? null, moved: asked?.moved ?? null }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set) return; if (body !== getAvatar()) dress(); aim(); sound.tick(dt, tale.phase === 'end' ? 'home' : 'ring', 0.8);
      if (step) { if (step === 'out') { const was = Math.ceil(count); count -= dt; if (count <= 0) { step = 'learn'; says.textContent = 'Stay out for a moment. The empty room is being learned…'; eye.learn(); } else if (Math.ceil(count) !== was) says.textContent = says.textContent.replace(/\d…$/, `${Math.ceil(count)}…`); } return; }
      const f = eye ? freeze : null, like = f && mask && tale.rests && f.mask.length ? overlap(mask, f.mask, f.dx) : 0; const was = tale.spot, phase = tale.phase; tale.tick(dt, { seen: eye ? !!asked?.head : null, like }); if (tale.phase === 'run' && phase === 'run' && tale.spot !== was) flee();
      if ((idle += dt) > HELP && !helped) { helped = true; if (tale.phase === 'copy' && !eye) tell('Press Wave, Bow or Cheer.'); else if (tale.points) tell(`Follow its arm. It might be ${THINGS.find((t) => t.id === tale.thing).name}.`); else if (tale.phase === 'run') tell('Watch where it stops, then touch it at once.'); }
    },
    /** After the avatar has moved. */
    late(dt) {
      if (!on || !set || step) return; const live = !eye, p = tale.phase; if (live) { body.object3d.updateMatrixWorld(true); middleOf(body, head); own.shoot(renderer, scene, body, dt, p === 'copy', head); }
      const from = frames(), f = from.film; clip += dt; if (p === 'copy' || p === 'caught' || p === 'end') set.film(from.live); else if (freeze) set.film(freeze.f); else if (tale.points || p === 'found') set.film(eye ? still ?? from.live : from.live); else { const long = Math.min(CLIP, Math.max(STEP, f.long - STEP)), t = (clip * 0.8) % (2 * long), ago = t < long ? long - t : t - long; set.film(f.before(Math.ceil(ago / STEP) * STEP) ?? from.live, f.before(Math.floor(ago / STEP) * STEP) ?? from.live, 1 - ((ago / STEP) % 1)); }
      for (const { t, b } of marked) if (!b.hidden) put(b, ...t.at); if (!grab.hidden) { put(grab, ...set.middle); grab.classList.toggle('still', !!tale.rests); } if (moves.hidden !== (!!eye || p !== 'copy') || grab.hidden !== (p !== 'run') || marked[0].b.hidden === tale.points && !tale.found.includes('clock')) shown();
    },
  };
}
