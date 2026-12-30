// The page of Moonquill Academy (docs/SPELL_ACADEMY.md): room after room, one writes a sign in the air, and the right one opens the door. With a finger, the mouse, a hand before the camera, or a button. Rules in rooms.js, the signs in shapes.js, the picture in hall.js, wick.js and quill.js.
import * as THREE from 'three';
import '../../story/story.css';
import './spells.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { DOOR, spellHall } from './hall.js';
import { createPen, createQuill, onWindow } from './quill.js';
import { HELLO, ROOMS, WRONG, createVisit, rankOf } from './rooms.js';
import { SPELLS, read, spellOf } from './shapes.js';
import { createWick } from './wick.js';

const COLOUR = { kindle: '#ffae5c', mend: '#8fe3ff', hush: '#b7b0ff', lift: '#a8f5d8', glimmer: '#ffe58a', bloom: '#ff9fc0' }, NONE = '#dfe4ff', PLACE = [-0.34, 0], STUCK = 22, MOVES = { kindle: 'spark', mend: 'light', hush: 'breath', lift: 'home', glimmer: 'find', bloom: 'free' };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
/** A sign as a small picture. */
function sign(s) { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); svg.setAttribute('viewBox', '-1.25 -1.25 2.5 2.5'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', s.line.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join('')); p.style.stroke = COLOUR[s.id]; svg.append(p); return svg; }
const ease = (t) => t * t * (3 - 2 * t);

/** o: { stage, getAvatar, me (), place (name), reducedMotion, onEnter, onOut } */
export function initSpells(o, { r = Math.random } = {}) {
  const { stage, getAvatar } = o, { camera, controls, renderer, scene } = stage; let on = false, set = null, body = null, quill = null, wick = null, visit = null, phase = 'off', lines = [], nth = 0, idle = 0, helped = false, line = null, ghosts = [], chosen = null, fade = 1, walked = 0, hold = 0, eye = null, asking = 0, cursor = null, penWas = false, far = 60, time = 0, follow = 0, robed = false;
  for (const x of ROOMS) DATE_PLACES[`spells-${x.id}`] = { real: (options) => (set = spellHall({ ...options, room: x.id })) }; DATE_PLACES['spells-end'] = { real: (options) => (set = spellHall({ ...options, room: 'dark' })) }; // a name of its own: the last room may have been the dark one
  const sound = createStorySound(), air = el('canvas', { className: 'spells-air' }), pen = air.getContext('2d'), shade = el('div', { className: 'spells-shade' }), who = el('strong', { textContent: 'Professor Wick' }), where = el('span'), says = el('p'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low spells-card' }, el('div', { className: 'story-by' }, who, where), says, does), note = el('p', { className: 'story-help', hidden: true });
  const book = el('div', { className: 'spells-book', hidden: true, id: 'spells-book' }), bookBtn = button('Spellbook', () => showBook(book.hidden), 'story-out primary'), castBtn = button('', () => chosen && cast(chosen, spellOf(chosen).line), 'story-out'), handBtn = button('Use my hand', () => (eye || asking ? shutEye() : openEye()), 'story-out'), ways = el('div', { className: 'spells-ways' }, bookBtn, castBtn, handBtn), seen = el('div', { className: 'spells-seen', hidden: true }); bookBtn.setAttribute('aria-expanded', 'false'); bookBtn.setAttribute('aria-controls', book.id); castBtn.hidden = true;
  const picks = SPELLS.map((s) => { const b = button('', () => choose(s.id), 'spells-pick'); b.append(sign(s), el('span', {}, el('strong', { textContent: s.name }), el('small', { textContent: s.does }))); b.setAttribute('aria-label', `${s.name}. ${s.does}. Its sign is ${s.shape}`); return b; }); book.append(...picks); book.setAttribute('role', 'group'); book.setAttribute('aria-label', 'Spellbook');
  const loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'), title = el('h2'), root = el('section', { id: 'spells', hidden: true }, air, shade, seen, el('header', {}, title, loud, out), el('div', { className: 'spells-low' }, note, card, book, ways)); for (const x of [says, note]) x.setAttribute('role', 'status'); root.setAttribute('aria-label', 'Moonquill Academy'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; };

  // ---- what Professor Wick says ----
  function say(words, ...buttons) { says.textContent = words; does.replaceChildren(...buttons); wick?.talk(0.5 + words.length * 0.05); idle = 0; helped = false; }
  function hello() { phase = 'hello'; shown(); const last = nth === HELLO.length - 1, b = button(last ? 'Take the quill' : 'Next', () => { if (last) begin(); else { nth++; hello(); } }, 'primary'); say(HELLO[nth], b, ...(last ? [] : [button('Skip', begin, 'spells-skip')])); b.focus({ preventScroll: true }); }
  function begin() { phase = 'room'; say(visit.room.says); wick.look(-0.4, 0.4); quill.up(1); tell('Draw a sign in the air: with your finger or the mouse.'); shown(); bookBtn.focus({ preventScroll: true }); }
  function shown() { const room = phase === 'room'; ways.hidden = phase !== 'room' && phase !== 'cast'; for (const b of [bookBtn, handBtn, castBtn]) b.disabled = !room; castBtn.hidden = !chosen; if (chosen) castBtn.textContent = `Cast ${spellOf(chosen).name}`; where.textContent = visit && !visit.done && phase !== 'hello' ? `Room ${visit.nth + 1} of ${visit.rooms.length}` : ''; title.textContent = visit?.room && phase !== 'hello' ? visit.room.name : 'Moonquill Academy'; air.style.pointerEvents = room ? 'auto' : 'none'; if (!room) showBook(false); }
  function showBook(open) { book.hidden = !open; card.hidden = open; bookBtn.setAttribute('aria-expanded', String(open)); bookBtn.textContent = open ? 'Close the book' : 'Spellbook'; if (open) tell(''); }
  function choose(id) { chosen = id; for (const [i, s] of SPELLS.entries()) picks[i].setAttribute('aria-pressed', String(s.id === id)); showBook(false); tell(`Trace ${spellOf(id).shape}. Or press "Cast ${spellOf(id).name}".`); shown(); castBtn.focus({ preventScroll: true }); }

  // ---- a sign becomes a spell ----
  const middle = () => [innerWidth / 2, innerHeight * (innerHeight <= 520 ? 0.46 : 0.42)], big = () => Math.min(innerWidth * 0.32, innerHeight * 0.2), placed = (l) => { const [x, y] = middle(), s = big(); return l.map((p) => [x + p[0] * s, y + p[1] * s]); };
  function judge(l) {
    if (phase !== 'room' || !l) return; const got = read(l, Math.max(120, innerHeight * 0.16)); if (got.spell) { cast(got.spell, null, l); return; } if (l.length < 4) return; ghosts.push({ line: l, k: 0, colour: NONE, way: 'none' }); sound.play('shies'); tell(got.best && got.sure > -1 && l.length > 12 ? `That faded. It looked a little like ${spellOf(got.best).name}. One line, without lifting.` : 'That was too small. Draw it larger, in one line.'); idle = 0;
  }
  /** id: the spell; sample: its own line, when a button cast it; drawn: the line one drew */
  function cast(id, sample, drawn = null) {
    if (phase !== 'room') return; const l = drawn ?? placed(sample), did = visit.cast(id); ghosts.push({ line: l, k: 0, colour: COLOUR[id], way: did === 'open' ? 'door' : 'wrong' }); chosen = null; for (const b of picks) b.setAttribute('aria-pressed', 'false'); tell(''); quill.shine(1); hold = 0.8; sound.play(MOVES[id]);
    if (did !== 'open') { say(`${spellOf(id).name}! ${WRONG[id]}`, ...(visit.wrong > 1 ? [button('Give me a hint', hint, 'spells-skip')] : [])); wick.glad(1.2); shown(); return; }
    phase = 'cast'; say(`${spellOf(id).name}! ${visit.room.did}`); wick.glad(4); set.solve(); shown();
  }
  function hint() { helped = true; const h = visit.room.hint; say(h); helped = true; tell(''); }

  // ---- the hand before the camera ----
  async function openEye() {
    const mine = ++asking; handBtn.textContent = 'Getting ready…'; tell('Your browser asks for the camera. The picture stays on this device.');
    try {
      const { openHand } = await import('../gravity/camera.js'); if (asking !== mine) return; const e = await openHand({ onRead: held, reader: createPen() });
      if (asking !== mine || !on) { e.stop(); return; } eye = e; asking = 0; e.video.setAttribute('aria-hidden', 'true'); seen.replaceChildren(e.video); seen.hidden = false; handBtn.textContent = 'Stop the camera'; tell('Pinch thumb and finger together and draw in the air. Open them when the sign is done.');
    } catch (e) { if (asking !== mine) return; asking = 0; console.warn('spells: camera', e?.message ?? e); handBtn.textContent = 'Use my hand'; tell('No camera here, or it is not allowed. Your finger or the mouse writes just as well.'); }
  }
  function shutEye() { asking = 0; eye?.stop(); eye = null; cursor = null; penWas = false; seen.hidden = true; seen.replaceChildren(); handBtn.textContent = 'Use my hand'; if (line?.hand) line = null; if (on && phase === 'room') tell(''); }
  function held(h) {
    if (!on || !eye) return; seen.classList.toggle('pinched', h.down); seen.classList.toggle('found', h.seen); cursor = h.at ? onWindow(h.at, h.aspect ?? 4 / 3, innerWidth, innerHeight) : null; if (phase !== 'room') { penWas = h.down; line = null; return; }
    if (h.down && cursor) { if (!penWas) { line = [cursor]; line.hand = true; tell(''); showBook(false); } else if (line) add(cursor); } else if (penWas && line?.hand) { const l = line; line = null; judge(l); } penWas = h.down;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && on && (eye || asking)) { shutEye(); tell('The camera is off. Press "Use my hand" to go on with it.'); } });

  // ---- finger and mouse ----
  let finger = null; const add = (p) => { const q = line.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 3 && line.length < 1500) line.push(p); };
  air.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button > 0 || phase !== 'room') return; finger = e.pointerId; try { air.setPointerCapture?.(finger); } catch { /* it is gone already */ } line = [[e.clientX, e.clientY]]; tell(''); showBook(false); idle = 0; });
  air.addEventListener('pointermove', (e) => { if (e.pointerId !== finger || !line) return; for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) add([x.clientX, x.clientY]); });
  air.addEventListener('pointerup', (e) => { if (e.pointerId !== finger) return; finger = null; const l = line; line = null; judge(l); }); air.addEventListener('pointercancel', (e) => { if (e.pointerId === finger) { finger = null; line = null; } });

  const v = new THREE.Vector3(); let sized = '';
  /** Lines of light over the picture. */
  function paintAir(dt) {
    const k = Math.min(2, devicePixelRatio || 1), size = `${innerWidth} ${innerHeight} ${k}`; if (size !== sized) { sized = size; air.width = Math.round(innerWidth * k); air.height = Math.round(innerHeight * k); } pen.setTransform(k, 0, 0, k, 0, 0); pen.clearRect(0, 0, innerWidth, innerHeight); pen.lineCap = pen.lineJoin = 'round';
    const trace = (l, colour, a, fat = 1) => { if (l.length < 2) return; pen.beginPath(); l.forEach((p, i) => (i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1]))); for (const [w, b] of [[22, 0.12], [11, 0.3], [4.5, 0.95]]) { pen.globalAlpha = a * b; pen.strokeStyle = b > 0.9 ? '#fffdf0' : colour; pen.lineWidth = w * fat; pen.stroke(); } };
    pen.globalCompositeOperation = 'source-over'; if (chosen && phase === 'room' && !line) { pen.globalAlpha = 0.6 + (o.reducedMotion?.() ? 0 : 0.2 * Math.sin(time * 3)); pen.setLineDash([2, 13]); pen.lineWidth = 6; pen.strokeStyle = COLOUR[chosen]; pen.beginPath(); placed(spellOf(chosen).line).forEach((p, i) => (i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1]))); pen.stroke(); pen.setLineDash([]); }
    pen.globalCompositeOperation = 'lighter'; if (line) trace(line, chosen ? COLOUR[chosen] : '#a9b8ff', 1);
    for (const g of [...ghosts]) { // to the door, or away in smoke
      g.k += dt / (g.way === 'door' ? 1.1 : 0.9); if (g.k >= 1) { ghosts.splice(ghosts.indexOf(g), 1); continue; } const t = ease(g.k); g.mid ??= [0, 1].map((i) => (Math.min(...g.line.map((p) => p[i])) + Math.max(...g.line.map((p) => p[i]))) / 2); let l = g.line; const [mx, my] = g.mid;
      if (g.way === 'door') { v.set(0, 1.7, DOOR).project(camera); const q = renderer.domElement.getBoundingClientRect(), x = q.left + ((v.x + 1) / 2) * q.width, y = q.top + ((1 - v.y) / 2) * q.height, s = 1 + 0.25 * Math.sin(Math.min(1, t * 2.5) * Math.PI) - 0.85 * t * t; l = l.map((p) => [mx + (x - mx) * t * t + (p[0] - mx) * s, my + (y - my) * t * t + (p[1] - my) * s]); trace(l, g.colour, 1 - 0.4 * t, 1.2); }
      else { const s = 1 + (g.way === 'wrong' ? 0.5 : 0.12) * t; l = l.map((p, i) => [mx + (p[0] - mx) * s, my + (p[1] - my) * s + (g.way === 'none' ? 40 * t * (0.6 + 0.4 * Math.sin(i)) : -30 * t)]); trace(l, g.colour, 1 - t); }
    }
    if (cursor && phase === 'room') { pen.globalAlpha = 0.9; pen.fillStyle = '#fff6cf'; pen.beginPath(); pen.arc(cursor[0], cursor[1], penWas ? 9 : 5, 0, 7); pen.fill(); } pen.globalAlpha = 1;
  }

  // ---- the hall ----
  const T = () => Math.tan((camera.fov * Math.PI) / 360);
  function aim() { const tall = camera.aspect < 0.8, aside = innerHeight <= 520 && innerWidth >= 700 ? 0.9 : 0, z = -follow; Object.assign(controls, { minDistance: 0.5, maxDistance: 60 }); camera.position.set(aside * 0.55, 2.42, 3.5 + z); controls.target.set(aside, tall ? 0.95 : 1.25, DOOR + z * 0.3); }
  function seat() { const x = Math.min(1.25, T() * camera.aspect * 4.1 * 0.62), aside = innerHeight <= 520 && innerWidth >= 700; wick.at(aside ? -1.35 : x, aside ? 1.95 : 1.9, -0.6 - follow, wick.object3d.position.lengthSq() < 1e-6); }
  function dress() { quill?.dispose(); body = getAvatar(); body.setSit?.(null); body.setWalk?.(0); body.object3d.position.set(PLACE[0], 0, PLACE[1] - walked); body.object3d.rotation.set(0, Math.PI, 0); if (body.canWear && o.me) { try { body.wear({ ...o.me().look, layer: 'cape', layerColor: '#2b2c6e', layerColor2: '#d9b36a', layerPattern: 'plain' }); robed = true; } catch (e) { console.warn('spells: the robe', e); } } quill = createQuill(body); quill.up(phase === 'hello' || phase === 'off' ? 0 : 1); }
  function room() { walked = follow = 0; set = null; o.place(`spells-${visit.done ? 'end' : visit.room.id}`); body.object3d.position.set(PLACE[0], 0, PLACE[1]); body.setWalk?.(0); ghosts = []; line = null; chosen = null; }
  const events = { room() {}, end() {} };
  function enter() {
    if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); controls.enabled = false; far = camera.far; visit = createVisit({ r, on: events }); phase = 'off'; walked = follow = 0; nth = 0; fade = 1; tell(''); showSound(); wick = createWick({ calm: () => !!o.reducedMotion?.() }); scene.add(wick.object3d); dress(); room(); aim(); seat(); hello();
  }
  function through() { phase = 'walk'; card.hidden = true; tell(''); set.door(1); sound.play('hinge'); shown(); }
  function next() { visit.go(); room(); card.hidden = false; if (visit.done) finish(); else begin(); }
  function finish() { phase = 'end'; set.solve(); quill.up(0); shown(); const n = visit.mistakes; title.textContent = 'Moonquill Academy'; body.play?.('success'); sound.play('free'); wick.glad(8); say(`Four doors, and you are out! ${n === 0 ? 'And not one wrong spell.' : n === 1 ? 'And only one spell went astray.' : `${n} spells went astray, and I enjoyed every one.`} From tonight you are: ${rankOf(n)}.`, button('Play again', () => { visit = createVisit({ r, on: events }); room(); begin(); }, 'primary'), button('Leave', () => { leave(); o.onOut?.(); })); does.firstChild.focus({ preventScroll: true }); }
  function leave() {
    if (!on) return; on = false; phase = 'off'; shutEye(); sound.stop(); quill?.dispose(); quill = null; wick?.dispose(); wick = null; root.hidden = true; line = null; ghosts = []; document.body.classList.remove('in-world', 'in-story'); const a = getAvatar(); for (const x of new Set([a, body])) { x.setWalk?.(0); x.setLookAt?.(null); x.object3d.position.set(0, 0, 0); x.object3d.rotation.set(0, 0, 0); } if (robed && a.canWear && o.me) a.wear(o.me().look); robed = false; body = null; visit = null; camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__spells = { enter, held, visit: () => visit, set: () => set, choose, look: () => ({ on, phase, room: visit?.room?.id ?? null, nth: visit?.nth, says: card.hidden ? '' : says.textContent, note: note.hidden ? '' : note.textContent, solved: set?.solved, eye: !!eye }), pretend: () => { eye = { stop() {} }; } };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set) return; if (body !== getAvatar()) dress(); time += dt; sound.tick(dt, phase === 'end' ? 'home' : visit.room?.id === 'dark' || visit.room?.id === 'ice' ? 'below' : 'ring', 0.7); if (phase === 'cast' && set.solved >= 1) through();
      if (phase === 'walk' && set.wide > 0.6) { const p = body.object3d.position; walked = Math.min(-DOOR + 0.5, walked + 1.75 * dt); p.x += (0 - p.x) * (1 - Math.exp(-2 * dt)); p.z = PLACE[1] - walked; body.setWalk?.(1.75); quill.up(0); follow = Math.max(0, walked - 1.2) * 0.8; if (walked > -DOOR - 1.6) hold = -1; }
      const dark = phase === 'walk' && walked > -DOOR - 1.5 ? 1 : 0; fade += Math.sign(dark - fade) * Math.min(Math.abs(dark - fade), dt * 1.5); shade.style.opacity = fade.toFixed(3); if (dark && fade >= 1) next();
      if (hold > 0 && (hold -= dt) <= 0) quill.shine(0); const at = line?.at(-1) ?? (cursor && phase === 'room' ? cursor : null); if (at) { quill.to((at[0] / innerWidth) * 2 - 1, 1 - (at[1] / innerHeight) * 2); quill.shine(line ? 1 : 0.4); hold = 0.3; } else if (phase === 'room') quill.to(0.35, -0.15); body.setLookAt?.(at ? { yaw: -0.25 * ((at[0] / innerWidth) * 2 - 1), pitch: 0.2 * ((at[1] / innerHeight) * 2 - 1), eyes: [0, 0] } : null);
      if (phase === 'room' && !line && (idle += dt) > STUCK && !helped) hint(); aim(); seat();
    },
    /** After the avatar has moved. */
    late(dt) { if (!on) return; quill?.update(dt); wick?.update(dt, camera); camera.updateMatrixWorld(); paintAir(dt); },
  };
}
