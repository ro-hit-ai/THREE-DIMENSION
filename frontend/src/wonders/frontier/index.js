// The page of the Dustwater frontier (docs/ZOMBIE_FRONTIER.md): a cowboy town at sundown, the dead walking in from the desert, five waves until dawn; alone, or with friends in a posse.
// Rules in waves.js, the posse in posse.js, the revolver in gun.js, the picture in place.js.
import * as THREE from 'three';
import '../../story/story.css';
import './frontier.css';
import { DATE_PLACES } from '../../party.js';
import { createStorySound } from '../../story/sound.js';
import { createGunHand } from './gun.js';
import { frontierPlace } from './place.js';
import { MOST, ME_HZ, SNAP_HZ, createPosse } from './posse.js';
import { ROUNDS, STREET, TOWN, WAVES, createFrontier, createGun } from './waves.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
const MINE = 1.1, WALK = 2.2, SPOTS = [-1.2, 1.2, -3.3, 3.3]; // where one stands, behind the barricade; metres a second along it; the places of a posse
const SAYS = { ready: 'Dustwater, at sundown. The dead are walking in from the desert. Hold the barricade until dawn: five waves.', rest: 'That wave is dust. Catch your breath, the next one is coming.', fallen: 'Too many got through, and the town falls back to the chapel. Gather yourselves and hold this wave again.' };

/** o: { stage, getAvatar, spec (), name (), place (name), reducedMotion, onEnter, onOut } */
export function initFrontier(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, canvas = stage.renderer.domElement, held = new Set(), from = new THREE.Vector3(), aimAt = new THREE.Vector3(), muzzle = new THREE.Vector3();
  let goal = null, mine = 0, on = false, set = null, town = null, gun = null, hand = null, body = null, far = 60, x = 0, aim = 0, target = null, posse = null, snap = 0, me = 0, fired = false, friends = new Map(), groan = 0, tap = null;
  DATE_PLACES.frontier = { real: (options) => (set = frontierPlace(options)) };

  const sound = createStorySound(), says = el('p'), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card low frontier-card' }, says, does), note = el('p', { className: 'story-help', hidden: true });
  const waveText = el('span', { className: 'frontier-wave' }), townText = el('span', { className: 'frontier-town' }), rounds = el('span', { className: 'frontier-rounds' }); rounds.setAttribute('aria-live', 'off');
  const loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'); for (const x_ of [says, note]) x_.setAttribute('role', 'status');
  const shootBtn = button('Shoot', () => shoot(town?.nearest()?.id ?? null), 'frontier-shoot primary'), reloadBtn = button('Reload', () => { if (gun.reload()) sound.play('click'); }, 'story-out'), bellBtn = button('Ring the bell', () => ring(), 'story-out frontier-bell'), posseBtn = button('Posse', () => showPosse(panel.hidden), 'story-out'); posseBtn.setAttribute('aria-expanded', 'false');
  const codeIn = el('input', { type: 'text', placeholder: 'Code', maxLength: 9, autocomplete: 'off', spellcheck: false }); codeIn.setAttribute('aria-label', 'Posse code');
  const posseWords = el('p', { className: 'frontier-small' }), who = el('ul'), startBtn = button('Start a posse', () => startPosse(), 'primary'), joinBtn = button('Join', () => joinPosse()), quitBtn = button('Leave the posse', () => quitPosse());
  const startRow = el('div', { className: 'frontier-row' }, startBtn), joinRow = el('div', { className: 'frontier-row' }, codeIn, joinBtn), quitRow = el('div', { className: 'frontier-row' }, quitBtn), panel = el('section', { className: 'frontier-posse story-card', hidden: true }, el('h3', { textContent: 'Posse' }), posseWords, who, startRow, joinRow, quitRow);
  /** A button to walk along the barricade while it is held: for a phone, where there are no keys. */
  const step = (code, label, text) => { const b = button(text, () => {}, 'frontier-step'); b.setAttribute('aria-label', label); b.addEventListener('pointerdown', (e) => { held.add(code); b.setPointerCapture?.(e.pointerId); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => held.delete(code)); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b; };
  const stepL = step('StepLeft', 'Walk left along the barricade', '◀'), stepR = step('StepRight', 'Walk right along the barricade', '▶');
  const root = el('section', { id: 'frontier', hidden: true }, el('header', {}, el('h2', { textContent: 'Dustwater' }), el('span', { className: 'frontier-state' }, waveText, townText), posseBtn, loud, out), panel, el('div', { className: 'frontier-low' }, note, card, el('div', { className: 'frontier-ways' }, stepL, rounds, shootBtn, reloadBtn, bellBtn, stepR))); root.setAttribute('aria-label', 'Dustwater, the zombie frontier'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }, tell = (words) => { note.textContent = words; note.hidden = !words; };
  const say = (words, ...buttons) => { says.textContent = words; does.replaceChildren(...buttons); };
  const guest = () => !!posse?.on && !posse.host;

  // ---- the frontier ----
  const events = {
    phase(p) {
      shown(); if (p === 'wave') { say(`Wave ${town.wave + 1} of ${WAVES}. Here they come.${town.has('bell') && !town.bellUsed ? ' The bell is ready.' : ''}`); tell(town.wave === 0 && !posse?.on ? `Tap or click on one to shoot. Space shoots the nearest, R reloads${town.has('bell') ? ', B rings the bell' : ''}. A and D, or the arrows, move you along the barricade.` : ''); sound.play('groan'); }
      if (p === 'ready') say(SAYS.ready, button(guest() ? 'Ready' : 'Open fire', () => go(), 'primary'));
      if (p === 'rest') say(SAYS.rest); if (p === 'fallen') { say(SAYS.fallen, button('Hold this wave again', () => go(), 'primary')); tell(''); }
      if (p === 'dawn') { set.dawn(1); sound.play('free'); const shots = posse?.on ? '' : ` You fired ${town.shots.me ?? 0} times.`; say(`The sun comes up over Dustwater, and the last of the dead crumble to dust. The town is safe.${shots}`, button('Play again', () => restart(), 'primary'), button('Leave', () => { leave(); o.onOut?.(); })); tell(''); does.firstChild.focus({ preventScroll: true }); }
    },
    joined(h) { sound.play('light'); tell(h.joins); },
    dust(z, by) { sound.play('find'); if (by === 'smith') { const to = set.where(z.id); if (to) { set.shot(set.smithAt(), to); sound.play('shot'); } } }, through() { sound.play('beat'); }, bell() { sound.play('bell'); set.ring(); },
  };
  function shown() { if (!town) return; waveText.textContent = town.phase === 'dawn' ? 'Dawn' : `Wave ${Math.min(WAVES, town.wave + 1)} of ${WAVES}`; townText.textContent = `Town ${town.town} of ${TOWN}`; bellBtn.hidden = !town.has('bell'); bellBtn.disabled = town.bellUsed || town.phase !== 'wave'; set?.helpers(town.helpers); const fight = town.phase === 'wave'; shootBtn.disabled = !fight; }
  function go() { if (guest()) { posse.send({ k: 'go' }); tell('Waiting for the host to open fire…'); } else town.start(); }
  function restart() { town = createFrontier({ seed: Math.floor(Math.random() * 1e9), on: events }); gun = createGun(); set?.sync([]); set?.dawn(0); events.phase('ready'); }
  function ring() { if (guest()) { if (town.has('bell') && !town.bellUsed) posse.send({ k: 'ring' }); } else town.ring(); }
  function shoot(id) {
    if (!town || town.phase !== 'wave') return; if (!gun.fire()) { sound.play('click'); return; } sound.play('shot'); hand?.fire(); fired = true; if (gun.loading) sound.play('click');
    const to = id === null ? null : set.where(id); if (to) { aim = Math.atan2(to.x - x, to.z - MINE); target = id; } muzzle.set(x - 0.35 * Math.cos(aim), 1.45, MINE + 0.35 * Math.sin(aim) + 0.4); if (!to) return; set.shot(muzzle, to);
    if (guest()) posse.send({ k: 'shot', id }); else town.shoot(id, 'me');
  }

  // ---- the posse ----
  async function link() { if (posse) return posse; const [{ createSignal }, { roomServerUrl }] = await Promise.all([import('../../rooms/signal.js'), import('../../rooms/protocol.js')]); let saved = ''; try { saved = localStorage.getItem('roomServer') ?? ''; } catch { /* none */ } const url = roomServerUrl(saved) ?? roomServerUrl('');
    posse = createPosse({ connect: (on_) => createSignal(url, on_), on: {
      state(w) { if (w) posseWords.textContent = w; },
      joined(code, host) { posseWords.textContent = host ? `Your posse's code is ${code.slice(0, 3)} ${code.slice(3)}. Friends can join with it from their own Dustwater (Posse, then Join). You are the host.` : `You are in posse ${code.slice(0, 3)} ${code.slice(3)}. The host starts each wave.`; if (!host) { town.phase = 'ready'; events.phase('ready'); } drawPosse(); },
      peers(list) { for (const id of [...friends.keys()]) if (!list.includes(id)) friends.delete(id); set?.friends(friends); drawPosse(); },
      snapshot(s) { town.adopt(s); shown(); }, shot(id, by) { const z = set.where(id); if (z && friends.get(by)) set.shot(new THREE.Vector3(friends.get(by).x, 1.45, MINE + 0.4), z); town.shoot(id, by); },
      me(id, info) { friends.set(id, info); set?.friends(friends); drawPosse(); if (info.fired) sound.play('shot'); }, ring() { town.ring(); }, go() { town.start(); },
      hostLeft() { tell('The host has left. You carry on as the host.'); drawPosse(); },
    } }); return posse;
  }
  async function startPosse() { (await link()).start(); posseWords.textContent = 'Opening a posse…'; }
  async function joinPosse() { const why = (await link()).join(codeIn.value); posseWords.textContent = why ?? 'Joining…'; }
  function quitPosse() { const was = guest(); posse?.leave(); friends.clear(); set?.friends(friends); posseWords.textContent = 'Hold the town alone, or with up to three friends: start a posse and share its code.'; drawPosse(); if (was && town) restart(); } // a guest's town was the host's: one starts one's own
  /** Everyone of a posse has a place of their own along the barricade, by the room server's ids, so nobody stands inside anybody else; alone, the middle. */
  function place() { const all = posse?.on ? [posse.you, ...posse.peers].filter(Boolean).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : []; const i = Math.max(0, all.indexOf(posse?.you)); const want = all.length > 1 ? SPOTS[i % SPOTS.length] : 0; if (want !== mine) { mine = want; goal = want; } }
  function drawPosse() { const inIt = !!posse?.on; startRow.hidden = joinRow.hidden = inIt; quitRow.hidden = !inIt; who.replaceChildren(...(inIt ? [el('li', { textContent: `${o.name?.() ? `${o.name()} (you)` : 'You'}${posse.host ? ', the host' : ''}` }), ...[...friends.values()].map((f) => el('li', { textContent: f.name || 'Friend' }))] : [])); posseBtn.textContent = inIt ? `Posse · ${friends.size + 1}` : 'Posse'; posseBtn.setAttribute('aria-label', inIt ? `Posse, ${friends.size + 1} of ${MOST}` : 'Posse'); place(); }
  function showPosse(open) { panel.hidden = !open; posseBtn.setAttribute('aria-expanded', String(open)); if (open && !posseWords.textContent) posseWords.textContent = 'Hold the town alone, or with up to three friends: start a posse and share its code.'; drawPosse(); }

  // ---- aiming: a tap on one of them, and the keys ----
  canvas.addEventListener('pointerdown', (e) => { if (on && e.isPrimary) tap = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => { if (!on || !tap || !e.isPrimary) return; const [x0, y0] = tap; tap = null; if (Math.hypot(e.clientX - x0, e.clientY - y0) > 12 || town?.phase !== 'wave') return; const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); const id = set.pick(ray.ray.origin, ray.ray.direction); if (id !== null) shoot(id); else tell(''); });
  addEventListener('keydown', (e) => { if (!on || e.altKey || e.ctrlKey || e.metaKey || e.target?.closest?.('input, textarea')) return; const c = e.code; if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(c)) { held.add(c); e.preventDefault(); } else if (c === 'Space') { if (e.target?.closest?.('button')) return; e.preventDefault(); shoot(town?.nearest()?.id ?? null); } else if (c === 'KeyR') { if (gun.reload()) sound.play('click'); } else if (c === 'KeyB') ring(); });
  addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());

  // ---- the picture ----
  function aimCamera(dt) { const T = Math.tan((camera.fov * Math.PI) / 360), tall = camera.aspect < 0.8, back = Math.max(4.8, (tall ? 3.2 : 2.6) / (T * camera.aspect) - 3); from.set(x * 0.6 + (tall ? 0.5 : 0.9), tall ? 3.4 : 2.9, MINE + back); aimAt.set(x * 0.3 + 0.3, 1.2, -12); /* a little over the right shoulder, so that the revolver is seen */ Object.assign(controls, { minDistance: 0.3, maxDistance: 80 }); const k = dt > 0.5 ? 1 : 1 - Math.exp(-4 * dt); camera.position.lerp(from, k); controls.target.lerp(aimAt, k); camera.lookAt(controls.target); }
  function dress() { hand?.dispose(); body = getAvatar(); body.setSit?.(null); body.setWalk?.(0); body.object3d.visible = true; body.object3d.position.set(x, 0, MINE); body.object3d.rotation.set(0, Math.PI, 0); hand = createGunHand(body); hand.up(1); }
  function enter() { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('frontier'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; x = 0; aim = 0; mine = 0; goal = null; showSound(); restart(); dress(); aimCamera(1); }
  function leave() {
    if (!on) return; on = false; quitPosse(); showPosse(false); held.clear(); sound.stop(); hand?.dispose(); hand = null; root.hidden = true; tell(''); document.body.classList.remove('in-world', 'in-story');
    const a = getAvatar(); a.setWalk?.(0); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); set = null; town = null; stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__frontier = { enter, shoot, town: () => town, set: () => set, posse: () => posse, look: () => ({ on, x, phase: town?.phase, wave: town?.wave, town: town?.town, walking: town?.walking.length, helpers: town?.helpers, rounds: gun?.rounds, posse: posse?.code ?? null, host: posse?.host ?? null, says: says.textContent, note: note.hidden ? '' : note.textContent }) };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set || !town) return; if (body !== getAvatar()) dress(); gun.tick(dt);
      if (guest()) town.drift(dt); else town.tick(dt); if (!town) return; set.sync(town.zombies);
      let push = 0, go = WALK * dt; for (const k of held) push += k === 'ArrowLeft' || k === 'KeyA' || k === 'StepLeft' ? -1 : 1; if (push) goal = null; else if (goal !== null) { const d = goal - x; if (Math.abs(d) < 0.05) { x = goal; goal = null; } else { push = Math.sign(d); go = Math.min(go, Math.abs(d)); /* to the spot, never past it */ } } x = Math.max(-STREET + 0.5, Math.min(STREET - 0.5, x + push * go)); body.setWalk?.(push ? 1 : 0);
      const t = target !== null ? set.where(target) : null; if (!t) target = null; const want = t ? Math.atan2(t.x - x, t.z - MINE) : Math.PI; aim += Math.atan2(Math.sin(want - aim), Math.cos(want - aim)) * (1 - Math.exp(-12 * dt));
      body.object3d.position.set(x, 0, MINE); body.object3d.rotation.y = push ? (push > 0 ? Math.PI / 2 : -Math.PI / 2) : aim; hand?.up(push ? 0.3 : 1); hand?.aim(t ? Math.atan2(t.y - 1.45, Math.hypot(t.x - x, t.z - MINE)) : 0);
      if (posse?.on) { if (posse.host && (snap -= dt) <= 0) { snap = 1 / SNAP_HZ; posse.send(town.snapshot()); } if ((me -= dt) <= 0) { me = 1 / ME_HZ; posse.send({ k: 'me', x, aim: Math.atan2(Math.sin(aim - Math.PI), Math.cos(aim - Math.PI)), name: o.name?.() ?? '', shirt: o.spec?.()?.shirt_color ?? '#8a5a3a', fired }); fired = false; } }
      if (town.phase === 'wave' && (groan -= dt) <= 0) { groan = 4 + 5 * Math.random(); if (town.walking.some((z) => z.z > -12)) sound.play('groan'); }
      rounds.textContent = gun.loading ? 'Reloading…' : `${'●'.repeat(gun.rounds)}${'○'.repeat(ROUNDS - gun.rounds)}`; rounds.setAttribute('aria-label', gun.loading ? 'Reloading' : `${gun.rounds} of ${ROUNDS} rounds`); shown();
      sound.tick(dt, town.phase === 'dawn' ? 'dawn' : town.phase === 'wave' ? 'storm' : 'night', 0.7); aimCamera(dt);
    },
    late(dt) { if (on) hand?.update(dt); },
  };
}
