// The page of the Gravity Ring (docs/GRAVITY_RING.md): goes in and out, reads the hand, the pull on the picture, the keys and the arrows, and says what there is to do. Rules in fall.js, puzzles in rooms.js, picture in place.js.
import '../../story/story.css';
import './gravity.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { createFall } from './fall.js';
import { createHairFall } from './hairFall.js';
import { MIDDLE, ringPlace } from './place.js';
import { createRingHand } from './ringHand.js';
import { ROOMS } from './rooms.js';

const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }, HELP = 16, REST = 2.2, PULL = 16; // seconds until one is helped, and between two rooms; pixels until a pull counts
const WAYS = [['Up left', -1, 1], ['Up', 0, 1], ['Up right', 1, 1], ['Left', -1, 0], null, ['Right', 1, 0], ['Down left', -1, -1], ['Down', 0, -1], ['Down right', 1, -1]];
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };

/** o: { stage, getAvatar, place (name), reducedMotion, onEnter, onOut } */
export function initGravity(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, canvas = stage.renderer.domElement, held = new Set();
  let on = false, set = null, fall = null, nth = 0, idle = 0, rest = 0, over = false, body = null, hand = null, hair = null, eye = null, asking = 0, pull = null, helped = false, float = 0, far = 60, hit = 0;
  DATE_PLACES.gravity = { real: (options) => (set = ringPlace(options)) };

  const sound = createStorySound(), says = el('p'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low' }, says, does), nthText = el('span', { className: 'gravity-nth' });
  const note = el('p', { className: 'story-help', hidden: true }), seen = el('div', { className: 'gravity-seen', hidden: true }), loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out');
  const handBtn = button('Use my hand', () => (eye || asking ? shutEye() : openEye()), 'story-out'), padBtn = button('Arrows', () => { pad.hidden = !pad.hidden; padBtn.setAttribute('aria-expanded', String(!pad.hidden)); }, 'story-out');
  const pad = el('div', { className: 'gravity-pad', hidden: true }, ...WAYS.map((w) => { if (!w) return el('i'); const b = button('', () => point(w[1], w[2])); b.setAttribute('aria-label', `Down is: ${w[0].toLowerCase()}`); b.style.setProperty('--to', `${Math.atan2(w[1], w[2])}rad`); return b; })); pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Where down is'); padBtn.setAttribute('aria-expanded', 'false');
  for (const x of [says, note]) x.setAttribute('role', 'status');
  const root = el('section', { id: 'gravity', hidden: true }, el('header', {}, el('h2', { textContent: 'The Gravity Ring' }), nthText, loud, out), seen, el('div', { className: 'gravity-low' }, note, card, pad, el('div', { className: 'gravity-ways' }, handBtn, padBtn))); root.setAttribute('aria-label', 'The Gravity Ring'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); };
  const tell = (words) => { note.textContent = words; note.hidden = !words; };

  function point(x, y) { if (!on || over || !fall || rest > 0) return; fall.point(x, y); hand?.to(...fall.down); }
  // ---- a pull on the picture, and the keys ----
  canvas.addEventListener('pointerdown', (e) => { if (on && e.isPrimary) pull = [e.clientX, e.clientY]; });
  addEventListener('pointermove', (e) => { if (!on || !pull || !e.isPrimary) return; const x = e.clientX - pull[0], y = pull[1] - e.clientY, l = Math.hypot(x, y); if (l < PULL) return; point(x, y); if (l > 4 * PULL) { const k = 1 - (4 * PULL) / l; pull[0] += x * k; pull[1] -= y * k; } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.isPrimary) pull = null; });
  addEventListener('keydown', (e) => { if (!on || !KEYS[e.code] || e.altKey || e.ctrlKey || e.metaKey) return; e.preventDefault(); held.add(e.code); keys(); }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => { held.clear(); pull = null; });
  function keys() { let x = 0, y = 0; for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; } if (x || y) point(x, y); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) shutEye(); });

  // ---- the hand before the camera ----
  async function openEye() {
    const mine = ++asking; handBtn.textContent = 'Getting ready…'; tell('Your browser asks for the camera. The picture stays on this device.');
    try {
      const { openHand } = await import('./camera.js'); if (asking !== mine) return;
      const e = await openHand({ onRead(r) { if (!on) return; seen.classList.toggle('pinched', r.pinched); seen.classList.toggle('found', r.seen); if (r.to) point(...r.to); } });
      if (asking !== mine || !on) { e.stop(); return; } eye = e; asking = 0; e.video.setAttribute('aria-hidden', 'true'); seen.replaceChildren(e.video); seen.hidden = false; handBtn.textContent = 'Stop the camera'; tell('Pinch thumb and finger together and move your hand: down follows it.');
    } catch (e) { if (asking !== mine) return; asking = 0; console.warn('gravity: hand', e?.message ?? e); handBtn.textContent = 'Use my hand'; tell('No camera here, or it is not allowed. Pull the picture instead, or use the arrows.'); }
  }
  function shutEye() { asking = asking ? asking + 1 : 0; if (asking) { tell(''); } asking = 0; eye?.stop(); eye = null; seen.hidden = true; seen.replaceChildren(); handBtn.textContent = 'Use my hand'; }

  // ---- the rooms ----
  function begin(i) {
    nth = i; idle = rest = 0; over = helped = false; float = 0; const room = ROOMS[i];
    fall = createFall(room, {
      lamp() { sound.play('lamp'); idle = 0; helped = false; tell(''); if (fall.done) { rest = REST; tell(i + 1 < ROOMS.length ? 'All lamps are lit.' : ''); } },
      plate() { sound.play('find'); idle = 0; tell('The bars are open.'); }, lost(t) { tell(t.kind === 'car' ? 'The car fell out. It comes back.' : 'The spark fell out. It comes back.'); }, hit(t) { if (hit <= 0) { hit = 0.25; if (t.kind === 'spark') sound.play('tick'); } },
    });
    set.build(room, fall); hand?.to(...fall.down); hand?.up(1); nthText.textContent = `${i + 1} of ${ROOMS.length}`; says.textContent = i ? room.says : `${room.says} ${matchMedia('(pointer: coarse)').matches ? 'Pull the picture.' : 'Pull the picture, or use the arrow keys.'}`; does.replaceChildren(); tell('');
  }
  function finish() {
    over = true; fall.pull(0); hand?.up(0); sound.play('free'); says.textContent = 'All lamps are lit. The ring lets go, and nothing is heavy any more.'; tell(''); shutEye(); pad.hidden = true; padBtn.setAttribute('aria-expanded', 'false');
    for (const t of fall.things) { t.vx = (Math.random() - 0.5) * 0.3; t.vy = 0.15 + 0.2 * Math.random(); } const again = button('Play again', () => { root.classList.remove('over'); begin(0); }, 'primary'); does.replaceChildren(again, button('Leave', () => { leave(); o.onOut?.(); })); root.classList.add('over'); again.focus({ preventScroll: true });
  }
  /** The whole ring in the picture, and room for the words below it. */
  function aim() {
    const T = Math.tan((camera.fov * Math.PI) / 360), tall = camera.aspect < 0.8, away = Math.max(2.05 / (T * camera.aspect), 2.75 / T), low = tall ? 1.05 : 0.5; Object.assign(controls, { minDistance: 0.5, maxDistance: 60 }); controls.target.set(0, MIDDLE - low, 0); camera.position.set(0, MIDDLE - low + 0.25, away);
  }
  function dress() { hand?.dispose(); hair?.stop(); body = getAvatar(); hand = createRingHand(body); hair = createHairFall(body); if (fall) hand.to(...fall.down); hand.up(over ? 0 : 1); body.setWalk?.(0); body.setSit?.(null); body.object3d.position.set(0, 0, 0); body.object3d.rotation.set(0, 0, 0); }
  function enter() {
    if (on) return; on = true; o.onEnter(); root.hidden = false; root.classList.remove('over'); document.body.classList.add('in-world', 'in-story'); o.place('gravity'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; dress(); showSound(); begin(0); aim();
  }
  function leave() {
    if (!on) return; on = false; shutEye(); hand?.dispose(); hair?.stop(); hand = hair = fall = null; held.clear(); pull = null; sound.stop(); root.hidden = true; pad.hidden = true; padBtn.setAttribute('aria-expanded', 'false'); tell(''); document.body.classList.remove('in-world', 'in-story');
    const a = getAvatar(); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__gravity = { begin, point, enter, fall: () => fall, look: () => ({ on, nth, idle, rest, over, note: note.textContent, says: says.textContent, eye: !!eye }), run(s) { for (let t = 0; t < s; t += 1 / 60) fall?.tick(1 / 60); }, set: () => set, hairHead: () => hair?.head };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !fall || !set) return; if (body !== getAvatar()) dress(); hit -= dt; aim(); keys(); fall.tick(dt); sound.tick(dt, over ? 'dawn' : 'below');
      const [x, y] = fall.down, a = body.object3d, ease = 1 - Math.exp(-3 * dt), lean = over ? 0 : 0.1 * x * (o.reducedMotion() ? 0 : 1); a.rotation.z += (lean - a.rotation.z) * ease; float += ((over ? 1 : 0) - float) * (1 - Math.exp(-0.7 * dt)); a.position.y = float * (0.32 + (o.reducedMotion() ? 0 : 0.04 * Math.sin(performance.now() / 900)));
      hair?.to(over ? 0 : x, over ? 0.6 : y, over ? 0.7 : 1 - Math.max(0, -y) ** 4, dt); // as it always lies when down is down
      if (rest > 0 && (rest -= dt) <= 0) { if (nth + 1 < ROOMS.length) begin(nth + 1); else finish(); return; }
      if (!over && rest <= 0 && (idle += dt) > HELP && !helped) { helped = true; tell(ROOMS[nth].help); }
    },
    late(dt) { if (on) hand?.update(dt); },
  };
}
