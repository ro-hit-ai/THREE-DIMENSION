// The page of Meet Your Future Self (docs/FUTURE_SELF.md): through a portal to a place of the future, chosen by chance, where an older one of oneself waits with a mission. When it is done, the portal opens again and one goes home.
// Rules in mission.js, walking in roam.js, the older one's look in older.js, the picture in place.js.
import * as THREE from 'three';
import '../../story/story.css';
import './future.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { ELDER, OUT, PLATE, PORTAL, createVisit, outOf, pickVisit } from './mission.js';
import { olderKey, olderSpec } from './older.js';
import { futurePlace } from './place.js';
import { createRoam } from './roam.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const SEARCH = { letters: 'Find the three letters.', seeds: 'Find the three seeds.', notes: 'Catch the three notes of light.', lamps: 'Light the three lamps: walk up to each.' };
const HELP = 'Walk with the arrow keys, or tap where to go. The column of light shows the way.';

/** o: { stage, getAvatar, spec (), look (), place (name), reducedMotion, onEnter, onOut } */
export function initFuture(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, canvas = stage.renderer.domElement, held = new Set(), aimAt = new THREE.Vector3(), focus = new THREE.Vector3();
  let view = 0, reach = 5, lift = 2.6, wide = 0, on = false, set = null, visit = null, walk = null, body = null, elder = null, elderKey = '', making = 0, ghost = null, talk = 0, far = 60, tap = null, said = '';
  DATE_PLACES.future = { real: (options) => (set = futurePlace({ ...options, visit })) };

  const sound = createStorySound(), says = el('p'), does = el('div', { className: 'story-does' }), who = el('strong'), card = el('div', { className: 'story-card low future-card' }, el('div', { className: 'story-by' }, who), says, does), note = el('p', { className: 'story-help', hidden: true }), count = el('span', { className: 'future-count' });
  const loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'), title = el('h2', { textContent: 'Your Future Self' }), year = el('span', { className: 'future-year' }); for (const x of [says, note]) x.setAttribute('role', 'status');
  const root = el('section', { id: 'future', hidden: true }, el('header', {}, title, year, count, loud, out), el('div', { className: 'future-low' }, note, card)); root.setAttribute('aria-label', 'Your Future Self'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; };
  const say = (by, words, ...buttons) => { who.textContent = by; says.textContent = words; does.replaceChildren(...buttons); said = words; };
  const goThere = () => { const g = visit?.goal; if (g) walk.go(g[0], g[1]); };

  // ---- the older one: one's own avatar, years on (rooms/remote.js builds a body of its own) ----
  async function makeElder() {
    const me = getAvatar(), spec = olderSpec(o.spec?.() ?? {}, visit.place.year - new Date().getFullYear()), look = me.canWear ? o.look?.() : null, key = olderKey(me.kind, spec, look);
    if (elder && elderKey === key) { stand(); return; } const mine = ++making; dropElder();
    try {
      const { buildBody } = await import('../../rooms/remote.js'), a = await buildBody(me.kind, spec, stage.renderer); if (mine !== making) return; if (look && a.canWear) a.wear(look); elder = a; elderKey = key; stand(); ghost && (ghost.visible = false);
    } catch (e) { console.warn('future: the older one', e); }
  }
  function stand() { if (!elder || !on) return; stage.scene.add(elder.object3d); elder.object3d.position.set(ELDER[0], 0.12, ELDER[1]); elder.object3d.rotation.set(0, 0, 0); elder.setWalk?.(0); elder.setSit?.(null); }
  function dropElder() { if (elder) stage.scene.remove(elder.object3d); elder = null; elderKey = ''; }
  /** Until the body is there (or when it cannot be built): a figure of light where they stand. */
  function makeGhost() {
    if (ghost) return; const m = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }), g = new THREE.Group(), body_ = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.95, 6, 16), m), head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m);
    body_.position.y = 0.75; head.position.y = 1.55; g.add(body_, head); g.name = 'future ghost'; ghost = g;
  }

  // ---- what happens ----
  const events = {
    phase(p) {
      if (p === 'meet') { say('', `${visit.place.says} Someone is waiting for you over there.`, button('Go to them', goThere)); tell(HELP); set.goal(visit.goal); }
      if (p === 'search') { say('', `${SEARCH[visit.mission.id]} ${visit.left} left.`, button('Walk to the next one', goThere)); tell(''); set.goal(visit.goal); counted(); elder?.play?.('point_r'); }
      if (p === 'bring') { say('', 'You have all of them. Bring them back.', button('Go back to them', goThere)); set.goal(visit.goal); counted(); }
      if (p === 'home') { set.portal(1); sound.play('light'); say('', 'The portal is open. Walk through it to go home.', button('Walk to the portal', goThere)); set.goal(visit.goal); elder?.play?.('wave'); }
      if (p === 'done') home();
      if (p === 'talk' || p === 'part') { walk.go(null); set.goal(null); tell(''); }
    },
    heard(line) { talk = Math.min(4, 1.2 + line.length / 26); say('You, years from now', line, button(visit.phase === 'part' && visit.line === visit.lines.length - 1 ? 'Goodbye' : 'Next', () => visit.next(), 'primary')); does.firstChild.focus({ preventScroll: true }); if (visit.phase === 'talk' && visit.line === 0) elder?.play?.('wave'); },
    found(t) { sound.play(visit.mission.id === 'lamps' ? 'lamp' : 'find'); counted(); say('', `${t.name}. ${t.found}${visit.left ? ` ${visit.left} left.` : ''}`, ...(visit.left ? [button('Walk to the next one', goThere)] : [])); set.goal(visit.goal); },
  };
  const counted = () => { count.textContent = visit.phase === 'search' || visit.phase === 'bring' ? `${visit.things.length - visit.left} of ${visit.things.length}` : ''; };
  function home() {
    set.goal(null); sound.play('free'); count.textContent = ''; body.object3d.visible = false;
    say('', `You step back through the portal, and you are home again. ${visit.place.name[0].toUpperCase()}${visit.place.name.slice(1)} is still there, ${visit.place.year - new Date().getFullYear()} years away, waiting for you.`, button('Another visit', () => begin(), 'primary'), button('Leave', () => { leave(); o.onOut?.(); })); does.firstChild.focus({ preventScroll: true });
  }
  function begin() {
    const first = !visit; visit = createVisit(pickVisit(), events); walk = createRoam({ radius: PLATE, at: outOf(0.2), rocks: [[ELDER[0], ELDER[1], 0.75]] }); walk.yaw = Math.atan2(-PORTAL[0], -PORTAL[1]); view = walk.yaw + Math.PI;
    if (!first || set) { o.place(null); } o.place('future'); dress(); year.textContent = String(visit.place.year); count.textContent = ''; set.portal(0.25); walk.go(...outOf(OUT));
    makeGhost(); set.group.add(ghost); ghost.position.set(ELDER[0], 0.12, ELDER[1]); ghost.visible = !elder; makeElder();
    sound.play('light'); say('', `The portal takes you to ${visit.place.name}, ${visit.place.year}.`); tell('');
  }

  // ---- walking: the keys, and a tap on the floor ----
  addEventListener('keydown', (e) => { if (!on || e.altKey || e.ctrlKey || e.metaKey) return; if (KEYS[e.code] && !e.target.closest?.('input, textarea')) { e.preventDefault(); held.add(e.code); } });
  addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear()); document.addEventListener('visibilitychange', () => { if (document.hidden) held.clear(); });
  canvas.addEventListener('pointerdown', (e) => { if (on && e.isPrimary) tap = [e.clientX, e.clientY, performance.now()]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!on || !tap || !e.isPrimary || !walk || !['meet', 'search', 'bring', 'home'].includes(visit?.phase)) return; const [x0, y0, t0] = tap; tap = null; if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10 || performance.now() - t0 > 600) return;
    const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (hit) walk.go(hit.x, hit.z);
  });
  /** The keys, as the camera sees it: up goes where it looks. */
  function push() { let a = 0, b = 0; for (const k of held) { a += KEYS[k][0]; b -= KEYS[k][1]; } if (!a && !b) return null; const fx = Math.sin(view), fz = Math.cos(view); return [b * fx - a * fz, b * fz + a * fx]; }

  // ---- the picture ----
  /** The camera stands behind one, looking the way one should go next (the goal), so the next thing is always in the picture; while they talk, from the side, at both. */
  function aim(dt) {
    const T = Math.tan((camera.fov * Math.PI) / 360), tall = camera.aspect < 0.8, talking = visit.phase === 'talk' || visit.phase === 'part', k = dt > 0.5 ? 1 : 1 - Math.exp(-3 * dt), px = walk.x, pz = walk.z, g = talking ? ELDER : visit.phase === 'arrive' ? PORTAL : visit.goal; // stepping out: one is seen coming through it
    if (g && Math.hypot(g[0] - px, g[1] - pz) > 1.4) { const want = Math.atan2(g[0] - px, g[1] - pz); view += Math.atan2(Math.sin(want - view), Math.cos(want - view)) * (dt > 0.5 ? 1 : 1 - Math.exp(-1.6 * dt)); }
    const fx = Math.sin(view), fz = Math.cos(view), rx = -fz, rz = fx, mid = talking ? [(px + ELDER[0]) / 2, (pz + ELDER[1]) / 2] : [px, pz], back = talking ? Math.max(3.4, 1.5 / (T * camera.aspect)) : Math.max(4.6, (tall ? 2.4 : 2.1) / (T * camera.aspect)), side = talking ? 2.0 : 0;
    focus.lerp(aimAt.set(mid[0], 0, mid[1]), k); reach += (back - reach) * k; lift += ((talking ? 1.9 : 2.6) - lift) * k; wide += (side - wide) * k; // the camera goes round one, never through: only where it looks at is eased, and how far
    camera.position.set(focus.x - fx * reach + rx * wide, lift, focus.z - fz * reach + rz * wide); controls.target.set(focus.x + fx * (talking ? 0 : 1.6), talking ? 1.25 : 1.0 - (tall ? 0.3 : 0.1), focus.z + fz * (talking ? 0 : 1.6)); Object.assign(controls, { minDistance: 0.3, maxDistance: 60 }); camera.lookAt(controls.target);
  }
  function dress() { body = getAvatar(); body.setSit?.(null); body.object3d.visible = true; body.object3d.position.set(walk.x, 0, walk.z); body.object3d.rotation.set(0, walk.yaw, 0); }
  function enter() { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; showSound(); visit = null; begin(); aim(1); }
  function leave() {
    if (!on) return; on = false; making++; held.clear(); tap = null; sound.stop(); root.hidden = true; tell(''); document.body.classList.remove('in-world', 'in-story'); if (elder) stage.scene.remove(elder.object3d); ghost?.removeFromParent();
    const a = getAvatar(); a.setWalk?.(0); a.object3d.visible = true; a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); set = null; stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__future = { enter, visit: () => visit, walk: () => walk, set: () => set, elder: () => elder, go: (x, z) => walk.go(x, z), look: () => ({ on, phase: visit?.phase, place: visit?.place.id, mission: visit?.mission.id, left: visit?.left, at: walk && [+walk.x.toFixed(2), +walk.z.toFixed(2)], cam: camera.position.toArray().map((v) => +v.toFixed(2)), view: +view.toFixed(2), elder: !!elder, says: says.textContent, note: note.hidden ? '' : note.textContent }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set || !visit) return; if (body !== getAvatar()) dress(); const free = ['arrive', 'meet', 'search', 'bring', 'home'].includes(visit.phase);
      walk.tick(dt, free && visit.phase !== 'arrive' ? push() : null); visit.tick(dt, walk.x, walk.z); if (!on) return; if (visit.phase === 'done') { body.setWalk?.(0); sound.tick(dt, 'dawn', 0.8); return; }
      const a = body.object3d; a.position.set(walk.x, 0, walk.z); const yaw = visit.phase === 'talk' || visit.phase === 'part' ? Math.atan2(ELDER[0] - walk.x, ELDER[1] - walk.z) : walk.yaw; a.rotation.y += Math.atan2(Math.sin(yaw - a.rotation.y), Math.cos(yaw - a.rotation.y)) * (1 - Math.exp(-8 * dt)); body.setWalk?.(walk.speed > 0.08 ? walk.speed / 1.4 : 0); set.follow(walk.x, walk.z);
      if (elder) { const e = elder.object3d, to = Math.atan2(walk.x - ELDER[0], walk.z - ELDER[1]); e.rotation.y += Math.atan2(Math.sin(to - e.rotation.y), Math.cos(to - e.rotation.y)) * (1 - Math.exp(-3 * dt)); talk -= dt; elder.setSpeaking?.(talk > 0); elder.setReducedMotion?.(o.reducedMotion()); elder.update(dt); }
      if (ghost?.visible) { ghost.rotation.y = Math.atan2(walk.x - ELDER[0], walk.z - ELDER[1]); ghost.children.forEach((c) => (c.material.opacity = 0.3 + (o.reducedMotion() ? 0.1 : 0.12 * Math.sin(performance.now() / 300)))); }
      sound.tick(dt, visit.phase === 'home' ? 'dawn' : 'below', 0.8); aim(dt);
    },
    late() {},
  };
}
