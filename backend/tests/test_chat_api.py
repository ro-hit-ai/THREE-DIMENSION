"""/api/chat with a fake model (FakeChatEngine): no real model is run."""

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
