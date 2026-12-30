// Magic Mirror (magic-mirror.html): try glasses and earrings on your own face, live, through the camera. docs/MAGIC_MIRROR.md
// The camera picture stays in this browser: the face tracker reads it here (src/mirror/tracker.js, all its files served by this app), the
// picture is drawn on this page and nothing is stored or sent. A photo is made only when the shutter is pressed, and it is saved or shared only
// when the person presses Save or Share, and kept in this browser only when they press Keep in the jar (wonders/jar/).
import './tryon.css';
import { CATALOG, HAND_KINDS, KINDS, findItem } from './items.js';
import { WRIST_SEEN, armEdges, backOfHand, handPoints, isLeft, ringFrame, segment, watchFrame, wristLine } from './hand.js';
import { apply, createPoseFilter, faceSamples, jitter, project } from './pose.js';
import { createTryOnScene } from './scene.js';
import { CANON } from './faceCanon.js';
import { whyNoCamera } from '../mirror/follow.js';
import { wearInWorld } from './toWorld.js';

const $ = (id) => document.getElementById(id);
const SAYS = {
  idle: '', loading: 'Starting your camera…', tracker: 'Getting the mirror ready…', look: 'Look at the camera', following: '', lost: 'Can’t see your face. Look at the camera, with light on your face.',
  denied: 'The camera wasn’t allowed. Allow it for this page (the camera sign by the address), then try again.', none: 'No camera was found on this device.', busy: 'Another app is using the camera. Close it there, then try again.', failed: 'The mirror couldn’t start.',
  gone: 'The camera was turned off.', world: 'Putting them on your avatar…', hand: 'Hold up your hand, the back of it towards the camera',
};
const KIND_NAMES = { glasses: 'Glasses', earrings: 'Earrings', necklaces: 'Necklaces', rings: 'Rings', watches: 'Watches' };
const LOST_GRACE = 0.35; // seconds the pieces stay where they were when the tracker misses a frame or two
const ALIGN_POINTS = [1, 33, 133, 362, 263, 168, 152, 234, 454, 10]; // landmarks the tracker's transform is checked against (the debug numbers)
const BRIDGE = [0, 3.9, 5.84]; // the glasses' bridge, canonical centimetres

/** Starts the page. opts.loadTracker / opts.getUserMedia for tests. */
export function startMagicMirror({ loadTracker = () => import('../mirror/tracker.js').then((t) => t.loadTrackerAside()), getUserMedia = (c) => navigator.mediaDevices.getUserMedia(c) } = {}) {
  const canvas = $('mm-canvas'), video = $('mm-video'), status = $('mm-status');
  const query = new URLSearchParams(location.search), debug = query.has('debug'); // ?debug: frames a second and timings on the screen
  const off = new Set((query.get('off') ?? '').split(',').filter(Boolean)); // ?off=room,glints,shadow: without these (to measure what each costs)
  const scene = createTryOnScene(canvas, { glints: !off.has('glints'), shadows: !off.has('shadow') });
  const filter = createPoseFilter();
  const state = { running: false, kind: 'glasses', wearing: { glasses: CATALOG.glasses[0].id, earrings: null, necklaces: null, rings: null, watches: null }, split: null, mirrored: true };
  const stats = { frames: 0, found: 0, fps: 0, trackMs: 0, drawMs: 0, align: [], started: 0, bridge: [] }; // bridge: where the glasses' bridge is drawn, raw and smoothed (pixels), for the shake check
  const ringFilter = createPoseFilter({ across: { minCutoff: 1.2, beta: 30 }, looks: { minCutoff: 1, beta: 30 }, depth: { minCutoff: 0.6, beta: 0.05 }, turn: { minCutoff: 1.6, beta: 4 } }), watchFilter = createPoseFilter({ across: { minCutoff: 1.2, beta: 30 }, looks: { minCutoff: 1, beta: 30 }, depth: { minCutoff: 0.6, beta: 0.05 }, turn: { minCutoff: 1.6, beta: 4 } }); // a hand moves quicker than a head
  const handStats = { found: 0, frames: 0, last: null, image: null, log: [], arm: null, armLog: [] }; // the last hand seen, and a few numbers a frame: for the checks (tools/render-tryon.mjs)
  let handHeld = null, lastHand = -Infinity, wristSize = null;
  /** Whether the hand tracker is wanted: something is worn on the hand, or its tab is open. */
  const wantHands = () => HAND_KINDS.some((k) => state.wearing[k]) || HAND_KINDS.includes(state.kind);
  let stream = null, tracker = null, turn = 0, lastAt = 0, lastFound = -Infinity, held = null, samplesCanvas = null, armCanvas = null, armFit = null, roomAt = -Infinity, lastLandmarks = null;

  function say(key, extra = '') { status.textContent = (SAYS[key] ?? '') + extra; status.dataset.state = key; status.hidden = !status.textContent; document.body.dataset.state = key; }

  // ---- the picker ----
  const all = KINDS.flatMap((k) => CATALOG[k].map((i) => ({ ...i, kind: k })));
  let pictures = {};
  try { const urls = scene.thumbnails(all); all.forEach((item, i) => { pictures[item.id] = urls[i]; }); } catch (e) { console.warn('magic mirror: no item pictures', e); pictures = {}; }

  const tabs = $('mm-tabs'), cards = $('mm-cards');
  for (const k of KINDS) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: KIND_NAMES[k] }); b.dataset.kind = k; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => showKind(k)); tabs.append(b);
  }
  function showKind(k) {
    state.kind = k; scene.lower(k === 'necklaces' ? 1 : 0); if (!state.running) drawStill();
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.kind === k));
    cards.replaceChildren(card(k, null), ...CATALOG[k].map((item) => card(k, item)));
    cards.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function card(kind, item) {
    const b = document.createElement('button'); b.type = 'button'; b.className = item ? 'card' : 'card none'; b.dataset.id = item?.id ?? '';
    b.setAttribute('aria-pressed', String((state.wearing[kind] ?? '') === (item?.id ?? '')));
    if (item && pictures[item.id]) b.append(Object.assign(document.createElement('img'), { src: pictures[item.id], alt: '' }));
    const words = document.createElement('span'); words.className = 'words';
    words.append(Object.assign(document.createElement('strong'), { textContent: item ? item.name : `No ${KIND_NAMES[kind].toLowerCase()}` }), Object.assign(document.createElement('small'), { textContent: item ? item.finish : ['necklaces', 'rings', 'watches'].includes(kind) ? 'Take it off' : 'Take them off' }));
    b.append(words);
    b.addEventListener('click', () => put(kind, item?.id ?? null));
    return b;
  }
  function put(kind, id, { toast = false } = {}) {
    state.wearing[kind] = id;
    scene.wear(kind, id ? findItem(id) : null);
    for (const b of cards.children) b.setAttribute('aria-pressed', String(b.dataset.id === (state.wearing[state.kind] ?? '')));
    cards.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    if (toast) { const item = id && findItem(id); flash(item ? `${item.name} · ${item.finish}` : `No ${KIND_NAMES[kind].toLowerCase()}`); }
    else if (kind === 'necklaces' && id && !toldOnce && state.running) { toldOnce = true; flash('Tap the picture to see the whole necklace'); } // on a phone the picker covers the chest
    canWearInWorld();
    if (!state.running) drawStill();
  }
  // ---- "Wear it in the world" (toWorld.js): what is on goes onto the avatar, and the app opens the World ----
  const toWorld = $('mm-world');
  function canWearInWorld() { const any = KINDS.some((k) => state.wearing[k]); toWorld.disabled = !any; toWorld.title = any ? 'Put what you have on onto your avatar, and walk into the World with it' : 'Put something on first'; }
  toWorld.addEventListener('click', () => { if (wearInWorld(state.wearing)) { stop(); say('world'); } else flash('Put something on first'); });
  function step(by) { // the next or the one before in the kind shown, "none" included
    const ids = [null, ...CATALOG[state.kind].map((i) => i.id)], at = ids.indexOf(state.wearing[state.kind] ?? null);
    put(state.kind, ids[(at + by + ids.length) % ids.length], { toast: true });
  }
  /** The picker along the bottom, shown or put away (a tap on the picture), so that the whole picture shows: a necklace, the chest. */
  let toldOnce = false;
  function showPicker(on) {
    document.body.classList.toggle('sheet-hidden', !on);
    if (!on && !toldOnce) { toldOnce = true; flash('Tap the picture to choose again'); }
  }
  let flashTimer = 0;
  function flash(text) { const t = $('mm-toast'); t.textContent = text; t.hidden = false; clearTimeout(flashTimer); flashTimer = setTimeout(() => { t.hidden = true; }, 1400); }
  showKind('glasses'); canWearInWorld();
  for (const k of KINDS) scene.wear(k, state.wearing[k] ? findItem(state.wearing[k]) : null);

  // ---- swipe on the picture to change, drag the line to compare ----
  const stage = $('mm-stage');
  let press = null;
  const screenToCanvas = (x) => { const r = canvas.getBoundingClientRect(), f = (x - r.left) / r.width; return state.mirrored ? 1 - f : f; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, input')) return;
    const r = canvas.getBoundingClientRect(), line = state.split == null ? null : r.left + (state.mirrored ? 1 - state.split : state.split) * r.width;
    press = { x: e.clientX, y: e.clientY, at: performance.now(), dragging: line != null && Math.abs(e.clientX - line) < 36 };
    try { stage.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer knows */ }
  });
  stage.addEventListener('pointermove', (e) => { if (press?.dragging) setSplit(screenToCanvas(e.clientX)); });
  stage.addEventListener('pointerup', (e) => {
    if (!press) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y, quick = performance.now() - press.at < 700;
    if (!press.dragging && quick && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (!press.dragging && quick && Math.hypot(dx, dy) < 10 && state.running) showPicker(document.body.classList.contains('sheet-hidden')); // a tap: the picker away or back
    press = null;
  });
  stage.addEventListener('pointercancel', () => { press = null; });
  addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });

  const compare = $('mm-compare'), divider = $('mm-divider');
  function setSplit(x) {
    state.split = x; scene.split(x);
    compare.setAttribute('aria-pressed', String(x != null)); divider.hidden = x == null;
    if (x != null) divider.style.left = `${100 * (state.mirrored ? 1 - x : x)}%`;
    divider.classList.toggle('mirrored', !!state.mirrored); // drawn mirrored, the picture alone is on the divider's other side: its labels swap
    if (!state.running) drawStill();
  }
  compare.addEventListener('click', () => setSplit(state.split == null ? 0.5 : null));

  // ---- the camera ----
  async function start() {
    stop(); const mine = turn;
    say('loading'); $('mm-start').disabled = true;
    try {
      const media = await getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: false });
      if (mine !== turn) { for (const t of media.getTracks()) t.stop(); return; }
      stream = media; for (const t of media.getTracks()) t.onended = () => { if (stream === media) { stop(); say('gone'); } };
      video.srcObject = media; await video.play();
      say('tracker');
      tracker ??= await loadTracker();
      if (mine !== turn) return;
    } catch (e) { if (mine !== turn) return; console.error(e); stop(); const why = whyNoCamera(e); say(why, why === 'failed' ? ` ${e?.message ?? e}` : ''); return; } finally { $('mm-start').disabled = false; }
    state.running = true; lastAt = 0; roomAt = -Infinity; stats.started = performance.now(); filter.reset(); ringFilter.reset(); watchFilter.reset(); held = null; handHeld = null;
    document.body.classList.add('live'); say('look');
    loop(mine);
  }
  function stop() {
    turn++; state.running = false;
    for (const t of stream?.getTracks() ?? []) { t.onended = null; t.stop(); }
    stream = null; video.srcObject = null; document.body.classList.remove('live');
    scene.setFace(null, 0); scene.setHand(null); handHeld = null;
  }

  async function loop(mine) {
    let frames = 0, windowAt = performance.now();
    while (mine === turn && state.running) {
      if (video.readyState < 2) { await nextFrame(); continue; }
      let picture;
      try { picture = await createImageBitmap(video); } catch { await nextFrame(); continue; }
      const t0 = performance.now();
      const hands = wantHands(), { frame, picture: back } = await tracker.read(picture, t0, { hands });
      if (mine !== turn) { back?.close?.(); return; }
      if (!back) { await nextFrame(); continue; }
      const t1 = performance.now(), dt = lastAt ? Math.min(0.25, (t1 - lastAt) / 1000) : 1 / 30; lastAt = t1;
      stats.trackMs = stats.trackMs ? stats.trackMs * 0.9 + (t1 - t0) * 0.1 : t1 - t0;
      try { show(back, frame, dt, t1); } catch (e) { console.error('magic mirror: a frame failed', e); } // one bad frame never stops the mirror
      stats.drawMs = stats.drawMs ? stats.drawMs * 0.9 + (performance.now() - t1) * 0.1 : performance.now() - t1;
      frames++; stats.frames++;
      if (t1 - windowAt > 1000) { stats.fps = (frames * 1000) / (t1 - windowAt); frames = 0; windowAt = t1; if (debug) $('mm-debug').textContent = `${stats.fps.toFixed(1)} fps · tracker ${stats.trackMs.toFixed(0)} ms · drawing ${stats.drawMs.toFixed(0)} ms · ${back.width}×${back.height}`; }
      await nextFrame(); // let the page breathe between frames
    }
  }
  const nextFrame = () => new Promise((ok) => requestAnimationFrame(() => ok()));

  function show(picture, frame, dt, now) {
    const w = picture.width, h = picture.height;
    if (frame?.landmarks && (stats.frames % 6 === 0 || stats.frames < 3)) lightFrom(picture, frame.landmarks);
    // the reflections follow the room: every few seconds (a room's light changes slowly), less often where frames come slowly (a weak computer)
    const every = stats.fps && stats.fps < 15 ? 6000 : 2500;
    if (frame?.matrix && now - roomAt > every && !off.has('room')) {
      roomAt = now; const t = performance.now();
      try { scene.setRoom(picture); } catch (e) { console.error('magic mirror: no room reflections', e); off.add('room'); } // the mirror goes on without them
      stats.roomMs = performance.now() - t; stats.rooms = (stats.rooms ?? 0) + 1;
    }
    scene.setPicture(picture, w, h);
    let matrix = null;
    if (frame?.matrix) {
      stats.found++; lastFound = now;
      matrix = filter.update(frame.matrix, dt); held = matrix; lastLandmarks = frame.landmarks ?? lastLandmarks;
      if (frame.landmarks) check(frame, w / h, w);
      const at = (m) => project(apply(m, BRIDGE), w / h).map((c, k) => c * (k ? h : w));
      stats.bridge.push({ raw: at(frame.matrix), smooth: at(matrix), matrix: frame.matrix, size: [w, h] }); if (stats.bridge.length > 240) stats.bridge.shift();
    } else if ((now - lastFound) / 1000 < LOST_GRACE) matrix = held; // a missed frame: stay put
    else { filter.update(null); held = null; }
    scene.setFace(matrix, dt);
    const hand = placeHand(frame?.hand, w / h, dt, now, picture);
    scene.render();
    const onHand = HAND_KINDS.includes(state.kind);
    const key = onHand ? (hand ? 'following' : 'hand') : matrix ? 'following' : stats.found ? 'lost' : 'look';
    if (status.dataset.state !== key) say(key);
  }

  // the hand: the ring on its finger, the watch on its wrist (hand.js), smoothed; held for a moment when a frame misses it
  function placeHand(found, aspect, dt, now, picture) {
    if (!wantHands()) { scene.setHand(null); return null; }
    handStats.frames++;
    let placed = null;
    if (found?.image?.length === 21 && found.world?.length === 21) {
      handStats.found++; lastHand = now;
      const { points, palm } = handPoints(found, aspect), left = isLeft(found.label), ring = ringFrame(points, palm, left), armAt = armSeen(picture, points, palm, left, aspect), watch = watchFrame(points, palm, left, armAt);
      const besides = [segment(points, 9, 10, ring.radius * 0.95, { from: 0.05, to: 0.75 }), segment(points, 17, 18, ring.radius * 0.82, { from: 0.05, to: 0.75 })];
      if (handStats.arm) { handStats.armLog.push({ ...handStats.arm, guess: (0.43 * palm), seen: armAt ? (armAt.a + armAt.b) / 2 : null, used: watch.fitted }); if (handStats.armLog.length > 200) handStats.armLog.shift(); }
      wristSize = watch.fitted || !wristSize ? watch.wrist : { across: wristSize.across * 0.9 + watch.wrist.across * 0.1, deep: wristSize.deep * 0.9 + watch.wrist.deep * 0.1 }; // the arm seen (already eased, armSeen); else the palm's guess, eased a lot
      placed = { ring: ringFilter.update(ring.matrix, dt), watch: watchFilter.update(watch.matrix, dt), wrist: wristSize, besides };
      handStats.last = { points, palm, left, back: backOfHand(points, left), ring: placed.ring, watch: placed.watch, label: found.label, aspect }; handStats.image = found.image;
      handStats.log.push(handNumbers(found.image, points, placed, aspect, left)); if (handStats.log.length > 600) handStats.log.shift();
      handHeld = placed;
    } else if ((now - lastHand) / 1000 < LOST_GRACE) placed = handHeld;
    else { ringFilter.update(null); watchFilter.update(null); handHeld = null; armFit = null; }
    scene.setHand(placed);
    return placed;
  }

  /** The arm's edges either side of the watch, as the picture shows them (hand.js armEdges), in the camera's centimetres, for the strap's fit. */
  function armSeen(picture, points, palm, left, aspect) {
    handStats.arm = null;
    if (!picture || state.kind !== 'watches') return null;
    try {
      const line = wristLine(points, palm, left, aspect), h = 240, w = Math.round(h * aspect), expect = line.expect * h;
      armCanvas ??= document.createElement('canvas');
      if (armCanvas.width !== w || armCanvas.height !== h) Object.assign(armCanvas, { width: w, height: h });
      const g = armCanvas.getContext('2d', { willReadFrequently: true }); g.drawImage(picture, 0, 0, w, h);
      const e = armEdges(g.getImageData(0, 0, w, h).data, w, h, [line.centre[0] * w, line.centre[1] * h], line.dir, expect);
      handStats.arm = { ...e, expect };
      // the arm's width and middle against what the palm suggests, eased over frames: a frame where an edge is not found keeps the last
      if (e.a != null && e.b != null) {
        const ratio = (e.a + e.b) / 2 / expect, shift = (e.a - e.b) / 2 / expect;
        if (ratio > WRIST_SEEN.least && ratio < WRIST_SEEN.most && Math.abs(shift) < WRIST_SEEN.shift) armFit = armFit ? { ratio: (armFit.ratio + ratio) / 2, shift: (armFit.shift + shift) / 2 } : { ratio, shift };
      }
      if (!armFit) return null;
      const cm = (px) => (px / h) * line.perHeight;
      return { a: cm((armFit.ratio + armFit.shift) * expect), b: cm((armFit.ratio - armFit.shift) * expect), u: line.u };
    } catch (err) { console.error('magic mirror: no arm edges', err); return null; }
  }

  /** For the checks: the ring as drawn against where the tracker saw its finger, which way the stone and the dial face, and 12 o'clock's side. */
  function handNumbers(image, points, placed, aspect, left) {
    const at = project(placed.ring.slice(12, 15), aspect), seen = [0, 1].map((k) => image[13][k] + (image[14][k] - image[13][k]) * 0.3);
    const palmSeen = Math.hypot((image[9][0] - image[0][0]) * aspect, image[9][1] - image[0][1]);
    const axis = (m, c) => { const v = m.slice(4 * c, 4 * c + 3), l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const across = [0, 1, 2].map((k) => points[17][k] - points[5][k]), twelve = axis(placed.watch, 0);
    const wristAt = project(placed.watch.slice(12, 15), aspect), wrist = Math.hypot((wristAt[0] - image[0][0]) * aspect, wristAt[1] - image[0][1]) / Math.max(1e-6, palmSeen);
    const toElbow = [((image[0][0] - image[9][0]) * aspect) / Math.max(1e-6, palmSeen), (image[0][1] - image[9][1]) / Math.max(1e-6, palmSeen)];
    const up = (((wristAt[0] - image[0][0]) * aspect) * toElbow[0] + (wristAt[1] - image[0][1]) * toElbow[1]) / Math.max(1e-6, palmSeen); // up the arm from the wrist point, in palm lengths
    const back = backOfHand(points, left), stoneUp = axis(placed.ring, 2);
    return { off: Math.hypot((at[0] - seen[0]) * aspect, at[1] - seen[1]) / Math.max(1e-6, palmSeen), wrist, up, stone: stoneUp[2], stoneBack: stoneUp[0] * back[0] + stoneUp[1] * back[1] + stoneUp[2] * back[2], dial: axis(placed.watch, 2)[2], twelve: twelve[0] * across[0] + twelve[1] * across[1] + twelve[2] * across[2], left };
  }

  function lightFrom(picture, landmarks) {
    samplesCanvas ??= Object.assign(document.createElement('canvas'), { width: 96, height: 72 });
    const g = samplesCanvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(picture, 0, 0, 96, 72);
    scene.setLight(faceSamples(g.getImageData(0, 0, 96, 72).data, 96, 72, landmarks));
  }

  // how well the tracker's transform puts the canonical face back on the landmarks it found (pixels, and as a share of the eyes' distance)
  function check(frame, aspect, w) {
    const err = ALIGN_POINTS.map((id) => {
      const [x, y] = project(applyTo(frame.matrix, id), aspect), p = frame.landmarks[id];
      return Math.hypot((x - p.x) * w, (y - p.y) * (w / aspect));
    });
    const eyes = Math.hypot((frame.landmarks[33].x - frame.landmarks[263].x) * w, (frame.landmarks[33].y - frame.landmarks[263].y) * (w / aspect));
    stats.align.push({ px: err.reduce((a, b) => a + b, 0) / err.length, ofEyes: err.reduce((a, b) => a + b, 0) / err.length / Math.max(1, eyes) });
    if (stats.align.length > 300) stats.align.shift();
  }
  const applyTo = (m, id) => { const [x, y, z] = [0, 1, 2].map((k) => CANON.points[3 * id + k]); return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };

  function drawStill() { scene.render(); }

  // ---- the photo ----
  let photoUrl = null, photoBlob = null, jarPhoto = null;
  const showJar = (words = '', done = false) => { $('mm-jar').hidden = done; $('mm-jar').disabled = false; $('mm-jar-open').hidden = !done; $('mm-jar-says').textContent = words; };
  /** The Memory Jar (wonders/jar/): a small 3D copy of this photo, kept in this browser. */
  async function keepInJar() {
    const mine = jarPhoto; if (!mine) return; $('mm-jar').disabled = true; $('mm-jar-says').textContent = 'Making it 3D…';
    try { const { putInJar } = await import('../wonders/jar/fromMirror.js'), r = await putInJar(mine.photo, mine.face); if (mine === jarPhoto) showJar(r.ok ? 'It is in the jar, on this device only.' : r.why, r.ok); } catch (e) { console.error('magic mirror: not in the jar', e); if (mine === jarPhoto) showJar('It could not be put in the jar.'); }
  }
  async function shoot() {
    if (!state.running) return;
    const was = state.split; scene.split(null); scene.render();
    const gl = canvas, out = Object.assign(document.createElement('canvas'), { width: gl.width, height: gl.height }), g = out.getContext('2d');
    if (state.mirrored) { g.translate(out.width, 0); g.scale(-1, 1); }
    g.drawImage(gl, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    scene.split(was);
    // the photo and the face in it as they are now, for the Memory Jar: only if the person asks for it (keepInJar)
    const crop = scene.size().crop, wide = crop[2] - crop[0], face = lastLandmarks && performance.now() - lastFound < 600 ? lastLandmarks.map((p) => { const x = (p.x - crop[0]) / wide; return { x: (state.mirrored ? 1 - x : x) * out.width, y: ((p.y - crop[1]) / (crop[3] - crop[1])) * out.height, z: ((p.z ?? 0) / wide) * out.width }; }) : null;
    const clean = Object.assign(document.createElement('canvas'), { width: out.width, height: out.height }); clean.getContext('2d').drawImage(out, 0, 0); jarPhoto = { photo: clean, face }; showJar();
    const s = Math.max(12, out.width / 60); g.font = `600 ${s}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.85)'; g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = s / 3;
    g.fillText('Magic Mirror', s, out.height - s);
    photoBlob = await new Promise((ok) => out.toBlob(ok, 'image/jpeg', 0.92));
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(photoBlob);
    $('mm-photo-img').src = photoUrl; $('mm-photo').hidden = false;
    const save = $('mm-save'); save.href = photoUrl; save.download = `magic-mirror-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.jpg`;
    const file = new File([photoBlob], save.download, { type: 'image/jpeg' });
    $('mm-share').hidden = !navigator.canShare?.({ files: [file] });
    $('mm-share').onclick = () => navigator.share({ files: [file], title: 'Magic Mirror' }).catch(() => {});
    $('mm-flash').classList.remove('go'); void $('mm-flash').offsetWidth; $('mm-flash').classList.add('go');
  }
  $('mm-shutter').addEventListener('click', shoot);
  $('mm-photo-close').addEventListener('click', () => { $('mm-photo').hidden = true; jarPhoto = null; });
  $('mm-jar').addEventListener('click', keepInJar);

  $('mm-start').addEventListener('click', start);
  $('mm-stop').addEventListener('click', () => { stop(); say('idle'); });
  addEventListener('resize', () => { scene.size(); if (!state.running) drawStill(); });
  addEventListener('pagehide', stop);
  $('mm-debug').hidden = !debug;
  scene.size(); say('idle');

  /** How much the glasses' bridge shook over the last `frames` frames, in pixels of the picture: raw (as the tracker gave it) and as drawn. */
  const shake = (frames = 60) => { const b = stats.bridge.slice(-frames); return { frames: b.length, raw: jitter(b.map((x) => x.raw)), drawn: jitter(b.map((x) => x.smooth)) }; };
  /** Where the face is on the screen (CSS pixels: left, top, width, height), from the last landmarks; for close-up pictures in the checks. */
  function faceBox() {
    if (!lastLandmarks) return null;
    const r = canvas.getBoundingClientRect(), crop = scene.size().crop, xs = [], ys = [];
    for (const p of lastLandmarks) { const sx = (p.x - crop[0]) / (crop[2] - crop[0]), sy = (p.y - crop[1]) / (crop[3] - crop[1]); xs.push(r.left + (state.mirrored ? 1 - sx : sx) * r.width); ys.push(r.top + sy * r.height); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  }
  /** Where the hand is on the screen (CSS pixels), from the last hand seen; for close-up pictures in the checks. */
  function handBox() {
    const pts = handStats.image; if (!pts) return null;
    const r = canvas.getBoundingClientRect(), crop = scene.size().crop, xs = [], ys = [];
    for (const [x, y] of pts) { const sx = (x - crop[0]) / (crop[2] - crop[0]), sy = (y - crop[1]) / (crop[3] - crop[1]); xs.push(r.left + (state.mirrored ? 1 - sx : sx) * r.width); ys.push(r.top + sy * r.height); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  }
  const api = { start, stop, put, step, setSplit, shoot, shake, faceBox, handBox, watchSeen: (w) => { const r = scene?.watchSeen(w) ?? null; return r && { ...r, fresh: handStats.arm?.a != null && handStats.arm?.b != null }; }, /* fresh: the arm's two edges were found in the frame drawn */ showPicker, showKind, get state() { return state; }, stats, handStats, get photo() { return photoBlob; }, get light() { return scene.light; }, scene };
  globalThis.magicMirror = api;
  return api;
}
