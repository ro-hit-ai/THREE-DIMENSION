"""/api/avatars: photo upload with face checks, metadata, photo download, delete."""

from __future__ import annotations

import json
import logging
import re
import shutil
import uuid
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel
from fastapi.responses import FileResponse, JSONResponse, Response

from . import db
from .analysis import AnalysisError, analyze_face
from .mouth import lips_from_model, trace_lips
from .profile import features_from_model, heights, measure_profile, not_sideways
from .ovals import OvalProvider, build_oval_provider
from .checks import hard_failures, run_checks
from .config import Settings, get_settings
from .faces import DetectorUnavailable, Face, FaceDetector, YuNetDetector
from .texture import TextureError, build_face_texture, encode_png
from .spec import AvatarSpec, spec_from_analysis
from .imaging import UploadError, load_and_clean

log = logging.getLogger("avatar-studio")
router = APIRouter(prefix="/api/avatars", tags=["avatars"])

ID_RE = re.compile(r"^[0-9a-f]{32}$")
CHUNK = 1024 * 1024


@lru_cache
def _yunet(path: Path, threshold: float) -> YuNetDetector:
    return YuNetDetector(path, threshold)


@lru_cache
def _oval_provider(python, model, worker, timeout) -> OvalProvider | None:
    return build_oval_provider(python, model, worker, timeout)


def get_oval_provider(s: Settings = Depends(get_settings)) -> OvalProvider | None:
    return _oval_provider(s.oval_python, s.oval_model, s.oval_worker, s.oval_timeout_s)


def get_detector(s: Settings = Depends(get_settings)) -> FaceDetector:
    """Dependency. Tests override this with FakeFaceDetector."""
    return _yunet(s.yunet_model_path, s.face_score_threshold)


def _error(status: int, code: str, message: str, **extra) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}, **extra})


def _avatar_dir(s: Settings, avatar_id: str) -> Path | None:
    if not ID_RE.match(avatar_id):
        return None
    root = (s.storage_dir / "avatars").resolve()
    d = (root / avatar_id).resolve()
    return d if d.parent == root else None


def _public(row: dict) -> dict:
    info = row["checks"]
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "status": row["status"],
        "photo_url": f"/api/avatars/{row['id']}/photo",
        "image": info["image"],
        "faces": info["faces"],
        "checks": info["checks"],
    }


async def _read_limited(file: UploadFile, limit: int) -> bytes | None:
    buf = bytearray()
    while chunk := await file.read(CHUNK):
        buf += chunk
        if len(buf) > limit:
            return None
    return bytes(buf)


def examine(data: bytes, s: Settings, detector: FaceDetector):
    """(CleanImage, faces, {image, faces, checks}) of an uploaded photo, or a JSONResponse error. Nothing is stored."""
    try:
        clean = load_and_clean(data, s)
    except UploadError as e:
        return _error(e.status, e.code, e.message)

    try:
        faces = detector.detect(clean.bgr)
    except DetectorUnavailable as e:
        return _error(503, "detector_unavailable", str(e))

    results = run_checks(clean.bgr, faces, s)
    info = {
        "image": {"width": clean.width, "height": clean.height},
        "faces": [f.to_dict() for f in faces],
        "checks": [r.to_dict() for r in results],
    }
    failed = hard_failures(results)
    if failed:
        # Rejected. The client still gets the faces and checks to explain why.
        reasons = " ".join(r.message for r in failed)
        return _error(422, "checks_failed", f"This photo was not accepted. {reasons}", **info)
    return clean, faces, info


@router.post("", status_code=201)
async def create_avatar(
    file: UploadFile = File(...),
    consent: str = Form("false"),
    s: Settings = Depends(get_settings),
    detector: FaceDetector = Depends(get_detector),
):
    if consent.strip().lower() not in {"true", "1", "yes", "on"}:
        return _error(400, "consent_required", "You must confirm consent before uploading a photo.")

    limit = int(s.max_upload_mb * 1024 * 1024)
    data = await _read_limited(file, limit)
    if data is None:
        return _error(413, "file_too_large", f"The file is larger than {s.max_upload_mb:g} MB.")
    if not data:
        return _error(400, "empty_file", "The file is empty.")

    looked = examine(data, s, detector)
    if isinstance(looked, JSONResponse):
        return looked
    clean, _, info = looked

    avatar_id = uuid.uuid4().hex
    folder = _avatar_dir(s, avatar_id)
    rel = f"avatars/{avatar_id}/photo.jpg"
    try:
        folder.mkdir(parents=True)
        (folder / "photo.jpg").write_bytes(clean.jpeg_bytes)
        created = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with db.connect(s.storage_dir) as con:
            con.execute(
                "INSERT INTO avatars (id, created_at, status, photo_path, checks) VALUES (?,?,?,?,?)",
                (avatar_id, created, "ready", rel, json.dumps(info)),
            )
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return {"id": avatar_id, "created_at": created, "status": "ready",
            "photo_url": f"/api/avatars/{avatar_id}/photo", **info}


def _get_row(s: Settings, avatar_id: str) -> dict | None:
    if not ID_RE.match(avatar_id):
        return None
    with db.connect(s.storage_dir) as con:
        row = con.execute("SELECT * FROM avatars WHERE id = ?", (avatar_id,)).fetchone()
    return db.row_to_dict(row) if row else None


@router.get("/{avatar_id}")
def get_avatar(avatar_id: str, s: Settings = Depends(get_settings)):
    row = _get_row(s, avatar_id)
    if row is None:
        return _error(404, "not_found", "No such avatar.")
    return _public(row)


@router.get("/{avatar_id}/photo")
def get_photo(avatar_id: str, s: Settings = Depends(get_settings)):
    row = _get_row(s, avatar_id)
    folder = _avatar_dir(s, avatar_id)
    path = folder / "photo.jpg" if folder else None
    if row is None or path is None or not path.is_file():
        return _error(404, "not_found", "No such photo.")
    # Private data: tell browsers and proxies not to keep copies.
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@router.delete("/{avatar_id}", status_code=204)
def delete_avatar(avatar_id: str, s: Settings = Depends(get_settings)):
    folder = _avatar_dir(s, avatar_id)
    if folder is None:
        return _error(404, "not_found", "No such avatar.")
    with db.connect(s.storage_dir) as con:
        cur = con.execute("DELETE FROM avatars WHERE id = ?", (avatar_id,))
        existed = cur.rowcount > 0
    shutil.rmtree(folder, ignore_errors=True)  # every file for this avatar
    if not existed:
        return _error(404, "not_found", "No such avatar.")
    return Response(status_code=204)


# ---------- AvatarSpec ----------

class SpecResponse(BaseModel):
    avatar_id: str
    spec: AvatarSpec
    source: str  # "photo" (measured from the photo) or "edited" (changed by the user)
    notes: list[str]
    measurements: dict = {}  # raw numbers behind the proportions (only when measured from the photo)


def _save_spec(s: Settings, avatar_id: str, spec: AvatarSpec, source: str, notes: list[str], measurements: dict | None = None) -> SpecResponse:
    resp = SpecResponse(avatar_id=avatar_id, spec=spec, source=source, notes=notes, measurements=measurements or {})
    payload = json.dumps({"spec": spec.model_dump(), "source": source, "notes": notes, "measurements": measurements or {}})
    with db.connect(s.storage_dir) as con:
        con.execute("UPDATE avatars SET spec = ? WHERE id = ?", (payload, avatar_id))
    return resp


def _load_face_and_image(s: Settings, avatar_id: str):
    """(Face, BGR image) of a stored avatar, or a JSONResponse error."""
    row = _get_row(s, avatar_id)
    folder = _avatar_dir(s, avatar_id)
    photo = folder / "photo.jpg" if folder else None
    if row is None or photo is None or not photo.is_file():
        return _error(404, "not_found", "No such avatar.")
    faces = row["checks"].get("faces", [])
    if len(faces) != 1:
        return _error(422, "no_face", "This avatar has no single face to measure.")
    f = faces[0]
    landmarks = {k: tuple(v) for k, v in f["landmarks"].items()} if f.get("landmarks") else None
    face = Face(box=tuple(f["box"]), score=f.get("score", 1.0), landmarks=landmarks)
    image = cv2.imdecode(np.frombuffer(photo.read_bytes(), np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        return _error(500, "photo_unreadable", "The stored photo could not be read.")
    return face, image


def measure(face: Face, image: np.ndarray, ovals: OvalProvider | None, name: str | None):
    """(spec, notes, measurements) of a face, or a JSONResponse error. name: for the log; None: a friend's photo, whose numbers are not written down."""
    try:
        analysis = analyze_face(image, face)
    except AnalysisError as e:
        return _error(422, "analysis_failed", str(e))
    oval, raw_lips, raw_features, measurements = None, None, None, dict(analysis.measurements)
    mesh = None
    if ovals is None:
        measurements["face_oval_reason"] = "not set up (the optional landmark model is not installed)"
        measurements["face_mesh_reason"] = measurements["face_oval_reason"]
    else:
        try:
            result = ovals.measure(image)
        except Exception:  # an optional helper must never break building the avatar
            log.exception("face outline provider failed")
            result = None
        oval = result.oval if result else None
        raw_lips = result.lips if result else None
        raw_features = result.features if result else None
        measurements["face_oval"] = oval.to_dict() if oval else None
        measurements["face_oval_reason"] = None if oval else (result.reason if result else "the landmark model failed")
        log.info("face outline for %s: %s", name or "a friend", "used" if oval else measurements["face_oval_reason"])  # numbers and reasons only
        mesh = result.mesh if result else None
        measurements["face_mesh"] = mesh
        measurements["face_mesh_reason"] = None if mesh else ((result.mesh_reason or result.reason or "the landmark model gave no 3D points") if result else "the landmark model failed")
    measurements["lips"] = lips_from_model(raw_lips, face) or trace_lips(image, face)
    measurements["features"] = features_from_model(raw_features, face, measurements["lips"])
    spec, notes = spec_from_analysis(analysis, oval, mesh=mesh is not None)
    if name:
        log.info("measured proportions for %s: %s -> spec face_ratio %s", name, analysis.measurements, spec.face_ratio)  # numbers only
    return spec, notes, measurements


@router.post("/{avatar_id}/spec", response_model=SpecResponse)
def build_spec(avatar_id: str, s: Settings = Depends(get_settings), ovals: OvalProvider | None = Depends(get_oval_provider)):
    """Measure the stored photo (using the face found at upload time) and save a fresh spec."""
    loaded = _load_face_and_image(s, avatar_id)
    if isinstance(loaded, JSONResponse):
        return loaded
    measured = measure(*loaded, ovals, avatar_id)
    if isinstance(measured, JSONResponse):
        return measured
    spec, notes, measurements = measured
    return _save_spec(s, avatar_id, spec, "photo", notes, measurements)


@router.get("/{avatar_id}/spec", response_model=SpecResponse)
def get_spec(avatar_id: str, s: Settings = Depends(get_settings)):
    row = _get_row(s, avatar_id)
    if row is None:
        return _error(404, "not_found", "No such avatar.")
    if not row["spec"]:
        return _error(404, "no_spec", "This avatar has no spec yet. POST /spec to build one from the photo.")
    return SpecResponse(avatar_id=avatar_id, **row["spec"])


@router.put("/{avatar_id}/spec", response_model=SpecResponse)
def put_spec(avatar_id: str, spec: AvatarSpec, s: Settings = Depends(get_settings)):
    """Replace the spec with the user's edited values (validated: colours must be #rrggbb, numbers in range)."""
    if _get_row(s, avatar_id) is None:
        return _error(404, "not_found", "No such avatar.")
    return _save_spec(s, avatar_id, spec, "edited", [])


class SideResponse(BaseModel):
    profile: dict | None  # {"rows", "depth"} in eye distances: how far the face stands out in front of the bridge of the nose
    reason: str | None  # why there is none


@router.post("/{avatar_id}/side-photo", response_model=SideResponse)
def measure_side_photo(avatar_id: str, file: UploadFile = File(...), consent: str = Form("false"), s: Settings = Depends(get_settings),
                       detector: FaceDetector = Depends(get_detector)):
    """The profile of the face from a photo from the side. The photo is measured in memory and not stored."""
    row = _get_row(s, avatar_id)
    if row is None:
        return _error(404, "not_found", "No such avatar.")
    if consent.strip().lower() not in {"true", "1", "yes", "on"}:
        return _error(400, "consent_required", "You must confirm consent before uploading a photo.")
    limit = int(s.max_upload_mb * 1024 * 1024)
    data = file.file.read(limit + 1)
    if len(data) > limit:
        return _error(413, "file_too_large", f"The file is larger than {s.max_upload_mb:g} MB.")
    if not data:
        return _error(400, "empty_file", "The file is empty.")
    try:
        clean = load_and_clean(data, s)
    except UploadError as e:
        return _error(e.status, e.code, e.message)
    try:
        faces = detector.detect(clean.bgr)
    except DetectorUnavailable as e:
        return _error(503, "detector_unavailable", str(e))
    if not_sideways(faces):
        return SideResponse(profile=None, reason="the face is turned towards the camera; turn fully to the side")
    result = measure_profile(clean.bgr, heights(((row["spec"] or {}).get("measurements") or {}).get("features")))
    log.info("side photo for %s: %s (fit %s)", avatar_id, "used" if result.profile else result.reason, result.fit)  # numbers and reasons only
    return SideResponse(profile=result.profile, reason=result.reason)


# ---------- face texture (derived file, private like the photo) ----------

class TextureResponse(BaseModel):
    avatar_id: str
    url: str
    size: int
    landmarks: dict[str, list[float]]  # fractions of the texture size: right_eye, left_eye, nose, mouth_right, mouth_left, mouth
    skin_median: str  # median colour of the plain skin in the texture
    skin_cheek_mean: str  # mean of the three small boxes the avatar's skin tone is measured from
    rotation_deg: float
    crop_side_px: int
    notes: list[str]


def _texture_response(avatar_id: str, info: dict) -> TextureResponse:
    return TextureResponse(avatar_id=avatar_id, url=f"/api/avatars/{avatar_id}/face-texture", **info)


@router.post("/{avatar_id}/face-texture", response_model=TextureResponse)
def build_texture(avatar_id: str, s: Settings = Depends(get_settings)):
    """Build (or rebuild) the face texture from the stored photo and the face found at upload time."""
    loaded = _load_face_and_image(s, avatar_id)
    if isinstance(loaded, JSONResponse):
        return loaded
    face, image = loaded
    try:
        tex = build_face_texture(image, face, max_size=s.face_texture_max_size)
        png = encode_png(tex.rgba)
    except TextureError as e:
        return _error(422, "texture_failed", str(e))
    folder = _avatar_dir(s, avatar_id)
    tmp = folder / "face_texture.png.tmp"
    tmp.write_bytes(png)
    tmp.replace(folder / "face_texture.png")  # atomic: a reader never sees half a file
    info = tex.info()
    with db.connect(s.storage_dir) as con:
        con.execute("UPDATE avatars SET texture = ? WHERE id = ?", (json.dumps(info), avatar_id))
    return _texture_response(avatar_id, info)


@router.get("/{avatar_id}/face-texture/info", response_model=TextureResponse)
def get_texture_info(avatar_id: str, s: Settings = Depends(get_settings)):
    row = _get_row(s, avatar_id)
    if row is None or not row["texture"]:
        return _error(404, "not_found", "This avatar has no face texture.")
    return _texture_response(avatar_id, row["texture"])


@router.get("/{avatar_id}/face-texture")
def get_texture(avatar_id: str, s: Settings = Depends(get_settings)):
    row = _get_row(s, avatar_id)
    folder = _avatar_dir(s, avatar_id)
    path = folder / "face_texture.png" if folder else None
    if row is None or path is None or not path.is_file():
        return _error(404, "not_found", "This avatar has no face texture.")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "private, no-store"})
