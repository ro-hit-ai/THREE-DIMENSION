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
    # Reasons this detection is doubtful (empty = confident). Filled by the real detector, see assess_face().
    problems: list[str] = field(default_factory=list)

    @property
    def confident(self) -> bool:
        return not self.problems

    def to_dict(self) -> dict:
        return {
            "box": [round(v, 1) for v in self.box],
            "score": round(self.score, 3),
            "landmarks": None
            if self.landmarks is None
            else {k: [round(v[0], 1), round(v[1], 1)] for k, v in self.landmarks.items()},
            "confident": self.confident,
            "problems": list(self.problems),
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


# ---------- plausibility: is this detection really a face? ----------

MIN_EYE_DIST_FRAC, MAX_EYE_DIST_FRAC = 0.25, 0.85  # distance between the eyes / box width
MIN_SKIN_FRACTION = 0.12


def skin_fraction(image: np.ndarray, box: tuple[float, float, float, float]) -> float:
    """Share of the central part of the box whose colour is plausibly skin (YCrCb range, covers light to dark skin)."""
    import cv2

    h, w = image.shape[:2]
    x, y, bw, bh = box
    x0, x1 = int(max(0, x + 0.15 * bw)), int(min(w, x + 0.85 * bw))
    y0, y1 = int(max(0, y + 0.15 * bh)), int(min(h, y + 0.9 * bh))
    if x1 - x0 < 4 or y1 - y0 < 4:
        return 0.0
    ycc = cv2.cvtColor(np.ascontiguousarray(image[y0:y1, x0:x1]), cv2.COLOR_BGR2YCrCb)
    cr, cb, yy = ycc[..., 1], ycc[..., 2], ycc[..., 0]
    mask = (cr >= 133) & (cr <= 180) & (cb >= 77) & (cb <= 130) & (yy >= 25)
    return float(mask.mean())


def landmark_problems(face: "Face") -> list[str]:
    """Geometry a real frontal-ish face must satisfy: right eye left of left eye, eyes above nose above mouth, ..."""
    lm = face.landmarks
    if not lm:
        return []
    re, le, nose = (np.array(lm[k], float) for k in ("right_eye", "left_eye", "nose"))
    mouth = (np.array(lm["mouth_right"], float) + np.array(lm["mouth_left"], float)) / 2
    eye_vec = le - re
    e = float(np.linalg.norm(eye_vec))
    out: list[str] = []
    if e < 1e-6 or eye_vec[0] <= 0:
        return ["the eyes are not in a sensible place"]
    mid = (re + le) / 2
    up = np.array([eye_vec[1], -eye_vec[0]]) / e  # towards the top of the head, perpendicular to the eye line
    if float(np.dot(mid - nose, up)) <= 0:  # positive when the eyes are above the nose
        out.append("the nose is not below the eyes")
    if float(np.dot(nose - mouth, up)) <= 0:
        out.append("the mouth is not below the nose")
    if float(np.dot(mid - mouth, up)) < 0.5 * e:
        out.append("the mouth is too close to the eyes")
    bw = face.box[2]
    if bw > 0 and not (MIN_EYE_DIST_FRAC <= e / bw <= MAX_EYE_DIST_FRAC):
        out.append("the eyes are the wrong distance apart for the size of the box")
    x, y, w, h = face.box
    for name, p in lm.items():
        if not (x - 0.2 * w <= p[0] <= x + 1.2 * w and y - 0.2 * h <= p[1] <= y + 1.2 * h):
            out.append("a landmark lies outside the box")
            break
    return out


def assess_face(image: np.ndarray, face: "Face", min_score: float) -> list[str]:
    problems: list[str] = []
    if face.score < min_score:
        problems.append(f"the detector is only {face.score:.0%} sure")
    problems += landmark_problems(face)
    if skin_fraction(image, face.box) < MIN_SKIN_FRACTION:
        problems.append("the box contains very little skin-coloured area")
    return problems


# ---------- the real detector ----------

def _overlap_of_smaller(a, b) -> float:
    """Intersection area / area of the smaller box: 1 when one box lies inside the other."""
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    iw = min(ax + aw, bx + bw) - max(ax, bx)
    ih = min(ay + ah, by + bh) - max(ay, by)
    if iw <= 0 or ih <= 0:
        return 0.0
    return iw * ih / max(1e-9, min(aw * ah, bw * bh))


class YuNetDetector:
    """OpenCV YuNet. The model only measures faces reliably when they are roughly 30-400 px wide in the image it is given
    (at 1024 px a face filling the photo comes back as a half-size box on the forehead and hair, with a low score; a
    70 px face in a full-body photo is lost at 1024 px). So the photo is run at several working sizes, every result is
    mapped back to the original photo, doubtful ones are marked, and duplicates are merged."""

    SIZES = (1600, 1024, 640, 416, 280)  # working long sides, largest first
    MAX_UPSCALE = 2.0
    MIN_FACE_PX, MAX_FACE_PX = 20, 320  # a face outside this width (px, in the working image) is not trusted at that size
    CANDIDATE_SCORE = 0.6
    EARLY_STOP_SCORE = 0.85  # a confident face this sure ends the search

    def __init__(self, model_path: Path, score_threshold: float = 0.75, sizes: tuple[int, ...] | None = None):
        self.model_path = Path(model_path)
        self.score_threshold = score_threshold  # "confident" from here up
        self.sizes = tuple(sizes or self.SIZES)
        self._detector = None

    def _load(self):
        if self._detector is None:
            if not self.model_path.is_file():
                raise DetectorUnavailable(f"Face detection model not found at {self.model_path}")
            import cv2

            self._detector = cv2.FaceDetectorYN.create(str(self.model_path), "", (320, 320), self.CANDIDATE_SCORE, 0.3, 5000)
        return self._detector

    def working_sizes(self, w: int, h: int) -> list[tuple[int, int]]:
        """(width, height) of each pass: the configured long sides, never enlarged more than MAX_UPSCALE, no near-duplicates."""
        long = max(w, h)
        out: list[tuple[int, int]] = []
        for target in self.sizes:
            t = min(target, round(long * self.MAX_UPSCALE))
            nw, nh = max(32, round(w * t / long)), max(32, round(h * t / long))
            if min(nw, nh) < 64 or any(abs(t - max(o)) < 0.08 * t for o in out):
                continue
            out.append((nw, nh))
        return out or [(w, h)]

    def _infer(self, small: np.ndarray):
        """Rows from the model for exactly this image, in this image's own pixel coordinates (or None)."""
        detector = self._load()
        detector.setInputSize((small.shape[1], small.shape[0]))
        _, rows = detector.detect(small)
        return rows

    def passes(self, image: np.ndarray, stop_when=None):
        """Yields one dict per working size, with its detections mapped back to original pixels (used by detect() and
        the debug script). `stop_when(pass_dict)` returning True ends the sequence early."""
        import cv2

        h, w = image.shape[:2]
        source = image  # each smaller size is made from the previous (already smaller) one: much cheaper for big photos
        for nw, nh in self.working_sizes(w, h):
            if (nw, nh) == (w, h):
                small = image
            else:
                small = cv2.resize(source, (nw, nh), interpolation=cv2.INTER_AREA if nw < w else cv2.INTER_CUBIC)
                if nw < w:
                    source = small
            sx, sy = nw / w, nh / h  # separate factors: the resized image has whole-pixel sides
            faces = []
            for r in [] if (rows := self._infer(small)) is None else rows:
                r = np.asarray(r, float)
                box = (r[0] / sx, r[1] / sy, r[2] / sx, r[3] / sy)
                pts = {n: (float(r[4 + 2 * i] / sx), float(r[5 + 2 * i] / sy)) for i, n in enumerate(LANDMARK_NAMES)}
                trusted = self.MIN_FACE_PX <= r[2] <= self.MAX_FACE_PX
                faces.append((Face(box=tuple(float(v) for v in box), score=float(r[14]), landmarks=pts), trusted))
            result = {"working_size": (nw, nh), "scale": (sx, sy), "faces": faces}
            yield result
            if stop_when and stop_when(result):
                return

    def detect(self, image: np.ndarray) -> list[Face]:
        cands: list[Face] = []

        def collect(p) -> bool:
            """Add this pass's trusted faces; True once one is convincing enough that smaller sizes are not needed."""
            done = False
            for face, trusted in p["faces"]:
                if not trusted:
                    continue
                face.problems = assess_face(image, face, self.score_threshold)
                cands.append(face)
                done = done or (face.confident and face.score >= self.EARLY_STOP_SCORE)
            return done

        for _ in self.passes(image, stop_when=collect):
            pass
        # best first: confident before doubtful, then by score
        cands.sort(key=lambda f: (bool(f.problems), -f.score))
        merged: list[Face] = []
        for f in cands:
            if all(_overlap_of_smaller(f.box, m.box) < 0.5 for m in merged):
                merged.append(f)
        sure = [f for f in merged if f.confident]
        return sure if sure else merged[:1]  # nothing convincing: return the best guess, marked as doubtful
