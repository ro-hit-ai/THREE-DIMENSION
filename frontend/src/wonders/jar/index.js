// The page of the Memory Jar (docs/MEMORY_JAR.md): the jar with every moment one kept, and the inside of each. Photos come from the Magic Mirror (fromMirror.js) or from one's avatar (snap.js); all of it stays on this device (keep.js).
import * as THREE from 'three';
import '../../story/story.css';
import './jar.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { middleOf } from '../gravity/hairFall.js';
import { MOST, createJar, when } from './keep.js';
import { readMoment } from './moment.js';
import { FAR, JAR, jarPlace } from './place.js';
import { WIDE } from './shape.js';
import { listenShake } from './shake.js';
import { snapAvatar } from './snap.js';

const MIRROR = '/magic-mirror.html', POSES = ['wave', 'success', 'wave'], KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }, FROM = [0, 2.1], SIDE = 1.25, NEAR = 0.95, WAY = 2.5; // where one stands at first; how far one can go to the side, near and away
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };

/** o: { stage, getAvatar, place (name), reducedMotion, onEnter, onOut } */
export function initJar(o, jar = createJar()) {
  const { stage, getAvatar } = o, { camera, controls, scene, renderer } = stage, canvas = renderer.domElement, held = new Set(); let on = false, set = null, body = null, list = [], at = -1, visit = 0, busy = false, inside = false, dive = 0, going = null, sure = false, me = { x: 0, z: FROM[1], vx: 0, vz: 0 }, push = null, drag = null, far = 60, taken = 0, from = FROM[1], asked = false, turned = -Infinity, look = { x: 0, y: 0 };
  DATE_PLACES.jar = { real: (options) => (set = jarPlace(options)) };
  const sound = createStorySound(), shake = listenShake(shaken), says = el('p'), sub = el('small'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low jar-card' }, says, sub, does), note = el('p', { className: 'story-help', hidden: true }), nth = el('span', { className: 'jar-nth' }), loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'); note.setAttribute('role', 'status'); says.setAttribute('aria-live', 'polite');
  const before = button('‹', () => choose(at - 1), 'story-out jar-turn'), after = button('›', () => choose(at + 1), 'story-out jar-turn'); before.setAttribute('aria-label', 'The moment before'); after.setAttribute('aria-label', 'The next moment'); const turns = el('div', { className: 'jar-turns' }, before, nth, after);
  const mirror = el('a', { href: MIRROR, className: 'story-out', textContent: 'Magic Mirror' }), mine = button('My avatar, now', snap, 'story-out'), more = el('div', { className: 'jar-more' }, el('span', { textContent: 'Add a moment' }), mirror, mine), shakeBtn = button('Let me shake the phone', async () => { asked = true; tell((await shake.start()) ? 'Now shake the phone to step inside.' : 'The phone does not say when it is shaken. The button does the same.'); draw(); }, 'story-out jar-shake');
  const hold = (text, label, x, z) => { const b = button(text, (e) => { if (e.detail === 0) { me.vx += 1.6 * x; me.vz += 1.6 * z; } }, 'story-out'); b.setAttribute('aria-label', label); b.addEventListener('pointerdown', (e) => { push = [x, z]; b.setPointerCapture?.(e.pointerId); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { push = null; }); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b; };
  const ways = el('div', { className: 'jar-ways', hidden: true }, hold('←', 'Step to the left', -1, 0), hold('↑', 'Step closer', 0, -1), hold('↓', 'Step back', 0, 1), hold('→', 'Step to the right', 1, 0)), low = el('div', { className: 'jar-low' }, note, turns, card, ways, shakeBtn, more), shade = el('div', { className: 'story-shade' }), root = el('section', { id: 'jar', hidden: true }, shade, el('header', {}, el('h2', { textContent: 'The Memory Jar' }), loud, out), low); root.setAttribute('aria-label', 'The Memory Jar'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; }, now = () => list[at] ?? null;

  function draw() {
    if (!on) return; const m = now(), n = list.length; turns.hidden = inside || n < 2; nth.textContent = `${at + 1} of ${n}`; before.disabled = at <= 0; after.disabled = at >= n - 1; ways.hidden = !inside; more.hidden = inside || sure; card.classList.toggle('in', inside); shakeBtn.hidden = inside || !n || !shake.able || !shake.need || shake.on || asked; mine.disabled = busy; mirror.hidden = mine.hidden = n >= MOST; more.firstChild.textContent = n >= MOST ? `The jar is full: ${MOST} moments` : 'Add a moment'; root.classList.toggle('inside', inside);
    if (inside) { says.textContent = when(m.at); sub.textContent = ''; does.replaceChildren(button('Back to the jar', back, 'primary')); }
    else if (!m) { says.textContent = 'The jar is empty.'; sub.textContent = 'Take a photo with the Magic Mirror and press "Keep in the jar", or keep your avatar as it stands here now. A moment becomes small, and 3D.'; does.replaceChildren(); }
    else if (sure) { says.textContent = 'Let this moment go? It is not kept anywhere else.'; sub.textContent = ''; does.replaceChildren(button('Yes, let it go', letGo), button('Keep it', () => { sure = false; draw(); does.firstChild?.focus(); }, 'primary')); }
    else { says.textContent = when(m.at); sub.textContent = m.from === 'mirror' ? 'From the Magic Mirror. Only on this device.' : 'Your avatar. Only on this device.'; const go = button(shake.on ? 'Step inside, or shake' : 'Step inside', step, 'primary'), off = button('Let it go', () => { sure = true; draw(); does.lastChild.focus(); }); go.disabled = off.disabled = busy; does.replaceChildren(go, off); }
  }
  function choose(i) { if (!list.length) { at = -1; set?.choose(null); draw(); return; } at = Math.min(list.length - 1, Math.max(0, i)); sure = false; set.choose(now().id); sound.play('tick'); draw(); }
  async function fill(pick = null) {
    const v = visit, all = await jar.all(), read = []; for (const m of all) { if (v !== visit) break; if (set.has(m.id)) { read.push({ m }); continue; } try { read.push(await readMoment(m, { small: true })); } catch (e) { console.warn('jar: a moment cannot be read', e); } } if (v !== visit) { read.forEach((t) => t.dispose?.()); return; }
    list = read.map((t) => t.m); set.fill(read); choose(pick ? list.findIndex((m) => m.id === pick) : list.length - 1);
  }
  async function snap() {
    if (busy || !on || inside) return; if (list.length >= MOST) return; busy = true; draw(); const v = visit, a = getAvatar(); a.play?.(POSES[taken++ % POSES.length]); tell('Hold still…'); await wait(1.1); if (v !== visit) { busy = false; return; }
    try { a.object3d.updateMatrixWorld(true); const m = await snapAvatar({ renderer, scene, avatar: a, middle: middleOf(a, new THREE.Vector3()), hide: [set.group.getObjectByName('jar'), set.group.getObjectByName('things')].filter(Boolean) }), r = await jar.add(m); if (v !== visit) return; if (r.ok) { sound.play('light'); tell('It is in the jar.'); set.rattle(); await fill(r.id); } else tell(r.why); } catch (e) { console.warn('jar: no picture', e); if (v === visit) tell('The picture could not be taken.'); } finally { busy = false; draw(); }
  }
  async function letGo() { const m = now(); if (busy || !m) return; busy = true; const v = visit, ok = await jar.remove(m.id); busy = false; if (v !== visit) return; sure = false; sound.play('breath'); tell(ok ? 'It is gone.' : 'It could not be let go. Please try again.'); const i = at; await fill(); if (v === visit) choose(Math.min(i, list.length - 1)); does.firstChild?.focus(); }

  // ---- in and out ----
  function shaken() { if (!on || busy || going || performance.now() - turned < 2500) return; // who goes on shaking is not thrown out again
    if (inside) back(); else if (now() && !sure) step(); }
  const wait = (s) => new Promise((ok) => setTimeout(ok, 1000 * s));
  async function step() {
    const m = now(); if (!m || busy || going || inside) return; const v = visit; busy = true; going = 'in'; tell(''); draw(); set.rattle(); sound.play('spark'); let t = null;
    try { [t] = await Promise.all([readMoment(m), wait(o.reducedMotion?.() ? 0.1 : 1.05)]); shade.classList.add('on'); await wait(0.4); if (v !== visit) { t.dispose(); return; } set.enter(t); inside = true; from = m.from === 'avatar' ? Math.min(3.4, Math.max(FROM[1], (0.5 * 1.2 * WIDE * 0.96) / (T() * camera.aspect) + 0.15)) : FROM[1]; /* a lifted hand is in the picture on a phone too */ turned = performance.now(); body.object3d.visible = false; Object.assign(me, { x: 0, z: from, vx: 0, vz: 0 }); look = { x: 0, y: 0 }; sound.play('light'); tell('Walk around with the arrows, or drag.'); } catch (e) { console.warn('jar', e); t?.dispose(); if (v === visit) tell('This moment cannot be opened.'); }
    if (v !== visit) return; dive = 0; going = null; busy = false; draw(); aim(); shade.classList.remove('on'); if (inside) does.firstChild.focus({ preventScroll: true });
  }
  async function back() { if (!inside || going) return; const v = visit; going = 'out'; push = drag = null; tell(''); sound.play('breath'); shade.classList.add('on'); await wait(0.4); if (v !== visit) return; set.enter(null); inside = false; turned = performance.now(); body.object3d.visible = true; going = null; draw(); aim(); shade.classList.remove('on'); does.firstChild?.focus({ preventScroll: true }); }

  // ---- the picture ----
  const T = () => Math.tan((camera.fov * Math.PI) / 360), aside = () => innerHeight <= 520 && innerWidth >= 700;
  function aim() {
    Object.assign(controls, { minDistance: 0.05, maxDistance: 60 }); if (inside) { const y = FAR[1] - (aside() ? 0 : camera.aspect < 0.8 ? 0.27 : 0.2); const s = aside() ? 0.3 : 0; camera.position.set(FAR[0] + me.x + s, FAR[1] + 0.12 + look.y, FAR[2] + me.z); controls.target.set(FAR[0] + me.x * 0.12 + look.x + s, y, FAR[2] + 0.1); return; }
    const tall = camera.aspect < 0.8, away = Math.max(0.46 / (T() * camera.aspect), 0.72 / T()), k = dive * dive * (3 - 2 * dive), side = aside() ? 0.42 : 0, lowBy = aside() ? 0.02 : tall ? 0.24 : 0.2, z = JAR[2] + away; camera.position.set(side * (1 - k), 1.42 + (JAR[1] + 0.3 - 1.42) * k, z + (JAR[2] + 0.42 - z) * k); controls.target.set(side * (1 - k), 1.22 - lowBy + (JAR[1] + 0.28 - 1.22 + lowBy) * k, JAR[2] - 0.1);
  }
  function dress() { body = getAvatar(); body.setWalk?.(0); body.setSit?.(null); body.object3d.position.set(-0.06, 0, -0.38); body.object3d.rotation.set(0, 0.04, 0); body.object3d.visible = !inside; }
  // a finger or the mouse: before the jar it takes hold of a moment, inside it looks round
  const ray = new THREE.Vector3(); function touch(e) { const r = canvas.getBoundingClientRect(); let best = null, least = 46; for (const m of list) { const p = set.where(m.id); if (!p) continue; ray.copy(p).project(camera); const d = Math.hypot(r.left + ((ray.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - ray.y) / 2) * r.height - e.clientY); if (d < least) { least = d; best = m; } } if (best && best !== now()) choose(list.indexOf(best)); else if (best) step(); }
  canvas.addEventListener('pointerdown', (e) => { if (!on || !e.isPrimary) return; drag = { x: e.clientX, y: e.clientY, was: me.x, up: look.y, far: 0 }; });
  addEventListener('pointermove', (e) => { if (!drag || !on || !e.isPrimary) return; drag.far = Math.max(drag.far, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (inside) { me.x = Math.min(SIDE, Math.max(-SIDE, drag.was - ((e.clientX - drag.x) / Math.min(innerWidth, 700)) * 1.9)); look.y = Math.min(0.3, Math.max(-0.35, drag.up + ((e.clientY - drag.y) / innerHeight) * 0.9)); } });
  addEventListener('pointerup', (e) => { if (!drag || !e.isPrimary) return; const d = drag; drag = null; if (on && !inside && !busy && !sure && d.far < 10) touch(e); }); addEventListener('pointercancel', () => { drag = null; });
  addEventListener('keydown', (e) => { if (!on || e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'Escape') { if (inside) back(); else if (sure) { sure = false; draw(); } return; } if (!KEYS[e.code]) return; e.preventDefault(); if (inside) held.add(e.code); else if (!e.repeat && KEYS[e.code][0]) choose(at + KEYS[e.code][0]); }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => { held.clear(); push = null; });

  function enter() {
    if (on) return; on = true; visit++; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('jar'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; inside = sure = busy = false; going = null; dive = 0; list = []; at = -1; asked = false; shade.classList.remove('on'); dress(); aim(); showSound(); tell(''); if (shake.able && !shake.need) shake.start(); draw(); says.textContent = 'Looking into the jar…'; sub.textContent = ''; fill();
  }
  function leave() { if (!on) return; on = false; visit++; shake.stop(); sound.stop(); held.clear(); push = drag = null; root.hidden = true; document.body.classList.remove('in-world', 'in-story'); if (inside) { set.enter(null); inside = false; } const a = getAvatar(); body.object3d.visible = a.object3d.visible = true; a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); stage.resetView(); }
  if (import.meta.env?.DEV) globalThis.__jar = { enter, jar, step, back, shaken, me, look: () => ({ on, inside, at, all: list.length, busy, going, says: says.textContent, note: note.hidden ? '' : note.textContent }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set) return; if (body !== getAvatar()) dress(); sound.tick(dt, inside ? 'home' : 'night', 0.7); if (going === 'in' && !o.reducedMotion?.()) dive = Math.min(1, dive + dt / 1.2); set.dive(dive);
      if (inside) { let x = push?.[0] ?? 0, z = push?.[1] ?? 0; for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; } const k = 1 - Math.exp(-6 * dt); me.vx += (0.85 * Math.sign(x) - me.vx) * k; me.vz += (0.75 * Math.sign(z) - me.vz) * k; me.x = Math.min(SIDE, Math.max(-SIDE, me.x + me.vx * dt)); me.z = Math.min(Math.max(WAY, from), Math.max(NEAR, me.z + me.vz * dt)); } aim();
    },
    late() {},
  };
}
