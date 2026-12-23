"""/api/talking: the talking photo (optional; see talking.py and docs/TALKING_PHOTO.md).

    GET    /api/talking/status            is the model set up?
    POST   /api/talking/jobs              {avatar_id, speech_id, sharpen, speed} -> a job that makes the video in the background
    GET    /api/talking/jobs/{id}         how far it has got
    GET    /api/talking/jobs/{id}/video   the finished MP4
    DELETE /api/talking/jobs/{id}         cancel it and delete its files

The job copies the photo and the speech into storage/avatars/<id>/talking/<job>/ at once, so the page may delete its speech file
straight away. That folder is private like the photo, goes when the job is deleted or the avatar is deleted, and is removed when the
backend starts again.
"""

from __future__ import annotations

import shutil
import threading
import uuid
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

from .avatars import ID_RE, _avatar_dir, _error
from .config import Settings, get_settings
from .lipsync import WavError, analyse_wav
from .speech import MAX_AUDIO_SECONDS, _find
from .talking import JobQueue, RenderTask, build_talking_engine

router = APIRouter(prefix="/api/talking", tags=["talking photo"])

_queue: JobQueue | None = None
_queue_lock = threading.Lock()


def get_jobs(s: Settings = Depends(get_settings)) -> JobQueue:
    """Dependency: the one queue of this backend. Tests override it with a JobQueue around FakeTalkingEngine."""
    global _queue
    with _queue_lock:
        if _queue is None:
            for left in (s.storage_dir / "avatars").glob("*/talking"):  # files of jobs from before a restart: nobody can ask for them now
                shutil.rmtree(left, ignore_errors=True)
            _queue = JobQueue(build_talking_engine(s.talking_python, s.talking_sadtalker_dir, s.talking_worker))
        return _queue


class JobRequest(BaseModel):
    avatar_id: str
    speech_id: str
    sharpen: bool = Field(default=False, description="Run the face enhancer over every frame: sharper, slower")
    speed: Literal["normal", "quick"] = Field(default="normal", description="quick: every second frame is drawn and the ones between are blended (about half the time)")


def prepare_photo(src: Path, dst: Path, max_side: int) -> tuple[int, int] | None:
    """The photo for the model: at most max_side on its long side, an even number of pixels each way (the video needs that), PNG so
    nothing more is lost. Returns its size, or None when it cannot be read."""
    image = cv2.imdecode(np.frombuffer(src.read_bytes(), np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        return None
    h, w = image.shape[:2]
    scale = min(1.0, max_side / max(h, w))
    nw, nh = max(2, int(w * scale) // 2 * 2), max(2, int(h * scale) // 2 * 2)
    if (nw, nh) != (w, h):
        image = cv2.resize(image, (nw, nh), interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(dst), image)
    return nw, nh


@router.get("/status")
def status(s: Settings = Depends(get_settings), jobs: JobQueue = Depends(get_jobs)):
    problem = jobs.problem()
    busy = jobs.busy()
    return {"available": problem is None, "reason": problem, "engine": getattr(jobs.engine, "name", None),
            "device": s.talking_device, "busy": busy.id if busy else None}


@router.post("/jobs", status_code=202)
def create_job(req: JobRequest, s: Settings = Depends(get_settings), jobs: JobQueue = Depends(get_jobs)):
    problem = jobs.problem()
    if problem is not None:
        return _error(503, "talking_unavailable", f"The talking photo is not available: {problem}.")
    folder = _avatar_dir(s, req.avatar_id)
    photo = folder / "photo.jpg" if folder else None
    if photo is None or not photo.is_file():
        return _error(404, "not_found", "No such avatar, or it has no photo.")
    wav = _find(s, req.speech_id)
    if wav is None:
        return _error(404, "not_found", "No such speech. Make the speech again.")
    try:
        seconds = analyse_wav(wav.read_bytes())["duration"]
    except WavError:
        return _error(422, "bad_audio", "The speech file could not be read.")
    if seconds > MAX_AUDIO_SECONDS:
        return _error(413, "too_long", "That speech is too long for a video. Use shorter text.")
    running = jobs.busy()
    if running is not None:
        return _error(409, "busy", "A talking-photo video is already being made. Wait for it, or cancel it first.", job_id=running.id)

    job_id = uuid.uuid4().hex
    job_dir = folder / "talking" / job_id
    job_dir.mkdir(parents=True)
    if prepare_photo(photo, job_dir / "photo.png", s.talking_max_side) is None:
        shutil.rmtree(job_dir, ignore_errors=True)
        return _error(500, "photo_unreadable", "The stored photo could not be read.")
    shutil.copyfile(wav, job_dir / "speech.wav")
    task = RenderTask(photo=job_dir / "photo.png", audio=job_dir / "speech.wav", out=job_dir / "video.mp4", work=job_dir / "work",
                      sharpen=req.sharpen, seconds=seconds, size=s.talking_size, device=s.talking_device,
                      speed=req.speed, threads=s.talking_threads, batch_size=s.talking_batch,
                      openvino=s.talking_openvino)
    job = jobs.submit(req.avatar_id, job_dir, task, job_id=job_id)
    return JSONResponse(status_code=202, headers={"Cache-Control": "no-store"}, content=job.to_dict())


@router.get("/jobs/{job_id}")
def get_job(job_id: str, jobs: JobQueue = Depends(get_jobs)):
    job = jobs.get(job_id) if ID_RE.match(job_id) else None
    if job is None:
        return _error(404, "not_found", "No such video job (they are forgotten when the backend restarts).")
    return JSONResponse(headers={"Cache-Control": "no-store"}, content=job.to_dict())


@router.get("/jobs/{job_id}/video")
def get_video(job_id: str, jobs: JobQueue = Depends(get_jobs)):
    job = jobs.get(job_id) if ID_RE.match(job_id) else None
    if job is None or job.state != "done" or not job.task.out.is_file():
        return _error(404, "not_found", "That video is not ready.")
    return FileResponse(job.task.out, media_type="video/mp4", headers={"Cache-Control": "private, no-store"})


@router.delete("/jobs/{job_id}", status_code=204)
def delete_job(job_id: str, jobs: JobQueue = Depends(get_jobs)):
    if not ID_RE.match(job_id) or not jobs.remove(job_id):
        return _error(404, "not_found", "No such video job.")
    return Response(status_code=204)
