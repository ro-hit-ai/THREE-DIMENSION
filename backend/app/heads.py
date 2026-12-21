"""/api/heads: photo-real 3D heads built from a short video (docs/HEAD_3D.md).

A head has up to two files, kept in storage/heads/<id>/ (git-ignored, never leaves this computer through the app):
  capture.<ext>  the video of the head turning, checked when uploaded (capture.py)
  head.gshead    the built head, made from the video on a computer with an NVIDIA GPU (gpu/) and uploaded here
and meta.json with the checks and a summary of the head file. Either file can come first: a head built elsewhere can be imported
without its video.
"""

from __future__ import annotations

import json
import re
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response

from .avatars import get_detector
from .capture import read_samples, summarize
from .config import Settings, get_settings
from .faces import DetectorUnavailable, FaceDetector
from .headfile import HeadFileError, header_bytes_needed, inspect_head

router = APIRouter(prefix="/api/heads", tags=["heads"])

ID_RE = re.compile(r"^[0-9a-f]{32}$")
CHUNK = 1024 * 1024
VIDEO_TYPES = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}
CONSENT = {"true", "1", "yes", "on"}


def _error(status: int, code: str, message: str, **extra) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}, **extra})


def _root(s: Settings) -> Path:
    return (s.storage_dir / "heads").resolve()


def _head_dir(s: Settings, head_id: str) -> Path | None:
    if not ID_RE.match(head_id):
        return None
    root = _root(s)
    d = (root / head_id).resolve()
    return d if d.parent == root else None


def _load(s: Settings, head_id: str) -> dict | None:
    d = _head_dir(s, head_id)
    if d is None or not (d / "meta.json").is_file():
        return None
    return json.loads((d / "meta.json").read_text(encoding="utf-8"))


def _save(d: Path, meta: dict) -> None:
    tmp = d / "meta.json.tmp"
    tmp.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    tmp.replace(d / "meta.json")


def _public(meta: dict) -> dict:
    cap, model = meta.get("capture"), meta.get("model")
    return {
        "id": meta["id"],
        "created_at": meta["created_at"],
        "status": "ready" if model else "needs_build",
        "capture": None if not cap else {"video": cap["video"], "checks": cap["checks"], "size_mb": round(cap["size"] / 1e6, 1)},
        "model": None if not model else {**model["summary"], "size_mb": round(model["size"] / 1e6, 1), "uploaded_at": model["uploaded_at"]},
        "model_url": f"/api/heads/{meta['id']}/model" if model else None,
    }


async def _store(file: UploadFile, dest: Path, limit: int) -> int | None:
    """Streams the upload to dest. Returns its size, or None (and nothing kept) when it is larger than limit."""
    size = 0
    with dest.open("wb") as out:
        while chunk := await file.read(CHUNK):
            size += len(chunk)
            if size > limit:
                out.close()
                dest.unlink(missing_ok=True)
                return None
            out.write(chunk)
    return size


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


async def _attach_model(file: UploadFile, d: Path, meta: dict, s: Settings) -> JSONResponse | None:
    """Stores file as d/head.gshead after checking it. Returns an error response, or None when stored."""
    tmp = d / "head.gshead.part"
    size = await _store(file, tmp, int(s.max_head_mb * 1024 * 1024))
    if size is None:
        return _error(413, "file_too_large", f"The head file is larger than {s.max_head_mb:g} MB.")
    try:
        with tmp.open("rb") as f:
            prefix = f.read(12)
            prefix += f.read(max(0, header_bytes_needed(prefix) - 12))
        summary = inspect_head(prefix, size)
    except HeadFileError as e:
        tmp.unlink(missing_ok=True)
        return _error(422, "bad_head_file", str(e))
    tmp.replace(d / "head.gshead")
    meta["model"] = {"file": "head.gshead", "size": size, "summary": summary, "uploaded_at": _now()}
    return None


@router.get("")
def list_heads(s: Settings = Depends(get_settings)):
    root = _root(s)
    heads = []
    if root.is_dir():
        for d in root.iterdir():
            meta = _load(s, d.name)
            if meta:
                heads.append(_public(meta))
    heads.sort(key=lambda h: h["created_at"], reverse=True)
    return {"heads": heads}


@router.post("", status_code=201)
async def upload_capture(
    file: UploadFile = File(...),
    consent: str = Form("false"),
    s: Settings = Depends(get_settings),
    detector: FaceDetector = Depends(get_detector),
):
    """A video of a head turning: checked, and kept for the build when it passes."""
    if consent.strip().lower() not in CONSENT:
        return _error(400, "consent_required", "You must confirm consent before uploading a video.")
    ext = Path(file.filename or "").suffix.lower()
    if ext not in VIDEO_TYPES:
        return _error(415, "unsupported_type", "Use a video file: MP4 or MOV (from a phone or camera), or WebM.")
    head_id = uuid.uuid4().hex
    d = _head_dir(s, head_id)
    d.mkdir(parents=True)
    try:
        dest = d / f"capture{ext}"
        size = await _store(file, dest, int(s.max_capture_mb * 1024 * 1024))
        if size is None:
            shutil.rmtree(d, ignore_errors=True)
            return _error(413, "file_too_large", f"The video is larger than {s.max_capture_mb:g} MB. Film 20 to 40 s, or export it at 1080p.")
        if size == 0:
            shutil.rmtree(d, ignore_errors=True)
            return _error(400, "empty_file", "The file is empty.")
        try:
            video, samples = read_samples(dest, detector)
        except ValueError as e:
            shutil.rmtree(d, ignore_errors=True)
            return _error(422, "unreadable_video", str(e))
        except DetectorUnavailable as e:
            shutil.rmtree(d, ignore_errors=True)
            return _error(503, "detector_unavailable", str(e))
        checks = summarize(video, samples, min_sharpness=s.min_sharpness, min_brightness=s.min_brightness, max_brightness=s.max_brightness)
        failed = [c for c in checks if c["status"] == "fail" and c["hard"]]
        if failed:
            shutil.rmtree(d, ignore_errors=True)  # rejected: nothing is kept
            return _error(422, "checks_failed", "This video was not accepted. " + " ".join(c["message"] for c in failed),
                          video=video, checks=checks)
        meta = {"id": head_id, "created_at": _now(),
                "capture": {"file": dest.name, "size": size, "video": video, "checks": checks}, "model": None}
        _save(d, meta)
    except Exception:
        shutil.rmtree(d, ignore_errors=True)
        raise
    return _public(meta)


@router.post("/import", status_code=201)
async def import_head(file: UploadFile = File(...), consent: str = Form("false"), s: Settings = Depends(get_settings)):
    """A head file built elsewhere, without its video."""
    if consent.strip().lower() not in CONSENT:
        return _error(400, "consent_required", "You must confirm consent before adding a head.")
    head_id = uuid.uuid4().hex
    d = _head_dir(s, head_id)
    d.mkdir(parents=True)
    meta = {"id": head_id, "created_at": _now(), "capture": None, "model": None}
    try:
        err = await _attach_model(file, d, meta, s)
        if err is not None:
            shutil.rmtree(d, ignore_errors=True)
            return err
        _save(d, meta)
    except Exception:
        shutil.rmtree(d, ignore_errors=True)
        raise
    return _public(meta)


@router.get("/{head_id}")
def get_head(head_id: str, s: Settings = Depends(get_settings)):
    meta = _load(s, head_id)
    if meta is None:
        return _error(404, "not_found", "No such head.")
    return _public(meta)


@router.put("/{head_id}/model")
async def put_model(head_id: str, file: UploadFile = File(...), s: Settings = Depends(get_settings)):
    """The built head for a video uploaded before (replaces an earlier one)."""
    meta = _load(s, head_id)
    if meta is None:
        return _error(404, "not_found", "No such head.")
    d = _head_dir(s, head_id)
    err = await _attach_model(file, d, meta, s)
    if err is not None:
        return err
    _save(d, meta)
    return _public(meta)


@router.get("/{head_id}/model")
def get_model(head_id: str, s: Settings = Depends(get_settings)):
    meta = _load(s, head_id)
    d = _head_dir(s, head_id)
    if meta is None or not meta.get("model") or d is None or not (d / "head.gshead").is_file():
        return _error(404, "not_found", "This head has not been built yet.")
    # Private data: tell browsers and proxies not to keep copies.
    return FileResponse(d / "head.gshead", media_type="application/octet-stream", headers={"Cache-Control": "private, no-store"})


@router.delete("/{head_id}", status_code=204)
def delete_head(head_id: str, s: Settings = Depends(get_settings)):
    d = _head_dir(s, head_id)
    if d is None or not d.is_dir():
        return _error(404, "not_found", "No such head.")
    shutil.rmtree(d, ignore_errors=True)  # the video, the head and the checks
    return Response(status_code=204)
