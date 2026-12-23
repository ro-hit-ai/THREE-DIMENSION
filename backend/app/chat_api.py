"""/api/chat: the avatar answers with a language model (chat.py, docs/AI_CHAT.md).

    GET  /api/chat/status   which model, whether it is ready, and whether the conversation leaves this computer
    POST /api/chat          {messages: [{role, content}], name?, figure?} -> {text, mood, reaction, engine, model}
    POST /api/chat/stream   the same, but one JSON line per sentence as the model writes it: {text, mood, reaction}, ..., then
                            {done: true, engine, model} or {error: {code, message}}. Hanging up stops the model.
    POST /api/chat/warm     loads a model on this computer, so the first answer does not wait for it

The page keeps the conversation and sends the last turns each time; nothing of it is stored or logged here.
The page then speaks the answer with /api/speech, like typed text.
"""

from __future__ import annotations

import asyncio
import json
import threading
from typing import Literal

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from .avatars import _error
from .chat import MAX_MESSAGE_CHARS, MAX_MESSAGES, ChatEngine, ChatError, ChatUnavailable, Reply, answer, answer_parts, build_chat_engine, build_messages
from .config import Settings, get_settings

router = APIRouter(prefix="/api/chat", tags=["chat"])


def get_chat_engine(s: Settings = Depends(get_settings)) -> ChatEngine:
    """Dependency. Tests override it with FakeChatEngine."""
    return build_chat_engine(
        s.chat_backend, local_url=s.chat_local_url, local_model=s.chat_local_model, api_url=s.chat_api_url,
        api_key=s.chat_api_key.get_secret_value(), api_model=s.chat_api_model, timeout=s.chat_timeout_s, max_tokens=s.chat_max_tokens,
    )


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=MAX_MESSAGES * 3)
    name: str | None = Field(default=None, max_length=40)
    figure: Literal["male", "female"] | None = None  # the body on the stage: picks the name when none is set


NAMES = {"male": "Max", "female": "Ava"}


@router.get("/status")
def status(engine: ChatEngine = Depends(get_chat_engine)):
    problem = engine.problem()
    return {"available": problem is None, "reason": problem, **engine.describe()}


class WarmRequest(BaseModel):
    name: str | None = Field(default=None, max_length=40)
    figure: Literal["male", "female"] | None = None


def _name(req: ChatRequest | WarmRequest, s: Settings) -> str:
    return req.name or s.chat_name or NAMES.get(req.figure or "", "Ava")


@router.post("/warm", status_code=204)
async def warm(req: WarmRequest, s: Settings = Depends(get_settings), engine: ChatEngine = Depends(get_chat_engine)):
    try:
        await run_in_threadpool(engine.warm, build_messages([], _name(req, s), s.chat_persona))
    except (ChatUnavailable, ChatError):
        pass  # only a head start: what is wrong is said by /status and by the first question


@router.post("/stream")
async def chat_stream(req: ChatRequest, request: Request, s: Settings = Depends(get_settings), engine: ChatEngine = Depends(get_chat_engine)):
    if req.messages[-1].role != "user":
        return _error(422, "invalid_request", "The last message must be the person's.")
    stopped = threading.Event()
    parts = answer_parts(engine, [m.model_dump() for m in req.messages], _name(req, s), s.chat_persona, stopped)

    async def following() -> Reply | None:
        """The next sentence; None at the end, or when the page hung up (Stop): then the model stops at the next word."""
        task = asyncio.ensure_future(run_in_threadpool(next, parts, None))
        while not (await asyncio.wait({task}, timeout=0.2))[0]:
            if await request.is_disconnected():
                stopped.set()
        return await task

    try:  # the first sentence is waited for here, so a model that is not there is still a plain error answer
        first = await following()
    except ChatUnavailable as e:
        return _error(503, "chat_unavailable", str(e))
    except ChatError as e:
        return _error(502, "chat_failed", str(e))

    async def lines():
        part = first
        try:
            while part is not None:
                yield json.dumps(part.to_dict()) + "\n"
                part = await following()
            yield json.dumps({"done": True, "engine": engine.name, "model": engine.model}) + "\n"
        except (ChatUnavailable, ChatError) as e:
            yield json.dumps({"error": {"code": "chat_failed", "message": str(e)}}) + "\n"
        finally:
            stopped.set()

    return StreamingResponse(lines(), media_type="application/x-ndjson", headers={"Cache-Control": "private, no-store"})


@router.post("")
async def chat(req: ChatRequest, s: Settings = Depends(get_settings), engine: ChatEngine = Depends(get_chat_engine)):
    if req.messages[-1].role != "user":
        return _error(422, "invalid_request", "The last message must be the person's.")
    history = [m.model_dump() for m in req.messages]
    try:
        reply = await run_in_threadpool(answer, engine, history, _name(req, s), s.chat_persona)
    except ChatUnavailable as e:
        return _error(503, "chat_unavailable", str(e))
    except ChatError as e:
        return _error(502, "chat_failed", str(e))
    return JSONResponse(headers={"Cache-Control": "private, no-store"},
                        content={**reply.to_dict(), "engine": engine.name, "model": engine.model})
