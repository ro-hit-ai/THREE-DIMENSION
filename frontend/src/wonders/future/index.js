// The page of the Future Gate (docs/FUTURE_GATE.md): one steps out of a gate somewhere in 2090, meets oneself grown older, mends the gate, and goes home through it. Rules in missions.js, the words in tale.js, the older one in older.js, the picture in place.js and gate.js.
import * as THREE from 'three';
import '../../story/story.css';
import './future.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { MISSIONS } from './missions.js';
import { meetOlder } from './older.js';
import { GATE, futurePlace } from './place.js';
import { PROMISE_MOST, YEAR, answerTo, createMemory, farewell, hello, landing } from './tale.js';

const MINE = [-0.62, 0.25], THEIRS = [0.64, 0.25], PACE = 1.15, STUCK = 14, NOTES = [64, 67, 69, 72, 76]; // where the two stand; metres a second; seconds until one is helped; what the jellyfish sing
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
const turned = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const NAMES = { light: (i) => `Mirror ${i + 1}`, song: (i) => `Jellyfish ${i + 1}`, garden: (i) => `Plant ${i + 1}` };

/** o: { stage, getAvatar, me () -> { kind, spec, look, photo }, place (name), reducedMotion, onEnter, onOut } */
export function initFuture(o, { memory = createMemory(), r = Math.random } = {}) {
  const { stage, getAvatar } = o, { camera, controls, renderer, scene } = stage; let on = false, visit = 0, world = null, set = null, body = null, older = null, olderKey = '', coming = null, phase = 'off', lines = [], nth = 0, mission = null, walk = null, idle = 0, helped = false, talk = 0, look = 0, far = 60, clock = 0, fade = 1, hold = 0;
  DATE_PLACES.future = { real: (options) => (set = futurePlace({ ...options, world: world.id })) };
  const sound = createStorySound(), shade = el('div', { className: 'future-shade' }), who = el('strong'), where = el('span'), says = el('p'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low future-card' }, el('div', { className: 'story-by' }, who, where), says, does), note = el('p', { className: 'story-help', hidden: true });
  const input = el('input', { type: 'text', maxLength: PROMISE_MOST, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'For example: call your sister more often' }), form = el('form', { className: 'story-write future-write', hidden: true }, input, el('button', { type: 'submit', className: 'primary', textContent: 'Remember it' })); input.setAttribute('aria-label', 'What your future self should remember'); form.addEventListener('submit', (e) => { e.preventDefault(); promise(input.value); });
  const loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'), title = el('h2', { textContent: 'The Future Gate' }), marks = el('div', { className: 'story-marks' });
  const root = el('section', { id: 'future', hidden: true }, marks, shade, el('header', {}, title, loud, out), el('div', { className: 'future-low' }, note, card, form)); says.setAttribute('role', 'status'); note.setAttribute('role', 'status'); root.setAttribute('aria-label', 'The Future Gate'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; };

  // ---- what is said ----
  function speak(list, then) { lines = list; nth = 0; phase = 'talk'; line(then); }
  function line(then) {
    card.classList.remove('work'); who.textContent = `You, in ${YEAR}`; where.textContent = `${nth + 1} / ${lines.length}`; says.textContent = lines[nth]; talk = 0.6 + lines[nth].length * 0.055; idle = 0; older?.play?.(['beat_r', 'beat_l', 'beat_both'][nth % 3], { quiet: true, strength: 0.7 });
    const last = nth === lines.length - 1, on_ = button(last && then.word ? then.word : 'Next', () => { if (last) then(); else { nth++; line(then); } }, 'primary'); does.replaceChildren(on_, ...(lines.length > 3 && !last ? [button('Skip', () => { nth = lines.length - 1; line(then); }, 'future-skip')] : [])); card.hidden = false; form.hidden = true; on_.focus({ preventScroll: true });
  }
  const then = (word, act) => Object.assign(act, { word });

  // ---- the mission ----
  const events = {
    flip() { sound.play('tick'); }, note(i) { set.gate.ring(i); sound.note?.(NOTES[i]); }, thirsty() { sound.play('call'); }, saved(i) { set.gate.ring(i); sound.play('blow'); }, well() { tell('That one is well. Look for one that hangs its head.'); }, lost(i) { set.gate.lost(i); sound.play('shies'); tell('That one wilted. It will grow again by itself.'); },
    wrong() { sound.play('shies'); tell('Not that one. Listen once more.'); }, yours() { tell('Your turn.'); }, good(n) { sound.play('light'); older?.play?.('success'); tell(n < mission.rounds ? 'Yes! One more.' : 'Yes! That was the last one.'); }, next() { tell(''); working(); }, done() { mended(); },
  };
  function start() {
    phase = 'work'; mission = MISSIONS[world.mission]({ r, on: events }); set.gate.hang(mission); idle = 0; helped = false; tell(''); marks.replaceChildren(...Array.from({ length: 7 }, (_, i) => { const b = button('', () => tap(i), 'story-mark future-mark'); b.setAttribute('aria-label', NAMES[mission.kind](i)); b.hidden = true; return b; })); working(); for (const a of [body, older]) a?.setLookAt?.(null);
  }
  function working() { card.classList.add('work'); who.textContent = world.name; const n = Math.min(mission.round + 1, mission.rounds), left = mission.kind === 'garden' ? `, ${mission.saved} of ${mission.needs} saved` : ''; where.textContent = `${n} of ${mission.rounds}${left}`; says.textContent = world.how; does.replaceChildren(mission.kind === 'song' ? button('Hear it again', () => { mission.again(); tell(''); }, 'future-skip') : button('Help me', () => help(), 'future-skip')); }
  function tap(i) { const did = mission?.tap(i); if (!did) { if (mission?.kind === 'song' && mission.plays) tell('Listen first. Then it is your turn.'); return; } idle = 0; helped = false; for (const b of marks.children) b.classList.remove('hint'); if (['right', 'saved', 'flip'].includes(did) && !mission.solved) tell(''); working(); }
  function help() { const i = mission.hint(); [...marks.children].forEach((b, k) => b.classList.toggle('hint', k === i)); if (i !== null) tell(mission.kind === 'garden' ? 'This one is the thirstiest.' : 'Try this one.'); else if (mission.kind === 'garden') tell('All of them are well just now.'); }
  function mended() { marks.replaceChildren(); mission = null; phase = 'lit'; hold = 2.2; card.hidden = true; tell(''); set.gate.hang(null); set.gate.to(1, false); sound.play('find'); sound.play('hinge'); body.play?.('success'); }
  function ask() { form.hidden = false; does.replaceChildren(button('Nothing, thank you', () => promise(''), 'future-skip')); input.value = ''; input.focus({ preventScroll: true }); }
  function promise(said) { const text = memory.keep(said); input.blur(); older?.feel?.('glad', 6); older?.play?.('bow'); lines = [answerTo(text)]; nth = 0; line(then('Go home', home)); where.textContent = text ? 'Kept in this browser only' : ''; }
  function home() { phase = 'home'; card.hidden = true; form.hidden = true; tell(''); older?.play?.('wave'); sound.play('home'); walk = { to: [0, GATE + 0.05], face: Math.PI, then() { phase = 'gone'; } }; }

  // ---- the two ----
  function key(me) { return JSON.stringify([me.kind, me.spec, me.look, me.photo?.texture?.uuid ?? null]); }
  async function meet() {
    const v = visit, me = o.me(), k = key(me); if (older && olderKey === k) { stand(older); return; }
    if (older) { older.object3d.removeFromParent(); older = null; } try { const a = await (coming ??= meetOlder(me, renderer)); coming = null; older = a; olderKey = k; a.setReducedMotion?.(o.reducedMotion?.() ?? false); if (on && v === visit) stand(a); } catch (e) { coming = null; console.warn('future: the older one', e); if (on && v === visit) tell('You can hear your future self, but not see them just now.'); }
  }
  function stand(a) { scene.add(a.object3d); a.object3d.visible = true; a.object3d.position.set(THEIRS[0], 0, THEIRS[1]); a.object3d.rotation.set(0, -0.8, 0); a.setWalk?.(0); a.play?.('wave'); }
  function dress() { const was = body?.object3d; body = getAvatar(); body.setSit?.(null); if (was) { body.object3d.position.copy(was.position); body.object3d.rotation.copy(was.rotation); } }
  function step(dt) {
    const p = body.object3d.position, yaw = body.object3d.rotation; let want = phase === 'work' || phase === 'lit' ? Math.PI * 0.86 : 0.8, speed = 0;
    if (walk) { const dx = walk.to[0] - p.x, dz = walk.to[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.03) { const f = walk; walk = null; f.then?.(); } else { speed = PACE * Math.min(1, 0.3 + d * 2.2); const s = Math.min(d, speed * dt); p.x += (dx / d) * s; p.z += (dz / d) * s; want = Math.atan2(dx, dz); } }
    else if (phase === 'gone') want = Math.PI; body.setWalk?.(speed); yaw.y += turned(yaw.y, want) * (1 - Math.exp(-5 * dt)); if (older) { const y = older.object3d.rotation; y.y += turned(y.y, phase === 'work' || phase === 'lit' ? -Math.PI * 0.86 : phase === 'home' ? -Math.PI * 0.8 : -0.8) * (1 - Math.exp(-4 * dt)); }
    const up = phase === 'work' ? [0, -0.38] : phase === 'talk' || phase === 'ask' ? [0.5, 0] : null; for (const [a, s] of [[body, 1], [older, -1]]) a?.setLookAt?.(up && !walk ? { yaw: up[0] * s, pitch: up[1], eyes: [0.1 * s * Math.sign(up[0]), up[1] * 0.3] } : null);
  }

  // ---- the picture ----
  const T = () => Math.tan((camera.fov * Math.PI) / 360), v = new THREE.Vector3(), eye = new THREE.Vector3(), at = new THREE.Vector3();
  /** k: 0 the two of them, 1 the gate overhead and the two before it */
  function aim(k) {
    const tall = camera.aspect < 0.8, aside = innerHeight <= 520 && innerWidth >= 700, half = T(), s = k * k * (3 - 2 * k), a = { x: aside ? 0.75 : 0, y: tall ? 1.12 : 1.18, z: 0.25, d: Math.max(1.28 / (half * camera.aspect * (aside ? 0.62 : 1)), (aside ? 1.05 : 1.32) / half) }, b = { x: aside ? 1.7 : 0, y: tall ? 2.75 : aside ? 3.1 : 2.5, z: GATE, d: Math.max(1.95 / (half * camera.aspect * (aside ? 0.6 : 1)), (aside ? 2.75 : 2.95) / half) }, mix = (n) => a[n] + (b[n] - a[n]) * s;
    at.set(mix('x'), mix('y'), mix('z')); eye.set(mix('x'), mix('y') + 0.28 * (1 - s) - 0.5 * s, mix('z') + mix('d')); Object.assign(controls, { minDistance: 0.5, maxDistance: 60 }); controls.target.copy(at); camera.position.copy(eye);
  }
  function put(b, p) { set.gate.at(p, v).project(camera); const q = renderer.domElement.getBoundingClientRect(); b.style.translate = `calc(${(q.left + ((v.x + 1) / 2) * q.width).toFixed(1)}px - 50%) calc(${(q.top + ((1 - v.y) / 2) * q.height).toFixed(1)}px - 50%)`; }

  function enter() {
    if (on) return; on = true; visit++; world = landing(memory.last, r); memory.been(world.id); o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('future'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; title.textContent = `${world.name}, ${YEAR}`; mission = null; marks.replaceChildren(); card.hidden = form.hidden = true; tell(''); showSound(); look = 0; clock = 0; fade = 1; shade.style.opacity = 1;
    body = getAvatar(); body.setSit?.(null); body.object3d.position.set(0, 0, GATE + 0.1); body.object3d.rotation.set(0, 0, 0); set.gate.set(1, false); phase = 'arrive'; sound.play('home'); aim(0); meet();
    walk = { to: MINE, then() { set.gate.to(0, true); sound.play('hinge'); hold = 1.4; phase = 'dark'; } };
  }
  function leave() {
    if (!on) return; on = false; visit++; phase = 'off'; mission = null; walk = null; sound.stop(); root.hidden = true; document.body.classList.remove('in-world', 'in-story'); older?.object3d.removeFromParent(); older?.setSpeaking?.(false); const a = getAvatar(); for (const x of new Set([a, body])) { x.setWalk?.(0); x.setLookAt?.(null); x.object3d.position.set(0, 0, 0); x.object3d.rotation.set(0, 0, 0); } body = null; camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__future = { enter, tap, set: () => set, mission: () => mission, look: () => ({ on, phase, world: world?.id, older: !!older, says: card.hidden ? '' : says.textContent, where: where.textContent, note: note.hidden ? '' : note.textContent, round: mission?.round ?? null }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set) return; if (body !== getAvatar()) dress(); clock += dt; step(dt); sound.tick(dt, phase === 'work' ? 'ring' : phase === 'lit' || phase === 'home' ? 'dawn' : 'night', 0.8);
      const dark = phase === 'gone' || (phase === 'home' && body.object3d.position.z < GATE + 0.9) ? 1 : 0; fade += Math.sign(dark - fade) * Math.min(Math.abs(dark - fade), dt * 1.3); shade.style.opacity = fade.toFixed(3); if (phase === 'gone' && fade >= 1) { leave(); o.onOut?.(); return; }
      if (phase === 'dark' && (hold -= dt) <= 0 && (older || !coming || clock > 12)) speak(hello(world, memory.promise), then('Mend the gate', start)); if (phase === 'lit' && (hold -= dt) <= 0) { speak(farewell(world), then('Next', () => {})); }
      if (phase === 'talk' && nth === lines.length - 1 && form.hidden && lines.length === 2) ask();
      if (phase === 'work') { mission.tick(dt); if (mission) { if (mission.kind === 'garden') working_(); if ((idle += dt) > STUCK && !helped && !(mission.kind === 'song' && mission.plays)) { helped = true; help(); } } }
      talk = Math.max(0, talk - dt); if (older) { const t = talk > 0 && phase === 'talk'; older.setSpeaking?.(t); older.setMouth?.({ open: t ? 0.16 + 0.3 * Math.abs(Math.sin(clock * 9.1) * Math.sin(clock * 5.3 + 1)) : 0, widthFactor: 1, shape: 0 }); older.update(dt); }
      const want = phase === 'work' || phase === 'lit' ? 1 : phase === 'dark' ? 0.35 : 0; look += (want - look) * (1 - Math.exp(-(o.reducedMotion?.() ? 9 : 2.2) * dt)); aim(Math.max(0, Math.min(1, look)));
    },
    /** After the avatar has moved. */
    late() {
      if (!on || phase !== 'work' || !mission) return; const spots = set.gate.spots(), wide = Math.round(Math.min(76, Math.max(46, (0.6 * renderer.domElement.clientHeight) / (2 * T() * camera.position.distanceTo(controls.target))))); camera.updateMatrixWorld(); [...marks.children].forEach((b, i) => { b.hidden = !spots[i]; if (spots[i]) { b.style.width = b.style.height = `${wide}px`; put(b, spots[i]); } });
    },
  };
  function working_() { const n = `${Math.min(mission.round + 1, mission.rounds)} of ${mission.rounds}, ${mission.saved} of ${mission.needs} saved`; if (where.textContent !== n) where.textContent = n; }
}
