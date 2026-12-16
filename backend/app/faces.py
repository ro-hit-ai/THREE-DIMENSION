"""Face detection behind a small interface.

FaceDetector.detect(image) takes a BGR uint8 numpy array and returns a list of Face.
YuNetDetector is the real implementation (OpenCV's cv2.FaceDetectorYN, MIT-licensed model).
FakeFaceDetector returns canned faces and is what the tests use.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

import numpy as np

LANDMARK_NAMES = ("right_eye", "left_eye", "nose", "mouth_right", "mouth_left")


@dataclass
class Face:
    box: tuple[float, float, float, float]  # x, y, w, h in image pixels
    score: float = 1.0
    # Optional landmarks in image pixels. "right_eye" is the person's right eye (left side of the picture).
    landmarks: dict[str, tuple[float, float]] | None = None

    def to_dict(self) -> dict:
        return {
            "box": [round(v, 1) for v in self.box],
            "score": round(self.score, 3),
            "landmarks": None
            if self.landmarks is None
            else {k: [round(v[0], 1), round(v[1], 1)] for k, v in self.landmarks.items()},
        }


class FaceDetector(Protocol):
    def detect(self, image: np.ndarray) -> list[Face]: ...


class DetectorUnavailable(RuntimeError):
    pass


@dataclass
class FakeFaceDetector:
    """Returns whatever faces it was given. Used by tests; never looks at pixels."""

    faces: list[Face] = field(default_factory=list)

    def detect(self, image: np.ndarray) -> list[Face]:
        return list(self.faces)


class YuNetDetector:
    MAX_SIDE = 1024  # YuNet is fast and accurate at about this size; bigger images are downscaled first

    def __init__(self, model_path: Path, score_threshold: float = 0.8):
        self.model_path = Path(model_path)
        self.score_threshold = score_threshold
        self._detector = None

    def _load(self):
        if self._detector is None:
            if not self.model_path.is_file():
                raise DetectorUnavailable(f"Face detection model not found at {self.model_path}")
            import cv2

            self._detector = cv2.FaceDetectorYN.create(
                str(self.model_path), "", (320, 320), self.score_threshold, 0.3, 5000
            )
        return self._detector

    def detect(self, image: np.ndarray) -> list[Face]:
        import cv2

        detector = self._load()
        h, w = image.shape[:2]
        scale = min(1.0, self.MAX_SIDE / max(h, w))
        small = cv2.resize(image, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA) if scale < 1 else image
        detector.setInputSize((small.shape[1], small.shape[0]))
        _, rows = detector.detect(small)
        faces: list[Face] = []
        for r in [] if rows is None else rows:
            r = np.concatenate([r[:14] / scale, r[14:]])  # scale coordinates back, not the score
            pts = {name: (float(r[4 + 2 * i]), float(r[5 + 2 * i])) for i, name in enumerate(LANDMARK_NAMES)}
            faces.append(Face(box=(float(r[0]), float(r[1]), float(r[2]), float(r[3])), score=float(r[14]), landmarks=pts))
        return faces
