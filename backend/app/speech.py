"""/api/speech: text -> WAV (private file in storage/) + mouth envelope + gesture beats.

Audio is a derived private file. Attached to an avatar it lives in storage/avatars/<id>/speech/, so deleting the avatar
deletes it too; otherwise in storage/speech/. DELETE routes clean up. Text and audio are never logged.
"""

from __future__ import annotations

import json
import re
import sys
import uuid
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

from .avatars import ID_RE, _avatar_dir, _error
from .beats import clean_text, compute_beats
from .config import Settings, get_settings
from .lipsync import WavError, analyse_wav
from .visemes import mouth_track
from .tts import EspeakEngine, PiperEngine, SapiEngine, SpeechEngine, SpeechUnavailable, Voices

router = APIRouter(prefix="/api/speech", tags=["speech"])

MAX_TEXT_CHARS = 1000
MAX_AUDIO_SECONDS = 180


@lru_cache
def _system_engine(work_dir: Path, piper_python: Path, piper_voices: Path) -> SpeechEngine:
    """The voices this computer already has (Windows' own, eSpeak NG elsewhere), after Piper's when those were added."""
    system = SapiEngine(work_dir) if sys.platform == "win32" else EspeakEngine()
    return Voices(PiperEngine(piper_python, piper_voices), system)


def get_engine(s: Settings = Depends(get_settings)) -> SpeechEngine:
    """Dependency. Tests override this with FakeSpeechEngine."""
    return _system_engine(s.storage_dir / "speech_work", s.piper_python, s.piper_voices)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS)
    voice: str | None = Field(default=None, max_length=200)
    rate: int = Field(default=0, ge=-5, le=5)
    avatar_id: str | None = None


def _speech_dir(s: Settings, avatar_dir: Path | None) -> Path:
    return (avatar_dir / "speech") if avatar_dir else (s.storage_dir / "speech")


def _find(s: Settings, speech_id: str) -> Path | None:
    """Path of the WAV for an id, or None. Looks in storage/speech and in each avatar's folder."""
    if not ID_RE.match(speech_id):
        return None
    p = s.storage_dir / "speech" / f"{speech_id}.wav"
    if p.is_file():
        return p
    avatars = s.storage_dir / "avatars"
    if avatars.is_dir():
        for hit in avatars.glob(f"*/speech/{speech_id}.wav"):
            if hit.is_file():
                return hit
    return None


@router.get("/voices")
def list_voices(engine: SpeechEngine = Depends(get_engine)):
    try:
        voices = [v.to_dict() for v in engine.voices()]
    except SpeechUnavailable as e:
        return _error(503, "speech_unavailable", str(e))
    return {"engine": engine.name, "voices": voices}


@router.post("")
def create_speech(req: SpeechRequest, s: Settings = Depends(get_settings), engine: SpeechEngine = Depends(get_engine)):
    avatar_dir = None
    if req.avatar_id is not None:
        avatar_dir = _avatar_dir(s, req.avatar_id)
        if avatar_dir is None or not avatar_dir.is_dir():
            return _error(404, "not_found", "No such avatar.")
    spoken = clean_text(req.text)
    if not re.search(r"\w", spoken):
        return _error(422, "invalid_request", "There is nothing to say in that text.")
    try:
        timed = getattr(engine, "synthesize_timed", None)  # an engine that also knows when each mouth shape starts
        wav, visemes = timed(spoken, req.voice, req.rate) if timed else (engine.synthesize(spoken, req.voice, req.rate), [])
    except ValueError:
        return _error(422, "unknown_voice", "That voice is not installed.")
    except SpeechUnavailable as e:
        return _error(503, "speech_unavailable", str(e))
    try:
        info = analyse_wav(wav)
    except WavError:
        return _error(502, "bad_audio", "The speech engine produced audio that could not be read.")
    if info["duration"] > MAX_AUDIO_SECONDS:
        return _error(413, "too_long", "That would be too long to speak. Use shorter text.")

    speech_id = uuid.uuid4().hex
    folder = _speech_dir(s, avatar_dir)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{speech_id}.wav").write_bytes(wav)

    mouth = mouth_track(visemes, info["duration"], info["frame_ms"], info["envelope"]) or {}
    beats = compute_beats(req.text, info["envelope"], info["frame_ms"])
    return JSONResponse(
        headers={"Cache-Control": "private, no-store"},
        content={"id": speech_id, "audio_url": f"/api/speech/{speech_id}/audio", "engine": engine.name,
                 "voice": req.voice, "beats": beats, **info, **mouth},
    )


@router.get("/{speech_id}/audio")
def get_audio(speech_id: str, s: Settings = Depends(get_settings)):
    p = _find(s, speech_id)
    if p is None:
        return _error(404, "not_found", "No such audio.")
    return FileResponse(p, media_type="audio/wav", headers={"Cache-Control": "private, no-store"})


@router.delete("/{speech_id}", status_code=204)
def delete_speech(speech_id: str, s: Settings = Depends(get_settings)):
    p = _find(s, speech_id)
    if p is None:
        return _error(404, "not_found", "No such audio.")
    p.unlink(missing_ok=True)
    return Response(status_code=204)


@router.delete("")
def delete_all_speech(s: Settings = Depends(get_settings)):
    """Cleanup route: removes every generated audio file (not attached to a deleted avatar - those go with the avatar)."""
    count = 0
    folders = [s.storage_dir / "speech"]
    avatars = s.storage_dir / "avatars"
    if avatars.is_dir():
        folders += list(avatars.glob("*/speech"))
    for f in folders:
        if f.is_dir():
            for w in f.glob("*.wav"):
                w.unlink(missing_ok=True)
                count += 1
    return {"deleted": count}
