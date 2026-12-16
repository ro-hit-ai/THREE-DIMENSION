import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageFilter

from app.avatars import get_detector
from app.config import Settings, get_settings
from app.faces import Face, FakeFaceDetector
from app.main import app
from app.speech import get_engine
from app.tts import FakeSpeechEngine

W = H = 640


def good_face() -> Face:
    """A frontal face in a 640x640 image: eyes level, nose centred between them."""
    return Face(
        box=(200, 150, 240, 300),
        score=0.99,
        landmarks={
            "right_eye": (290, 260), "left_eye": (390, 260), "nose": (340, 320),
            "mouth_right": (300, 380), "mouth_left": (380, 380),
        },
    )


def make_image(w=W, h=H, brightness=1.0, blur=0.0, mode="RGB", offset=0.0) -> Image.Image:
    """Generated test picture (no real person): coloured noise, which has plenty of edges."""
    rng = np.random.default_rng(1)
    arr = rng.integers(0, 256, (h, w, 3), dtype=np.uint8).astype(np.float32) * brightness + offset
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    return img.convert(mode) if mode != "RGB" else img


def to_bytes(img: Image.Image, fmt="JPEG", **kw) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format=fmt, **kw)
    return buf.getvalue()


@pytest.fixture
def storage(tmp_path):
    return tmp_path / "storage"


@pytest.fixture
def settings(storage):
    return Settings(storage_dir=storage, _env_file=None)


@pytest.fixture
def detector():
    return FakeFaceDetector([good_face()])


@pytest.fixture
def engine():
    return FakeSpeechEngine()


@pytest.fixture
def client(settings, detector, engine):
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_detector] = lambda: detector
    app.dependency_overrides[get_engine] = lambda: engine
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def upload(client):
    def _upload(data: bytes, name="me.jpg", ctype="image/jpeg", consent="true"):
        files = {"file": (name, data, ctype)}
        form = {} if consent is None else {"consent": consent}
        return client.post("/api/avatars", files=files, data=form)

    return _upload


# ---------- synthetic "face" pictures with known colours (no real person) ----------
# Sample areas for good_face(): cheeks near (285,320) and (395,320), forehead (340,185), hair (340,110).
CHEEK_L, CHEEK_R, FOREHEAD, HAIR = (285, 320), (395, 320), (340, 185), (340, 110)


def hex_rgb(h: str) -> tuple[int, int, int]:
    return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)


def paint_squares(img: Image.Image, skin: str | None, hair: str | None, half: int = 30) -> Image.Image:
    """Paint flat skin squares on the cheeks and forehead and a hair square above, leaving the rest as is."""
    from PIL import ImageDraw

    d = ImageDraw.Draw(img)
    if skin:
        for cx, cy in (CHEEK_L, CHEEK_R, FOREHEAD):
            d.rectangle([cx - half, cy - half, cx + half, cy + half], fill=hex_rgb(skin))
    if hair:
        cx, cy = HAIR
        d.rectangle([cx - half, cy - half, cx + half, cy + half], fill=hex_rgb(hair))
    return img
