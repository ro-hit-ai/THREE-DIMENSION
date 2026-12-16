"""The YuNet wrapper must return boxes and landmarks in ORIGINAL-image pixels whatever size it ran the model at.

The inner OpenCV detector is replaced by a stub that reports a face at fixed fractions of the image it was *given*, in that
image's own pixels (that is what the real one does). No real face and no model file are needed."""

import numpy as np
import pytest

from app.faces import YuNetDetector

SIZES = [(4000, 3000), (1200, 1600), (1600, 1200), (640, 480), (200, 200), (3024, 4032), (1023, 767)]
FRAC_BOX = (0.30, 0.20, 0.30, 0.40)  # x, y, w, h as fractions of the image the stub receives
FRAC_LM = {"right_eye": (0.38, 0.32), "left_eye": (0.52, 0.32), "nose": (0.45, 0.42), "mouth_right": (0.40, 0.50), "mouth_left": (0.50, 0.50)}


class StubInner:
    def __init__(self):
        self.size = None
        self.seen = []

    def setInputSize(self, size):
        self.size = tuple(size)

    def detect(self, img):
        h, w = img.shape[:2]
        assert (w, h) == self.size, f"model was told {self.size} but given {(w, h)}"
        self.seen.append((w, h))
        row = [FRAC_BOX[0] * w, FRAC_BOX[1] * h, FRAC_BOX[2] * w, FRAC_BOX[3] * h]
        for name in ("right_eye", "left_eye", "nose", "mouth_right", "mouth_left"):
            row += [FRAC_LM[name][0] * w, FRAC_LM[name][1] * h]
        row.append(0.97)
        return 1, np.array([row], np.float32)


def detector_with_stub():
    d = YuNetDetector("unused.onnx")
    stub = StubInner()
    d._load = lambda: stub  # the real model is never opened
    return d, stub


@pytest.mark.parametrize("w,h", SIZES)
def test_boxes_and_landmarks_come_back_in_original_pixels(w, h):
    d, stub = detector_with_stub()
    faces = d.detect(np.zeros((h, w, 3), np.uint8))
    assert stub.seen, "the stub was used"
    assert len(faces) >= 1
    f = max(faces, key=lambda f: f.score)
    tol = 3.0 + max(w, h) / 600  # a few pixels: the resized image has whole-pixel dimensions
    x, y, bw, bh = f.box
    for got, want in zip((x, y, bw, bh), (FRAC_BOX[0] * w, FRAC_BOX[1] * h, FRAC_BOX[2] * w, FRAC_BOX[3] * h)):
        assert got == pytest.approx(want, abs=tol), (w, h, f.box)
    for name, (fx, fy) in FRAC_LM.items():
        assert f.landmarks[name][0] == pytest.approx(fx * w, abs=tol) and f.landmarks[name][1] == pytest.approx(fy * h, abs=tol), name
    assert f.score == pytest.approx(0.97, abs=1e-3), "the score is not scaled"


def test_the_face_keeps_its_proportions_of_the_photo_at_every_size():
    d, _ = detector_with_stub()
    for w, h in SIZES:
        f = d.detect(np.zeros((h, w, 3), np.uint8))[0]
        assert f.box[2] / w == pytest.approx(FRAC_BOX[2], abs=0.01)
        assert f.box[3] / h == pytest.approx(FRAC_BOX[3], abs=0.01)


# ---------- the real model on generated faces: the bug that was reported ----------

from app.config import Settings
from conftest import cartoon_photo

MODEL = Settings(_env_file=None).yunet_model_path
real = pytest.mark.skipif(not MODEL.is_file(), reason="YuNet model file not present")


def iou(a, b):
    ix = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]))
    iy = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    return ix * iy / (a[2] * a[3] + b[2] * b[3] - ix * iy)


@real
@pytest.mark.parametrize("w,h,face_w", [
    (3000, 2000, 1500),   # close-up selfie: the face fills the picture (at 1024 px the model returned a half-size box)
    (2400, 3200, 1500),
    (1600, 1200, 900),
    (1200, 1600, 400),    # ordinary portrait
    (1200, 1600, 110),    # full-body photo: a small face
    (4000, 3000, 160),
    (800, 600, 80),
])
def test_real_detector_finds_the_whole_face_at_any_face_size(w, h, face_w):
    img, true = cartoon_photo(w, h, face_w, 0.5, 0.45)
    faces = YuNetDetector(MODEL).detect(img)
    assert faces, "a face must be found"
    f = faces[0]
    assert f.confident, f.problems
    assert f.box[2] == pytest.approx(true[2], rel=0.3), (f.box, true)
    assert iou(f.box, true) > 0.55, (f.box, true)
    cx = f.box[0] + f.box[2] / 2
    assert abs(cx - (true[0] + true[2] / 2)) < 0.15 * true[2], "not shifted sideways"
