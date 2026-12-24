// Presenter mode: the avatar explains slides beside it. The text of the whole talk is one box (slides.js says how it is read); the stage shows
// the slide the cursor is in; Play gives the talk, and the video is drawn picture by picture (record/panel.js). docs/PRESENTER.md.
import './present.css';
import { createKeep } from '../keep.js';
import { FORMATS } from '../record/recorder.js';
import { SAMPLE, addPicture, chunks, layout, pointsAt, readSlides } from './slides.js';
import { createScreen, drawSlide } from './screen.js';

const TEXT = 'studioTalk', GAP = 0.7; // seconds between two slides
const PANEL = `
  <p class="hint help">Write or paste what the avatar should explain. An empty line begins the next slide. A line with # is its title, lines with - are its points, and the rest is what the avatar says. Drop pictures here to put them on slides.</p>
  <ol id="present-slides" aria-label="Slides"></ol>
  <textarea id="present-text" rows="11" aria-label="The talk" spellcheck="true"></textarea>
  <div class="row"><button id="present-picture" type="button">Add picture</button><button id="present-new" type="button">New slide</button><button id="present-sample" type="button">Example</button><input id="present-file" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden /></div>
  <div class="row present-go"><button id="present-play" class="primary" type="button">Play the talk</button><button id="present-stop" type="button" hidden>Stop</button></div>
  <div class="row"><button id="present-video" type="button">Save as video</button><label>Size <select id="present-size"></select></label></div>
  <p id="present-status" role="status" aria-live="polite"></p>`;

/** A picture small enough for the screen: at most 1600 pixels wide or high. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
  c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('the picture could not be read'))), 'image/webp', 0.9));
}

/**
 * @param stage createStage's; speech the speech panel; recording the record panel (makeShow)
 * @param getAvatar() the avatar on the stage; ready(): async, makes sure one is there that can present; onStart(), onEnd(): the stage is taken and given back
 */
export function initPresenter(root, { stage, speech, recording, getAvatar, ready, onStart = () => {}, onEnd = () => {}, reducedMotion = () => false, store = createKeep('pictures'), storage = window.localStorage }) {
  root.innerHTML = PANEL;
  const $ = (s) => root.querySelector(s), text = $('#present-text'), list = $('#present-slides'), play = $('#present-play'), stopBtn = $('#present-stop'), video = $('#present-video'), size = $('#present-size'), file = $('#present-file'), status = $('#present-status');
  for (const [k, f] of Object.entries(FORMATS)) size.add(new Option(f.label, k));
  const say = (msg, kind = '') => { status.textContent = msg; status.dataset.kind = kind; };
  const pictures = new Map(); // name -> image, or null while it loads or when it is gone
  const pill = Object.assign(document.createElement('div'), { id: 'present-pill', hidden: true }); // on the stage while the panel is closed
  pill.innerHTML = '<span></span><button type="button">Stop</button>'; document.getElementById('stage').append(pill); pill.lastChild.addEventListener('click', () => stop());
  const showPill = () => { pill.hidden = !(running && root.hidden && !running.video); };
  let slides = [], at = 0, shown = Infinity, running = null, on = false, screen = null, saved = null, aspect = 0, tall = 0, glance = 0, talking = null;
  try { text.value = storage.getItem(TEXT) ?? SAMPLE; } catch { text.value = SAMPLE; }

  // ---- slides and pictures ----
  function picture(name) {
    if (!name) return null;
    if (!pictures.has(name)) {
      pictures.set(name, null);
      store.get(name).then(async (blob) => { if (!blob) return; pictures.set(name, await createImageBitmap(blob)); draw(); thumbs(); }).catch((e) => console.warn(e));
    }
    return pictures.get(name);
  }
  const number = () => (slides.length > 1 ? [at + 1, slides.length] : null);
  function draw(turn = false) { const s = slides[at]; if (on && s) screen.draw(s, { picture: picture(s.picture), shown, number: number() }, turn); }
  function thumbs() {
    while (list.children.length > slides.length) list.lastChild.remove();
    slides.forEach((s, i) => {
      let li = list.children[i];
      if (!li) { li = document.createElement('li'); const b = Object.assign(document.createElement('button'), { type: 'button' }); b.append(Object.assign(document.createElement('canvas'), { width: 320, height: 180 })); b.addEventListener('click', () => { if (running) return; go(i); reveal(i); }); li.append(b); list.append(li); }
      const b = li.firstChild, g = b.firstChild.getContext('2d');
      b.setAttribute('aria-label', `Slide ${i + 1}${s.title ? `: ${s.title}` : ''}`); b.setAttribute('aria-pressed', String(i === at));
      g.setTransform(0.2, 0, 0, 0.2, 0, 0); drawSlide(g, s, { picture: picture(s.picture) });
    });
  }
  function mark() { [...list.children].forEach((li, i) => li.firstChild.setAttribute('aria-pressed', String(i === at))); if (on) list.children[at]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  function read() { slides = readSlides(text.value); at = Math.min(at, Math.max(0, slides.length - 1)); play.disabled = video.disabled = !slides.length; if (!running) $('.present-go').dataset.empty = String(!slides.length); }
  /** Where slide i begins in the text. */
  function placeOf(i) { let n = -1, from = 0, empty = true; for (const line of text.value.split('\n')) { const blank = !line.trim() || /^-{3,}$/.test(line.trim()); if (!blank && empty && ++n === i) return from; empty = blank; from += line.length + 1; } return text.value.length; }
  function slideAt(pos) { let i = 0; while (i + 1 < slides.length && placeOf(i + 1) <= pos) i++; return i; }
  function reveal(i) { const p = placeOf(i); text.setSelectionRange(p, p); text.scrollTop = Math.max(0, (text.value.slice(0, p).split('\n').length - 2) * 20); }
  function go(i) { if (i === at) return; at = i; shown = Infinity; draw(true); mark(); }
  let later = 0;
  function edited() {
    if (running) return;
    try { storage.setItem(TEXT, text.value); } catch { /* a private window: not kept */ }
    clearTimeout(later); later = setTimeout(() => { read(); const i = slideAt(text.selectionStart); at = i; shown = Infinity; draw(); thumbs(); mark(); }, 120);
  }
  text.addEventListener('input', edited);
  for (const type of ['click', 'keyup']) text.addEventListener(type, () => { if (!running) go(slideAt(text.selectionStart)); });

  async function add(files) {
    for (const f of files) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { say(`${f.name}: only JPG, PNG and WebP pictures.`, 'error'); continue; }
      const taken = new Set(readSlides(text.value).map((s) => s.picture)), base = f.name.replace(/[[\]\n]/g, '').slice(-60); let name = base;
      for (let n = 2; taken.has(name); n++) name = `${n}-${base}`;
      try {
        const blob = await shrink(f); pictures.set(name, await createImageBitmap(blob));
        const kept = await store.put(name, blob), pos = text.selectionStart;
        text.value = addPicture(text.value, name, pos); const p = text.value.indexOf(`[picture: ${name}]`); text.setSelectionRange(p, p);
        say(kept ? '' : 'This browser does not keep the picture: it is gone after a reload.'); edited();
      } catch (e) { console.warn(e); say(`${f.name} could not be opened.`, 'error'); }
    }
  }
  $('#present-picture').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { add([...file.files]); file.value = ''; });
  root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); root.classList.add('drag'); } });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove('drag'); });
  root.addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); root.classList.remove('drag'); if (!running) add([...e.dataTransfer.files]); });
  $('#present-new').addEventListener('click', () => { const v = `${text.value.replace(/\s+$/, '')}${text.value.trim() ? '\n\n' : ''}`, line = '# New slide'; text.value = `${v}${line}\nWrite here what I should say.`; text.focus(); text.setSelectionRange(v.length + 2, v.length + line.length); text.scrollTop = text.scrollHeight; edited(); });
  let before = null; // the example can be taken back
  $('#present-sample').addEventListener('click', (e) => { if (before === null) { before = text.value; text.value = SAMPLE; e.target.textContent = 'Back to my text'; } else { text.value = before; before = null; e.target.textContent = 'Example'; } at = 0; text.setSelectionRange(0, 0); edited(); });
  text.addEventListener('input', () => { before = null; $('#present-sample').textContent = 'Example'; });

  // ---- the stage: set up while the panel is open or a talk is on ----
  function arrange() {
    const a = getAvatar(), l = layout(stage.camera.aspect, a.viewScale || 1);
    aspect = stage.camera.aspect; tall = a.viewScale;
    a.object3d.position.x = l.avatar.x; a.object3d.rotation.y = l.avatar.turn; a.object3d.updateMatrixWorld(true);
    screen.place(l.screen);
    stage.controls.target.set(...l.look); stage.camera.position.set(l.look[0], l.look[1] + 0.05, l.far);
    return l;
  }
  async function enter() {
    if (on) return true;
    const a = await ready(); if (!a) return false;
    if (on || (root.hidden && !running)) return on; // closed again meanwhile
    on = true;
    const c = stage.controls; saved = { position: stage.camera.position.clone(), target: c.target.clone(), enabled: c.enabled, min: c.minDistance, max: c.maxDistance };
    onStart(); document.body.classList.add('presenting'); Object.assign(c, { enabled: false, minDistance: 0, maxDistance: Infinity });
    screen ??= createScreen({ anisotropy: Math.min(8, stage.renderer.capabilities.getMaxAnisotropy()) });
    stage.scene.add(screen.mesh); arrange(); draw(); thumbs(); mark();
    return true;
  }
  function leave() {
    if (!on) return;
    on = false; stage.scene.remove(screen.mesh); document.body.classList.remove('presenting');
    const a = getAvatar(), c = stage.controls; a.object3d.position.x = 0; a.object3d.rotation.y = 0; a.object3d.updateMatrixWorld(true); a.setLookAt?.(null);
    stage.camera.position.copy(saved.position); c.target.copy(saved.target); Object.assign(c, { enabled: true, minDistance: saved.min, maxDistance: saved.max }); saved = null;
    onEnd();
  }
  new MutationObserver(() => { if (!root.hidden) { read(); thumbs(); enter(); } else if (!running) leave(); showPill(); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });

  // ---- the talk ----
  function buttons() { const busy = !!running; showPill(); play.hidden = busy; stopBtn.hidden = !busy; text.readOnly = busy; for (const b of root.querySelectorAll('.row:not(.present-go) :is(button, select)')) b.disabled = busy; if (!busy) { play.disabled = video.disabled = !slides.length; } }
  let telling = false; // the first words are not heard yet
  function tellSlide(instead = null) { telling = !!instead; const t = instead ?? `Slide ${at + 1} of ${slides.length}`; if (!running?.video) say(t); pill.firstChild.textContent = t; }
  /** Slide i is next: it turns up, and the avatar shows it. */
  function open(i) {
    at = i; shown = slides[i].points.length ? 0 : Infinity; talking = { slide: slides[i], parts: chunks(slides[i].say), part: 0 }; draw(i > 0 || !!running); mark();
    tellSlide(i === 0 && !running?.video && slides[0].say ? 'Making the voice…' : null);
    if (!reducedMotion()) { if (layout(stage.camera.aspect).wide) getAvatar().play('point_l').catch(() => {}); glance = 1.5; }
  }
  /** Points come as they are talked about. */
  function follow() {
    if (!talking) return;
    if (telling && speech.progress > 0) tellSlide();
    const { slide, parts, part } = talking, all = parts.reduce((n, p) => n + p.length, 0) || 1, before = parts.slice(0, part).reduce((n, p) => n + p.length, 0);
    const n = slide.points.length ? pointsAt(slide, (before + (speech.progress ?? 0) * (parts[part]?.length ?? 0)) / all) : Infinity;
    if (n > shown) { shown = n; draw(); }
  }
  const rest = (s, run) => new Promise((done) => { run.wait = { left: s, done }; });
  async function start() {
    read(); if (running || !slides.length) return;
    const run = running = {}; buttons(); speech.stop();
    try {
      if (!(await enter())) throw new Error('there is no avatar on the stage');
      if (matchMedia('(max-width: 560px), (max-width: 760px) and (orientation: portrait)').matches) document.getElementById('drawer-close').click(); // a phone: the whole screen for the talk
      let next = null;
      const queue = slides.flatMap((s, i) => (chunks(s.say).length ? chunks(s.say) : ['']).map((words, part) => ({ i, words, part })));
      for (const [k, q] of queue.entries()) {
        if (running !== run) break;
        if (q.part === 0) open(q.i); else talking.part = q.part;
        const voice = next; next = null;
        if (q.words) {
          const said = speech.speakText(q.words, voice), after = queue[k + 1]; // the next words are made while these are heard
          if (after?.words) next = speech.prepareText(after.words);
          if (!(await said)) { next?.drop(); throw new Error('the words could not be spoken (see the Speak panel)'); }
        } else await rest(3, run); // a slide without words
        if (running !== run) { next?.drop(); break; }
        shown = Infinity; if (queue[k + 1]?.i !== q.i) await rest(GAP, run);
      }
      if (running === run) say('That was the talk.');
    } catch (e) { console.error(e); if (running === run) say(`Stopped: ${e.message}.`, 'error'); }
    if (running === run) finish();
  }
  function finish() { const run = running; running = null; talking = null; run?.wait?.done(); shown = Infinity; if (on) draw(); buttons(); if (root.hidden) leave(); }
  function stop() { if (!running) return; const making = running.video; finish(); speech.stop(); if (making) recording.cancel(); say('Stopped.'); }
  play.addEventListener('click', start); stopBtn.addEventListener('click', stop);

  video.addEventListener('click', async () => {
    read(); if (running || !slides.length) return;
    const run = running = { video: true }; buttons(); speech.stop();
    try {
      if (!(await enter())) throw new Error('there is no avatar on the stage');
      const parts = slides.flatMap((s, i) => { const c = chunks(s.say); return (c.length ? c : ['']).map((words, part) => ({ text: words, silence: 3, gap: part === (c.length || 1) - 1 ? GAP : 0, start: () => { if (part === 0) open(i); else talking.part = part; } })); });
      const made = await recording.makeShow({ parts, format: FORMATS[size.value], onProgress: (done, all) => say(`Making the video: ${Math.round((100 * done) / all)} %`) });
      if (running === run) say(made ? '' : 'Stopped.');
    } catch (e) { if (running === run) say(`No video: ${e.message}.`, 'error'); }
    if (running === run) finish();
  });

  if (!root.hidden) enter();
  read();
  return {
    get on() { return on; }, get playing() { return !!running; }, start, stop,
    /** Puts the slides away at once, for something else that wants the stage; not while a talk is given. */
    close() { if (!running && on) { root.hidden = true; leave(); } },
    /** Another body is about to go on the stage: this one goes back to its place. */
    bodyLeaves() { if (!on) return; const a = getAvatar(); a.object3d.position.x = 0; a.object3d.rotation.y = 0; a.setLookAt?.(null); },
    bodyCame() { if (on) arrange(); },
    /** Every frame, before the avatar's update. */
    update(dt) {
      if (!on) return;
      const run = running, a = getAvatar();
      if (run?.wait && (run.wait.left -= dt) <= 0) { const { done } = run.wait; run.wait = null; done(); }
      if (Math.abs(stage.camera.aspect - aspect) > 0.001 || a.viewScale !== tall) arrange();
      follow(); screen.update(dt);
      if (glance > 0) { glance -= dt; const wide = layout(aspect).wide; a.setLookAt?.(glance > 0 ? (wide ? { yaw: 0.5, pitch: -0.02, eyes: [0.15, 0] } : { yaw: 0, pitch: -0.2, eyes: [0, -0.1] }) : wide ? { yaw: -0.2, pitch: 0 } : null); } // back to the viewer
    },
  };
}
