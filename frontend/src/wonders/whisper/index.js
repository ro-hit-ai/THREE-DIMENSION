// The page of the Whisper City (docs/WHISPER_CITY.md): one walks along the street, whispers or writes a word, sees it float, and leaves it there or lets it go. What others left is read and answered. Rules in words.js, the server in street.js, the picture in place.js.
import '../../story/story.css';
import './whisper.css';
import { createListener } from '../../chat/listen.js';
import { DATE_PLACES } from '../../party.js';
import { FRIENDS } from '../../friends.js';
import { createStorySound } from '../../story/sound.js';
import { whisperPlace } from './place.js';
import { createStreet } from './street.js';
import { TEXT_MOST, ago, before, createWalk, hang, next, whisper } from './words.js';

const KEYS = { ArrowUp: 1, KeyW: 1, ArrowDown: -1, KeyS: -1 }, VOICE = 'studioVoiceNote', AGAIN = 60, PULL = 14, DAYS = 60; // VOICE: told once where speech becomes text, as in living/ask.js; seconds between two looks at the street; days a word hangs (whispers.py)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };

/** o: { stage, getAvatar, place (name), reducedMotion, onEnter, onOut, name () -> what one goes by, blocked () -> [tag], block (tag, name) } */
export function initWhisper(o) {
  const { stage, getAvatar } = o, { camera, controls } = stage, canvas = stage.renderer.domElement, held = new Set(), walk = createWalk(), street = createStreet({ name: o.name, blocked: o.blocked });
  let on = false, set = null, body = null, hung = [], now = null, mine = null, busy = false, visit = 0, since = 0, far = 60, pull = null, push = 0, hearing = 0, sure = null, found = new Set();
  DATE_PLACES.whisper = { real: (options) => (set = whisperPlace(options)) };
  const ear = createListener(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition, { lang: navigator.language || 'en-US' });

  const sound = createStorySound(), card = el('div', { className: 'story-card low whisper-card', hidden: true }), note = el('p', { className: 'story-help', hidden: true }), loud = button('', () => { sound.turn(sound.off); showSound(); }, 'story-out'), out = button('Leave', () => { leave(); o.onOut?.(); }, 'story-out'); note.setAttribute('role', 'status'); card.setAttribute('role', 'group'); card.setAttribute('aria-label', 'The word before you');
  const input = el('input', { type: 'text', maxLength: TEXT_MOST, enterKeyHint: 'go', autocomplete: 'off', placeholder: 'Whisper or write a word' }), mic = button('Whisper', listen, 'primary'), go = button('Float it', () => {}, 'whisper-go'); input.setAttribute('aria-label', 'A word for the street'); go.type = 'submit'; if (!ear.supported) mic.hidden = true;
  const form = el('form', { className: 'story-write whisper-write' }, input, go, mic); form.addEventListener('submit', (e) => { e.preventDefault(); say(input.value); }); input.addEventListener('input', showForm);
  const hold = (b, way) => { b.addEventListener('pointerdown', (e) => { push = way; b.setPointerCapture?.(e.pointerId); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { push = 0; }); b.addEventListener('click', (e) => { if (e.detail === 0) walk.to = walk.s + 3 * way; }); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b; }; // by the keyboard: three metres for a press
  const onBtn = hold(button('Walk', () => {}, 'story-out'), 1), backBtn = hold(button('Back', () => {}, 'story-out'), -1), nextBtn = button('Next word', () => { const h = next(hung, now, 1); if (h) { let to = Math.max(0, h.s - 1.5); if (Math.abs(to - walk.s) < 0.1) to += 0.2; walk.to = to; tell(''); } }, 'story-out');
  const ways = el('div', { className: 'whisper-ways' }, backBtn, onBtn, nextBtn), low = el('div', { className: 'whisper-low' }, note, card, form, ways), root = el('section', { id: 'whisper', hidden: true }, el('header', {}, el('h2', { textContent: 'The Whisper City' }), loud, out), low); root.setAttribute('aria-label', 'The Whisper City'); document.body.append(root);
  const showSound = () => { loud.textContent = sound.off ? 'Sound off' : 'Sound on'; loud.setAttribute('aria-pressed', String(!sound.off)); };
  const tell = (words) => { note.textContent = words; note.hidden = !words; };
  function showForm() { go.hidden = !input.value.trim(); mic.classList.toggle('small', !go.hidden); }

  // ---- one's own word ----
  async function listen() {
    if (ear.listening || hearing) { hush(); tell(''); return; }
    let told = true; try { told = localStorage.getItem(VOICE) === 'yes'; } catch { /* a private window: not kept */ }
    const turn = ++hearing, where = await ear.where(); if (turn !== hearing || !on) return;
    if (!told && where === 'server') { hearing = 0; try { localStorage.setItem(VOICE, 'yes'); } catch { /* it is said again next time */ } tell('Your browser turns speech into text on Google\'s or Microsoft\'s servers. Press Whisper again to speak, or write the word instead.'); return; }
    mic.textContent = 'Stop'; mic.setAttribute('aria-pressed', 'true'); root.classList.add('hearing'); tell('Listening… whisper a word, close to the microphone.'); sound.stop();
    try { const heard = await ear.listen({ onPartial: (t) => { if (turn === hearing) { input.value = t.slice(0, TEXT_MOST); showForm(); } } }); if (turn !== hearing || !on) return; hush(); say(heard); } catch (e) { if (turn === hearing && on) { hush(); tell(`${e.message} You can write the word instead.`); } }
  }
  function hush() { hearing = 0; ear.cancel(); mic.textContent = 'Whisper'; mic.setAttribute('aria-pressed', 'false'); root.classList.remove('hearing'); }
  /** The word floats, for this player only, until they say what becomes of it. to: the word it answers */
  function say(said) {
    if (busy) return; hush(); const w = whisper(said); if (w.why) { tell(w.why); return; } if (mine) set.end('gone');
    const to = mine ? mine.to : answering ? now?.w : null; mine = { text: w.text, to: to ?? null }; answering = false; input.value = ''; showForm(); input.blur(); tell(''); set.say(w.text); sound.play('spark'); draw(); card.querySelector('button')?.focus({ preventScroll: true });
  }
  let answering = false;
  async function keep() {
    if (busy || !mine) return; busy = true; const v = visit, was = mine; draw(); const r = await street.leave(was.text, walk.s + 1.5, was.to?.id ?? null); if (v !== visit) return; busy = false; if (mine !== was) return;
    if (!r.ok) { draw(); tell(r.why); return; } mine = null; hung = hang(street.words); set.end(was.to ? 'gone' : 'left', was.to ? null : hung.find((h) => h.w.id === r.word.id)); set.set(hung); found.add(r.word.id); sound.play('light'); read(); draw(true); tell(was.to ? 'Your answer hangs over it now.' : 'It hangs here now. Whoever walks by can find it.');
  }
  function letGo() { if (busy) return; mine = null; set.end('gone'); sound.play('breath'); draw(true); tell('It is gone. Nobody else saw it.'); }

  // ---- what hangs there ----
  function read() { const h = mine ? now : before(hung, walk.s); if (h?.w.id !== now?.w.id) { now = h; answering = false; sure = null; draw(); if (h && !found.has(h.w.id)) { found.add(h.w.id); sound.play('tick'); } } else if (h !== now) { now = h; draw(); } }
  async function take(id, what, words) { if (busy) return; busy = true; const v = visit, r = await street[what](id); if (v !== visit) return r; busy = false; hung = hang(street.words); set.set(hung); now = null; sure = null; read(); draw(true); tell(r.ok ? words : r.why); return r; }
  async function shut(w) { // both sides see nothing of each other any more, here and on the square
    if (busy) return; busy = true; const v = visit, r = await street.block(w.id); if (r.ok) o.block?.(r.body.tag, r.body.name); if (r.ok) await street.look(); if (v !== visit) return; busy = false; hung = hang(street.words); set.set(hung); now = null; sure = null; read(); draw(true); tell(r.ok ? `${w.name} is blocked. You can undo it in the World, under blocked people.` : r.why);
  }
  const twice = (key, text, again, act) => button(sure === key ? again : text, () => { if (sure !== key) { sure = key; draw(); card.querySelector(`[data-key="${key}"]`)?.focus(); return; } act(); }, 'whisper-small');
  const acts = (w) => { const list = w.mine ? [twice(`back${w.id}`, 'Take it back', 'Yes, take it back', () => take(w.id, 'takeBack', 'It is taken back.'))] : [twice(`report${w.id}`, 'Report', 'Yes, report and hide', () => take(w.id, 'report', 'Reported. You will not see it again.')), twice(`block${w.id}`, `Block ${w.name}`, `Yes, block ${w.name}`, () => shut(w))]; ['back', 'report', 'block'].forEach((k) => list.forEach((b) => { if (b.textContent.toLowerCase().includes(k)) b.dataset.key = `${k}${w.id}`; })); return el('span', { className: 'whisper-acts' }, ...list); };
  const by = (w) => `${w.mine ? 'You' : w.name}, ${ago(w.at)}`;
  let open = null;
  function draw(focus = false) {
    if (!on) return; const w = now?.w; root.classList.toggle('own', !!mine); set?.show(mine ? null : now, wide());
    if (mine) {
      const who = o.name?.() || 'Guest', keepBtn = button(busy ? 'One moment…' : mine.to ? 'Leave this answer' : 'Leave it here', keep, 'primary'), goBtn = button('Let it go', letGo); keepBtn.disabled = goBtn.disabled = busy;
      card.replaceChildren(el('p', {}, 'Only you see ', el('strong', { textContent: `“${mine.text}”` }), mine.to ? ` now. Leave it as an answer to “${mine.to.text}”?` : ' now. Leave it on this street for your friends?'), el('small', { textContent: `Everyone who walks here can read it, with your name (${who}), for ${DAYS} days. You can take it back.${FRIENDS ? ' It is kept on the computer of the friend who invited you.' : ''}` }), el('div', { className: 'story-does' }, keepBtn, goBtn)); card.hidden = false;
    } else if (w) {
      const more = el('details', { open: open === w.id || !!sure }, el('summary', { textContent: w.answers.length ? `${w.answers.length} ${w.answers.length === 1 ? 'answer' : 'answers'}, and more` : 'More' }), el('ul', {}, ...w.answers.map((a) => el('li', {}, el('span', {}, el('strong', { textContent: a.text }), ` ${by(a)}`), acts(a))), el('li', {}, el('span', { textContent: 'This word' }), acts(w)))); more.addEventListener('toggle', () => { open = more.open ? w.id : null; });
      const answer = button(answering ? 'Whisper or write your answer' : 'Answer', () => { answering = true; draw(); input.placeholder = 'Your answer'; input.focus(); }, answering ? '' : 'primary');
      card.replaceChildren(el('p', { className: 'whisper-found' }, el('strong', { textContent: `“${w.text}”` }), el('small', { textContent: by(w) })), el('div', { className: 'story-does' }, answer), more); card.hidden = false;
    } else card.hidden = true;
    input.placeholder = answering ? 'Your answer' : 'Whisper or write a word'; nextBtn.hidden = !hung.length || (hung.length === 1 && !!now); ways.hidden = !!mine; form.hidden = !!mine; if (focus && !card.hidden) card.querySelector('button')?.focus({ preventScroll: true }); else if (focus) (mic.hidden ? input : mic).focus({ preventScroll: true });
  }
  async function look() { since = 0; const v = visit, r = await street.look(); if (v !== visit || !on) return; if (!r.ok) { if (!street.words.length) tell(r.why); return; } hung = hang(street.words); set.set(hung); read(); draw(); if (first) { first = false; tell(hung.length ? `${hung.length === 1 ? 'One word hangs' : `${hung.length} words hang`} along this street. Walk on to find ${hung.length === 1 ? 'it' : 'them'}.` : 'No words hang here yet. Yours can be the first.'); } }
  let first = true;

  // ---- walking ----
  canvas.addEventListener('pointerdown', (e) => { if (on && e.isPrimary) { pull = e.clientY; input.blur(); } });
  addEventListener('pointermove', (e) => { if (!on || pull === null || !e.isPrimary) return; const d = pull - e.clientY; push = Math.abs(d) < PULL ? 0 : Math.sign(d); if (Math.abs(d) > 4 * PULL) pull = e.clientY + Math.sign(d) * 4 * PULL; });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.isPrimary && pull !== null) { pull = null; push = 0; } });
  addEventListener('keydown', (e) => { if (!on || !KEYS[e.code] || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select')) return; e.preventDefault(); held.add(e.code); }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => { held.clear(); push = 0; pull = null; }); document.addEventListener('visibilitychange', () => { if (document.hidden && on) { held.clear(); push = 0; if (hearing) { hush(); tell(''); } } });

  const T = () => Math.tan((camera.fov * Math.PI) / 360); function wide() { return Math.min(3.2, 2 * T() * camera.aspect * 6.6 * 0.86); }
  /** Low and wide windows have the words on the right (whisper.css): the street is seen left of them. */
  function aim() { const tall = camera.aspect < 0.8, lowBy = tall ? 0.55 : 0.2, aside = innerHeight <= 520 && innerWidth >= 700 ? 1.3 : 0; Object.assign(controls, { minDistance: 0.5, maxDistance: 60 }); controls.target.set(aside, 1.62 - lowBy, -2); camera.position.set(aside, 2.25 - lowBy * 0.6, 5.1); }
  function dress() { body = getAvatar(); body.setSit?.(null); body.object3d.position.set(0, 0, 0); body.object3d.rotation.set(0, Math.PI, 0); }
  function enter() {
    if (on) return; on = true; visit++; o.onEnter(); root.hidden = false; document.body.classList.add('in-world', 'in-story'); o.place('whisper'); far = camera.far; camera.far = 260; camera.updateProjectionMatrix(); controls.enabled = false; Object.assign(walk, { s: 2, speed: 0, back: false, to: null }); mine = now = sure = open = null; busy = answering = false; first = true; found = new Set(); hung = []; input.value = ''; showForm(); hush(); dress(); aim(); showSound(); tell(''); draw(); look();
  }
  function leave() {
    if (!on) return; on = false; visit++; hush(); sound.stop(); held.clear(); push = 0; pull = null; root.hidden = true; document.body.classList.remove('in-world', 'in-story'); const a = getAvatar(); a.setWalk?.(0); a.object3d.position.set(0, 0, 0); a.object3d.rotation.set(0, 0, 0); camera.far = far; camera.updateProjectionMatrix(); controls.enabled = true; o.place(null); stage.resetView();
  }
  if (import.meta.env?.DEV) globalThis.__whisper = { enter, say, look: () => ({ on, s: walk.s, now: now?.w.text ?? null, mine: mine?.text ?? null, note: note.hidden ? '' : note.textContent, words: hung.length, here: street.here, busy }), walk, set: () => set };
  return {
    enter, leave, get on() { return on; },
    /** Every frame, before the avatar moves. */
    tick(dt) {
      if (!on || !set) return; if (body !== getAvatar()) dress(); let way = push; for (const k of held) way += KEYS[k]; if (mine) { way = 0; walk.to = null; } walk.tick(dt, Math.sign(way)); set.walk(walk.s); body.setWalk?.(walk.speed);
      const to = walk.back && walk.speed > 0.05 ? 0 : Math.PI, turn = body.object3d.rotation; turn.y += (to - turn.y) * (1 - Math.exp(-7 * dt)); if (!hearing) sound.tick(dt, 'night', 0.8); aim(); read(); if ((since += dt) > AGAIN && !mine && !busy) look();
    },
    late() {},
  };
}
