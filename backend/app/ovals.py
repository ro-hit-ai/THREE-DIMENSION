"""Face outline from a dense landmark model, behind a small interface (optional).

The outline of the face (half widths in eye distances at fixed rows below the eye line, plus the chin) lets the realistic head be
made as wide and as long as the person's face. It comes from MediaPipe Face Landmarker, which lives in its OWN virtual environment and is
called as a subprocess (tools/oval_worker.py): the project's environment is not changed, and opencv-python-headless (used here) and
opencv-contrib (pulled in by MediaPipe) never meet. When it is not set up, or fails, or its reading is unstable or implausible, there is
no outline and the app keeps the landmark-ratio estimate it always had.

OvalProvider.measure(image) -> OvalResult. FakeOvalProvider is what the tests use. Nothing here ever logs pixels.
"""

from __future__ import annotations

import json
import logging
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

import cv2
import numpy as np

log = logging.getLogger("avatar-studio")

ROWS = [round(-0.2 + 0.2 * i, 1) for i in range(9)]  # eye distances below the eye line; must match tools/oval_worker.py and the frontend headFit.js
MAX_SPREAD = 0.06  # the outline of the same face at two sizes may differ by this much (eye distances) at most
MAX_OFF_CENTRE = 0.15  # head turned: the middle of the face's outline is this far (as a share of its half width) from the eye midpoint
MESH_POINTS = 468  # the face points in 3D (without the irises); must match tools/oval_worker.py and frontend/src/avatar/faceModel.js
MAX_MESH_SPREAD = 0.04  # the 3D points of the same face at two sizes may differ by this much (median, eye distances) at most
MAX_MESH_TURN = 0.46  # head turned: the nose tip is this far (as a share of the half width at the cheekbones) from the middle of the face


@dataclass
class FaceOval:
    rows: list[float]
    half: list[float | None]  # half width of the face at each row, in eye distances (None where the outline has ended)
    chin: float  # eye line to the chin, in eye distances
    top: float  # eye line up to the top of the landmark face, in eye distances

    def to_dict(self) -> dict:
        return {"rows": list(self.rows), "half": list(self.half), "chin": self.chin, "top": self.top}


@dataclass
class OvalResult:
    oval: FaceOval | None = None
    reason: str | None = None  # why there is no outline (shown to the user, never contains image data)
    lips: dict | None = None  # raw points of the lips in photo pixels (mouth.py); there even when the outline was refused
    features: dict | None = None  # raw points of nose, lips and chin in photo pixels (profile.py); like lips
    mesh: list | None = None  # the face's 468 points in 3D (eye distances, see tools/oval_worker.py) for the 3D face model; like lips
    mesh_reason: str | None = None  # why there are no 3D points
    info: dict = field(default_factory=dict)  # numbers behind it, for the log and the measurements panel


class OvalProvider(Protocol):
    def measure(self, image: np.ndarray) -> OvalResult: ...


def check_oval(raw: dict) -> OvalResult:
    """Accept a reading only when it is complete, stable and plausible. Anything else: no outline (the estimate from the landmarks is used)."""
    try:
        half = raw["half"]
        centre = raw["centre"]
        chin, top, spread = float(raw["chin"]), float(raw["top"]), raw.get("spread")
        if len(half) != len(ROWS) or len(centre) != len(ROWS):
            return OvalResult(reason="the outline has the wrong shape")
        info = {"chin": chin, "top": top, "spread": spread, "half": half}
        if any(h is None or not np.isfinite(h) for h in half[:8]):  # rows -0.2 .. 1.2 must all be there; the last row may be past the chin
            return OvalResult(reason="the outline is incomplete (a row of the face could not be read)", info=info)
        if spread is None:
            return OvalResult(reason="the outline could not be checked for stability", info=info)
        if spread > MAX_SPREAD:
            return OvalResult(reason=f"the outline is not stable (it changed by {spread:.2f} eye distances when the photo was resized)", info=info)
        mid = half[3]  # row 0.4: the cheek
        if not 0.7 <= mid <= 1.35:
            return OvalResult(reason=f"the face is {mid:.2f} half eye distances wide at the cheek, which is not plausible", info=info)
        if not 1.3 <= chin <= 2.2:
            return OvalResult(reason=f"the chin is {chin:.2f} eye distances below the eyes, which is not plausible", info=info)
        if abs(centre[3]) > MAX_OFF_CENTRE * mid:
            return OvalResult(reason="the head is turned, so its width cannot be read from the front", info=info)
        widths = [h for h in half[3:] if h is not None]  # from the cheek down the face only gets narrower
        if any(b > a + 0.04 for a, b in zip(widths, widths[1:])):
            return OvalResult(reason="the outline is not smooth (the jaw is wider than the cheek)", info=info)
        return OvalResult(oval=FaceOval(list(ROWS), [None if h is None else round(float(h), 4) for h in half], round(chin, 4), round(top, 4)), info=info)
    except (KeyError, TypeError, ValueError):
        return OvalResult(reason="the landmark model returned something unreadable")


def check_mesh(raw, spread) -> tuple[list | None, str | None]:
    """Accept the 3D points only when there are all of them, they are numbers, stable at two sizes, and the head faces the camera."""
    try:
        if not isinstance(raw, list) or len(raw) != MESH_POINTS:
            return None, "the landmark model gave no 3D points"
        pts = np.array(raw, float)
        if pts.shape != (MESH_POINTS, 3) or not np.isfinite(pts).all():
            return None, "the 3D points are unreadable"
        if spread is None:
            return None, "the 3D points could not be checked for stability"
        if float(spread) > MAX_MESH_SPREAD:
            return None, f"the 3D points are not stable (they changed by {float(spread):.3f} eye distances when the photo was resized)"
        half = (pts[454, 0] - pts[234, 0]) / 2  # the sides of the face at the cheekbones
        if not half > 0.5:
            return None, "the 3D points do not look like a face"
        if abs(pts[1, 0] - (pts[454, 0] + pts[234, 0]) / 2) > MAX_MESH_TURN * half:
            return None, "the head is turned, so its shape cannot be read from the front"
        return [[round(float(v), 4) for v in p] for p in pts], None
    except (TypeError, ValueError):
        return None, "the 3D points are unreadable"


@dataclass
class FakeOvalProvider:
    """Returns a canned result (or raw reading). Used by tests; never looks at pixels."""

    raw: dict | None = None
    result: OvalResult | None = None
    calls: int = 0

    def measure(self, image: np.ndarray) -> OvalResult:
        self.calls += 1
        if self.result is not None:
            return self.result
        return check_oval(self.raw) if self.raw is not None else OvalResult(reason="not available")


@dataclass
class MediaPipeOvalProvider:
    """Runs tools/oval_worker.py with the Python of the separate MediaPipe environment. Any failure becomes a reason, never an exception."""

    python: Path
    model: Path
    worker: Path
    timeout_s: float = 30.0

    def measure(self, image: np.ndarray) -> OvalResult:
        ok, buf = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 92])
        if not ok:
            return OvalResult(reason="the photo could not be passed to the landmark model")
        try:
            proc = subprocess.run(
                [str(self.python), str(self.worker), str(self.model)], input=buf.tobytes(), capture_output=True, timeout=self.timeout_s,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            out = json.loads(proc.stdout.decode("utf-8").strip().splitlines()[-1])
        except subprocess.TimeoutExpired:
            return OvalResult(reason="the landmark model took too long")
        except (OSError, ValueError, IndexError):
            return OvalResult(reason="the landmark model could not be run")
        if not out.get("ok"):
            return OvalResult(reason=f"the landmark model found no usable face ({out.get('reason', 'unknown')})")
        result = check_oval(out)
        result.lips = out.get("lips")
        result.features = out.get("features")
        result.mesh, result.mesh_reason = check_mesh(out.get("mesh"), out.get("mesh_spread"))
        return result


def build_oval_provider(oval_python: Path | None, oval_model: Path, worker: Path, timeout_s: float) -> OvalProvider | None:
    """The real provider when it is set up (a Python with MediaPipe and the model file exist), otherwise None: the feature is off."""
    if oval_python is None or not Path(oval_python).is_file() or not Path(oval_model).is_file() or not Path(worker).is_file():
        return None
    return MediaPipeOvalProvider(Path(oval_python), Path(oval_model), Path(worker), timeout_s)
