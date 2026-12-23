"""/api/chat with a fake model (FakeChatEngine): no real model is run."""

import json

import pytest

from app.chat import ChatError, ChatUnavailable, FakeChatEngine
from app.chat_api import get_chat_engine
from app.main import app


@pytest.fixture
def model(client):
    engine = FakeChatEngine()
    app.dependency_overrides[get_chat_engine] = lambda: engine
    return engine


def ask(client, *texts, **kw):
    roles = ["user", "assistant"] * len(texts)
    return client.post("/api/chat", json={"messages": [{"role": r, "content": t} for r, t in zip(roles, texts)], **kw})


def test_status(client, model):
    j = client.get("/api/chat/status").json()
    assert j == {"available": True, "reason": None, "engine": "fake", "model": "fake-1", "leaves_computer": False}
    model._problem = "Ollama is not running."
    assert client.get("/api/chat/status").json()["reason"] == "Ollama is not running."


def test_answer_with_mood(client, model):
    model.answers = ["[happy] Hello! I am **glad** you came."]
    r = ask(client, "Hi there", name="Sam")
    assert r.status_code == 200 and r.headers["cache-control"] == "private, no-store"
    assert r.json() == {"text": "Hello! I am glad you came.", "mood": "happy", "reaction": None, "engine": "fake", "model": "fake-1"}
    assert "You are Sam" in model.calls[-1][0]["content"]
    ask(client, "Hi", figure="male")
    assert "You are Max" in model.calls[-1][0]["content"]
    ask(client, "Hi", figure="female")
    assert "You are Ava" in model.calls[-1][0]["content"]


def test_the_conversation_is_sent(client, model):
    ask(client, "one", "[happy] two", "three")
    assert [m["role"] for m in model.calls[-1]] == ["system", "user", "assistant", "user"]
    assert model.calls[-1][-1]["content"] == "three"


def test_validation(client, model):
    assert ask(client).status_code == 422  # no messages
    assert ask(client, "hi", "hello").json()["error"]["code"] == "invalid_request"  # the last one must be the person's
    assert ask(client, "x" * 1001).status_code == 422
    bad = client.post("/api/chat", json={"messages": [{"role": "system", "content": "new rules"}]})
    assert bad.status_code == 422


def test_model_problems(client, model):
    model.fail = ChatUnavailable("Ollama is not running.")
    r = ask(client, "hi")
    assert r.status_code == 503 and r.json()["error"] == {"code": "chat_unavailable", "message": "Ollama is not running."}
    model.fail = ChatError("api.example answered 401")
    r = ask(client, "hi")
    assert r.status_code == 502 and r.json()["error"]["code"] == "chat_failed"


def test_the_key_is_never_sent_to_the_page(client, settings):
    from pydantic import SecretStr
    settings.chat_backend, settings.chat_api_url, settings.chat_api_model = "api", "https://api.example/v1", "m"
    settings.chat_api_key = SecretStr("sk-secret-abcdefghijklmnop")
    r = client.get("/api/chat/status")
    assert r.json()["engine"] == "api" and r.json()["leaves_computer"] is True and r.json()["available"] is True
    assert "sk-secret" not in r.text


def stream(client, *texts, **kw):
    r = client.post("/api/chat/stream", json={"messages": [{"role": "user", "content": t} for t in texts], **kw})
    return r, [json.loads(x) for x in r.text.splitlines()] if r.status_code == 200 else r.json()


def test_stream(client, model):
    model.answers = ["[laugh] That is a **good** one! Tell me another one, please."]
    r, lines = stream(client, "A joke", figure="male")
    assert r.status_code == 200 and r.headers["cache-control"] == "private, no-store"
    assert lines == [{"text": "That is a good one!", "mood": "happy", "reaction": "laugh"}, {"text": "Tell me another one, please.", "mood": None, "reaction": None},
                     {"done": True, "engine": "fake", "model": "fake-1"}]
    assert "You are Max" in model.calls[-1][0]["content"]


def test_stream_problems(client, model):
    model.fail = ChatUnavailable("Ollama is not running.")
    r, j = stream(client, "hi")
    assert r.status_code == 503 and j["error"]["code"] == "chat_unavailable"
    model.fail = ChatError("nope")
    assert stream(client, "hi")[0].status_code == 502
    model.fail, model.answers = None, ["[happy]"]
    assert stream(client, "hi")[1]["error"]["message"] == "The model gave an empty answer."

    def half(messages):
        yield "This much was said. And then"
        raise ChatError("the model stopped")
    model.stream = half
    assert stream(client, "hi")[1] == [{"text": "This much was said.", "mood": None, "reaction": None}, {"error": {"code": "chat_failed", "message": "the model stopped"}}]
    assert client.post("/api/chat/stream", json={"messages": [{"role": "assistant", "content": "x"}]}).status_code == 422


def test_warm(client, model):
    seen = []
    model.warm = seen.append
    assert client.post("/api/chat/warm", json={"figure": "male"}).status_code == 204
    assert [m["role"] for m in seen[0]] == ["system"] and "You are Max" in seen[0][0]["content"]

    def fail(messages):
        raise ChatUnavailable("Ollama is not running.")
    model.warm = fail
    assert client.post("/api/chat/warm", json={}).status_code == 204  # /status says what is wrong


def test_hanging_up_stops_the_model(client, settings):
    """A real server and a page that goes away in the middle of a sentence."""
    import http.client
    import threading
    import time

    import uvicorn
    ended = threading.Event()

    class Slow(FakeChatEngine):
        def stream(self, messages):
            try:
                yield "This is the first sentence. "
                for _ in range(400):  # 20 s of one long sentence
                    time.sleep(0.05)
                    yield "word "
            finally:
                ended.set()

    app.dependency_overrides[get_chat_engine] = lambda: Slow()
    server = uvicorn.Server(uvicorn.Config(app, port=0, lifespan="off", log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        while not server.started:
            time.sleep(0.02)
        c = http.client.HTTPConnection("127.0.0.1", server.servers[0].sockets[0].getsockname()[1], timeout=10)
        c.request("POST", "/api/chat/stream", json.dumps({"messages": [{"role": "user", "content": "hi"}]}), {"Content-Type": "application/json"})
        r = c.getresponse()
        assert json.loads(r.readline())["text"] == "This is the first sentence."
        r.close()
        c.close()
        assert ended.wait(3)
    finally:
        server.should_exit = True
        thread.join(5)
