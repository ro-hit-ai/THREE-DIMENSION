// The page of the Lantern Academy (docs/SPELL_ACADEMY.md): a school of small magics, our own. Each room of its tower locks behind one, and only the right spell opens it. A spell is drawn: with a finger or the mouse on the picture,
// or in the air with one's hand before the camera; the spell book also casts them by name, for whoever cannot draw. Shapes in shapes.js, rooms in school.js, the picture in place.js.
import '../../story/story.css';
import './spells.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { academyPlace } from './place.js';
import { BIRD, TEACHER, createSchool, orderOf } from './school.js';
import { NAMES, SPELLS, readSpell, shapeOf } from './shapes.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
const INK = { ember: '#ff9a52', brook: '#7cc8ff', rise: '#f0f4ff', bloom: '#86ec8e', glimmer: '#ffdd78', hush: '#c4aeff' };

/** A small picture of a spell's shape, with a dot where to begin. */
function drawShape(name, size = 44) {
  const c = el('canvas', { width: size * 2, height: size * 2 }), g = c.getContext('2d'), p = shapeOf(name), k = size * 1.3, m = size; c.style.width = c.style.height = `${size}px`; c.setAttribute('aria-hidden', 'true'); if (!g?.beginPath) return c;
  g.strokeStyle = INK[name]; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(m + x * k, m - y * k) : g.moveTo(m + x * k, m - y * k))); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(m + p[0][0] * k, m - p[0][1] * k, 6, 0, 7); g.fill(); return c;
}

/** o: { stage, getAvatar, place (name), reducedMotion, onEnter, onOut } */
export function initSpells(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage;
  let on = false, set = null, school = null, body = null, eye = null, asking = 0, far = 60, line = null, pen = null, fade = 0, wait = 0;
  DATE_PLACES.spells = { real: (options) => (set = academyPlace(options)) };

  const sound = createStorySound(), says = el('p'), who = el('strong'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low spells-card' }, el('div', { className: 'story-by' }, who), says, does), note = el('p', { className: 'story-help', hidden: true }), nth = el('span', { className: 'spells-nth' });
  const loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'); for (const x of [says, note]) x.setAttribute('role', 'status');
  const bookBtn = button('Spell book', () => showBook(book.hidden), 'story-out'), handBtn = button('Draw with my hand', () => (eye || asking ? shutEye() : openEye()), 'story-out'); bookBtn.setAttribute('aria-expanded', 'false');
  const shut = button('Close', () => { showBook(false); bookBtn.focus({ preventScroll: true }); }, 'spells-cast'), book = el('section', { className: 'spells-book story-card', hidden: true }, el('div', { className: 'spells-book-head' }, el('h3', { textContent: 'Spell book' }), shut), el('p', { className: 'spells-small', textContent: 'Draw a spell\u2019s shape in one line, from the white dot. Or cast it here.' }), el('ul', {}, ...NAMES.map((n) => el('li', {}, drawShape(n), el('span', {}, el('strong', { textContent: SPELLS[n].name }), el('small', { textContent: `${SPELLS[n].does}: ${SPELLS[n].looks}` })), button('Cast', () => { showBook(false); cast(n); }, 'spells-cast')))));
  const ways = el('div', { className: 'spells-ways', hidden: true }, bookBtn, handBtn), ink = el('canvas', { className: 'spells-ink' }), seen = el('div', { className: 'spells-seen', hidden: true }); ink.setAttribute('aria-hidden', 'true'); const g = ink.getContext('2d');
  const root = el('section', { id: 'spells', hidden: true }, ink, el('header', {}, el('h2', { textContent: 'The Lantern Academy' }), nth, loud, out), seen, book, el('div', { className: 'spells-low' }, note, card, ways)); root.setAttribute('aria-label', 'The Lantern Academy'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; };
  const say = (by, words, ...buttons) => { who.textContent = by; says.textContent = words; does.replaceChildren(...buttons); };
  function showBook(open) { book.hidden = !open; bookBtn.setAttribute('aria-expanded', String(open)); if (open) book.querySelector?.('button')?.focus({ preventScroll: true }); }

  // ---- the school ----
  const events = {
    phase(p) {
      if (p === 'room' || p === 'lesson' || p === 'end') ways.hidden = p !== 'room';
      if (p === 'room') { const r = school.room; set.build(r.id); set.perch(false); nth.textContent = `Room ${school.n + 1} of ${school.order.length}`; say(r.title, `${r.says} The door has locked behind you.`); tell(school.n === 0 ? `Draw a spell on the picture with your finger or the mouse${eye ? ', or pinch and draw in the air' : ''}. ${TEACHER} taught you Ember first.` : ''); root.classList.add('drawing'); sound.play('lamp'); }
      if (p === 'opening') { root.classList.remove('drawing'); }
      if (p === 'end') { root.classList.remove('drawing'); showBook(false); nth.textContent = ''; sound.play('free'); shutEye(); const again = button('Play again', () => begin(), 'primary'); say(TEACHER, `You opened every door of the Lantern Tower, with ${school.all} spell${school.all === 1 ? '' : 's'}. ${school.all <= school.order.length ? 'Not one wasted. ' : ''}From today, you are a student of the Lantern Academy.`, again, button('Leave', () => { leave(); o.onOut?.(); })); tell(''); again.focus({ preventScroll: true }); }
    },
    line(words) { say(TEACHER, words, button('Next', () => school.next(), 'primary')); does.firstChild.focus({ preventScroll: true }); },
    cast(name, right, words) { set.cast(name, right); sound.play(right ? 'light' : 'find'); body.play?.('point_r'); say(school.room.title, `${SPELLS[name].name}! ${words}`); if (right) tell(''); },
    hint(words) { set.perch(true); sound.play('call'); tell(words); },
  };
  function cast(name) { if (school?.phase === 'room') school.cast(name); }
  function begin() { ways.hidden = true; school = createSchool({ order: orderOf(), on: events }); set.build('frost'); set.perch(true); nth.textContent = ''; root.classList.remove('drawing'); events.line(school.says); tell(''); }

  // ---- drawing on the picture ----
  const fit = () => { const r = globalThis.devicePixelRatio || 1; if (ink.width !== Math.round(innerWidth * r)) { ink.width = Math.round(innerWidth * r); ink.height = Math.round(innerHeight * r); } return r; };
  function stroke(points, colour) { if (!g?.beginPath) return; const r = fit(); g.clearRect(0, 0, ink.width, ink.height); if (points.length < 2) return; g.save(); g.scale(r, r); g.strokeStyle = colour; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.shadowColor = colour; g.shadowBlur = 16; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore(); }
  function done(points, size) {
    const r = readSpell(points.map(([x, y]) => [x, -y]), size); fade = 0.8;
    if (r.spell) { stroke(points, INK[r.spell]); cast(r.spell); } else tell(r.how === 'short' ? 'Draw it bigger, in one line.' : `That shape is not one of the six. ${r.near ? `It looked a little like ${SPELLS[r.near].name}. ` : ''}The spell book shows them all.`);
  }
  ink.addEventListener('pointerdown', (e) => { if (!on || school?.phase !== 'room' || !e.isPrimary) return; line = [[e.clientX, e.clientY]]; fade = 0; ink.setPointerCapture?.(e.pointerId); tell(''); });
  ink.addEventListener('pointermove', (e) => { if (!line || !e.isPrimary) return; line.push([e.clientX, e.clientY]); stroke(line, '#fff4d6'); });
  for (const t of ['pointerup', 'pointercancel']) ink.addEventListener(t, (e) => { if (!line || !e.isPrimary) return; const l = line; line = null; if (t === 'pointerup') done(l, innerHeight); else stroke([], ''); });
  addEventListener('keydown', (e) => { if (on && e.code === 'Escape' && !book.hidden) { showBook(false); bookBtn.focus({ preventScroll: true }); } });

  // ---- drawing in the air ----
  async function openEye() {
    const mine = ++asking; handBtn.textContent = 'Getting ready…'; tell('Your browser asks for the camera. The picture stays on this device.');
    try {
      const { openPen } = await import('./camera.js'); if (asking !== mine) return;
      const e = await openPen({ onRead(r) { if (!on) return; seen.classList.toggle('found', r.seen); seen.classList.toggle('pinched', r.down); const H = innerHeight * 0.75, at = r.at && [innerWidth / 2 + r.at[0] * H, innerHeight * 0.42 - r.at[1] * H];
        if (r.down && at && school?.phase === 'room') { (pen ??= []).push(at); fade = 0; stroke(pen, '#fff4d6'); } else if (pen) { const l = pen; pen = null; if (l.length > 3) done(l, H); else stroke([], ''); } } });
      if (asking !== mine || !on) { e.stop(); return; } eye = e; asking = 0; e.video.setAttribute('aria-hidden', 'true'); seen.replaceChildren(e.video); seen.hidden = false; handBtn.textContent = 'Stop the camera'; tell('Pinch thumb and first finger together to draw, open them to cast.');
    } catch (e) { if (asking !== mine) return; asking = 0; console.warn('spells: hand', e?.message ?? e); handBtn.textContent = 'Draw with my hand'; tell('No camera here, or it is not allowed. Draw on the picture instead, or use the spell book.'); }
  }
  function shutEye() { asking = 0; eye?.stop(); eye = null; pen = null; seen.hidden = true; seen.replaceChildren(); handBtn.textContent = 'Draw with my hand'; }
  document.addEventListener('visibilitychange', () => { if (document.hidden) shutEye(); });

  // ---- the picture ----
  function aim() { const T = Math.tan((camera.fov * Math.PI) / 360), tall = camera.aspect < 0.8, away = Math.max(4.4, 1.7 / (T * camera.aspect) - 1); Object.assign(controls, { minDistance: 0.3, maxDistance: 60 }); camera.position.set(tall ? 0.2 : 0.55, 1.95, away); controls.target.set(0.15, tall ? 1.0 : 1.3, -2.5); camera.lookAt(controls.target); }
  function dress() { body = getAvatar(); body.setSit?.(null); body.setWalk?.(0); body.object3d.visible = true; body.object3d.position.set(-0.5, 0, 1.2); body.object3d.rotation.set(0, Math.PI, 0); /* a little to the left, so that the door is seen past one */ }
  function enter() { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('spells'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; dress(); showSound(); begin(); aim(); }
  function leave() {
    if (!on) return; on = false; shutEye(); line = null; sound.stop(); showBook(false); root.hidden = true; root.classList.remove('drawing'); tell(''); stroke([], ''); document.body.classList.remove('in-world', 'in-story'); school = null;
    const a = getAvatar(); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); set = null; stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__spells = { enter, cast, school: () => school, set: () => set, draw: (points) => done(points, 1), look: () => ({ on, phase: school?.phase, room: school?.room?.id, n: school?.n, misses: school?.misses, says: says.textContent, note: note.hidden ? '' : note.textContent, eye: !!eye }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set || !school) return; if (body !== getAvatar()) dress(); school.tick(dt); if (!school) return; aim(); sound.tick(dt, school.phase === 'end' ? 'dawn' : 'ring', 0.7);
      if (fade > 0 && (fade -= dt) <= 0 && !line && !pen) stroke([], ''); if (school.phase === 'room' && (wait += dt) > 40 && !school.misses) { wait = -1e9; set.perch(true); tell(`${BIRD} lands on your shoulder and whispers: ${school.room.hint}`); } if (school.phase !== 'room') wait = 0;
    },
    late() {},
  };
}
