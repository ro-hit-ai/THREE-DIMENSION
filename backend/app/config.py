"""Application configuration, read from environment variables / the git-ignored .env at the repo root."""

import sys
from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"

# The API contract the page depends on (spec fields, response fields). Bump it here AND in frontend/src/apiSchema.js whenever one changes, so a backend
# that was started before the change is noticed (it reports an older number, or none) instead of failing in odd ways. Not a setting: it describes the code.
API_SCHEMA = 23  # 23: /api/dating face reveal; 22: /api/dating video on a date; 21: /api/dating reports with a note and the last lines (POST), report_reasons in the options; 20: /api/dating dates and reports; 19: /api/dating people carry today and wildcard; 18: /api/dating profiles carry intro and intro_voice, what the avatar says on the card; 17: /api/dating profiles carry avatar_look, the avatar on the card; 16: /api/dating photos step by step, has_avatar in place of avatar_id for others; 15: /api/dating meeting again after a date; 14: /api/dating people, likes, matches, messages; 13: /api/dating (dating profiles); 12: the spec has figure (male / female) and hair 'longwavy'; 11: /api/talking (the talking photo); 10: side photo, and the measurements carry features; 9: speech carries mouth_open and mouth_width; 8: the measurements carry glasses; 7: measurements.hair carries comb and contrast; 6: the measurements carry lips and ears; 5: hair style 'photo', built from measurements.hair; 4: the spec has hair style 'cropped'; 3: the spec has hair style 'swept' and facial hair 'stubble'; 2: measurements may carry face_oval (the outline of the face from the optional landmark model)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=REPO_ROOT / ".env", extra="ignore")

    app_name: str = "Avatar Studio"
    version: str = "0.1.0"
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    # Private data (photos, generated avatars, recordings, the SQLite db). Git-ignored.
    storage_dir: Path = REPO_ROOT / "storage"

    # --- live rooms (docs/ROOMS.md): people see each other's avatars. 127.0.0.1: this computer only; 0.0.0.0: others on the network can join. 0 = off ---
    rooms_host: str = "127.0.0.1"
    rooms_port: int = 8001
    rooms_capacity: int = 6  # people in one room, 2 to 8 (every browser connects to every other one, so more costs each of them more)

    # --- the entrance for invited friends (app/friends.py, docs/FRIENDS_ONLINE.md): a program of its own, off unless started; this computer only, a private network brings the friends to it ---
    friends_port: int = 8020
    friends_page: Path = REPO_ROOT / "frontend" / "dist-friends"  # made with `npm run build:friends`
    # --- the owner's page (app/admin.py, docs/ADMIN.md): a program of its own, off unless started; this computer only, never through ngrok ---
    admin_port: int = 8030

    # --- upload limits ---
    max_upload_mb: float = 10.0
    max_pixels: int = 40_000_000  # decompression-bomb guard
    min_side_px: int = 480  # shortest side of the photo
    jpeg_quality: int = 92

    # --- photo-real 3D heads from a video (docs/HEAD_3D.md) ---
    max_capture_mb: float = 300.0  # the video of the head turning
    max_head_mb: float = 400.0  # the built head file (.gshead); a head is usually 5 to 30 MB

    # --- face detector ---
    yunet_model_path: Path = BACKEND_ROOT / "models" / "face_detection_yunet_2023mar.onnx"
    face_score_threshold: float = 0.75  # a detection below this score is "found a face but not confident"

    # --- face outline (optional; see docs/FACE_OVAL.md). Off unless a Python with MediaPipe and the model file exist ---
    face_texture_max_size: int = 1024  # 512 turns the larger texture for sharp, large photos off
    oval_python: Path | None = None  # python.exe of the separate MediaPipe environment (never the project's own)
    oval_model: Path = BACKEND_ROOT / "models" / "face_landmarker.task"  # git-ignored, downloaded by the setup step (3.76 MB, licence not confirmed)
    oval_worker: Path = BACKEND_ROOT / "tools" / "oval_worker.py"
    oval_timeout_s: float = 30.0

    # --- talking photo (optional; see docs/TALKING_PHOTO.md). Off unless both paths are set (scripts/setup_talking.py prints them) ---
    talking_python: Path | None = None  # python(.exe) of the separate SadTalker environment (never the project's own)
    talking_sadtalker_dir: Path | None = None  # the SadTalker folder, with checkpoints/ and gfpgan/weights/
    talking_worker: Path = BACKEND_ROOT / "tools" / "talking_worker.py"
    talking_device: str = "auto"  # auto (an NVIDIA graphics card when there is one, else the CPU), cpu or cuda
    talking_size: int = 256  # the model's face size: 256, or 512 (needs SadTalker_V0.0.2_512.safetensors; sharper, about 4x slower)
    talking_threads: int = 0  # CPU threads for the model; 0 = PyTorch's choice (one per physical core, usually the fastest)
    talking_batch: int = 0  # frames drawn together; 0 = 1 on the CPU, 8 on an NVIDIA card (lower it if the card runs out of memory)
    talking_openvino: str = "auto"  # auto: Intel's OpenVINO for the heaviest parts on the CPU when it is installed (setup --openvino); off; gpu (Intel graphics, not tested)
    talking_max_side: int = 1024  # the photo is scaled down to this before the video is made (the video has the photo's size)

    # --- natural voices (optional; see docs/SPEECH.md). Used when both are there ---
    piper_python: Path = BACKEND_ROOT / ".venv-piper" / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    piper_voices: Path = BACKEND_ROOT / "models" / "piper"  # git-ignored: NAME.onnx and NAME.onnx.json of each voice

    # --- photo checks ---
    min_face_width_px: int = 120  # narrower than this: rejected ("too small")
    soft_face_width_px: int = 240  # narrower than this: accepted with a warning ("texture will be soft")
    min_sharpness: float = 12.0  # below this the face is refused, between this and warn_soft_detail there is a warning (a soft photo at 16 was still measured well); variance of Laplacian on the face, measured at a normalised size
    warn_soft_detail: float = 120.0  # warning (never a rejection): fine detail of the middle of the face (same scale as min_sharpness) below this. Reference: a hazy real photo 83, a sharp one 182
    min_brightness: float = 50.0  # mean gray level 0..255 over the face
    max_brightness: float = 215.0
    max_yaw_ratio: float = 0.30  # |nose offset from eye midpoint| / eye distance
    max_roll_deg: float = 20.0
    warn_yaw_ratio: float = 0.15  # head turned a little: accepted with a warning
    warn_roll_deg: float = 10.0
    warn_dark_exposure_gain: float = 2.0  # the eye whites are this much too dark (linear light): underexposed
    warn_backlight_ratio: float = 1.8  # the surroundings are this much brighter than the face: backlit
    warn_mouth_open: float = 0.12  # mouth opening / mouth width

    # --- AI chat (docs/AI_CHAT.md): the avatar answers what you say. local = a model on this computer through Ollama (free, nothing leaves the
    # computer); api = a hosted model through an OpenAI-compatible API with your own key (the conversation goes to that company; it may cost money); off ---
    chat_backend: str = "local"
    chat_local_url: str = "http://127.0.0.1:11434"  # Ollama's address
    chat_local_model: str = "llama3.2"  # any model you pulled with `ollama pull NAME`
    chat_api_url: str = ""  # for example https://api.openai.com/v1 (the part before /chat/completions)
    chat_api_key: SecretStr = SecretStr("")  # only in the git-ignored .env, never in code; never logged or sent to the page
    chat_api_model: str = ""
    chat_name: str = ""  # what the avatar calls itself; empty: Max on the male body, Ava on the female one
    chat_persona: str = ""  # a sentence or two about who the avatar is, added to the instructions
    chat_timeout_s: float = 120.0  # a local model on a CPU can take a while, above all the first time
    chat_max_tokens: int = 200  # length of an answer (a few spoken sentences)


@lru_cache
def get_settings() -> Settings:
    return Settings()
