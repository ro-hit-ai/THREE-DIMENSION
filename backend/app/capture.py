"""Checks a short video of a head turning, before it is used to build a photo-real 3D head (docs/HEAD_3D.md).

The build itself needs an NVIDIA GPU and runs elsewhere (gpu/). These checks run here in a few seconds and say whether the video is
worth building from: long enough, sharp and large enough, one face, turned both ways. summarize() is pure (plain numbers in, check
results out); read_samples() opens the video with OpenCV and runs the face detector on frames spread over it.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from statistics import median


@dataclass
class Sample:
    t: float  # seconds into the video
    faces: int  # confident faces found
    yaw: float | None = None  # (nose - middle of the eyes) / eye distance, of the largest face; > 0: turned to the picture's right
    width: float | None = None  # face width / shortest side of the picture
    sharpness: float | None = None  # variance of the Laplacian on the face, at a fixed size (as the photo checks)
    brightness: float | None = None  # mean grey level on the face, 0..255


def _check(id_, label, status, message, hard=False, value=None):
    return {"id": id_, "label": label, "status": status, "hard": hard, "message": message,
            "value": None if value is None else round(float(value), 3)}


def summarize(video: dict, samples: list[Sample], *, min_sharpness: float = 40.0, min_brightness: float = 50.0,
              max_brightness: float = 215.0) -> list[dict]:
    """video: {duration_s, width, height, fps}. Returns check results; a failed hard check means the video is not kept."""
    checks = []
    d = float(video.get("duration_s") or 0)
    if d < 6:
        checks.append(_check("length", "Length", "fail", f"The video is {d:.0f} s long; it needs at least 6 s (20 to 40 s is best).", True, d))
    elif d > 300:
        checks.append(_check("length", "Length", "fail", f"The video is {d / 60:.0f} minutes long; keep it under 5 minutes (20 to 40 s is best).", True, d))
    elif d < 15 or d > 90:
        checks.append(_check("length", "Length", "warn", f"{d:.0f} s. About 20 to 40 s is best: long enough to turn both ways slowly, short enough to build quickly.", False, d))
    else:
        checks.append(_check("length", "Length", "pass", f"{d:.0f} s.", False, d))

    short = min(int(video.get("width") or 0), int(video.get("height") or 0))
    if short < 360:
        checks.append(_check("resolution", "Picture size", "fail", f"The picture is {short} px on its short side; it needs at least 360 (1080 is best).", True, short))
    elif short < 720:
        checks.append(_check("resolution", "Picture size", "warn", f"{short} px on the short side. Film at 1080p or more for a sharp head.", False, short))
    else:
        checks.append(_check("resolution", "Picture size", "pass", f"{short} px on the short side.", False, short))

    n = len(samples)
    found = [s for s in samples if s.faces >= 1 and s.yaw is not None]
    share = len(found) / n if n else 0.0
    if share < 0.25:
        checks.append(_check("face", "Face", "fail", "A face was found in too few frames. Film one face, well lit, filling about a third of the picture.", True, share))
        return checks  # the rest needs faces
    if share < 0.5:
        checks.append(_check("face", "Face", "warn", f"A face was found in {share:.0%} of the frames looked at. That is fine if you turned far to the sides; otherwise light the face better.", False, share))
    else:
        checks.append(_check("face", "Face", "pass", f"Found in {share:.0%} of the frames looked at.", False, share))

    if any(s.faces > 1 for s in samples):
        checks.append(_check("others", "Other faces", "warn", "Another face is in some frames. Film with nobody else, and no photos or posters of faces, in view."))

    yaws = [s.yaw for s in found]
    left, right = min(yaws), max(yaws)
    if left < -0.2 and right > 0.2:
        checks.append(_check("turn", "Turning", "pass", "The head turns to both sides.", False, right - left))
    else:
        which = "either side" if left > -0.2 and right < 0.2 else ("the other side" if left < -0.2 or right > 0.2 else "")
        checks.append(_check("turn", "Turning", "warn", f"The head hardly turns to {which}. Turn slowly from one shoulder to the other and back, "
                             "so every side of the head is filmed; the back and sides are only as good as what the video shows.", False, right - left))
    if not any(abs(y) < 0.06 for y in yaws):
        checks.append(_check("front", "Facing the camera", "warn", "No frame looks straight at the camera. Start and end the video facing it."))

    widths = [s.width for s in found if s.width is not None]
    if widths and median(widths) < 0.2:
        checks.append(_check("size", "Face size", "warn", "The face is small in the picture. Hold the camera closer, so the head fills about half the height.", False, median(widths)))
    sharp = [s.sharpness for s in found if s.sharpness is not None]
    if sharp and median(sharp) < min_sharpness:
        checks.append(_check("sharpness", "Sharpness", "warn", "The face looks soft. Turn more slowly, add light, and keep the camera still (a tripod or a shelf helps).", False, median(sharp)))
    bright = [s.brightness for s in found if s.brightness is not None]
    if bright and not (min_brightness <= median(bright) <= max_brightness):
        word = "dark" if median(bright) < min_brightness else "bright"
        checks.append(_check("light", "Light", "warn", f"The face is too {word}. Use soft, even light from the front, with no window behind you.", False, median(bright)))
    return checks


def read_samples(path: Path, detector, count: int = 32) -> tuple[dict, list[Sample]]:
    """Opens the video and looks at `count` frames spread over it. Raises ValueError when OpenCV cannot read it."""
    import cv2
    import numpy as np

    from .checks import sharpness

    cap = cv2.VideoCapture(str(path))
    try:
        if not cap.isOpened():
            raise ValueError("This video could not be read. Use an MP4 or MOV file from a phone or camera.")
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
        frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        if fps <= 0 or frames <= 0 or width <= 0 or height <= 0:
            raise ValueError("This video could not be read (no frames found). Use an MP4 or MOV file from a phone or camera.")
        video = {"duration_s": round(frames / fps, 2), "fps": round(fps, 2), "frames": frames, "width": width, "height": height}
        samples = []
        for k in range(count):
            idx = int((k + 0.5) * frames / count)
            cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
            ok, img = cap.read()
            if not ok or img is None:
                continue
            s = Sample(t=idx / fps, faces=0)
            faces = [f for f in detector.detect(img) if f.confident]
            s.faces = len(faces)
            if faces:
                f = max(faces, key=lambda f: f.box[2] * f.box[3])
                lm = f.landmarks or {}
                if "right_eye" in lm and "left_eye" in lm and "nose" in lm:
                    (rx, _), (lx, _), (nx, _) = lm["right_eye"], lm["left_eye"], lm["nose"]
                    dist = abs(lx - rx)
                    s.yaw = (nx - (rx + lx) / 2) / dist if dist > 1 else None
                x, y, w, h = (int(round(v)) for v in f.box)
                s.width = w / min(img.shape[0], img.shape[1])
                gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                crop = gray[max(0, y):max(0, y + h), max(0, x):max(0, x + w)]
                if crop.size:
                    s.sharpness = sharpness(crop)
                    s.brightness = float(np.mean(crop))
            samples.append(s)
        return video, samples
    finally:
        cap.release()
