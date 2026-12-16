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


# ---------- generated cartoon face for the REAL detector (no real person) ----------

def _cartoon_640() -> np.ndarray:
    """BGR 640x640 cartoon face: skin ellipse x 170..470, y 140..530, hair, eyes, brows, nose, mouth."""
    from PIL import ImageDraw
    img = Image.new("RGB", (640, 640), (150, 190, 215))
    d = ImageDraw.Draw(img)
    cx, cy = 320, 330
    d.ellipse([cx - 150, cy - 190, cx + 150, cy + 200], fill=(224, 172, 140))
    d.pieslice([cx - 165, cy - 215, cx + 165, cy + 60], 180, 360, fill=(70, 45, 30))
    d.ellipse([cx - 160, cy - 60, cx - 140, cy + 30], fill=(214, 160, 128))
    d.ellipse([cx + 140, cy - 60, cx + 160, cy + 30], fill=(214, 160, 128))
    for x in (cx - 62, cx + 62):
        y = cy - 30
        d.ellipse([x - 26, y - 14, x + 26, y + 14], fill=(250, 250, 250), outline=(90, 60, 50), width=3)
        d.ellipse([x - 11, y - 11, x + 11, y + 11], fill=(70, 110, 60))
        d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(10, 10, 10))
        d.arc([x - 30, y - 44, x + 30, y - 14], 200, 340, fill=(60, 40, 30), width=6)
    d.polygon([(cx, cy - 5), (cx - 14, cy + 30), (cx + 14, cy + 30)], fill=(206, 150, 120))
    d.line([(cx - 42, cy + 82), (cx, cy + 82), (cx + 42, cy + 82)], fill=(150, 60, 60), width=6)
    d.pieslice([cx - 36, cy + 76, cx + 36, cy + 108], 0, 180, fill=(190, 90, 90))
    return np.asarray(img)[:, :, ::-1].copy()


CARTOON_FACE_W, CARTOON_FACE_H = 300.0, 390.0  # of the 640 picture above


def cartoon_photo(w: int, h: int, face_w: float, cx: float = 0.5, cy: float = 0.5) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    """A w x h photo with the cartoon face `face_w` px wide, centred at (cx*w, cy*h). Returns (BGR image, true face box)."""
    import cv2
    k = face_w / CARTOON_FACE_W
    face = cv2.resize(_cartoon_640(), None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    canvas = np.full((h, w, 3), (150, 190, 215), np.uint8)
    fh, fw = face.shape[:2]
    ox, oy = int(cx * w - 0.5 * fw), int(cy * h - 0.5 * fh)  # the picture's centre (320,320) lands on (cx, cy)
    x0, y0 = max(0, ox), max(0, oy)
    x1, y1 = min(w, ox + fw), min(h, oy + fh)
    canvas[y0:y1, x0:x1] = face[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
    true = (ox + 170 * k, oy + 140 * k, CARTOON_FACE_W * k, CARTOON_FACE_H * k)
    return canvas, true
