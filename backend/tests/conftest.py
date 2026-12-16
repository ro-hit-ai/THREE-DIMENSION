import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageFilter

from app.avatars import get_detector
from app.config import Settings, get_settings
from app.faces import Face, FakeFaceDetector
from app.main import app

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
def client(settings, detector):
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_detector] = lambda: detector
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def upload(client):
    def _upload(data: bytes, name="me.jpg", ctype="image/jpeg", consent="true"):
        files = {"file": (name, data, ctype)}
        form = {} if consent is None else {"consent": consent}
        return client.post("/api/avatars", files=files, data=form)

    return _upload
