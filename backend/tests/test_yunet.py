"""Real detector smoke tests. They use only generated images (no photos of people)."""

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.avatars import get_detector
from app.config import Settings, get_settings
from app.faces import DetectorUnavailable, YuNetDetector
from app.main import app
from conftest import make_image, to_bytes

MODEL = Settings(_env_file=None).yunet_model_path


@pytest.mark.skipif(not MODEL.is_file(), reason="YuNet model file not present")
def test_yunet_loads_and_finds_no_face_in_noise_and_blank_images():
    det = YuNetDetector(MODEL)
    assert det.detect(np.full((480, 640, 3), 127, np.uint8)) == []
    noise = np.random.default_rng(0).integers(0, 256, (900, 1400, 3), dtype=np.uint8)  # also exercises downscaling
    assert det.detect(noise) == []


def test_missing_model_raises_detector_unavailable(tmp_path):
    with pytest.raises(DetectorUnavailable):
        YuNetDetector(tmp_path / "nope.onnx").detect(np.zeros((100, 100, 3), np.uint8))


def test_api_returns_503_when_model_is_missing(tmp_path):
    s = Settings(storage_dir=tmp_path / "s", yunet_model_path=tmp_path / "nope.onnx", _env_file=None)
    app.dependency_overrides[get_settings] = lambda: s
    try:
        r = TestClient(app).post(
            "/api/avatars",
            files={"file": ("a.jpg", to_bytes(make_image()), "image/jpeg")},
            data={"consent": "true"},
        )
    finally:
        app.dependency_overrides.clear()
    assert r.status_code == 503 and r.json()["error"]["code"] == "detector_unavailable"
    assert get_detector  # real dependency was used (no override)
