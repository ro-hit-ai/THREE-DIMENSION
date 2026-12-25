// The beach ball on the stage and in the panel (docs/GAMES.md), for two or for a group. The rules are in ball.js.
import * as THREE from 'three';
import { paint } from '../places/kit.js';
import { createBall } from './ball.js';
import { fitCamera } from './fit.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', act); return b; };
const R = 0.17, AWAY = [0, 1.2, 4]; // the ball; where someone is who is not on the stage: behind us
/** Where number i of n stands: on a wide bow, turned to one another. */
export function onBow(i, n) {
  if (n <= 2) return { x: i ? 1.2 : -1.2, z: 0, yaw: i ? -1.05 : 1.05 };
  const r = 1.45 + 0.16 * (n - 3), phi = -1.2 + (2.4 * i) / (n - 1); return { x: r * Math.sin(phi), z: 0.75 - r * Math.cos(phi), yaw: -phi * 0.95 };
}
/** Between two hands, after part k of the way: a bow through the air. */
export const flightAt = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 4 * (0.55 + 0.16 * Math.hypot(b[0] - a[0], b[2] - a[2])) * k * (1 - k), a[2] + (b[2] - a[2]) * k];

/** For the parameters see truthView.js. */
export function createBallView({ stage, rooms, getAvatar, name, cover, calm = () => false, onChange, tell = () => {} }) {
  const remote = rooms.debug.remote, view = () => rooms.view, ids = () => (view()?.peers ?? []).map((p) => p.id), muted = (id) => !!view()?.group?.muted.includes(id);
  const body = (id) => { const a = id === view()?.me ? getAvatar() : remote.avatarOf(id); return a?.object3d.visible ? a : null; }, act = (id, what) => body(id)?.play(what)?.catch?.(() => {});
  let ball = null, on = false, shown = '', drawn = '', since = 0, reached = false;
  const game = createBall({
    onTell: (...t) => tell('ball', ...t),
    send: (d) => rooms.date(d), me: () => view()?.me ?? '', others: ids, able: (id) => !muted(id), onChange: () => { draw(); onChange(); },
    onStep(s) { open(); since = 0; reached = false; if (s.step === 'hold') act(s.by, 'ballhold'); if (s.step === 'fly') act(s.by, 'ballthrow'); if (s.step === 'fall' && s.to === view()?.me) getAvatar().feel?.('sorry', 1.8); },
  });
  const says = el('p', { className: 'game-says' }), score = el('p', { className: 'game-score' }), acts = el('div', { className: 'world-row game-acts' }), foot = el('div', { className: 'world-row' }); says.setAttribute('role', 'status');
  const grab = button('🙌 Catch!', () => {}, 'primary game-catch'), box = el('div', { className: 'game-box', hidden: true }, says, grab, acts, score, foot);
  grab.addEventListener('pointerdown', (e) => { e.preventDefault(); game.catchIt(); }); grab.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); game.catchIt(); } });
  const space = (e) => { if (e.code !== 'Space' || e.repeat || !game.comes || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target?.tagName ?? '')) return; e.preventDefault(); game.catchIt(); };
  function open() {
    if (on) return; on = true; shown = '';
    if (!ball) {
      const map = paint(512, 256, (g, w, h) => { ['#ffffff', '#e23b2e', '#ffffff', '#f5c928', '#ffffff', '#2f7de1'].forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 6, 0, w / 6 + 1, h); }); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); });
      ball = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 20), new THREE.MeshStandardMaterial({ map, roughness: 0.35 })); m.castShadow = true; m.name = 'ball'; ball.add(m);
      const shade = new THREE.Mesh(new THREE.CircleGeometry(R * 1.1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); shade.name = 'shade'; ball.add(shade);
    }
    stage.scene.add(ball); remote.ride((id, i, n) => onBow(i, n), { pets: false }); addEventListener('keydown', space);
  }
  function shut() { if (!on) return; on = false; ball.removeFromParent(); removeEventListener('keydown', space); stage.standAt(null); remote.ride(null); }
  /** Between someone's hands. */
  const hands = (id) => { const a = body(id); if (!a) return AWAY; const { position: p, rotation: r } = a.object3d, k = a.viewScale ?? 1; return [p.x + 0.4 * Math.sin(r.y), 1.13 * k, p.z + 0.4 * Math.cos(r.y)]; };
  function move(dt) {
    const s = game.state, [m, shade] = ball.children, k = Math.min(1, game.way); let at = hands(s.by);
    if (s.step === 'fly') { at = flightAt(hands(s.by), hands(s.to), k); m.rotation.x += dt * 5; if (!reached && k > 0.62) { reached = true; act(s.to, 'ballreach'); } }
    else if (s.step === 'fall') { const [x, y, z] = hands(s.to), t = since, drop = Math.sqrt((2 * (y - R)) / 9.8); let up = y - 4.9 * t * t; if (t > drop) { const b = t - drop, one = 0.62; up = b < one ? R + 4.9 * b * (one - b) * 0.8 : R; } at = [x * (1 + 0.1 * t), Math.max(R, up), z + 0.35 * Math.min(t, 1.8)]; m.rotation.x += dt * 3; }
    m.position.set(...at); shade.position.set(at[0], 0.012, at[2]); shade.material.opacity = 0.32 / (1 + at[1]);
  }
  function draw() {
    const s = game.state; box.hidden = !s && !game.note; if (!s) shut();
    const ready = game.now, key = JSON.stringify([s && [s.step, s.by, s.to, s.rally, s.best, s.turn], game.tried, ready, game.note, game.lead.mayStop, ids().map((id) => [id, name(id), muted(id)])]); if (key === drawn) return; drawn = key;
    if (!s) { says.textContent = game.note; grab.hidden = acts.hidden = score.hidden = true; foot.hidden = false; foot.replaceChildren(button('Close', () => game.clearNote())); return; }
    const me = view()?.me, holds = game.holds, coming = s.step === 'fly' && s.to === me, others = ids().filter((id) => !muted(id));
    says.textContent = s.step === 'hold' ? (holds ? (others.length > 1 ? 'You have the ball! Throw it to…' : 'You have the ball!') : `${name(s.by)} has the ball.`) : s.step === 'fly' ? (coming ? (game.tried === 'early' ? 'Too early!' : 'It’s coming to you! Press when it arrives.') : `To ${name(s.to)}!`) : s.to === me ? 'You dropped it!' : `${name(s.to)} dropped it!`;
    grab.hidden = !coming; grab.disabled = !!game.tried; grab.classList.toggle('ready', ready);
    acts.hidden = !holds; acts.replaceChildren(...(holds ? others.map((id) => button(others.length > 1 ? name(id) : `Throw it to ${name(id)}`, () => game.throwTo(id), 'primary')) : []));
    score.hidden = false; score.textContent = `Rally ${s.rally} · longest ${s.best}`;
    foot.replaceChildren(...(game.lead.mayStop ? [button('Stop the game', () => game.stop())] : [])); foot.hidden = !foot.childElementCount;
  }
  return {
    box, game, label: '🏐 Beach ball',
    get on() { return !!game.state; }, get can() { return !game.state && ids().length > 0 && !muted(view()?.me); },
    start(own) { game.start(own); }, left() { game.lead.left(); }, take(id, data) { game.take(id, data); }, hello() { game.hello(); }, end() { game.end(); shut(); box.hidden = true; drawn = ''; },
    aim(cam) { cam.position.set(0, 1.5, 5.4); cam.lookAt(0, 1.05, 0); },
    tick(dt) {
      since += dt; const was = game.now; game.tick(dt); if (!game.state) return; if (was !== game.now) draw();
      const n = 1 + remote.ids.length, wide = n <= 2 ? 3.3 : 2 * (1.45 + 0.16 * (n - 3)) + 0.7; shown = fitCamera(stage, cover(), { wide, high: 2.5, at: 1.12, tilt: 0.1, more: 0.5 }, shown); move(calm() ? dt / 4 : dt);
    },
  };
}
