// "Tell me what to change": one line on the stage to type or say it, what was done above it, and undo and redo. understand.js knows the
// words, history.js the steps; this file is the part the person sees. docs/LIVING_STAGE.md.
import { openForWords } from '../sound/microphone.js';
import { createListener } from '../chat/listen.js';
import { understand, understood } from './understand.js';

const EXAMPLES = ['Red hair and a black jacket', 'Take me to the beach', 'Smile and wave', 'A blue suit with a gold tie', 'Dress me like a rockstar', 'Surprise me'];
const VOICE = 'studioVoiceNote', SHOWN = 5; // seconds an answer stays
const ICON = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-3"/>', redo: '<path d="m16 5 4 4-4 4"/><path d="M20 9H10a5 5 0 0 0 0 10h3"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;

/**
 * @param from now(): what understand() needs to know of the avatar; allowed(): whether the stage is free
 * @param act(result): does it, may return a promise; history: undo(), redo(), canUndo, canRedo; toChat(text): something for the AI chat
 */
export function createAsk({ root, now, act, history, toChat, allowed = () => true, hush = () => {}, storage = globalThis.localStorage, Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition }) {
  const box = Object.assign(document.createElement('form'), { id: 'living-ask', autocomplete: 'off' });
  box.innerHTML = `
    <div class="ask-out" hidden><p role="status" aria-live="polite"></p><button type="button" class="ask-chat" hidden>Ask the AI chat</button></div>
    <div class="ask-try" role="group" aria-label="Examples" hidden></div>
    <div class="ask-line">
      <button type="button" class="ask-undo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled>${icon('undo')}</button><button type="button" class="ask-redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled>${icon('redo')}</button>
      <input type="text" maxlength="300" enterkeyhint="go" aria-label="Tell the avatar what to change" placeholder="Tell me what to change" />
      <button type="button" class="ask-mic" aria-pressed="false" aria-label="Say it" title="Say it instead of typing">${icon('mic')}</button>
    </div>`;
  root.append(box);
  const $ = (s) => box.querySelector(s), input = $('input'), out = $('.ask-out'), words = $('.ask-out p'), chat = $('.ask-chat'), tries = $('.ask-try'), undo = $('.ask-undo'), redo = $('.ask-redo'), mic = $('.ask-mic');
  const ear = createListener(Recognition, { lang: globalThis.navigator?.language || 'en-US', openMic: openForWords });
  let last = null, left = 0, said = [], at = 0, question = '';

  function answer(text, kind = '', forChat = '') { words.textContent = text; out.dataset.kind = kind; out.hidden = !text; question = forChat; chat.hidden = !forChat; left = kind === 'wait' ? Infinity : forChat ? 12 : SHOWN; tries.hidden = true; }
  function steps() { undo.disabled = !history.canUndo; redo.disabled = !history.canRedo; }
  async function step(name) { if (await history[name]()) answer(name === 'undo' ? 'Undone' : 'Done again'); else answer(name === 'undo' ? 'Nothing to undo' : 'Nothing to redo'); steps(); }

  async function tell(text) {
    text = text.trim(); if (!text) return;
    if (said.at(-1) !== text) said.push(text); at = said.length;
    const r = understand(text, { ...now(), last });
    last = r.last;
    if (!understood(r)) { answer(r.problems[0] ?? 'I did not get that. Try "red hair" or "a black jacket".', 'no', r.problems.length ? '' : text); return; }
    input.value = '';
    try {
      const done = await act(r); // what really happened may be less than what was asked
      const line = [...(done ?? r.words), ...r.problems].join(' · ');
      answer(line || 'Done', r.problems.length ? 'some' : '');
    } catch (e) { console.error(e); answer('That did not work. Please try again.', 'no'); }
    steps();
  }

  box.addEventListener('submit', (e) => { e.preventDefault(); tell(input.value); });
  const examples = () => { tries.hidden = !!input.value || !out.hidden || document.activeElement !== input; };
  tries.append(...EXAMPLES.map((t) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t }); b.addEventListener('click', () => { tries.hidden = true; tell(t); }); return b; }));
  tries.addEventListener('pointerdown', (e) => e.preventDefault()); // the line keeps the focus, so they are still there for the click
  input.addEventListener('focus', examples); input.addEventListener('input', () => { if (out.dataset.kind !== 'wait') out.hidden = true; examples(); }); input.addEventListener('blur', () => { tries.hidden = true; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.blur(); out.hidden = true; }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && said.length) { e.preventDefault(); at = Math.max(0, Math.min(said.length, at + (e.key === 'ArrowUp' ? -1 : 1))); input.value = said[at] ?? ''; examples(); }
  });
  undo.addEventListener('click', () => step('undo')); redo.addEventListener('click', () => step('redo'));
  chat.addEventListener('click', () => { out.hidden = true; input.value = ''; toChat(question); });

  // ---- saying it ----
  const resting = () => { mic.setAttribute('aria-pressed', 'false'); };
  if (!ear.supported) mic.hidden = true;
  mic.addEventListener('click', async () => {
    if (ear.listening) { ear.cancel(); resting(); out.hidden = true; return; }
    let told = true; try { told = storage.getItem(VOICE) === 'yes'; } catch { /* a private window: not kept */ }
    if (!told && await ear.where() === 'server') { // before the first word leaves the computer, the person knows
      try { storage.setItem(VOICE, 'yes'); } catch { /* it is said again next time */ }
      answer('Your browser turns speech into text on Google\'s or Microsoft\'s servers. Press the microphone again to speak, or type instead.', 'note'); left = 14; return;
    }
    hush(); mic.setAttribute('aria-pressed', 'true'); answer('Listening… say what to change', 'wait');
    try { const heard = await ear.listen({ onPartial: (t) => { input.value = t; } }); if (mic.getAttribute('aria-pressed') !== 'true') return; resting(); if (heard) { input.value = heard; await tell(heard); } else answer('I heard nothing. Try again, or type it.', 'no'); } catch (e) { resting(); answer(e.message, 'no'); }
  });

  document.addEventListener('keydown', (e) => {
    if (box.hidden || e.defaultPrevented || e.isComposing) return;
    const t = e.target, typing = t?.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t?.tagName ?? '') || (t?.tagName === 'INPUT' && !/^(range|color|checkbox|radio|button)$/.test(t.type));
    if (typing && !(t === input && !input.value && e.key !== '/')) return; // in the empty line Ctrl+Z is for the avatar
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); input.focus(); return; }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); step(e.shiftKey ? 'redo' : 'undo'); } else if (k === 'y') { e.preventDefault(); step('redo'); }
  });

  return {
    tell, steps,
    get listening() { return ear.listening; },
    update(dt) {
      const free = allowed();
      if (box.hidden === free) { box.hidden = !free; if (!free && ear.listening) { ear.cancel(); resting(); out.hidden = true; } }
      if (!out.hidden && (left -= dt) <= 0) out.hidden = true;
    },
  };
}
