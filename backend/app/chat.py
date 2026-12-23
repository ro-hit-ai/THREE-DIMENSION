"""AI chat: the avatar answers what you say, using a language model you choose (docs/AI_CHAT.md).

Two kinds of model, set in .env (CHAT_BACKEND):
  * local (the default): a model on this computer, through Ollama (https://ollama.com). Free; nothing leaves the computer.
  * api: a hosted model through any OpenAI-compatible chat API, with your own key (CHAT_API_KEY in the git-ignored .env).
    The conversation is then sent to that company, and it may charge for it.
  * off: no chat.

Only the Python standard library is used (urllib), so nothing new has to be installed. No fastapi in here, so the logic can be
tested on its own; the routes are in chat_api.py. The key is never logged, returned or put in an error message, and neither
are the messages.

The model is asked to start each answer with a tag for its mood, such as [happy]. parse_reply takes it off and cleans the text
for speaking (no markdown, no emoji, not too long).
"""

from __future__ import annotations

import json
import re
import socket
import threading
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field

# The moods the page knows (frontend/src/avatar/moods.js), and 'laugh', which the page plays once as a reaction with a happy mood.
MOODS = ("neutral", "happy", "surprised", "angry", "thinking")
REACTIONS = ("laugh",)
_MOOD_WORDS = {  # other words a model may use for the same thing
    "calm": "neutral", "none": "neutral", "normal": "neutral", "serious": "neutral",
    "joy": "happy", "joyful": "happy", "glad": "happy", "excited": "happy", "smile": "happy", "smiling": "happy", "friendly": "happy",
    "amazed": "surprised", "shocked": "surprised", "surprise": "surprised", "wow": "surprised",
    "annoyed": "angry", "mad": "angry", "cross": "angry", "frustrated": "angry", "anger": "angry",
    "curious": "thinking", "thoughtful": "thinking", "unsure": "thinking", "confused": "thinking", "pondering": "thinking",
    "laughing": "laugh", "lol": "laugh",
}

MAX_MESSAGES = 20  # of the conversation sent to the model (the page keeps the rest)
MAX_MESSAGE_CHARS = 1000
MAX_REPLY_CHARS = 600  # spoken: a few sentences; well under the speech limit of 1000
DEFAULT_NAME = "Ava"
KEEP_LOADED = "15m"  # how long Ollama keeps the model in memory after an answer (about 2.6 GB for llama3.2); its own default is 5 minutes

SYSTEM_PROMPT = """You are {name}, a friendly 3D avatar in an app called Avatar Studio. You talk out loud with the person in front of the \
screen, like a person in a conversation, and your words are spoken by a voice.
Rules for every answer:
- Start with exactly one tag that says how you feel saying it: [neutral], [happy], [surprised], [angry], [thinking] or [laugh].
- Then answer in one to three short sentences of plain spoken English.
- No lists, no headings, no markdown, no emoji, no links, no code.
- If you do not know something, say so in a few words."""


class ChatUnavailable(Exception):
    """The model cannot be reached or is not set up. The message says what to do, in plain words."""


class ChatError(Exception):
    """The model answered with an error. The message is safe to show (no key in it)."""


@dataclass
class Reply:
    text: str
    mood: str | None = None  # one of MOODS, or None when the model gave none
    reaction: str | None = None  # one of REACTIONS, or None

    def to_dict(self) -> dict:
        return {"text": self.text, "mood": self.mood, "reaction": self.reaction}


# ---------------------------------------------------------------- cleaning the answer

_TAG = re.compile(r"^\s*[\[(<{]\s*([A-Za-z][A-Za-z ]{0,20}?)\s*[\])>}]\s*[:\-]?\s*")
_THINK = re.compile(r"<think>.*?(</think>|$)", re.S | re.I)  # reasoning models write their thoughts first
_URL = re.compile(r"https?://\S+|www\.\S+")
_EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u200D]")


def mood_of(word: str) -> tuple[str | None, str | None]:
    """(mood, reaction) for a tag word; (None, None) when it is not one we know."""
    w = word.strip().lower()
    w = _MOOD_WORDS.get(w, w)
    if w in REACTIONS:
        return "happy", w
    if w in MOODS:
        return w, None
    return None, None


def clean_for_speech(text: str, limit: int = MAX_REPLY_CHARS) -> str:
    """Plain sentences for the voice: markdown, emoji, links and stray tags out, at most `limit` characters (cut at a sentence end)."""
    t = _THINK.sub(" ", text)
    t = re.sub(r"```.*?(```|$)", " ", t, flags=re.S)  # code blocks are not read out
    t = re.sub(r"\[([^\]\n]*)\]\([^)\n]*\)", r"\1", t)  # [words](address) -> words
    t = _URL.sub("the link", t)
    t = re.sub(r"(?m)^\s*(#{1,6}|[-*+\u2022]|\d+[.)])\s+", "", t)  # headings, bullets, numbered lines
    t = re.sub(r"[*_`#~|>]+", "", t)  # emphasis and other markdown marks (a * would also mean 'stress this word' to the voice)
    t = re.sub(r"\[\s*[A-Za-z]{2,12}\s*\]", " ", t)  # a mood tag left inside the answer
    t = _EMOJI.sub("", t)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > limit:
        cut = t[:limit]
        end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
        t = cut[: end + 1] if end > limit // 3 else cut.rsplit(" ", 1)[0].rstrip(",;:") + "..."
    return t


def parse_reply(raw: str) -> Reply:
    """The model's answer -> the words to say and the mood. A tag at the start sets the mood; without one the mood is None."""
    text = _THINK.sub(" ", raw or "").strip()
    mood = reaction = None
    m = _TAG.match(text)
    if m:
        mood, reaction = mood_of(m.group(1))
        if mood:
            text = text[m.end():]
    return Reply(clean_for_speech(text), mood, reaction)


# ---------------------------------------------------------------- the conversation

def build_messages(history: list[dict], name: str = DEFAULT_NAME, persona: str = "") -> list[dict]:
    """The system prompt and the last MAX_MESSAGES turns, as the chat APIs take them. history: [{role: user|assistant, content}]."""
    system = SYSTEM_PROMPT.format(name=name.strip() or DEFAULT_NAME)
    if persona.strip():
        system += "\nAbout you: " + persona.strip()
    turns = [{"role": h["role"], "content": str(h["content"])[:MAX_MESSAGE_CHARS]} for h in history if h.get("role") in ("user", "assistant") and str(h.get("content", "")).strip()]
    turns = turns[-MAX_MESSAGES:]
    while turns and turns[0]["role"] != "user":  # the APIs want the person to speak first
        turns.pop(0)
    return [{"role": "system", "content": system}, *turns]


# ---------------------------------------------------------------- talking to the model

def _post_json(url: str, body: dict, headers: dict, timeout: float, secret: str = "") -> dict:
    """POST JSON, return the JSON answer. Errors become ChatUnavailable (cannot connect) or ChatError (the server said no)."""
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", **headers})
    return _send(req, timeout, secret)


def _get_json(url: str, headers: dict, timeout: float, secret: str = "") -> dict:
    return _send(urllib.request.Request(url, headers=headers), timeout, secret)


def _scrub(text: str, secret: str) -> str:
    text = text.replace(secret, "***") if secret else text
    return re.sub(r"(sk|key|gsk|pk)[-_][A-Za-z0-9_\-]{12,}", "***", text)  # anything that looks like a key, just in case


def _send(req: urllib.request.Request, timeout: float, secret: str) -> dict:
    host = urllib.parse.urlsplit(req.full_url).netloc
    with _plain_errors(host, timeout, secret), urllib.request.urlopen(req, timeout=timeout) as res:
        data = res.read()
    try:
        return json.loads(data)
    except ValueError:
        raise ChatError(f"{host} answered with something that is not JSON.") from None


def _post_lines(url: str, body: dict, timeout: float) -> Iterator[dict]:
    """POST JSON, yield the answer's JSON lines as they arrive. Closing the generator closes the connection."""
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json"})
    host = urllib.parse.urlsplit(url).netloc
    with _plain_errors(host, timeout, ""), urllib.request.urlopen(req, timeout=timeout) as res:
        for line in res:
            if line.strip():
                try:
                    yield json.loads(line)
                except ValueError:
                    raise ChatError(f"{host} answered with something that is not JSON.") from None


@contextmanager
def _plain_errors(host: str, timeout: float, secret: str):
    """What goes wrong on the way to the model's server, as ChatUnavailable or ChatError."""
    try:
        yield
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            j = json.loads(e.read() or b"{}")
            err = j.get("error", j)
            detail = err.get("message", "") if isinstance(err, dict) else str(err)
        except (ValueError, AttributeError, OSError):
            pass
        detail = _scrub(str(detail), secret)[:300]
        raise ChatError(f"{host} answered {e.code}" + (f": {detail}" if detail else "")) from None
    except (TimeoutError, socket.timeout):
        raise ChatUnavailable(f"{host} did not answer within {timeout:.0f} s. A model on a CPU can be slow the first time; try again, or use a smaller model.") from None
    except (urllib.error.URLError, OSError) as e:
        reason = getattr(e, "reason", e)
        if isinstance(reason, (TimeoutError, socket.timeout)):
            raise ChatUnavailable(f"{host} did not answer within {timeout:.0f} s. A model on a CPU can be slow the first time; try again, or use a smaller model.") from None
        raise ChatUnavailable(f"Could not reach {host} ({_scrub(str(reason), secret)[:120]}).") from None


@dataclass
class ChatEngine:
    """Base for the engines. `leaves_computer`: whether the conversation is sent to another company."""
    name: str = "base"
    model: str = ""
    leaves_computer: bool = False

    def problem(self) -> str | None:
        """None when it looks ready, else what is missing (plain words). May contact the model's server (quickly)."""
        return None

    def complete(self, messages: list[dict]) -> str:
        raise NotImplementedError

    def stream(self, messages: list[dict]) -> Iterator[str]:
        """The answer in pieces, as the model writes it. An engine that cannot do that gives it whole."""
        yield self.complete(messages)

    def warm(self, messages: list[dict]) -> None:
        """Gets a model on this computer ready, so the first answer does not wait for it. Nothing to do for a hosted one."""

    def describe(self) -> dict:
        return {"engine": self.name, "model": self.model, "leaves_computer": self.leaves_computer}


@dataclass
class OllamaEngine(ChatEngine):
    """A model on this computer, run by Ollama (its HTTP API on port 11434)."""
    url: str = "http://127.0.0.1:11434"
    timeout: float = 120.0
    max_tokens: int = 200
    name: str = "local"

    def problem(self) -> str | None:
        try:
            tags = _get_json(self.url.rstrip("/") + "/api/tags", {}, timeout=3.0)
        except (ChatUnavailable, ChatError):
            return f"Ollama is not running on {urllib.parse.urlsplit(self.url).netloc}. Install it from ollama.com and start it, then run: ollama pull {self.model}"
        names = {m.get("name", "") for m in tags.get("models", [])} | {m.get("model", "") for m in tags.get("models", [])}
        want = self.model if ":" in self.model else self.model + ":latest"
        if self.model not in names and want not in names:
            return f"The model {self.model} is not on this computer yet. Run: ollama pull {self.model}"
        return None

    def _body(self, messages: list[dict], stream: bool, max_tokens: int | None = None) -> dict:
        return {"model": self.model, "messages": messages, "stream": stream, "keep_alive": KEEP_LOADED, "options": {"temperature": 0.7, "num_predict": max_tokens or self.max_tokens}}

    def warm(self, messages: list[dict]) -> None:
        _post_json(self.url.rstrip("/") + "/api/chat", self._body(messages, False, 1), {}, self.timeout)  # one word: loads the model and reads the instructions

    def stream(self, messages: list[dict]) -> Iterator[str]:
        for j in _post_lines(self.url.rstrip("/") + "/api/chat", self._body(messages, True), self.timeout):
            if "error" in j:
                raise ChatError(f"Ollama: {str(j['error'])[:300]}")
            piece = (j.get("message") or {}).get("content")
            if isinstance(piece, str) and piece:
                yield piece

    def complete(self, messages: list[dict]) -> str:
        j = _post_json(self.url.rstrip("/") + "/api/chat", self._body(messages, False), {}, self.timeout)
        if "error" in j:
            raise ChatError(f"Ollama: {str(j['error'])[:300]}")
        text = (j.get("message") or {}).get("content")
        if not isinstance(text, str):
            raise ChatError("Ollama gave no answer.")
        return text


@dataclass
class OpenAICompatEngine(ChatEngine):
    """A hosted model through an OpenAI-compatible /chat/completions API (OpenAI, Groq, OpenRouter, Google Gemini's compatible
    endpoint and others), or a local server that speaks the same API (LM Studio, llama.cpp's server). Your own key."""
    url: str = ""
    api_key: str = field(default="", repr=False)
    timeout: float = 60.0
    max_tokens: int = 200
    name: str = "api"
    leaves_computer: bool = True

    def __post_init__(self):
        host = urllib.parse.urlsplit(self.url).hostname or ""
        self.leaves_computer = host not in ("127.0.0.1", "localhost", "::1")

    def problem(self) -> str | None:
        if not self.url:
            return "CHAT_API_URL is not set in .env (the address of your provider's API, see docs/AI_CHAT.md)."
        if urllib.parse.urlsplit(self.url).scheme not in ("http", "https"):
            return "CHAT_API_URL must start with https://."
        if self.leaves_computer and urllib.parse.urlsplit(self.url).scheme != "https":
            return "CHAT_API_URL must use https:// so your key is not sent in the clear."
        if not self.model:
            return "CHAT_API_MODEL is not set in .env (the name of the model, from your provider's list)."
        if self.leaves_computer and not self.api_key:
            return "CHAT_API_KEY is not set in .env (your own key from the provider)."
        return None

    def complete(self, messages: list[dict]) -> str:
        problem = self.problem()
        if problem:
            raise ChatUnavailable(problem)
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        body = {"model": self.model, "messages": messages, "max_tokens": self.max_tokens, "temperature": 0.7}
        j = _post_json(self.url.rstrip("/") + "/chat/completions", body, headers, self.timeout, secret=self.api_key)
        try:
            text = j["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError):
            raise ChatError("The API gave no answer.") from None
        if not isinstance(text, str):
            raise ChatError("The API gave no answer.")
        return text


class FakeChatEngine(ChatEngine):
    """For tests: answers from a list (or echoes), remembers what it was asked."""

    def __init__(self, answers: list[str] | None = None, problem: str | None = None, fail: Exception | None = None):
        super().__init__(name="fake", model="fake-1")
        self.answers = list(answers or [])
        self._problem = problem
        self.fail = fail
        self.calls: list[list[dict]] = []

    def problem(self) -> str | None:
        return self._problem

    def complete(self, messages: list[dict]) -> str:
        self.calls.append(messages)
        if self.fail:
            raise self.fail
        if self.answers:
            return self.answers.pop(0)
        return "[happy] You said: " + messages[-1]["content"]


class OffEngine(ChatEngine):
    def __init__(self):
        super().__init__(name="off")

    def problem(self) -> str | None:
        return "AI chat is off (CHAT_BACKEND=off in .env)."

    def complete(self, messages: list[dict]) -> str:
        raise ChatUnavailable(self.problem())


def build_chat_engine(backend: str, *, local_url: str, local_model: str, api_url: str, api_key: str, api_model: str,
                      timeout: float, max_tokens: int) -> ChatEngine:
    backend = (backend or "local").strip().lower()
    if backend in ("local", "ollama"):
        return OllamaEngine(model=local_model, url=local_url, timeout=timeout, max_tokens=max_tokens)
    if backend in ("api", "openai"):
        return OpenAICompatEngine(model=api_model, url=api_url.strip(), api_key=api_key.strip(), timeout=timeout, max_tokens=max_tokens)
    return OffEngine()


def answer(engine: ChatEngine, history: list[dict], name: str = DEFAULT_NAME, persona: str = "") -> Reply:
    """One answer to the conversation so far (whose last message is the person's)."""
    raw = engine.complete(build_messages(history, name, persona))
    reply = parse_reply(raw)
    if not reply.text:
        raise ChatError("The model gave an empty answer.")
    return reply


_SENTENCE_END = re.compile(r"[.!?]+[\"')\]*_]*\s+")
_NOT_AN_END = re.compile(r"(\b(Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)|(^|\s)\d+|\b[A-Z])\.\s+$")  # "Dr. ", "2. ", "J. "
MIN_PART = 12  # characters: "Hi!" is said together with what follows


def _first_sentence(text: str) -> int:
    """Where the first whole sentence of the text ends (0: there is none yet). A sentence is whole when something follows it."""
    if text.count("```") % 2 or (re.search(r"<think>", text, re.I) and not re.search(r"</think>", text, re.I)):
        return 0  # inside a code block or the model's own thoughts
    for m in _SENTENCE_END.finditer(text):
        if not _NOT_AN_END.search(text[: m.end()]) and len(parse_reply(text[: m.end()]).text) >= MIN_PART:
            return m.end()
    return 0


def answer_parts(engine: ChatEngine, history: list[dict], name: str = DEFAULT_NAME, persona: str = "", stopped: threading.Event | None = None) -> Iterator[Reply]:
    """The same answer sentence by sentence, each as soon as the model has written it, so the avatar can start talking.
    The mood and reaction come with the first part. Closing the generator stops the model; so does setting `stopped` from another
    thread, also in the middle of a sentence."""
    waiting, said, first = "", 0, True
    pieces = engine.stream(build_messages(history, name, persona))
    try:
        for piece in pieces:
            if stopped and stopped.is_set():
                return
            waiting += piece
            while end := _first_sentence(waiting):
                part, waiting = _part(waiting[:end], first, said), waiting[end:]
                if part.text:
                    yield part
                    said, first = said + len(part.text) + 1, False
                if said >= MAX_REPLY_CHARS - MIN_PART:
                    return
        part = _part(waiting, first, said)
        if part.text:
            yield part
        elif first:
            raise ChatError("The model gave an empty answer.")
    finally:
        pieces.close()


def _part(raw: str, first: bool, said: int) -> Reply:
    room = MAX_REPLY_CHARS - 3 - said  # 3: the dots of a sentence that is cut
    if first:
        reply = parse_reply(raw)
        return Reply(clean_for_speech(reply.text, room), reply.mood, reply.reaction)
    return Reply(clean_for_speech(raw, room))
