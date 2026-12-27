// The AI chat panel: type or say something, the avatar answers out loud with lip sync and a mood (docs/AI_CHAT.md).
// The panel is made here, so index.html only has the button that opens it. The model is set in .env (backend/app/chat.py).
import './chat.css';
import { getChatStatus, streamChat, warmChat } from '../api.js';
import { createChatSession, describeStatus } from './session.js';
import { OFFLINE, showTrouble } from '../ui/trouble.js';
import { createListener } from './listen.js';
import { replyTo, splitWishes } from './wishes.js';

/** What one can press before anything was said. */
const IDEAS = ['Tell me a joke', 'Put on a red hat', 'How are you today?', 'Dance for me'];

const PANEL = `
  <div class="chat-head"><h2>Talk to the avatar</h2><button id="chat-close" type="button" aria-label="Close the chat">Close</button></div>
  <p id="chat-model" role="status" data-ready="false">Getting the chat ready...</p>
  <p id="chat-privacy" class="hint" hidden></p>
  <ul id="chat-log" aria-live="polite" aria-label="The conversation"></ul>
  <div class="chat-input">
    <textarea id="chat-text" rows="2" maxlength="1000" aria-label="What you say to the avatar" placeholder="Write something..."></textarea>
    <button id="chat-mic" type="button" aria-pressed="false" aria-label="Speak" title="Speak instead of typing: press, say something, and stop talking"><svg aria-hidden="true"><use href="#i-mic" /></svg></button>
    <button id="chat-send" class="primary" type="button" aria-label="Send" title="Send (Enter; Shift+Enter is a new line)"><svg aria-hidden="true"><use href="#i-send" /></svg></button>
  </div>
  <div class="chat-row">
    <label title="After each answer the microphone listens again, so you can just talk"><input id="chat-hands-free" type="checkbox" /> Keep listening</label>
    <button id="chat-stop" type="button" disabled>Stop</button>
    <button id="chat-clear" type="button" title="Forget this conversation and start a new one">New chat</button>
  </div>
  <p id="chat-mic-note" class="hint" hidden></p>
  <p id="chat-status" role="status" aria-live="polite"></p>`;

/**
 * @param toggle the button that opens and closes the panel
 * @param speech the speech panel (speakText, stop)
 * @param getAvatar () => the avatar on the stage (setMood and play when it has them)
 * @param wishes { now(), perform(result) async -> what was done, in words }: changes the avatar as the line on the stage does (living/), or null
 */
export function initChatPanel(toggle, { speech, getAvatar, wishes = null }) {
  const root = document.createElement('section');
  root.id = 'chat-panel';
  root.setAttribute('aria-label', 'Talk to the avatar');
  root.hidden = true;
  root.innerHTML = PANEL;
  document.body.appendChild(root);
  const $ = (sel) => root.querySelector(sel);
  const log = $('#chat-log'), text = $('#chat-text'), send = $('#chat-send'), mic = $('#chat-mic'), handsFree = $('#chat-hands-free');
  const stop = $('#chat-stop'), status = $('#chat-status'), model = $('#chat-model'), privacy = $('#chat-privacy'), micNote = $('#chat-mic-note');
  const say = (msg, kind = '') => { showTrouble(status, msg); status.dataset.kind = kind; };

  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  const ear = createListener(Recognition, { lang: navigator.language || 'en-US' });
  let ready = false, onThisComputer = false, doing = false;

  const figure = () => { const k = getAvatar().kind; return k === 'female' || k === 'male' ? k : undefined; };
  const chat = createChatSession({
    send: (messages, opts) => streamChat({ messages, figure: figure() }, opts),
    speak: (words, voice) => speech.speakText(words, voice),
    prepare: (words) => speech.prepareText(words),
    setMood: (name, opts) => getAvatar().setMood?.(name, opts), // the mood buttons' hook, when this body has moods
    play: (name) => { const a = getAvatar(); return a.reactionNames?.includes(name) ? a.play(name) : undefined; },
    onChange: render,
  });

  function render({ messages, busy, thinking }) {
    log.replaceChildren();
    if (!messages.length) {
      const li = document.createElement('li'), title = document.createElement('strong'), more = document.createElement('p'), row = document.createElement('div');
      li.className = 'empty'; row.className = 'chat-ideas';
      title.textContent = 'What shall we talk about?'; more.textContent = 'Your avatar answers out loud. It can change its look, too.';
      for (const words of IDEAS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = words; b.addEventListener('click', () => ask(words)); row.append(b); }
      li.append(title, more, row);
      log.appendChild(li);
    }
    for (const m of messages) {
      const li = document.createElement('li');
      li.className = m.role;
      li.textContent = m.shown ?? m.content; // text, never HTML: the answer comes from a model
      if (m.did) li.append(Object.assign(document.createElement('small'), { textContent: `✓ ${m.did}` }));
      if (m.role === 'assistant' && m.mood && m.mood !== 'neutral') {
        const s = document.createElement('small');
        s.textContent = m.mood;
        li.appendChild(s);
      }
      log.appendChild(li);
    }
    if (thinking) {
      const li = document.createElement('li');
      li.className = 'assistant';
      li.textContent = '...';
      log.appendChild(li);
    }
    log.scrollTop = log.scrollHeight;
    send.disabled = busy || (!ready && !wishes);
    stop.disabled = !busy; $('#chat-clear').disabled = !messages.length;
    if (thinking) say('Thinking...'); else if (busy) say(''); // it is talking
  }
  render({ messages: [], busy: false, thinking: false });

  let answers = Math.floor(Math.random() * 5), lastThing = null;
  /** Does what of the words is for the page (wishes.js): { did: in words or null, rest: for the model, reply }. */
  async function doWishes(words) {
    const found = wishes ? splitWishes(words, { ...wishes.now(), last: lastThing }) : { wishes: [], rest: words }, did = [];
    if (!found.wishes.length) return { did: null, rest: words };
    for (const w of found.wishes) { try { did.push(...(await wishes.perform(w))); lastThing = w.last; } catch (e) { console.error(e); } }
    return { did: did.join(' · ') || null, rest: found.rest, reply: replyTo(found.wishes, answers++) };
  }
  async function ask(words) {
    if (chat.busy || doing) return;
    doing = true; let wish;
    try { wish = await doWishes(words); } finally { doing = false; }
    if (wish.did && !/[\p{L}\p{N}]/u.test(wish.rest)) { // nothing for the model: it works without one, too
      const r = await chat.note(words, wish.did, wish.reply);
      if (r.ok) { say(r.spoken ? '' : 'The answer could not be spoken (see the Speak panel).', r.spoken ? '' : 'error'); if (handsFree.checked && ear.supported && !root.hidden) listen(); }
      return;
    }
    if (!ready) { say(`${wish.did ? `${wish.did}. ` : ''}${model.textContent}`, 'error'); return; }
    const r = await chat.ask(wish.rest, wish.did ? { shown: words, did: wish.did } : {});
    if (!r.ok) {
      if (r.said && !text.value) text.value = r.said; // keep what was said, to send again
      if (r.message !== 'Stopped.') say(r.message, 'error');
      else say('Stopped.');
      return;
    }
    say(r.spoken ? '' : 'The answer could not be spoken (see the Speak panel).', r.spoken ? '' : 'error');
    if (handsFree.checked && ear.supported && !root.hidden) listen(); // go on talking
  }

  function sendTyped() {
    const words = text.value.trim();
    if (!words || chat.busy) return;
    text.value = '';
    ask(words);
  }
  send.addEventListener('click', sendTyped);
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendTyped(); } });

  // ---- speaking instead of typing ----
  async function listen() {
    if (chat.busy || ear.listening) return;
    speech.stop(); // the microphone must not hear the avatar
    mic.setAttribute('aria-pressed', 'true');
    say('Listening... say something.');
    try {
      const heard = await ear.listen({ onPartial: (t) => { text.value = t; } });
      mic.setAttribute('aria-pressed', 'false');
      text.value = '';
      if (!heard) { say('Nothing was heard. Press the microphone and try again.'); return; }
      ask(heard);
    } catch (err) {
      mic.setAttribute('aria-pressed', 'false');
      say(err.message, 'error');
    }
  }
  if (!ear.supported) {
    mic.disabled = true; handsFree.disabled = true;
    mic.title = 'This browser cannot turn speech into text. Use Chrome or Edge, or type instead.';
  }
  mic.addEventListener('click', () => { if (ear.listening) { ear.cancel(); mic.setAttribute('aria-pressed', 'false'); say(''); } else listen(); });

  stop.addEventListener('click', () => { chat.stop(); speech.stop(); ear.cancel(); mic.setAttribute('aria-pressed', 'false'); say('Stopped.'); });
  $('#chat-clear').addEventListener('click', () => { chat.stop(); speech.stop(); chat.clear(); say(''); });

  // ---- which model, and where the words go ----
  async function check() {
    const r = await getChatStatus();
    const d = describeStatus(r.ok ? r.body : r.status === 0 ? { available: false, reason: OFFLINE } : null);
    ready = d.ready;
    onThisComputer = !!r.ok && !r.body.leaves_computer;
    if (d.ready) model.textContent = d.text; else showTrouble(model, d.text);
    model.dataset.ready = String(d.ready);
    privacy.hidden = !(r.ok && r.body.leaves_computer);
    if (!privacy.hidden) privacy.textContent = 'This model is not on your computer: what you say is sent to that company, and it may charge for it.';
    send.disabled = chat.busy || (!ready && !wishes);
    if (ready && !r.body.leaves_computer) warmChat({ figure: figure() }); // while the first question is being typed
    if (ear.supported) {
      const where = await ear.where();
      micNote.hidden = false;
      micNote.textContent = where === 'device'
        ? 'The microphone: your voice is turned into text on this computer.'
        : 'The microphone sends your voice to Google or Microsoft, whose service turns it into text for Chrome and Edge. Typing does not.';
    }
  }

  function open(show) {
    root.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    if (show) { check(); if (!globalThis.matchMedia?.('(pointer: coarse)').matches) text.focus({ preventScroll: true }); /* on a phone the keyboard would cover the panel */ } else { ear.cancel(); mic.setAttribute('aria-pressed', 'false'); }
  }
  toggle.addEventListener('click', () => open(root.hidden));
  $('#chat-close').addEventListener('click', () => open(false));

  return { open, ask: (words) => ask(words),
    /** Opens the chat with these words in the box; the person sends them. */
    draft(words) { open(true); text.value = words; }, get session() { return chat; },
    /** A model on this computer is writing an answer (the page then draws less, main.js). */
    get writing() { return onThisComputer && chat.writing; } };
}
