// The page of the story mode (docs/STORY.md): goes in and out, sets the place, the two people and the camera, and shows the words, the choices and the end. The rules are in tale.js, the
// words in lastCircus.js. Loaded when a story is first opened (door.js).
import { createCast, ofItsTime } from './cast.js';
import { createStorySound, musicFor } from './sound.js';
import * as THREE from 'three';
import './story.css';
import { DATE_PLACES } from '../party.js';
import { openEars } from './ears.js';
import { createFlight, tiltOf } from './flight.js';
import { LAST_CIRCUS } from './lastCircus.js';
import { createMeeting } from './meeting.js';
import { STORIES, actOf, castOf, placeOf, realIn, storyOf, yearOf } from './stories.js';
import { STORY_PLACES } from './places/index.js';
import { createTale } from './tale.js';

const DARK = 0.45, KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }; // seconds until it is dark between two places
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };

/** The ends of a story this browser has seen. */
export function keptEnds(story, storage = globalThis.localStorage) { try { const list = JSON.parse(storage.getItem(`story-${story.id}`) ?? '[]'); return Array.isArray(list) ? list.filter((e) => Object.hasOwn(story.ends, e)) : []; } catch { return []; } }
export function keepEnd(story, end, storage = globalThis.localStorage) { const list = [...new Set([...keptEnds(story, storage), end])]; try { storage.setItem(`story-${story.id}`, JSON.stringify(list)); } catch { /* full or forbidden: then it is not remembered */ } return list; }

/** o: stage, rooms (rooms/panel.js), getAvatar (), place (name | null), ground () -> the group of the place, onEnter (), reducedMotion () */
export function initStory(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, canvas = stage.renderer.domElement, held = new Set(), v = new THREE.Vector3(), turn = new THREE.Euler();
  let story = LAST_CIRCUS, picking = null; // picking: which story, before one begins: what then
  let follow = [0, 0], on = false, tale = null, set = null, setName = '', flight = null, dark = 0, going = null, told = '', friend = null, met = false, waits = '', saidKey = '', key = '', drag = null, cast = null, cued = null, time = 0, idle = 0, had = 0, hint = '', spots = new Map();
  let meeting = null, ears = null, plain = false, aside = 0, turned = 0, panned = 0; // a scene one plays (meeting.js); the microphone while the whistle is up; plain: its choices as buttons; how far we stepped aside; how fast the keys turn the picture; how far the picture went along with us
  let body = null, pull = null, keyed = 0, finger = null; // the finger on the picture, and for how long a key has been held; the finger that holds a thing: { id, m }
  for (const [name, build] of Object.entries(STORY_PLACES)) DATE_PLACES[`story-${name}`] = { real: (options) => (set = build(options)) };

  // ---- the screen ----
  const by = el('strong'), text = el('p'), dots = el('span', { className: 'story-dots' }), does = el('div', { className: 'story-does' }), card = el('div', { className: 'story-card' }, el('div', { className: 'story-by' }, by, dots), text, does);
  text.setAttribute('role', 'status');
  const goOut = () => { const back = !friend; leave(); if (back) o.onOut?.(); }; // with somebody from the chat one is there again already
  const title = el('h2', { textContent: story.title }), out = button('Leave', goOut, 'story-out'), sound = createStorySound(), loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out story-loud'), shade = el('div', { className: 'story-shade' }), marks = el('div', { className: 'story-marks' });
  // for two: what they write to each other, the last two lines over the card
  const words = el('input', { type: 'text', maxLength: 300, autocomplete: 'off', enterKeyHint: 'send' }), said = el('ul', { className: 'story-said' }), form = el('form', { className: 'story-write', hidden: true }, words, el('button', { type: 'submit', className: 'primary', textContent: 'Send' })); said.setAttribute('aria-live', 'polite');
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = words.value.trim(); if (t && o.rooms.chat(t)) words.value = ''; });
  const sub = el('div', { className: 'story-sub', hidden: true }), subBy = el('strong'), subText = el('p'), helpText = el('p', { className: 'story-help' }), asButtons = button('Choose with buttons', () => { plain = true; meeting?.release(); shutEars(); key = ''; draw(); }, 'story-plain'), heard = el('p', { className: 'story-heard' });
  sub.append(subBy, subText); for (const x of [subText, helpText, heard]) x.setAttribute('role', 'status');
  const low = el('div', { className: 'story-low' }, said, asButtons, card, form, heard), talk = el('div', { className: 'story-talk' }, sub, helpText), root = el('section', { id: 'story', hidden: true }, shade, marks, el('header', {}, title, loud, out), talk, low); root.setAttribute('aria-label', 'Story');
  document.body.append(root);
  /** Which story is played: its title, and the colours of its year (story.css, body[data-era]). */
  function useStory(s) { story = s; title.textContent = s.title; if (s.era) document.body.dataset.era = s.era; else delete document.body.dataset.era; }
  /** Before one begins, alone or as the one who invites: which of Noor's stories. */
  function choose(then) { picking = then; key = ''; cast?.clear(); clearMarks(); o.place('story-terrace'); setName = 'terrace'; aimHome(); draw(); }
  function showSound() { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); }
  showSound();

  // ---- a scene begins ----
  function goTo(name) {
    const place = story.scenes[name].place; told = ''; clearMarks(); key = '';
    if (place === setName && !story.scenes[name].cut) { begin(name); return; } // cut: some time goes by
    going = name; shade.classList.add('on'); dark = DARK;
  }
  function arrive() {
    const name = going; going = null; const place = story.scenes[name].place; if (place !== setName) { setName = place; cast.clear(); o.place(`story-${placeOf(story, place)}`); } begin(name); shade.classList.remove('on');
  }
  function begin(name) {
    follow = [0, 0]; idle = had = 0; hint = ''; meeting = null; plain = false; aside = turned = panned = 0; finger = null; shutEars(); const act = actOf(story, name); set.when?.(act, tale.picks); const s = story.scenes[name]; flight = null;
    const me = at4(mine());
    set.group.position.set(-me[0], -me[1], -me[2]); stand();
    if (s.task?.kind === 'meet') meeting = startMeeting(s); // before the camera, which has narrower limits then
    aim();
    if (s.task?.kind === 'fly') flight = createFlight({ ids: s.task.ids, found: () => tale.found, onCatch: (id) => tale.find(id), rough: tale.picks.way === 'storm', two: tale.two, leader: !friend?.code || !tale.two, send: (d) => o.rooms.date({ ...d, story: story.id }) });
    o.rooms.debug.remote.ride(tale.two ? spotOf : null);
    cast.begin(castOf(story, name), set, { meeting, keeps: meeting || KEPT.includes(name) || (story === LAST_CIRCUS && act === 'below' && tale.picks.take === 'lamp') ? tale.picks.take : null }); cued = null; if (s.end) keepEnd(story, s.end);
    ofItsTime(cast.actors, { real: realIn(story, name), hide: story.hide }); // real animals in a story of their own time
    draw();
  }
  /** Our body, where the scene has it. If it is another one than the cast knows (our own is loaded late), the cast gets to know it, whenever that was. */
  function stand() { const now = getAvatar(); if (now !== body) cast.wears(now); body = now; const { object3d } = body; object3d.position.set(0, 0, 0); object3d.rotation.set(0, at4(mine())[3], 0); body.setWalk?.(0); body.setSit?.(set.spots.seats ? SEATED : null); }
  /** Where each of us is: the one who invited stands at `me`, the other one at `them`; ours is always the middle of the stage. */
  const mine = () => (friend?.code && tale?.two ? 'them' : 'me'), at4 = (which) => { const p = set.spots, s = p.seats?.[which]; return s ?? [p[which][0], 0, p[which][1], p[which][2]]; };
  function spotOf(id) { const a = at4(mine()), b = at4(mine() === 'me' ? 'them' : 'me'), out = mine() === 'me' ? -1 : 1; /* out of Noor's way, each to their own side */ return id === 'me' ? { x: out * aside, z: 0, yaw: a[3] + out * 0.5 * Math.min(1, aside * 3), ahead: !!flight } : { x: b[0] - a[0], z: b[2] - a[2], yaw: b[3], ahead: !!flight }; }
  const theirs = () => (tale?.two ? o.rooms.debug.remote.avatarOf(o.rooms.view?.peer) : null);
  /** The camera at the place's own spot, a little further back on a narrow screen. */
  function aim() {
    const round = camera.aspect < 0.75 ? 0.17 : 0.4; stage.resetView(); Object.assign(controls, { minDistance: 0.5, maxDistance: 30, minPolarAngle: 0.6, maxPolarAngle: 1.75, minAzimuthAngle: !meeting ? -Infinity : mine() === 'me' ? -0.14 : -round, maxAzimuthAngle: !meeting ? Infinity : mine() === 'me' ? round : 0.14 }); // whatever moved it before has ended
    const { eye, at } = set.spots, g = set.group.position, far = camera.aspect < 0.75 ? 1.12 : 1;
    if (meeting) Object.assign(controls, { minDistance: 4.5, maxDistance: Math.hypot(...eye.map((e, i) => e - at[i])) * far * 1.04, minPolarAngle: 1.35, maxPolarAngle: 1.58 }); // not behind a wall, nor under the street, nor so that we stand before Noor
    controls.target.set(at[0] + g.x, at[1] + g.y, at[2] + g.z); camera.position.set(at[0] + (eye[0] - at[0]) * far + g.x, at[1] + (eye[1] - at[1]) * far + g.y, at[2] + (eye[2] - at[2]) * far + g.z); controls.update();
  }

  /** Our avatar stays where it is; the car, and with it the whole place, is put under it, and the camera goes along a part of the way. */
  function ride() {
    const { at } = flight, seat = at4(mine()), tilt = tiltOf(at), a = getAvatar().object3d; turn.set(...tilt); v.set(seat[0], seat[1], seat[2]).applyEuler(turn);
    set.group.position.set(-at.x - v.x, -at.y - v.y, -v.z); a.rotation.order = 'ZXY'; a.rotation.set(tilt[0], seat[3], tilt[2]);
    const part = FOLLOWS + (camera.aspect < 0.75 ? 0.1 : 0), f = [at.x * (part - 1), at.y * (part - 1)]; for (const q of [camera.position, controls.target]) { q.x += f[0] - follow[0]; q.y += f[1] - follow[1]; } follow = f;
  }

  // ---- a scene one plays: Noor comes to us, and what we do decides ----
  function startMeeting(s) {
    const h = s.heard, take = tale.picks.take, m = createMeeting({
      words: { ...h, lost: h.lost[take] ?? h.lost.lamp }, onHere: () => tale?.find('near'), onWish: (id) => { if (id === 'call') { sound.play('blow'); shutEars(); } tale?.vote(id); }, onSound: (what) => sound.play(what),
      async onReach() { const e = await openEars(); if (meeting !== m || m.decided || plain) { e?.stop(); return; } ears = e; m.ears(!!e); },
    });
    heard.textContent = h.seen; return m;
  }
  function shutEars() { ears?.stop(); ears = null; }
  /** The marks on the things themselves: one holds them. By keys too; whoever cannot hold anything has the buttons. */
  function drawThings(options, n) {
    for (const x of options) {
      if (!spots.has(x.id)) {
        const b = button('', () => {}, 'story-mark story-thing'), m = meeting, hold = () => { if (meeting === m) m.press(x.id); }, off = () => { if (finger?.m !== m) m.release(); }; b.append(el('span', { textContent: x.words })); b.setAttribute('aria-label', `${x.words}. Press and hold.`);
        b.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; try { b.setPointerCapture(e.pointerId); } catch { /* it is gone already */ } finger = { id: e.pointerId, m }; hold(); }); b.addEventListener('blur', off); // the keys' end; a finger or the mouse holds until it is lifted, wherever that is (letGo)
        b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) hold(); } }); b.addEventListener('keyup', off); b.addEventListener('contextmenu', (e) => e.preventDefault());
        marks.append(b); spots.set(x.id, { b, at: set.spots.meet?.[x.id] ?? null });
      }
      const { b } = spots.get(x.id); b.classList.toggle('theirs', n.them === x.id); b.classList.toggle('mine', n.me === x.id); b.firstChild.dataset.who = n.them === x.id ? `: ${friend?.with ?? 'the other one'} wants this` : '';
    }
  }
  /** On a narrow picture we would be out of it when we step aside or look round: it goes along with us, no further than Noor stays in it. */
  function keepIn(x, dt) {
    const right = v.setFromMatrixColumn(camera.matrix, 0).clone(), g = set.group.position, wide = (p, y, z, by) => { v.set(p, y, z).addScaledVector(right, by).project(camera); return v.x; }, out = mine() === 'me' ? 1 : -1, ours = out * wide(x, 1, 0, -out * BODY) + EDGE, [nx, , nz] = set.spots.lion, noor = EDGE - out * wide(nx + g.x, 0.9, nz + g.z, out * BODY);
    const off = ours < 0 ? Math.min(-ours, Math.max(0, noor)) : panned > 0 ? -Math.min(1, Math.max(ours - 0.02, -noor, 0)) : 0, far = v.set(x, 1, 0).distanceTo(camera.position) * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, by = Math.max(-panned, off * far) * (1 - Math.exp(-8 * dt)); panned += by; for (const q of [camera.position, controls.target]) q.addScaledVector(right, -out * by);
  }
  function drawMeeting(n) {
    const choosing = n.step === 'choose'; card.hidden = true; if (choosing && !plain && meeting.here) drawThings(n.options, n); else clearMarks();
    showSub(n);
  }
  function showSub(n = tale.now) { // said and gone again, without a button
    const l = plain ? null : meeting.line, words = plain ? '' : [n.step === 'rest' ? '' : meeting.hint, n.split && `You want different things. Talk about it: ${n.left} seconds, then a coin decides.`].filter(Boolean).join('\n'); // what to do now comes first, also while the two do not agree
    asButtons.hidden = n.step !== 'choose' || plain; sub.hidden = !l; if (l && subText.textContent !== l.text) { subBy.textContent = l.by ?? ''; subText.textContent = l.text; } if (!l) subText.textContent = ''; helpText.hidden = !words; if (helpText.textContent !== words) helpText.textContent = words;
  }
  function tickMeeting(dt) {
    const m = meeting, n = tale.now; if (n.step === 'choose') { m.them(n.them); if (!m.here) m.hurry(); } if (turned) { v.copy(camera.position).sub(controls.target).applyAxisAngle(UP, turned * dt * TURNS); camera.position.copy(controls.target).add(v); controls.update(); }
    turned = 0; for (const k of held) turned -= KEYS[k][0]; if (turned) { keyed += dt; m.stir(keyed > 0.7 ? 0.9 : 0.2); } else keyed = 0; // a touch is gentle, holding them is not
    if (ears) { const e = ears.hear(dt); marks.style.setProperty('--blow', e.much.toFixed(2)); if (e.blown) m.blown(); else if (!m.listens) shutEars(); } else marks.style.setProperty('--blow', '0');
    const was = m.here; m.tick(dt); if (meeting !== m) return; if (m.here !== was) draw(); set.meet?.(m.here && !m.decided, (id) => m.far(id), m.light); showSub();
    marks.classList.toggle('busy', !!m.held || m.listens); for (const [id, { b }] of spots) { b.style.setProperty('--far', m.far(id).toFixed(3)); b.classList.toggle('held', m.held === id || (id === 'call' && m.listens)); }
    const a = getAvatar(), to = m.far('free') * (camera.aspect < 0.75 ? 0.32 : 0.6), by = to - aside; aside = to; a.setWalk?.(Math.abs(by) > 0.0005 ? Math.min(0.7, Math.abs(by) / Math.max(dt, 0.001)) : 0); const at = spotOf('me'); a.object3d.position.x = at.x; a.object3d.rotation.y = at.yaw; keepIn(at.x, dt);
  }

  // ---- words, things to do, choices ----
  function draw() {
    if (going) return; if (waits || picking) free(false);
    if (waits) { by.textContent = ''; dots.textContent = ''; card.hidden = false; card.classList.remove('story-phone', 'low'); text.textContent = waits; does.replaceChildren(...(friend && !friend.code ? [button('Start alone', () => { o.rooms.leave(); friend = null; begins(); })] : [])); return; }
    if (picking) {
      by.textContent = ''; dots.textContent = ''; card.hidden = false; card.classList.remove('story-phone', 'low'); text.textContent = 'Which story? Each is a night with Noor the lion, in another year.';
      does.replaceChildren(...STORIES.map((x) => { const b = button('', () => { const then = picking; picking = null; useStory(x); then(); }, x === story ? 'primary' : ''); b.append(el('strong', { textContent: `${yearOf(x)}: ${x.title}` }), el('small', { textContent: x.about })); b.classList.add('story-pick'); return b; }));
      return;
    }
    if (!tale) return;
    const n = tale.now, s = story.scenes[tale.scene], now = JSON.stringify([tale.scene, told, n.step, n.text, n.found, n.me, n.them, n.split && n.left, n.slow, hint, plain, meeting?.here]); if (now === key) return; key = now; free(!!meeting && !told && !plain);
    if (!meeting || told) { sub.hidden = helpText.hidden = asButtons.hidden = true; heard.textContent = ''; } else if (!plain || n.step !== 'choose') { drawMeeting(n); if (!n.slow) return; }
    else { asButtons.hidden = true; clearMarks(); showSub(n); }
    const say = (who, words, ...buttons) => { by.textContent = who ?? ''; text.textContent = words; card.classList.toggle('story-phone', !!who && story.phone !== false); does.replaceChildren(...buttons.filter(Boolean)); };
    dots.textContent = ''; card.hidden = false; card.classList.remove('low');
    if (told) say(null, told, button('Go on', () => { told = ''; draw(); }, 'primary'));
    else if (n.step === 'read') say(n.by, n.text, button('Go on', () => tale.next(), 'primary'));
    else if (n.step === 'do') { say(null, hint ? `Steer ${hint} to reach the next light.` : n.ask + (n.kind === 'fly' ? STEER : '.')); dots.textContent = `${n.found} of ${n.need}`; card.classList.add('low'); } else if (n.step === 'choose') {
      say(null, n.split ? `You want different things. Talk about it: ${n.left} seconds, then a coin decides.` : n.ask, ...n.options.map((x) => { const b = button(x.words, () => tale.vote(x.id)); b.setAttribute('aria-pressed', String(n.me === x.id)); if (n.them === x.id) { b.classList.add('theirs'); b.append(el('small', { textContent: `${friend?.with ?? 'The other one'} wants this` })); } return b; }));
    } else if (n.step === 'end') {
      const e = story.ends[n.end], seen = keptEnds(story).length, all = Object.keys(story.ends).length;
      say(null, `${e.says} You have found ${seen} of ${all} endings.${seen < all ? ' What if you had chosen something else?' : ''}`, tale.two ? null : button('Play again', () => start()), tale.two ? null : button('Another story', () => { tale = null; choose(() => start()); }), button('Leave', goOut, 'primary')); by.textContent = e.name; dots.textContent = story.soon;
    } else if (n.slow) say(null, `${friend?.with ?? 'The other one'} is still reading…`); else card.hidden = true;
    if (n.step === 'do' && n.kind !== 'fly' && !told) drawMarks(s); else if (n.step !== 'do') clearMarks();
    if (does.querySelector('.primary') && document.activeElement === document.body) does.querySelector('.primary').focus({ preventScroll: true });
  }
  function clearMarks() { spots.clear(); marks.replaceChildren(); }
  /** While there are things in the picture to hold, nothing lies over them: what is said is above, under the title (story.css). */
  function free(plays) { if (root.classList.contains('plays') === plays) return; root.classList.toggle('plays', plays); if (plays) talk.append(said); else low.prepend(said); }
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
      if (at) v.set(at[0] + g.x, at[1] + g.y, at[2] + g.z); else if (!cast.keeps(v)) { b.hidden = true; continue; } // no place of its own: it is in our hand
      v.project(camera); b.hidden = v.z > 1 || !!told; const x = ((v.x + 1) / 2) * w, half = 88; b.style.setProperty('--in', `${(Math.max(half, Math.min(w - half, x)) - Math.max(30, Math.min(w - 30, x))).toFixed(0)}px`); // its words stay in the picture
      b.style.transform = `translate(${Math.max(30, Math.min(w - 30, ((v.x + 1) / 2) * w)).toFixed(1)}px, ${Math.max(90, Math.min(h - 60, ((1 - v.y) / 2) * h)).toFixed(1)}px) translate(-50%, -50%)`; // what is beside the picture has its mark at the edge
    }
  }

  /** The finger or the mouse on a thing is lifted. Not when only the focus goes (another window, a question of the browser) or the thing itself is out of sight for a moment. */
  function letGo(e) { if (finger && (!e || e.pointerId === finger.id)) { const { m } = finger; finger = null; m.release(); } }
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, letGo, true); addEventListener('pointermove', (e) => { if (finger && e.pointerType === 'mouse' && !(e.buttons & 1)) letGo(e); }, true); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

  // ---- steering: pull the picture, or the arrow keys ----
  canvas.addEventListener('pointerdown', (e) => { if (flight && e.isPrimary) drag = [e.clientX, e.clientY, 0, 0]; else if (meeting && e.isPrimary) pull = [e.clientX, e.clientY, e.timeStamp]; });
  addEventListener('pointermove', (e) => { if (!pull || !e.isPrimary) return; const s = Math.max(0.008, (e.timeStamp - pull[2]) / 1000); meeting?.stir(Math.hypot(e.clientX - pull[0], e.clientY - pull[1]) / Math.min(canvas.clientWidth, canvas.clientHeight) / s); pull = [e.clientX, e.clientY, e.timeStamp]; }); // how quickly the picture is pulled
  addEventListener('pointermove', (e) => { if (drag && e.isPrimary) { drag[2] = (e.clientX - drag[0]) / 70; drag[3] = (drag[1] - e.clientY) / 70; } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.isPrimary) drag = pull = null; });
  addEventListener('keydown', (e) => { if (on && (flight || (meeting && document.activeElement !== words)) && KEYS[e.code]) { held.add(e.code); e.preventDefault(); } }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());
  function steer() { let x = drag?.[2] ?? 0, y = drag?.[3] ?? 0; for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; } flight.lean(x, y); }

  /** Nobody steers and nothing is caught for a while: which way the next light is. */
  function helps(dt) {
    const n = tale.found.length; idle = held.size || drag || n !== had ? 0 : idle + dt; had = n; const p = idle > LOST && flight.ahead[0], x = p ? p.x - flight.at.x : 0, y = p ? p.y - flight.at.y : 0;
    const to = Math.max(Math.abs(x), Math.abs(y)) < 0.8 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down'; if (to !== hint) { hint = to; draw(); }
  }
  /** from: { name, picks }, to try one scene (door.js); nothing: from the beginning. */
  /** Who comes along: we wait until both are there. */
  async function meet() {
    const f = friend; met = false; words.placeholder = `Write to ${f.with}`; waits = f.code ? `On the way to ${f.with}…` : `Asking ${f.with} to come along…`; o.place('story-terrace'); setName = 'terrace'; aimHome(); draw();
    if (f.code) { o.rooms.join(f.code, f.name, f.photo); return; }
    const code = await o.rooms.start(f.name, f.photo); if (friend !== f || !on) { if (!friend) o.rooms.leave(); return; }
    const went = code && await f.invite(code, story.title); if (friend !== f || met) return;
    waits = went ? `Your invitation is in the chat. Waiting for ${f.with}…` : 'The invitation could not be sent. Please try again in a moment.'; draw();
  }
  /** The last two lines, for a while: then the picture is free again. */
  function drawSaid() {
    const lines = met && friend ? (o.rooms.view?.log ?? []).filter((l) => (l.who === 'me' || l.who === 'them') && l.at > performance.now() / 1000 - HEARD).slice(-2) : [], now = lines.map((l) => l.at).join();
    if (now === saidKey) return; saidKey = now; said.replaceChildren(...lines.map((l) => el('li', { className: l.who, textContent: l.text })));
  }
  function aimHome() { const me = at4('me'), a = getAvatar(); set.group.position.set(-me[0], -me[1], -me[2]); a.object3d.rotation.set(0, me[3], 0); aim(); }
  function begins() { waits = ''; start(); }
  o.rooms.on({
    view(v) {
      if (!on || !friend) return;
      if (!met && v?.peers.length) { met = true; if (friend.code) { waits = `${friend.with} is here. Your story begins in a moment…`; draw(); } else begins(); } else if (met && !tale && !v?.peers.length) { waits = `${friend.with} has left.`; draw(); } else if (met && tale?.two && !v?.peers.length) { tale.left(); flight?.left(); form.hidden = true; told = `${friend.with} has left. The story goes on with you.`; o.rooms.debug.remote.ride(null); key = ''; draw(); } else if (!met && v?.error) { waits = v.error; draw(); }
      drawSaid();
    },
    date(id, data) { if (import.meta.env?.DEV) globalThis.__got = [(globalThis.__got?.[0] ?? 0) + 1, id, data]; if (!on || id !== o.rooms.view?.peer) return; if (friend?.code && met && (!tale || tale.two)) { const s = storyOf(data?.story) ?? (tale ? story : LAST_CIRCUS); if (!tale || s !== story) { useStory(s); begins(); } } if (tale?.two) { tale.take(data); flight?.take(data); } }, // the one who was asked plays the story that the one who asked chose, and waits until it is known (a page from before there were several does not say it)
  });
  function start(from = null) {
    going = null; setName = ''; told = ''; key = '';
    const two = !!friend && !!o.rooms.view?.peers.length; form.hidden = !two;
    tale = createTale({ story, from, two, leader: !friend?.code, send: (d) => o.rooms.date({ ...d, story: story.id }), onChange: () => draw(), onScene: (name) => { if (tale) goTo(name); }, onPick: (_, option) => { if (meeting) { meeting.decide(option); shutEars(); } }, onFound: (id) => { set.lit?.(id); if (!meeting) sound.play(story.sounds?.[id] ?? (id === 'radio' ? id : { fly: 'spark', light: 'lamp' }[story.scenes[tale.scene].task?.kind] ?? 'find')); told = story.scenes[tale.scene].found?.[id] ?? ''; } });
    goTo(tale.scene);
  }
  function enter({ from = null, friend: f = null } = {}) { if (on) return; on = true; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); friend = f; body = getAvatar(); cast = createCast({ avatar: body, calm: o.reducedMotion(), narrow: () => camera.aspect < 0.75 }); useStory(storyOf(from?.story) ?? LAST_CIRCUS); if (f?.code) { title.textContent = `A story with ${f.with}`; delete document.body.dataset.era; } if (f?.code) meet(); else if (from) start(from); else choose(() => (f ? meet() : start())); }
  function leave() {
    if (!on) return; const f = friend; on = false; friend = null; picking = null; delete document.body.dataset.era; waits = ''; met = false; form.hidden = true; said.replaceChildren(); o.rooms.debug.remote.ride(null); if (f) o.rooms.leave(); shutEars(); cast.dispose(); sound.stop(); tale = cast = flight = set = going = drag = pull = meeting = finger = null; sub.hidden = helpText.hidden = asButtons.hidden = true; heard.textContent = ''; setName = ''; held.clear(); clearMarks(); root.hidden = true; document.body.classList.remove('in-world', 'in-story');
    const a = getAvatar(); a.setSit?.(null); a.setLookAt?.(null); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); a.object3d.rotation.order = 'XYZ'; Object.assign(controls, { enabled: true, minPolarAngle: 0.2, maxPolarAngle: Math.PI * 0.495, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity }); o.place(null); stage.resetView(); f?.back();
  }
  if (import.meta.env?.DEV) globalThis.__story = { set: () => set, tale: () => tale, story: () => story, cast: () => cast, meeting: () => meeting, ears: (e) => { ears = e; }, look: () => ({ cam: camera.position.toArray(), to: controls.target.toArray(), place: set?.group.position.toArray(), me: getAvatar().object3d.position.toArray(), view: camera.view, aspect: camera.aspect }), state: () => ({ two: tale?.two, met, waits, peers: o.rooms.view?.peers, peer: o.rooms.view?.peer, got: globalThis.__got }), flight: () => { const a = flight?.ahead[0]; return a ? { x: a.x - flight.at.x, y: a.y - flight.at.y } : null; } }; // for tries by a script
  return {
    enter, leave, get on() { return on; }, get tale() { return tale; }, get set() { return set; },
    /** The other one sits in the leaning car too: their own height is set again with every step, so this comes after it. */
    late(dt) {
      if (on) cast.late(dt); const t = on && !going && theirs(); if (!t) return; const b = at4(mine() === 'me' ? 'them' : 'me'), seats = !!set.spots.seats; t.setSit?.(seats ? SEATED : null);
      if (!flight) { t.object3d.rotation.x = t.object3d.rotation.z = 0; t.object3d.position.y += b[1] - at4(mine())[1]; return; }
      const a = at4(mine()), tilt = tiltOf(flight.at); turn.set(...tilt); v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyEuler(turn); t.object3d.position.set(v.x, t.object3d.position.y + v.y, v.z); t.object3d.rotation.order = 'ZXY'; t.object3d.rotation.set(tilt[0], b[3], tilt[2]);
    },
    /** Every frame, before the avatar is drawn. */
    tick(dt) {
      if (!on) return; time += dt; if (friend) drawSaid();
      if (going) { if ((dark -= dt) <= 0) arrive(); return; }
      if (tale && set && body !== getAvatar()) stand(); // our own body was loaded only now
      if (!tale) return; sound.tick(dt, musicFor(actOf(story, tale.scene), tale.picks), ears ? 0.25 : 1);
      tale.tick(dt, { still: !!told }); if (!tale || going || !set) return;
      if (flight) { const flies = tale.now.step === 'do'; controls.enabled = !flies; if (flies) { steer(); helps(dt); } else flight.lean(0, 0); if (flies || tale.now.step === 'rest') flight.tick(dt); set.fly?.(flight.at, flight.ahead); ride(); } else getAvatar().object3d.rotation.set(0, getAvatar().object3d.rotation.y, 0); if (meeting) tickMeeting(dt); if (!tale || !set) return;
      const cue = tale.now.cue; if (cue && cue !== cued) { cued = cue; sound.play({ ring: 'ring', answers: 'roar', roars: 'roar' }[cue]); set.cue?.(cue); }
      cast.update(dt, tale.now, !!set.spots.seats || story.phone === false); placeMarks(); // no glass phone in a year before phones
    },
  };
}
/** What we took is still in our hand in these scenes. */
const KEPT = ['light', 'answer'], UP = new THREE.Vector3(0, 1, 0), TURNS = 0.45, BODY = 0.34, EDGE = 0.97; // radians a second by the keys; half as wide as a body, in metres; how near to the picture's edge it may be, 1: at it
/** How far the camera goes along with the car: not wholly, so one sees it lean and move; upright on a phone nearly, or it would leave the narrow picture. */
const FOLLOWS = 0.88;
/** Seconds until somebody who does not steer is told where the next light is. */
const LOST = 7;
/** With a mouse there are keys too. */
const STEER = globalThis.matchMedia?.('(pointer: fine)').matches ? '. Pull the picture, or use the arrow keys.' : '. Pull the picture to steer.';
/** Seconds that what was written stays in sight. */
const HEARD = 14;
/** Sitting in the car: how high the seat is, in metres (avatar setSit). */
const SEATED = 0.45;
