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
 * @param send async (messages) -> { ok, body: { text, mood, reaction } | { error: { message } } } (api.sendChat)
 * @param speak async (text) -> true when it was said (speech panel's speakText)
 * @param setMood (name | null) => void, or undefined on a body without moods
 * @param play (gesture name) => Promise, or undefined
 * @param onChange (state) => void, called whenever messages or busy change: { messages, busy, thinking }
 */
export function createChatSession({ send, speak, setMood, play, onChange = () => {}, keep = KEEP_MESSAGES } = {}) {
  const messages = []; // { role: 'user' | 'assistant', content, mood? }
  let busy = false, thinking = false, turn = 0;
  const changed = () => onChange({ messages: [...messages], busy, thinking });

  async function ask(text) {
    const said = String(text ?? '').trim().slice(0, MAX_CHARS);
    if (!said) return { ok: false, message: 'Say or type something first.' };
    if (busy) return { ok: false, message: 'The avatar is still answering.' };
    const mine = ++turn;
    busy = true; thinking = true;
    messages.push({ role: 'user', content: said });
    changed();
    setMood?.('thinking', { gesture: false }); // a thoughtful face while the model works
    const r = await send(messages.slice(-keep).map(({ role, content }) => ({ role, content })));
    if (mine !== turn) return { ok: false, message: 'Stopped.' }; // stopped or cleared meanwhile
    thinking = false;
    if (!r.ok) {
      messages.pop(); // so the same thing can be said again
      setMood?.(null, { gesture: false });
      busy = false; changed();
      return { ok: false, message: r.body?.error?.message ?? 'The model did not answer.', said };
    }
    const { text: answer, mood = null, reaction = null } = r.body;
    messages.push({ role: 'assistant', content: answer, mood });
    changed();
    setMood?.(mood && mood !== 'neutral' ? mood : null);
    if (reaction) play?.(reaction)?.catch?.(() => {});
    const spoken = await speak(answer);
    if (mine === turn) { busy = false; changed(); }
    return { ok: true, text: answer, mood, reaction, spoken };
  }

  return {
    ask,
    stop() { if (busy) { turn++; busy = false; thinking = false; setMood?.(null, { gesture: false }); changed(); } },
    clear() { turn++; messages.length = 0; busy = false; thinking = false; changed(); },
    get messages() { return [...messages]; },
    get busy() { return busy; },
  };
}

/** What the status line says about the model, from /api/chat/status. */
export function describeStatus(st) {
  if (!st) return { ready: false, text: 'The backend does not know AI chat yet. Restart the backend.' };
  if (!st.available) return { ready: false, text: st.reason || 'AI chat is not set up.' };
  const where = st.leaves_computer ? 'your messages go to the API you set in .env' : 'on this computer';
  return { ready: true, text: `Model: ${st.model} (${where})` };
}
