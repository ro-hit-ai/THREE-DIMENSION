# AI chat: talk to the avatar

Press **💬 Talk to it** in the Speak panel. Type something (Enter sends) or press **🎤 Speak** and say it. The avatar answers out loud with
the voice chosen in the Speak panel and lip sync, and its face takes the mood the model picked (happy, surprised, angry, thinking), with
a laugh now and then. **Keep listening** turns the microphone on again after each answer, so you can just talk. **Stop** stops the answer,
**New chat** forgets what was said.

The moods need the mood feature (pull request 26). Without it the avatar still answers and talks, with its face at rest.

## Pick a model

The model is set in `.env` at the repository root (git-ignored; copy `.env.example`). Restart the backend after a change.

### 1. A free model on this computer (default): Ollama

Nothing leaves the computer and nothing costs money. [Ollama](https://ollama.com) runs open models on the CPU (a graphics card is
used when there is one). Install it from ollama.com, then in a terminal:

```powershell
ollama pull llama3.2        # about 2 GB; answers in a few seconds on a laptop CPU
# or, for a slower computer:
ollama pull llama3.2:1b     # about 1.3 GB, quicker, a little less clever
```

The sizes are rough; Ollama shows the exact size before it downloads, and its model library lists more models (any of them works here). On Windows Ollama keeps its models in your
user folder; to keep them on D:, set the user environment variable `OLLAMA_MODELS` (for example `D:\ollama\models`) before the first pull.

`.env` (only needed when you use another model than `llama3.2`):

```
CHAT_BACKEND=local
CHAT_LOCAL_MODEL=llama3.2:1b
```

### 2. A hosted model with your own key (optional)

The project's own rule is "no hosted AI APIs", so this is off unless you turn it on. When it is on, **what you say is sent to that
company**, and it may charge for it; the chat panel says so. Any provider with an OpenAI-compatible chat API works (OpenAI, Groq,
OpenRouter, Google Gemini's OpenAI-compatible endpoint and others). Put your key **only** in `.env`:

```
CHAT_BACKEND=api
CHAT_API_URL=https://api.openai.com/v1
CHAT_API_MODEL=the-model-name-from-your-provider
CHAT_API_KEY=your-key
```

`CHAT_API_URL` is the address your provider gives for its OpenAI-compatible API, the part before `/chat/completions`. The key is never
written to a log, sent to the page or put in an error message. Check that `.env` stays out of git: `git check-ignore -v .env`.

A local server that speaks the same API (LM Studio, llama.cpp's `llama-server`) also works this way, with an `http://127.0.0.1:...`
address and no key; then nothing leaves the computer either.

### Other settings

| Setting | Default | |
|---|---|---|
| `CHAT_NAME` | (empty) | What the avatar calls itself. Empty: Max on the male body, Ava on the female one |
| `CHAT_PERSONA` | (empty) | A sentence or two about who the avatar is, for example `You are a patient maths teacher.` |
| `CHAT_TIMEOUT_S` | 120 | How long to wait for an answer (a model on a CPU is slow the first time, while it loads) |
| `CHAT_MAX_TOKENS` | 200 | How long an answer may be |
| `CHAT_LOCAL_URL` | `http://127.0.0.1:11434` | Ollama's address |
| `CHAT_BACKEND` | `local` | `local`, `api` or `off` |

## Speaking instead of typing

**🎤 Speak** uses the browser's own speech to text (the Web Speech API), so it needs Chrome or Edge. These browsers usually do it on
Google's or Microsoft's servers, which means what you say goes there, even with a local model; the panel says which it is. Newer Chrome
can do it on the computer when it has the language pack, and the panel then says so. Type when you would rather not. Firefox has no speech
to text: the button is greyed out there.

## How it works

- `backend/app/chat.py`: the two kinds of model (Ollama's `/api/chat`, OpenAI-compatible `/chat/completions`), with Python's own
  `urllib` (no new package). The model is told to answer in one to three short spoken sentences and to start with a mood tag such as
  `[happy]`. `parse_reply` takes the tag off (other words like "excited" count too) and cleans the text for the voice: no markdown, emoji,
  links or code, at most 600 characters, cut at the end of a sentence.
- `backend/app/chat_api.py`: `GET /api/chat/status` (which model, ready or what is missing, whether the words leave the computer) and
  `POST /api/chat` `{messages: [{role, content}], name?, figure?}` -> `{text, mood, reaction, engine, model}`. Nothing is stored or logged.
- **Talking sooner.** Most of the wait is the model writing (about 8 tokens a second for `llama3.2` on this laptop's CPU), so the page does not wait
  for the whole answer. `POST /api/chat/stream` sends one JSON line per sentence as soon as it is written (`answer_parts`), the avatar says the
  first one at once, and the voice for the next is made while it talks. Measured with the first sentence and the whole answer of the same replies:
  3.2 s instead of 9.6 s (three sentences), 2.3 s instead of 4.5 s and 3.8 s instead of 6.0 s (two); an answer of one sentence takes as long as before.
  Making the voice comes on top (a second or two). A hosted model gives its answer whole, as before.
- **Fewer pictures while the model writes** (`frontend/src/framePace.js`, used by the frame loop in `main.js`). Drawing the stage and a model on this
  computer share one processor, so while the model writes, the stage is drawn 15 times a second while the avatar thinks and 30 while it talks. Every
  frame is drawn for a hosted model, a recording, a live room with someone in it, mirror mode, a conversation, and while the view is turned.
  Measured with `llama3.2` on the owner's laptop: 4.4 tokens a second at full speed, 7.0 at 15 pictures, 7.2 with no page open. When the laptop was hot
  (1.8 GHz instead of 3.3) and had other 3D pages open, there was no clear gain: about 3 either way.
- **No wait for loading.** Opening the panel calls `POST /api/chat/warm`, which loads a model on this computer (5 to 7 s here) while you type. It then
  stays in memory for 15 minutes after the last answer (`KEEP_LOADED`; about 2.6 GB for `llama3.2`).
- **Stop** hangs up, and the model stops at the next word instead of finishing its answer in the background.
- `frontend/src/chat/session.js`: one conversation. Sends the last 20 messages, shows a thinking face while the model works, sets the
  answer's mood (`avatar.setMood`, when the body has it) and says the answer through the Speak panel (`speech.speakText`), so the voice,
  lip sync, lip timing and talking gestures are the same as for typed text.
- `frontend/src/chat/listen.js`: the microphone. It leaves the sound as it is on purpose: speech to text is made for
  untouched sound. Tried with a made voice of 35 words in Chrome, wrong or missing words with the untouched microphone, the browser's noise
  filter, and the live rooms' filter: quiet 3, 9, 20; typing 9, 27, 34; fan and traffic 11, 23, 34; a television 23, 34, 34.
  `frontend/src/chat/panel.js`: the panel.
- Tests: `backend/tests/test_chat.py` (cleaning, tags, and both kinds of model against small fake servers on the computer),
  `backend/tests/test_chat_api.py` (the routes with `FakeChatEngine`), `frontend/test/chat.test.js` (the conversation and the microphone
  with fakes).

## Not checked yet

- A hosted model: only fake servers that answer the same way were used. (`llama3.2` through Ollama was used for real, also in the browser.)
- The microphone in a browser.

## Changing the look while chatting
"Put on something for a party and tell me a joke": the page changes the clothes at once (`frontend/src/chat/wishes.js`, with the words of `living/understand.js`), and only "tell me a joke" goes to the model. The list shows what was done under the message.
Only a piece that begins as an order (put on, wear, take off, make your ..., dance, smile, ...) and of which every word is understood counts; everything else is talk and goes to the model as it is. When nothing is left for the model the avatar answers with a short sentence of its own, so this works without a model too.
