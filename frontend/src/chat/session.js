// AI chat: one conversation with the avatar. You say something, the model answers (backend /api/chat, docs/AI_CHAT.md), and the avatar says
// the answer with lip sync, with the mood the model picked. Pure logic: everything it touches comes in as functions, so it is tested
// without a browser.
//
//   const chat = createChatSession({ send, speak, setMood, play, onChange });
//   await chat.ask('Hello!');   // -> { ok, text, mood } or { ok: false, message }
//   chat.stop();                 // stops the answer being spoken (and ignores one still on its way)
//   chat.clear();                // forgets the conversation

export const KEEP_MESSAGES = 20; // sent to the model each time (the backend takes up to 60, uses the last 20)
export const MAX_CHARS = 1000; // per message, as the backend allows

/**
 * @param send async (messages, { onPart, signal }) -> { ok, body: { text, mood, reaction } | { error: { message } } } (api.streamChat). It may hand over
 *   the answer sentence by sentence with onPart({ text, mood, reaction }) on the way; then the avatar starts talking with the first one
 * @param speak async (text, voice) -> true when it was said (speech panel's speakText)
 * @param prepare (text) -> the voice for a sentence, made while the one before is still being said ({ drop() } when it is not needed after all), or undefined
 * @param setMood (name | null) => void, or undefined on a body without moods
 * @param play (gesture name) => Promise, or undefined
 * @param onChange (state) => void, called whenever messages or busy change: { messages, busy, thinking }
 */
export function createChatSession({ send, speak, prepare, setMood, play, onChange = () => {}, keep = KEEP_MESSAGES } = {}) {
  const messages = []; // { role: 'user' | 'assistant', content, mood? }
  let busy = false, thinking = false, writing = false, turn = 0, abort = null;
  const changed = () => onChange({ messages: [...messages], busy, thinking });

  /** more: { shown: what the person said, when only a part of it is for the model; did: what the page did about the other part } */
  async function ask(text, { shown = null, did = null } = {}) {
    const said = String(text ?? '').trim().slice(0, MAX_CHARS);
    if (!said) return { ok: false, message: 'Say or type something first.' };
    if (busy) return { ok: false, message: 'The avatar is still answering.' };
    const mine = ++turn;
    busy = true; thinking = true;
    messages.push({ role: 'user', content: said, ...(shown && { shown }), ...(did && { did }) });
    changed();
    setMood?.('thinking', { gesture: false }); // a thoughtful face while the model works
    let answer = null, reaction = null, spoken = true, talking = null;
    const waiting = []; // sentences that came while another one is being said
    async function talk() {
      while (waiting.length && mine === turn) { const { text: words, voice } = waiting.shift(); spoken = !!(await speak(words, voice)) && spoken; }
      for (const w of waiting.splice(0)) w.voice?.drop?.(); // stopped: not needed any more
      talking = null;
    }
    function onPart(part) {
      if (mine !== turn || !part.text) return;
      if (!answer) {
        thinking = false; reaction = part.reaction ?? null;
        messages.push(answer = { role: 'assistant', content: part.text, mood: part.mood ?? null });
        changed();
        setMood?.(answer.mood && answer.mood !== 'neutral' ? answer.mood : null);
        if (reaction) play?.(reaction)?.catch?.(() => {});
      } else { answer.content += ` ${part.text}`; changed(); }
      waiting.push({ text: part.text, voice: talking ? prepare?.(part.text) : undefined });
      talking ??= talk();
    }
    abort = new AbortController();
    writing = true;
    const r = await send(messages.slice(-keep).map(({ role, content }) => ({ role, content })), { onPart, signal: abort.signal });
    if (mine !== turn) return { ok: false, message: 'Stopped.' }; // stopped or cleared meanwhile
    writing = false;
    if (r.ok && !answer) onPart(r.body); // it came in one piece
    if (!answer) {
      thinking = false;
      messages.pop(); // so the same thing can be said again
      setMood?.(null, { gesture: false });
      busy = false; changed();
      return { ok: false, message: r.body?.error?.message ?? 'The model did not answer.', said };
    }
    while (talking) await talking;
    if (mine !== turn) return { ok: false, message: 'Stopped.' };
    busy = false; changed();
    return { ok: true, text: answer.content, mood: answer.mood, reaction, spoken }; // cut off half way (r not ok): what was said stands
  }

  /** Something the page did by itself: it is in the conversation, and the avatar says its own short answer. The model hears of it with the next question. */
  async function note(text, did, reply = '') {
    if (busy) return { ok: false, message: 'The avatar is still answering.' };
    const mine = ++turn; busy = true;
    messages.push({ role: 'user', content: String(text).trim().slice(0, MAX_CHARS), did }, { role: 'assistant', content: reply || 'Done.' });
    changed();
    const spoken = reply ? !!(await speak(reply)) : true;
    if (mine !== turn) return { ok: false, message: 'Stopped.' };
    busy = false; changed();
    return { ok: true, spoken };
  }

  return {
    ask, note,
    stop() { if (busy) { turn++; abort?.abort(); busy = false; thinking = false; writing = false; setMood?.(null, { gesture: false }); changed(); } },
    clear() { turn++; abort?.abort(); messages.length = 0; busy = false; thinking = false; writing = false; changed(); },
    get messages() { return [...messages]; },
    get busy() { return busy; },
    /** The model is at work: until the last sentence is written, also while the first is being said. */
    get writing() { return writing; },
  };
}

/** What the status line says about the model, from /api/chat/status. */
export function describeStatus(st) {
  if (!st) return { ready: false, text: 'The backend does not know AI chat yet. Restart the backend.' };
  if (!st.available) return { ready: false, text: st.reason || 'AI chat is not set up.' };
  const where = st.leaves_computer ? 'your messages go to the API you set in .env' : 'on this computer';
  return { ready: true, text: `Model: ${st.model} (${where})` };
}
