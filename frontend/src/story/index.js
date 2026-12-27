// The page of the story mode (docs/STORY.md): goes in and out, sets the place, the two people and the camera, and shows the words, the choices and the end. The rules are in tale.js, the
// words in lastCircus.js. Loaded when a story is first opened (door.js).
import * as THREE from 'three';
import './story.css';
import { DATE_PLACES } from '../party.js';
import { createFlight, tiltOf } from './flight.js';
import { LAST_CIRCUS } from './lastCircus.js';
import { STORY_PLACES } from './places/index.js';
import { createTale } from './tale.js';

const DARK = 0.45, KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }; // seconds until it is dark between two places
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };

/** The ends of a story this browser has seen. */
export function keptEnds(story, storage = globalThis.localStorage) { try { const list = JSON.parse(storage.getItem(`story-${story.id}`) ?? '[]'); return Array.isArray(list) ? list.filter((e) => Object.hasOwn(story.ends, e)) : []; } catch { return []; } }
export function keepEnd(story, end, storage = globalThis.localStorage) { const list = [...new Set([...keptEnds(story, storage), end])]; try { storage.setItem(`story-${story.id}`, JSON.stringify(list)); } catch { /* full or forbidden: then it is not remembered */ } return list; }

/** o: stage, getAvatar (), place (name | null), ground () -> the group of the place, onEnter (), reducedMotion () */
export function initStory(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, canvas = stage.renderer.domElement, story = LAST_CIRCUS, held = new Set(), v = new THREE.Vector3(), turn = new THREE.Euler(), yaw = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  let follow = [0, 0], on = false, tale = null, set = null, setName = '', flight = null, dark = 0, going = null, told = '', key = '', drag = null, time = 0, spots = new Map();
  for (const [name, build] of Object.entries(STORY_PLACES)) DATE_PLACES[`story-${name}`] = { real: (options) => (set = build(options)) };

  // ---- the screen ----
  const by = el('strong'), text = el('p'), dots = el('span', { className: 'story-dots' }), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card' }, el('div', { className: 'story-by' }, by, dots), text, does);
  text.setAttribute('role', 'status');
  const title = el('h2', { textContent: story.title }), out = button('Leave', () => leave(), 'story-out'), shade = el('div', { className: 'story-shade' }), marks = el('div', { className: 'story-marks' });
  const root = el('section', { id: 'story', hidden: true }, shade, marks, el('header', {}, title, out), card); root.setAttribute('aria-label', 'Story');
  document.body.append(root);

  // ---- a scene begins ----
  function goTo(name) {
    const place = story.scenes[name].place; told = ''; clearMarks(); key = '';
    if (place === setName) { begin(name); return; }
    going = name; shade.classList.add('on'); dark = DARK;
  }
  function arrive() {
    const name = going; going = null; setName = story.scenes[name].place; o.place(`story-${setName}`); begin(name); shade.classList.remove('on');
  }
  function begin(name) {
    follow = [0, 0]; set.when?.(name, tale.picks); const s = story.scenes[name]; flight = null;
    const p = set.spots, seat = p.seats?.me, me = seat ?? [p.me[0], 0, p.me[1], p.me[2]], a = getAvatar();
    set.group.position.set(-me[0], -me[1], -me[2]); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, me[3], 0); a.setWalk?.(0); a.setSit?.(seat ? SEATED : null);
    aim();
    if (s.task?.kind === 'fly') flight = createFlight({ ids: s.task.ids, found: () => tale.found, onCatch: (id) => tale.find(id), rough: tale.picks.way === 'storm' });
    if (s.end) keepEnd(story, s.end); draw();
  }
  /** The camera at the place's own spot, a little further back on a narrow screen. */
  function aim() {
    stage.resetView(); Object.assign(controls, { minDistance: 0.5, maxDistance: 30, minPolarAngle: 0.6, maxPolarAngle: 1.75 }); // whatever moved it before has ended
    const { eye, at } = set.spots, g = set.group.position, far = camera.aspect < 0.75 ? 1.12 : 1;
    controls.target.set(at[0] + g.x, at[1] + g.y, at[2] + g.z); camera.position.set(at[0] + (eye[0] - at[0]) * far + g.x, at[1] + (eye[1] - at[1]) * far + g.y, at[2] + (eye[2] - at[2]) * far + g.z); controls.update();
  }

  /** Our avatar stays where it is; the car, and with it the whole place, is put under it, and the camera goes along a part of the way. */
  function ride() {
    const { at } = flight, seat = set.spots.seats.me, tilt = tiltOf(at), a = getAvatar().object3d; turn.set(...tilt); v.set(seat[0], seat[1], seat[2]).applyEuler(turn);
    set.group.position.set(-at.x - v.x, -at.y - v.y, -v.z); a.quaternion.setFromEuler(turn).multiply(yaw.setFromAxisAngle(UP, seat[3]));
    const f = [at.x * (FOLLOWS - 1), at.y * (FOLLOWS - 1)]; for (const q of [camera.position, controls.target]) { q.x += f[0] - follow[0]; q.y += f[1] - follow[1]; } follow = f;
  }

  // ---- words, things to do, choices ----
  function draw() {
    if (!tale || going) return;
    const n = tale.now, s = story.scenes[tale.scene], now = JSON.stringify([tale.scene, told, n.step, n.text, n.found, n.me, n.them, n.split && n.left]); if (now === key) return; key = now;
    const say = (who, words, ...buttons) => { by.textContent = who ?? ''; text.textContent = words; card.classList.toggle('story-phone', !!who); does.replaceChildren(...buttons); };
    dots.textContent = ''; card.hidden = false; card.classList.remove('low');
    if (told) say(null, told, button('Go on', () => { told = ''; draw(); }, 'primary'));
    else if (n.step === 'read') say(n.by, n.text, button('Go on', () => tale.next(), 'primary'));
    else if (n.step === 'do') { say(null, n.ask + (n.kind === 'fly' ? '. Pull the picture to steer.' : '.')); dots.textContent = `${n.found} of ${n.need}`; card.classList.add('low'); } else if (n.step === 'choose') {
      say(null, n.split ? `You want different things. Talk about it: ${n.left} seconds, then a coin decides.` : n.ask, ...n.options.map((x) => { const b = button(x.words, () => tale.vote(x.id)); b.setAttribute('aria-pressed', String(n.me === x.id)); if (n.them === x.id) b.classList.add('theirs'); return b; }));
    } else if (n.step === 'end') {
      const e = story.ends[n.end], seen = keptEnds(story).length, all = Object.keys(story.ends).length;
      say(null, `${e.says} You have found ${seen} of ${all} endings.${seen < all ? ' What if you had chosen something else?' : ''}`, button('Play again', () => start()), button('Leave', () => leave(), 'primary')); by.textContent = e.name; dots.textContent = story.soon;
    } else card.hidden = true;
    if (n.step === 'do' && n.kind !== 'fly' && !told) drawMarks(s); else if (n.step !== 'do') clearMarks();
    if (does.querySelector('.primary') && document.activeElement === document.body) does.querySelector('.primary').focus({ preventScroll: true });
  }
  function clearMarks() { spots.clear(); marks.replaceChildren(); }
  function drawMarks(s) {
    for (const id of s.task.ids) {
      if (tale.found.includes(id)) { spots.get(id)?.b.remove(); spots.delete(id); } else if (!spots.has(id)) {
        const b = button('', () => { tale.find(id); }, 'story-mark'); b.setAttribute('aria-label', s.task.kind === 'light' ? 'An old street lamp' : 'Something lies there'); marks.append(b); spots.set(id, { b, at: set.spots[id] });
      }
    }
  }
  function placeMarks() {
    const w = canvas.clientWidth, h = canvas.clientHeight, g = set.group.position;
    for (const { b, at } of spots.values()) {
      v.set(at[0] + g.x, at[1] + g.y, at[2] + g.z).project(camera); b.hidden = v.z > 1 || !!told;
      b.style.transform = `translate(${Math.max(30, Math.min(w - 30, ((v.x + 1) / 2) * w)).toFixed(1)}px, ${Math.max(90, Math.min(h - 60, ((1 - v.y) / 2) * h)).toFixed(1)}px) translate(-50%, -50%)`; // what is beside the picture has its mark at the edge
    }
  }

  // ---- steering: pull the picture, or the arrow keys ----
  canvas.addEventListener('pointerdown', (e) => { if (flight && e.isPrimary) drag = [e.clientX, e.clientY, 0, 0]; });
  addEventListener('pointermove', (e) => { if (drag && e.isPrimary) { drag[2] = (e.clientX - drag[0]) / 70; drag[3] = (drag[1] - e.clientY) / 70; } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.isPrimary) drag = null; });
  addEventListener('keydown', (e) => { if (on && flight && KEYS[e.code]) { held.add(e.code); e.preventDefault(); } }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());
  function steer() { let x = drag?.[2] ?? 0, y = drag?.[3] ?? 0; for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; } flight.lean(x, y); }

  /** from: { name, picks }, to try one scene (door.js); nothing: from the beginning. */
  function start(from = null) {
    going = null; setName = ''; told = ''; key = '';
    tale = createTale({ story, from, onChange: () => draw(), onScene: (name) => { if (tale) goTo(name); }, onFound: (id) => { set.lit?.(id); told = story.scenes[tale.scene].found?.[id] ?? ''; } });
    goTo(tale.scene);
  }
  function enter(from = null) { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); start(from); }
  function leave() {
    if (!on) return; on = false; tale = flight = set = going = drag = null; setName = ''; held.clear(); clearMarks(); root.hidden = true; document.body.classList.remove('in-world', 'in-story');
    const a = getAvatar(); a.setSit?.(null); a.setLookAt?.(null); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); Object.assign(controls, { enabled: true, minPolarAngle: 0.2, maxPolarAngle: Math.PI * 0.495 }); o.place(null); stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__story = { flight: () => { const a = flight?.ahead[0]; return a ? { x: a.x - flight.at.x, y: a.y - flight.at.y } : null; } }; // for tries by a script
  return {
    enter, leave, get on() { return on; }, get tale() { return tale; }, get set() { return set; },
    /** Every frame, before the avatar is drawn. */
    tick(dt) {
      if (!on) return; time += dt;
      if (going) { if ((dark -= dt) <= 0) arrive(); return; }
      tale.tick(dt, { still: !!told }); if (!tale || going || !set) return;
      if (flight) { const flies = tale.now.step === 'do'; controls.enabled = !flies; if (flies) steer(); else flight.lean(0, 0); if (flies || tale.now.step === 'rest') flight.tick(dt); set.fly?.(flight.at, flight.ahead); ride(); } else getAvatar().object3d.rotation.set(0, getAvatar().object3d.rotation.y, 0);
      placeMarks();
    },
  };
}
/** How far the camera goes along with the car: not wholly, so one sees it lean and move. */
const FOLLOWS = 0.88;
/** Sitting in the car: how high the seat is, in metres (avatar setSit). */
const SEATED = 0.45;
