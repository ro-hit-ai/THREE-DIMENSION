import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatSession, describeStatus, KEEP_MESSAGES } from '../src/chat/session.js';
import { streamChat } from '../src/api.js';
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

// ---- the answer sentence by sentence ----
const tick = () => new Promise((r) => setTimeout(r, 0));

test('the avatar starts talking with the first sentence, and the next ones follow in order with their voice made ahead', async () => {
  const said = [], states = [], prepared = [];
  let part, finish, done;
  const chat = createChatSession({
    send: (m, { onPart }) => new Promise((res) => { part = onPart; finish = () => res({ ok: true, body: {} }); }),
    speak: (text, voice) => { said.push([text, voice?.of]); return new Promise((res) => { done = () => res(true); }); },
    prepare: (text) => { prepared.push(text); return { of: text, drop() {} }; },
    setMood: (name) => said.push(['mood', name]), onChange: (s) => states.push(s),
  });
  const turn = chat.ask('Why do cats purr?');
  part({ text: 'Cats purr when happy.', mood: 'happy' });
  assert.deepEqual(said, [['mood', 'thinking'], ['mood', 'happy'], ['Cats purr when happy.', undefined]]); // before the rest is there
  assert.equal(states.at(-1).thinking, false);
  part({ text: 'It calms them.' }); part({ text: 'Mine does it too.' });
  assert.deepEqual(prepared, ['It calms them.', 'Mine does it too.']);
  assert.equal(said.length, 3); // one voice at a time
  finish(); done(); await tick(); done(); await tick();
  assert.equal(chat.busy, true); // still saying the last one
  done();
  assert.deepEqual(await turn, { ok: true, text: 'Cats purr when happy. It calms them. Mine does it too.', mood: 'happy', reaction: null, spoken: true });
  assert.deepEqual(said.slice(3), [['It calms them.', 'It calms them.'], ['Mine does it too.', 'Mine does it too.']]);
  assert.equal(chat.messages.length, 2);
  assert.equal(chat.busy, false);
});

test('Stop in the middle: the model is told, sentences not said yet are dropped, and a new question works', async () => {
  const said = [], dropped = [];
  let part, done, signal;
  const chat = createChatSession({
    send: (m, o) => new Promise((res) => { part = o.onPart; signal = o.signal; o.signal.addEventListener('abort', () => res({ ok: false, body: { error: { message: 'Stopped.' } } })); }),
    speak: (text) => { said.push(text); return new Promise((res) => { done = () => res(true); }); }, prepare: (text) => ({ drop: () => dropped.push(text) }),
  });
  const turn = chat.ask('Tell me a story.');
  part({ text: 'Once upon a time.' }); part({ text: 'There was a fox.' });
  chat.stop(); done(); // the page stops the voice too
  assert.equal(signal.aborted, true);
  assert.equal((await turn).message, 'Stopped.');
  part({ text: 'Too late.' }); await tick();
  assert.deepEqual([said, dropped], [['Once upon a time.'], ['There was a fox.']]);
  chat.ask('Again?'); part({ text: 'Yes, of course.' });
  assert.equal(said.at(-1), 'Yes, of course.');
});

test('an answer cut off half way: what was said stands', async () => {
  const chat = createChatSession({ send: async (m, { onPart }) => { onPart({ text: 'First half.' }); return { ok: false, body: { error: { message: 'cut' } } }; }, speak: async () => true });
  const r = await chat.ask('hello');
  assert.deepEqual([r.ok, r.text, chat.messages.length, chat.busy], [true, 'First half.', 2, false]);
});

test('streamChat: lines split anywhere, errors before and after the first sentence', async () => {
  const real = globalThis.fetch, bytes = new TextEncoder();
  const answer = (text, cut, status = 200) => { globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { const b = bytes.encode(text); for (let i = 0; i < b.length; i += cut) c.enqueue(b.slice(i, i + cut)); c.close(); } }), { status }); };
  try {
    const good = '{"text":"Caf\u00e9s are nice.","mood":"happy","reaction":null}\n{"text":"Yes.","mood":null,"reaction":null}\n{"done":true}\n';
    for (const cut of [1, 7, 1000]) {
      const parts = []; answer(good, cut);
      const r = await streamChat({}, { onPart: (p) => parts.push(p.text) });
      assert.deepEqual([r.ok, r.body.text, r.body.mood, parts.length], [true, 'Caf\u00e9s are nice. Yes.', 'happy', 2]);
    }
    answer('{"error":{"code":"chat_unavailable","message":"Ollama is not running."}}', 9, 503);
    assert.equal((await streamChat({})).body.error.message, 'Ollama is not running.');
    answer('{"text":"Half.","mood":null}\n', 5); // no "done"
    assert.deepEqual([(await streamChat({})).ok], [false]);
    globalThis.fetch = async () => { throw new TypeError('network'); };
    assert.equal((await streamChat({})).status, 0);
  } finally { globalThis.fetch = real; }
});

test('writing: from the question until the last sentence is written, also while the first is said; not after Stop, New conversation or an error', async () => {
  let part, finish, done;
  const chat = createChatSession({ send: (m, { onPart }) => new Promise((res) => { part = onPart; finish = (ok = true) => res({ ok, body: {} }); }), speak: () => new Promise((res) => { done = () => res(true); }) });
  assert.equal(chat.writing, false);
  const turn = chat.ask('Hello'); assert.equal(chat.writing, true);
  part({ text: 'Hello to you.' }); assert.equal(chat.writing, true);
  finish(); await tick(); assert.deepEqual([chat.writing, chat.busy], [false, true]); // written, still being said
  done(); await turn;
  chat.ask('More?'); const old = finish; chat.stop(); assert.equal(chat.writing, false);
  const next = chat.ask('Again?'); old(); await tick(); assert.equal(chat.writing, true, 'the stopped answer ending does not count for the new one');
  chat.clear(); assert.equal(chat.writing, false); finish(); await next;
  const bad = chat.ask('Once more?'); finish(false); await bad; assert.equal(chat.writing, false);
});

test('listening through the filtered microphone: it is given to the browser, turned off afterwards, and does without when it cannot', async () => {
  const seen = [], closed = [];
  const make = (act) => class { start(...a) { seen.push(a[0] ?? null); queueMicrotask(() => act(this, a[0])); } abort() { this.onend?.(); } };
  const says = (r) => { const res = [{ transcript: 'hello' }]; res.isFinal = true; r.onresult({ resultIndex: 0, results: [res] }); r.onend(); };
  let n = 0; const openMic = async () => { const id = ++n; return { track: `track ${id}`, close: () => closed.push(id) }; };
  assert.equal(await createListener(make(says), { openMic }).listen(), 'hello');
  assert.deepEqual([seen, closed], [['track 1'], [1]]);
  seen.length = 0; // the browser cannot use it: once more its own way
  assert.equal(await createListener(make((r, t) => (t ? r.onerror({ error: 'audio-capture' }) : says(r))), { openMic }).listen(), 'hello');
  assert.deepEqual(seen, ['track 2', null]); assert.ok(closed.includes(2));
  seen.length = 0;
  assert.equal(await createListener(make(says), { openMic: async () => { throw new Error('no filter'); } }).listen(), 'hello'); assert.deepEqual(seen, [null]);
  await assert.rejects(createListener(make(says), { openMic: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } }).listen(), /not allowed to use the microphone/);
  seen.length = 0; const ear = createListener(make(says), { openMic }), waiting = ear.listen(); // stopped while the microphone was opening
  assert.ok(ear.listening); ear.cancel(); assert.equal(await waiting, ''); assert.deepEqual(seen, []); assert.ok(!ear.listening); assert.ok(closed.includes(n));
});
