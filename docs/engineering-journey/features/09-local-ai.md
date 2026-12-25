# Chapter 9: Local AI and Ollama

**Commits:** `0b88524` (23 December), sentence by sentence `18a6a6b`, fewer pictures `e2887e2`, host of a hangout `191f780` (25 December)
**The one idea to take away:** a small model on a slow computer can feel quick, if you decide well *when* it works and *what* you ask of it.

## 1. What was asked for

**Recorded** (`docs/AI_CHAT.md`, pull request 29). The avatar should answer what somebody types or says, aloud, with lip sync and a fitting face. By the project's rule: no hosted AI, no cost.

## 2. How the requirement was analysed

**Recorded** in the parts: find a model that runs on a processor; make its answers *speakable*; and get a mood out of it. The voice, the lips and the faces existed already (chapters 3 and 4).

## 3. How it was broken into parts

| Part | File | Job |
| --- | --- | --- |
| Talking to a model | `backend/app/chat.py` | Ollama, or any server with an OpenAI-like address |
| Addresses for the page | `backend/app/chat_api.py` | status, warm up, answer, stream |
| One conversation | `frontend/src/chat/session.js` | last 20 messages, mood, speech |
| Listening | `frontend/src/chat/listen.js` | the browser's speech to text |
| Changing clothes by asking | `frontend/src/chat/wishes.js` | simple rules, no model |

## 4. What code was studied first

**Recorded.** The speech panel got one new door, `speakText(words)`. Because chat answers go through the *same* path as typed text, they had lips, gestures and even transmission in live rooms without more work.

## 5. Why this technology, and 6. what else

- **Ollama** is a program that keeps a language model in memory and answers over `http://127.0.0.1:11434`. *Recorded:* free, nothing leaves the computer. `llama3.2` is about 2 GB.
- **No new package.** *Recorded:* Python's own `urllib` sends the requests.
- **A hosted model** can be switched on with one's own key. *Recorded:* off by default, because it breaks the project's rule, and the panel says that the words then go to a company.
- **A model inside the browser** would be another way. **No record** that it was compared.

## 7. How it was built: the mechanisms

### What a language model does here

It continues a text, one *token* (a piece of a word) at a time. Each token needs the whole model once. On this laptop that makes roughly 4 to 8 tokens a second. There is no memory between questions: the page sends the last 20
messages each time. That is what "it remembers" means.

### A mood, without a second model

The instruction says: start with one tag, such as `[happy]`. `parse_reply` takes it off and sets the face. A small model does not always obey, so the code is forgiving: "excited" counts as happy, "confused" as thinking, a missing tag as no mood.
Then the text is cleaned for the voice: no lists, no emoji, no links, at most 600 characters. **Never assume the model did as told. Check, repair, or go without.**

### Quick because of the order, not the speed

The model's speed cannot be changed. *When the avatar starts talking* can:

1. Opening the panel already loads the model (5 to 7 s) while you type.
2. The answer comes as a stream. As soon as the first sentence is complete, it is spoken.
3. While that sentence is heard, the next is written and its voice made.

**Recorded** measurements: 3.2 s instead of 9.6 s until the first words of a three-sentence answer.

### Two workers, one processor

Drawing and thinking share the processor. While the avatar only thinks, the stage draws 15 pictures a second; while it talks, 30 (`framePace.js`). In one measurement the model rose from 4.4 to 7.0 tokens a second. In another, on a hot
laptop with other pages open, there was *no clear gain*, and the document says that too.

### The host: when *not* to use AI

For quiz night the model was tried as the writer of questions. **Recorded:** 6 to 17 seconds each, the right answer missing both times, the same question twice. So people wrote the questions, and the model became the *host*: it may announce. If its
sentence is late, does not name the answer, or there is no model, a prepared one is used. Nobody notices.

In group hangouts the host goes further and *works ahead*: it writes the next question while the group is still talking. It is told the place and the topic, never who is there or what anyone said.

## 8. Which files, and why

`chat.py` does not import FastAPI. So the logic can be tested with small pretend servers, and `chat_api.py` stays thin.

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| Pressing Stop, and the avatar talks anyway | [B-020](../debugging.md#b-020) |
| The host asks "who is the worst singer here?" | [B-021](../debugging.md#b-021) |

## 12. How it was tested

Pretend models that answer exactly what the test needs, also nonsense, silence and half sentences. Then the real `llama3.2`, by hand. **Not tested:** a real hosted model, and the microphone in a browser (stated in the document).

## 13. From the first version to today

Whole answer after a long wait → first sentence at once → the look changes by request, understood by rules and without a model → a host for games and hangouts. The friends' page has no AI at all, so everything has to work without it.

## 14. What to learn from it

1. **Waiting is a feeling.** Work on the first second, not on the last.
2. **Give the model the job it is good at.** Friendly sentences: yes. Facts and scores: no.
3. **Always have a sentence ready** for when the AI fails.
4. **What the model is not told, it cannot repeat.** That is the strongest privacy.
5. **Write down measurements that disappoint.** "No clear gain" keeps the next person honest.

## Try it yourself

1. Send the same question to Ollama twice: `curl http://127.0.0.1:11434/api/chat -d '{"model":"llama3.2","stream":false,"messages":[{"role":"user","content":"Hello"}]}'`. Then leave out the older messages of a conversation and see what it forgets.
2. Remove the rule "no lists" from the instruction and let the avatar read the answer aloud.
3. Ask for five quiz questions with answers. Check every one.

## Sources

`0b88524`, `18a6a6b`, `e2887e2`, `64e87cc`, `cc0ad8b`, `85b2c40`, `66156cf`, `191f780`, `7d168dc`, `02f9cf9`, `454926f`; `docs/AI_CHAT.md`, `docs/GAMES.md`; pull requests 29 and 37.
