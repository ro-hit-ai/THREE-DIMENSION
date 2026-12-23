import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatSession, describeStatus, KEEP_MESSAGES } from '../src/chat/session.js';
import { createListener } from '../src/chat/listen.js';

// a fake model, voice and avatar: what the session does with them is recorded
function fakes({ answers = [], fail = null } = {}) {
  const log = [];
  return {
    log,
    send: async (messages) => {
      log.push(['send', messages]);
      if (fail) return { ok: false, body: { error: { message: fail } } };
      return { ok: true, body: answers.shift() ?? { text: 'Hello!', mood: 'happy', reaction: null } };
    },
    speak: async (text) => { log.push(['speak', text]); return true; },
    setMood: (name, opts) => log.push(['mood', name, opts?.gesture ?? true]),
    play: (name) => { log.push(['play', name]); return Promise.resolve(); },
  };
}

test('a turn: thinking face, the model is asked, then the answer is said with its mood', async () => {
  const f = fakes({ answers: [{ text: 'Nice to meet you.', mood: 'happy', reaction: 'laugh' }] });
  const states = [];
  const chat = createChatSession({ ...f, onChange: (s) => states.push(s) });
  const r = await chat.ask('  Hi there  ');
  assert.deepEqual(r, { ok: true, text: 'Nice to meet you.', mood: 'happy', reaction: 'laugh', spoken: true });
  assert.deepEqual(f.log.map((e) => e[0]), ['mood', 'send', 'mood', 'play', 'speak']);
  assert.deepEqual(f.log[0], ['mood', 'thinking', false]); // no gesture while thinking
  assert.deepEqual(f.log[1][1], [{ role: 'user', content: 'Hi there' }]);
  assert.deepEqual(f.log[2], ['mood', 'happy', true]); // the answer's mood comes with its gesture
  assert.deepEqual(f.log[4], ['speak', 'Nice to meet you.']);
  assert.deepEqual(chat.messages.map((m) => m.role), ['user', 'assistant']);
  assert.equal(chat.busy, false);
  assert.ok(states.some((s) => s.thinking) && !states.at(-1).busy);
});

test('the conversation goes with each question, without the moods, and only the last turns', async () => {
  const f = fakes();
  const chat = createChatSession(f);
  for (let i = 0; i < 15; i++) await chat.ask(`question ${i}`);
  const sent = f.log.filter((e) => e[0] === 'send').at(-1)[1];
  assert.equal(sent.length, KEEP_MESSAGES);
  assert.deepEqual(sent.at(-1), { role: 'user', content: 'question 14' });
  assert.ok(sent.every((m) => Object.keys(m).join() === 'role,content'));
});

test('a neutral answer or none clears the mood; no mood hook (a body without moods) is fine', async () => {
  const f = fakes({ answers: [{ text: 'Okay.', mood: 'neutral' }, { text: 'Sure.', mood: null }] });
  const chat = createChatSession(f);
  await chat.ask('one');
  await chat.ask('two');
  assert.deepEqual(f.log.filter((e) => e[0] === 'mood').map((e) => e[1]), ['thinking', null, 'thinking', null]);
  const bare = createChatSession({ send: f.send, speak: f.speak });
  assert.equal((await bare.ask('three')).ok, true);
});

test('when the model fails, the words are kept to send again and the face relaxes', async () => {
  const f = fakes({ fail: 'Ollama is not running.' });
  const chat = createChatSession(f);
  const r = await chat.ask('hello');
  assert.deepEqual(r, { ok: false, message: 'Ollama is not running.', said: 'hello' });
  assert.equal(chat.messages.length, 0);
  assert.deepEqual(f.log.at(-1), ['mood', null, false]);
  assert.equal(f.log.some((e) => e[0] === 'speak'), false);
});

test('one question at a time; Stop ignores an answer still on its way', async () => {
  let release;
  const f = fakes();
  const chat = createChatSession({ ...f, send: (m) => new Promise((res) => { release = () => res({ ok: true, body: { text: 'Late answer.', mood: 'happy' } }); }) });
  const first = chat.ask('slow one');
  assert.equal((await chat.ask('another')).ok, false); // busy
  assert.equal((await chat.ask('   ')).ok, false); // empty
  chat.stop();
  release();
  assert.deepEqual(await first, { ok: false, message: 'Stopped.' });
  assert.equal(f.log.some((e) => e[0] === 'speak'), false);
  assert.equal(chat.busy, false);
  chat.clear();
  assert.equal(chat.messages.length, 0);
});

test('the status line', () => {
  assert.equal(describeStatus(null).ready, false);
  assert.deepEqual(describeStatus({ available: false, reason: 'Run: ollama pull llama3.2' }), { ready: false, text: 'Run: ollama pull llama3.2' });
  assert.match(describeStatus({ available: true, model: 'llama3.2', leaves_computer: false }).text, /llama3\.2 \(on this computer\)/);
  assert.match(describeStatus({ available: true, model: 'x', leaves_computer: true }).text, /go to the API/);
});

// ---- the browser's speech recognition, faked ----
function fakeRecognition({ results = [], error = null, local = null } = {}) {
  const made = [];
  class R {
    constructor() { made.push(this); this.started = false; }
    start() {
      this.started = true;
      queueMicrotask(() => {
        if (error) { this.onerror?.({ error }); this.onend?.(); return; }
        const list = results.map(([t, isFinal]) => Object.assign([{ transcript: t }], { isFinal }));
        for (let i = 0; i < list.length; i++) this.onresult?.({ resultIndex: i, results: list.slice(0, i + 1) });
        this.onend?.();
      });
    }
    abort() { this.onerror?.({ error: 'aborted' }); this.onend?.(); }
  }
  if (local !== null) R.available = async ({ processLocally }) => (processLocally && local ? 'available' : 'unavailable');
  return { R, made };
}

test('listening: partial words are shown, the final words come back', async () => {
  const { R, made } = fakeRecognition({ results: [['hello', false], ['hello there', true]] });
  const ear = createListener(R, { lang: 'en-GB' });
  const partial = [];
  assert.equal(await ear.listen({ onPartial: (t) => partial.push(t) }), 'hello there');
  assert.deepEqual(partial, ['hello', 'hello there']);
  assert.equal(made[0].lang, 'en-GB');
  assert.equal(made[0].continuous, false);
  assert.equal(await ear.where(), 'server'); // no way to ask: assume the browser's servers
});

test('listening on the computer when the browser can', async () => {
  const { R, made } = fakeRecognition({ results: [['hi', true]], local: true });
  const ear = createListener(R);
  assert.equal(await ear.where(), 'device');
  await ear.listen();
  assert.equal(made[0].processLocally, true);
  assert.equal(await createListener(fakeRecognition({ local: false }).R).where(), 'server');
});

test('listening: silence is empty, a blocked microphone is a plain message, no recogniser is said plainly', async () => {
  assert.equal(await createListener(fakeRecognition({ error: 'no-speech' }).R).listen(), '');
  await assert.rejects(createListener(fakeRecognition({ error: 'not-allowed' }).R).listen(), /not allowed to use the microphone/);
  const none = createListener(undefined);
  assert.equal(none.supported, false);
  assert.equal(await none.where(), null);
  await assert.rejects(none.listen(), /cannot turn speech into text/);
});
