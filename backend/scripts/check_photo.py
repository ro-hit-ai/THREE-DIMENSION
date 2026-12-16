"""Run the real face detector and photo checks on local photos. Stores nothing, uploads nothing, copies nothing into the repo.

    cd backend
    .\\.venv\\Scripts\\python scripts\\check_photo.py C:\\path\\to\\a.jpg [C:\\path\\to\\b.jpg ...]

For each photo it prints the image size, every working size that was tried with the raw detections mapped back to the
original photo, the final faces (with the reasons a detection is doubtful), the time taken and the checks.
A debug image with the boxes drawn is written to D:\\avatar_tmp (override: environment variable AVATAR_DEBUG_DIR); never
into the repository. Green box = confident, orange = doubtful, grey = a raw candidate from one working size.
"""

import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import cv2  # noqa: E402

from app.checks import run_checks  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.faces import YuNetDetector  # noqa: E402
from app.imaging import UploadError, load_and_clean  # noqa: E402

OUT_DIR = Path(os.environ.get("AVATAR_DEBUG_DIR", r"D:\avatar_tmp"))


def draw(img, passes, faces, path):
    vis = img.copy()
    t = max(1, round(max(vis.shape[:2]) / 700))
    for p in passes:
        for f, trusted in p["faces"]:
            x, y, w, h = (int(v) for v in f.box)
            cv2.rectangle(vis, (x, y), (x + w, y + h), (150, 150, 150) if trusted else (90, 90, 90), max(1, t // 2))
    for f in faces:
        col = (60, 200, 60) if f.confident else (0, 140, 255)
        x, y, w, h = (int(v) for v in f.box)
        cv2.rectangle(vis, (x, y), (x + w, y + h), col, t * 2)
        for px, py in (f.landmarks or {}).values():
            cv2.circle(vis, (int(px), int(py)), t * 3, (0, 0, 255), -1)
    scale = min(1.0, 1600 / max(vis.shape[:2]))
    if scale < 1:
        vis = cv2.resize(vis, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(path), vis, [cv2.IMWRITE_JPEG_QUALITY, 85])


def main() -> int:
    paths = sys.argv[1:]
    if not paths:
        print(__doc__)
        return 2
    s = get_settings()
    det = YuNetDetector(s.yunet_model_path, s.face_score_threshold)
    code = 0
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for n, p in enumerate(paths, 1):
        print(f"\n=== {p}")
        try:
            img = load_and_clean(Path(p).read_bytes(), s)
        except UploadError as e:
            print(f"REJECTED ({e.code}): {e.message}")
            code = 1
            continue
        print(f"image {img.width}x{img.height} (after orientation fix)")
        t0 = time.perf_counter()
        passes = list(det.passes(img.bgr))  # every working size, no early stop, so all of them can be shown
        t_all = time.perf_counter() - t0
        for ps in passes:
            nw, nh = ps["working_size"]
            print(f"  working size {nw}x{nh} (scale x{ps['scale'][0]:.3f}, y{ps['scale'][1]:.3f}): {len(ps['faces'])} detection(s)")
            for f, trusted in ps["faces"]:
                bx = [round(v) for v in f.box]
                print(f"     box {bx} score {f.score:.2f} {'' if trusted else '(face too big/small for this size, ignored)'}")
        t0 = time.perf_counter()
        faces = det.detect(img.bgr)
        t_detect = time.perf_counter() - t0
        print(f"final: {len(faces)} face(s); detect() took {t_detect * 1000:.0f} ms (all {len(passes)} sizes: {t_all * 1000:.0f} ms)")
        for f in faces:
            d = f.to_dict()
            print(f"  box {d['box']} score {d['score']} confident={d['confident']}" + ("" if f.confident else f" because {f.problems}"))
            print(f"  landmarks {d['landmarks']}")
        for r in run_checks(img.bgr, faces, s):
            print(f"  [{r.status.upper():4}] {r.label}: {r.message}" + ("" if r.value is None else f"  (value {r.value:.3f})"))
            code = code or (1 if r.failed else 0)
        out = OUT_DIR / f"check_photo_{n}.jpg"
        draw(img.bgr, passes, faces, out)
        print(f"debug image: {out}")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
