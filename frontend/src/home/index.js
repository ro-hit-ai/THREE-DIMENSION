// One's own place on the stage (docs/MY_PLACE.md): walking about in it, sitting down, and furnishing it. As in the World the avatar stays in the middle of the
// stage and the flat moves under it. The rules are in plan.js and walk.js, the room in flat.js. Everything is kept in this browser; nothing is sent.
import * as THREE from 'three';
import './place.css';
import { icon, label } from '../ui/icons.js';
import { DATE_PLACES } from '../party.js';
import { COVERS, FLOORS, GROUPS, LIGHTS, PIECES, WALLS } from './pieces.js';
import { MOST, ROOM, firstPlan, fresh, inside, keepPlan, keptPlan, onWall, putIn, readPlan, rest, settle, stand, takeOut, trouble, turnBy, writePlan } from './plan.js';
import { canSit, createWalker, seatFor, seatsOf } from './walk.js';
import { createFlat } from './flat.js';
import { picturesOf } from './thumbs.js';

const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const TAP = 450, STILL = 7, BACK = 40; // ms and px: longer or further is turning the view; steps one can take back
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (words, act, className = '', sign = null) => { const b = el('button', { type: 'button', className }); if (sign) label(b, sign, words); else b.textContent = words; b.addEventListener('click', act); return b; };

/** @param place (name | null) shows a place (main.js); pets pets/index.js; onEnter () puts everything else away */
export function initPlace({ stage, getAvatar, place, pets = null, onEnter = () => {}, storage = window.localStorage }) {
  const canvas = stage.renderer.domElement, held = new Set(), { controls, camera } = stage, ray = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let on = false, plan = keptPlan(storage), flat = null, walker = null, furnishing = false, chosen = null, grab = null, down = null, past = [], tab = 'Seats';
  DATE_PLACES.flat = { real: () => (flat = createFlat(() => plan)) };

  // ---- the screen ----
  const says = el('p', { className: 'place-note' }); says.setAttribute('role', 'status'); let quiet = 0;
  const say = (text) => { says.textContent = text; clearTimeout(quiet); if (text) quiet = setTimeout(() => { says.textContent = ''; }, 5000); };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const furnishBtn = button('Furnish', () => furnish(true), 'primary', 'lamp'), sitBtn = button('Sit', sitOrStand, '', 'sofa'), lightBtn = button('', () => change({ light: plan.light === 'day' ? 'evening' : 'day' })), petBtn = button('', () => pets?.act('love'), '', 'paw'), leaveBtn = button('Leave', () => { leave(); document.getElementById('nav-home')?.click(); }, '', 'exit');
  const bar = el('div', { className: 'place-bar', role: 'group' }, furnishBtn, sitBtn, petBtn, lightBtn, leaveBtn); bar.setAttribute('aria-label', 'My place');
  const tabs = el('div', { className: 'place-tabs', role: 'group' }), tiles = el('div', { className: 'place-tiles' }); tabs.setAttribute('aria-label', 'What to choose from');
  const undoBtn = button('Undo', undo, '', 'undo'), doneBtn = button('Done', () => furnish(false), 'primary');
  const title = el('h2', { textContent: 'Furnish', tabIndex: -1 }), side = el('aside', { className: 'place-side', hidden: true }, el('div', { className: 'place-head' }, title, undoBtn, doneBtn), tabs, tiles); side.setAttribute('aria-label', 'Furnish');
  const name = el('strong'), covers = el('div', { className: 'place-covers', role: 'group' }), acts = el('div', { className: 'place-row place-acts', role: 'group' }); covers.setAttribute('aria-label', 'Colour or fabric');
  const card = el('div', { className: 'place-card', hidden: true, role: 'group' }, name, closing(), covers, acts); card.setAttribute('aria-label', 'The chosen piece');
  function closing() { const b = button('×', () => choose(null), 'place-x'); b.setAttribute('aria-label', 'Let go of it'); return b; }
  const root = el('div', { id: 'my-place', hidden: true }, says, bar, side, card); document.body.append(root);

  function drawBar() {
    bar.hidden = furnishing; const s = walker?.seated; label(sitBtn, s ? 'walk' : 'sofa', s ? 'Stand' : 'Sit'); sitBtn.hidden = !s && !seatsOf(plan).length;
    label(lightBtn, plan.light === 'day' ? 'moon' : 'sun', plan.light === 'day' ? 'Evening' : 'Day'); petBtn.hidden = !pets?.pet; if (pets?.pet) label(petBtn, 'paw', `Stroke ${pets.pet.name}`);
  }
  function drawTabs() {
    tabs.replaceChildren(...[...GROUPS, 'Room'].map((g) => { const b = button(g, () => { tab = g; drawTabs(); drawTiles(); }); b.setAttribute('aria-pressed', String(g === tab)); return b; }));
    tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  const swatch = ([words, colour], pressed, act) => { const b = button('', act, 'place-swatch'); b.style.background = colour; b.title = words; b.setAttribute('aria-label', words); b.setAttribute('aria-pressed', String(pressed)); return b; };
  const FLOOR_LOOKS = ['repeating-linear-gradient(0deg, #a98658 0 7px, #b89467 7px 14px, #6e5233 14px 15px)', 'repeating-linear-gradient(45deg, #b79468 0 6px, #a5825a 6px 12px)', 'repeating-linear-gradient(0deg, #4a3222 0 7px, #553a28 7px 14px, #2a1b12 14px 15px)', 'linear-gradient(135deg, #a7a198, #989289)'];
  function drawTiles() {
    undoBtn.disabled = !past.length; tiles.dataset.tab = tab;
    if (tab === 'Room') {
      const row = (words, list) => el('section', {}, el('h3', { textContent: words }), el('div', { className: 'place-looks' }, ...list)), look = (words, back, pressed, act) => { const i = el('i'); i.style.background = back; const b = el('button', { type: 'button' }, i, el('span', { textContent: words })); b.setAttribute('aria-pressed', String(pressed)); b.addEventListener('click', act); return b; };
      tiles.replaceChildren(row('Walls', WALLS.map(([w, c], i) => look(w, c, plan.wall === i, () => change({ wall: i })))), row('Floor', FLOORS.map(([w], i) => look(w, FLOOR_LOOKS[i], plan.floor === i, () => change({ floor: i })))),
        row('Light', LIGHTS.map((l) => look(l === 'day' ? 'Day' : 'Evening', l === 'day' ? 'linear-gradient(#a9c8de, #f3e9da)' : 'linear-gradient(#26305f, #e0a577)', plan.light === l, () => change({ light: l })))),
        el('section', {}, el('h3', { textContent: 'Everything' }), el('div', { className: 'place-row' }, button('Empty the room', () => change({ pieces: [] }, 'The room is empty. Undo brings everything back.')), button('As it was at first', () => change({ ...firstPlan(), light: plan.light }, 'Furnished as on the first day. Undo brings yours back.')))));
      return;
    }
    const mine = Object.entries(PIECES).filter(([, p]) => p.group === tab);
    tiles.replaceChildren(...mine.map(([kind, p]) => { const img = el('img', { alt: '', width: 96, height: 80 }), b = el('button', { type: 'button', title: `Put a ${p.name.toLowerCase()} in the room` }, img, el('span', { textContent: p.name })); b.addEventListener('click', () => add(kind)); b.dataset.kind = kind; return b; }));
    const shown = tab; requestAnimationFrame(() => { if (!on || shown !== tab) return; const got = picturesOf(stage, mine.map(([k]) => k)); for (const b of tiles.querySelectorAll('[data-kind]')) b.querySelector('img').src = got[b.dataset.kind]; });
  }
  function drawCard() {
    const p = piece(chosen); card.hidden = !p || !furnishing; if (!p) return;
    const b = stand(p); card.classList.remove('up'); card.classList.toggle('up', spot.set(b.x, b.low, b.z).add(flat.group.position).project(camera).y < 1.06 - 2 * card.offsetTop / card.offsetParent.clientHeight); // never over the piece itself
    const kind = PIECES[p.kind], wall = kind.on === 'wall'; name.textContent = kind.name;
    covers.replaceChildren(...COVERS[kind.cover].map((c, i) => swatch(c, p.cover === i, () => put({ ...p, cover: i }))));
    acts.replaceChildren(...[!wall && button('Turn left', () => put(turnBy(p, plan.pieces, 1)), '', 'turnleft'), !wall && button('Turn right', () => put(turnBy(p, plan.pieces, -1)), '', 'turnright'), button('Remove', () => remove(p.id), '', 'bin')].filter(Boolean));
  }

  // ---- changing it ----
  const piece = (id) => plan.pieces.find((p) => p.id === id) ?? null;
  const small = (p) => PIECES[p.kind].on === 'small';
  const lights = (p) => !!p && !!PIECES[p.kind].lamp && plan.light !== 'day'; // it lights the others: everything's light is made anew
  function remember() { past.push(writePlan(plan)); if (past.length > BACK) past.shift(); undoBtn.disabled = false; }
  function changed() { if (!keepPlan(storage, plan)) say('This browser keeps nothing, so your place is gone when you close the page.'); walker.settle(plan); drawBar(); drawCard(); }
  /** One piece, moved, turned or covered anew. */
  function put(p, note = '') {
    const was = piece(p.id); if (was && JSON.stringify(was) === JSON.stringify(p)) { if (note) say(note); for (const q of plan.pieces) if (q.id === p.id || small(q)) flat.put(q); return; }
    p = rest(p, plan.pieces); remember(); swap(putIn(plan.pieces, p), lights(p)); changed(); mark(); if (note) say(note);
  }
  /** Another list of pieces; only what is new or elsewhere in it is made anew. all: everything, for a lamp was moved. */
  function swap(pieces, all) {
    const old = plan.pieces; plan = { ...plan, pieces }; for (const o of old) if (!pieces.some((q) => q.id === o.id)) flat.drop(o.id);
    if (all) flat.relight(); else for (const q of pieces) if (!old.includes(q)) flat.put(q);
  }
  function add(kind) {
    const c = controls.target, p = fresh(kind, plan, [c.x + walker.me.x, c.z + walker.me.z]);
    if (!p) { say(plan.pieces.length >= MOST ? `A place can have ${MOST} things. Remove one first.` : 'There is no room left for it. Move or remove something first.'); return; }
    put(p); choose(p.id); say(`${PIECES[kind].name}: drag it to where you want it.`);
  }
  function remove(id) { const p = piece(id); if (!p) return; remember(); choose(null); swap(takeOut(plan.pieces, id), lights(p)); changed(); say(`${PIECES[p.kind].name} removed.`); }
  /** Walls, floor, light, or all of the furniture. */
  function change(patch, note = '') { const other = 'light' in patch && patch.light !== plan.light; remember(); plan = { ...plan, ...patch }; rebuilt(other); if (note) say(note); }
  function rebuilt(light) { choose(null); if (light) { place(null); place('flat'); } else flat.build(); changed(); if (furnishing) drawTiles(); }
  function undo() { const last = past.pop(); if (!last) return; const light = plan.light; plan = readPlan(JSON.parse(last)); rebuilt(light !== plan.light); say('Undone.'); }

  // ---- the piece one has in hand: a frame on the floor or the wall round it ----
  const frame = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide, fog: false })); frame.renderOrder = 12; frame.frustumCulled = false;
  const FINE = new THREE.Color('#f0e6d3'), BAD = new THREE.Color('#f07a66');
  function mark(p = piece(chosen), ok = true) {
    if (!p || !furnishing) { frame.removeFromParent(); return; }
    const b = stand(p), wall = PIECES[p.kind].on === 'wall', a = b.w / 2 + 0.05, c = (wall ? b.top - b.low : b.d) / 2 + 0.05, t = 0.022, at = []; for (const [x, y] of [[a, c], [-a, c], [-a, -c], [a, -c]]) at.push(x, y, 0, x - Math.sign(x) * t, y - Math.sign(y) * t, 0);
    const index = []; for (let i = 0; i < 4; i++) { const q = 2 * i, n = (q + 2) % 8; index.push(q, q + 1, n, q + 1, n + 1, n); }
    frame.geometry.dispose(); frame.geometry = new THREE.BufferGeometry(); frame.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); frame.geometry.setIndex(index);
    frame.position.set(b.x, wall ? (b.top + b.low) / 2 : (small(p) ? b.low : 0) + 0.02, b.z); frame.rotation.set(wall ? 0 : -Math.PI / 2, wall ? b.turn : 0, wall ? 0 : b.turn, 'YXZ'); frame.material.color.copy(ok ? FINE : BAD); flat.group.add(frame);
  }
  function choose(id) { chosen = piece(id) ? id : null; mark(); drawCard(); }

  // ---- pointing ----
  function aim(e) { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); return ray; }
  /** What is under the pointer: { id, at: the spot in the flat } or null. */
  function under() {
    let best = null; for (const [id, b] of flat.pieces) { if (!b.group.visible) continue; const hit = ray.intersectObjects(b.group.children.filter((m) => m.isMesh && m.name !== 'under'), false)[0]; if (hit && (!best || hit.distance < best.distance)) best = { id, distance: hit.distance, at: hit.point.sub(flat.group.position) }; }
    return best;
  }
  const spot = new THREE.Vector3();
  const onFloor = (y = 0) => { floorPlane.constant = -y; const p = ray.ray.intersectPlane(floorPlane, spot); return p && [p.x - flat.group.position.x, p.z - flat.group.position.z]; };
  /** Where the pointer meets a wall one sees from inside: { wall, u, y } or null. */
  function onAWall() {
    const o = ray.ray.origin.clone().sub(flat.group.position), d = ray.ray.direction; let best = null;
    for (const [n, w, at] of [[2, 0, -ROOM.z], [0, 1, ROOM.x], [2, 2, ROOM.z], [0, 3, -ROOM.x]]) { const v = n ? 'z' : 'x', t = (at - o[v]) / d[v]; if (!(t > 0) || Math.sign(at) !== Math.sign(d[v])) continue; const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (Math.abs(n ? x : z) > (n ? ROOM.x : ROOM.z) + 0.4 || y < -1 || y > ROOM.high + 1.5) continue; if (!best || t < best.t) best = { t, wall: w, y, u: onWall(n ? x : at, n ? at : z).wall === w ? onWall(n ? x : at, n ? at : z).u : null }; }
    return best && best.u !== null ? best : null;
  }
  const area = canvas.parentElement; // before the canvas itself hears of it, so that a piece is moved and not the view
  area.addEventListener('pointerdown', (e) => {
    if (!on || e.target !== canvas) return; if (!e.isPrimary) { letGo(false); return; } if (e.button) return;
    down = [e.clientX, e.clientY, performance.now()]; if (!furnishing) return;
    aim(e); const hit = under(); if (!hit) return; const p = piece(hit.id), rug = PIECES[p.kind].on === 'rug'; if (rug && chosen !== p.id) return; // a rug is large: the first touch chooses it, then it can be dragged
    const wall = PIECES[p.kind].on === 'wall', y = Math.max(0, hit.at.y), from = wall ? onAWall() : onFloor(y); if (!from) return;
    grab = { p, y, wall, off: wall ? [p.u - from.u, p.y - from.y] : [p.x - from[0], p.z - from[1]], at: null, ok: true, id: e.pointerId, moved: false }; controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
  }, true);
  area.addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return; if (!grab.moved && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < STILL) return;
    if (!grab.moved) { grab.moved = true; choose(grab.p.id); card.hidden = true; flat.hold(grab.p.id); }
    aim(e); const { p, wall, off, y } = grab, to = wall ? onAWall() : onFloor(y); if (!to) return;
    const q = rest(inside(wall ? { ...p, wall: to.wall, u: to.u + (to.wall === p.wall ? off[0] : 0), y: to.y + off[1] } : { ...p, x: to[0] + off[0], z: to[1] + off[1] }), plan.pieces), b = stand(q), g = flat.pieces.get(p.id).group;
    grab.at = q; grab.ok = !trouble(q, plan.pieces); g.position.set(b.x, wall || small(p) ? q.y : 0, b.z); g.rotation.y = b.turn; mark(q, grab.ok);
    if (PIECES[p.kind].top) for (const o of putIn(plan.pieces, q)) if (small(o)) { const s = flat.pieces.get(o.id).group; s.position.set(o.x, o.y, o.z); s.rotation.y = o.turn; } // what stands on it comes along
  });
  function letGo(stay = true) {
    if (!grab) return; const { p, at, moved } = grab; grab = null; controls.enabled = true; flat.hold(null); if (!moved) return;
    const q = stay && at ? settle(at, plan.pieces) : null; choose(p.id); put(q ?? p, q ? '' : 'There is no room for it there.'); mark(); drawCard();
  }
  area.addEventListener('pointerup', (e) => {
    const d = down; down = null; const moved = grab?.moved; if (grab && e.pointerId === grab.id) letGo(); if (!on || !d || moved || e.target !== canvas) return;
    if (Math.hypot(e.clientX - d[0], e.clientY - d[1]) > STILL || performance.now() - d[2] > TAP) return; // that was turning the view
    aim(e); const hit = under();
    if (furnishing) { choose(hit?.id ?? null); return; }
    if (pets?.own && pets.own.touched(ray.ray) !== null) { pets.act('love'); return; }
    if (hit) { const s = seatFor(plan, walker.floor, hit.id, hit.at.x, hit.at.z); if (s) { walker.sit(s); return; } walker.go(hit.at.x, hit.at.z); return; }
    const to = onFloor(); if (to && Math.abs(to[0]) < ROOM.x + 1 && Math.abs(to[1]) < ROOM.z + 1) walker.go(...to);
  });
  area.addEventListener('pointercancel', () => letGo(false));
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '');
  addEventListener('keydown', (e) => {
    if (!on || typing(e) || e.ctrlKey || e.metaKey || e.altKey) { if (on && furnishing && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); } return; }
    if (furnishing) {
      if (e.key === 'Escape') { e.preventDefault(); if (grab) letGo(false); else if (chosen) choose(null); else furnish(false); return; }
      const p = piece(chosen); if (!p || grab) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(p.id); return; }
      if (e.code === 'KeyR') { e.preventDefault(); put(turnBy(p, plan.pieces, e.shiftKey ? -1 : 1)); return; }
      const k = KEYS[e.code]; if (!k || !e.code.startsWith('Arrow')) return; e.preventDefault(); const [x, z] = turnedPush(k).map((v) => Math.round(v) * 0.1);
      const q = inside(PIECES[p.kind].on === 'wall' ? { ...p, u: p.u + k[0] * 0.1, y: p.y - k[1] * 0.1 } : { ...p, x: p.x + x, z: p.z + z }); if (trouble(q, plan.pieces)) say('There is something in the way.'); else put(q); return;
    }
    if (KEYS[e.code]) { held.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());
  /** Away from the camera is up. */
  function turnedPush([x, z]) { const a = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z), c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, z * c - x * s]; }
  function push() { if (!held.size || furnishing) return null; let x = 0, z = 0; for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; } const l = Math.hypot(x, z); return l ? turnedPush([x / l, z / l]) : null; }
  function sitOrStand() {
    const me = walker.me; if (walker.seated) { walker.stand(); return; }
    const s = seatsOf(plan).filter((q) => canSit(walker.floor, q)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (s) walker.sit(s); else say('There is no way to a seat. Move something out of the way first.');
  }

  // ---- the view ----
  const sheet = () => matchMedia('(max-width: 560px), (max-width: 1100px) and (orientation: portrait)').matches;
  function lookAt(x, y, z, cx, cy, cz, near, far) { controls.minDistance = near; controls.maxDistance = far; controls.target.set(x, y, z); camera.position.set(cx, cy, cz); controls.update(); }
  function view() {
    const me = walker.me;
    if (!furnishing) { controls.maxPolarAngle = Math.PI * 0.495; const a = me.yaw + 0.25; lookAt(0, 1.1, 0, 4.5 * Math.sin(a), 1.75, 4.5 * Math.cos(a), 1.5, 7); return; }
    controls.maxPolarAngle = 1.25; const upright = camera.aspect < 1, half = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, far = Math.min(17, Math.max(8.2, (upright ? ROOM.z + 0.25 : ROOM.x + 0.5) / half * (upright ? 0.93 : 0.86) + 1.6)), up = upright ? 0.55 : 0.72; // from the vertical
    const [sx, sz] = upright ? [1, 0] : [0, 1]; const near_ = upright ? 0.25 : 0.4, x = -me.x + sx * near_, z = -me.z + sz * near_; // a little nearer than the middle: the card of a piece lies over the lower edge
    lookAt(x, 0.25, z, x + sx * far * Math.sin(up), 0.25 + far * Math.cos(up), z + sz * far * Math.sin(up), 2, 20);
  }
  function furnish(go) {
    if (furnishing === go) return; letGo(false); furnishing = go; choose(null); held.clear(); side.hidden = !go; document.body.classList.toggle('furnishing', go); drawBar(); say('');
    if (go) { drawTabs(); drawTiles(); requestAnimationFrame(() => title.focus({ preventScroll: true })); say(coarse ? 'Touch a piece and drag it. Drag beside it to turn the view.' : 'Drag a piece to move it. Drag beside it to turn the view.'); } else furnishBtn.focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(view)); // the stage has its new size then
  }

  function enter() {
    if (on) return; onEnter(); plan = keptPlan(storage); past = [];
    place('flat'); on = true; walker = createWalker({ x: 0.15, z: 1.1, yaw: 0.2 }); walker.settle(plan);
    root.hidden = false; document.body.classList.add('in-world', 'on-square', 'in-place'); document.getElementById('nav-home')?.setAttribute('aria-current', 'page'); pets?.onSquare(null, (x, z) => walker.floor.ground(x, z)); drawBar(); view(); flat.group.position.set(-walker.me.x, 0, -walker.me.z);
    say(coarse ? 'Touch the floor to walk, or a seat to sit down.' : 'Click the floor to walk, or a seat to sit down.');
  }
  function leave() {
    if (!on) return; furnish(false); on = false; held.clear(); down = null; frame.removeFromParent(); controls.enabled = true; controls.maxPolarAngle = Math.PI * 0.495; const a = getAvatar(); a.setWalk?.(0); a.setSit?.(null); a.object3d.rotation.y = 0; pets?.onSquare(null, null);
    root.hidden = true; document.body.classList.remove('in-world', 'on-square', 'in-place'); document.getElementById('nav-home')?.removeAttribute('aria-current'); place(null); flat = null; stage.resetView();
  }
  document.getElementById('rail')?.addEventListener('click', (e) => { if (on && e.target.closest?.('.nav-btn')) leave(); }, true); // the menu works from here too
  let sat = false;
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar is drawn. */
    tick(dt) {
      if (!on) return; const me = walker.me, a = getAvatar(), bx = me.x, bz = me.z; walker.tick(dt, push());
      if (furnishing) { controls.target.x += bx - me.x; controls.target.z += bz - me.z; camera.position.x += bx - me.x; camera.position.z += bz - me.z; } // the flat stands still in the picture, not the avatar
      flat.group.position.set(-me.x, 0, -me.z); a.object3d.rotation.y = me.yaw; a.setWalk?.(me.speed); a.setSit?.(me.seat ? me.seat.high : null); pets?.own?.update(dt, me, me);
      if (sat !== !!me.seat) { sat = !!me.seat; drawBar(); }
    },
  };
}
