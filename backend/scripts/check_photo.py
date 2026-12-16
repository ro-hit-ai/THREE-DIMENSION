"""Run the real face detector and photo checks on a local photo. Stores nothing, uploads nothing.

    cd backend
    .\\.venv\\Scripts\\python scripts\\check_photo.py C:\\path\\to\\my_photo.jpg
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.checks import run_checks  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.faces import YuNetDetector  # noqa: E402
from app.imaging import UploadError, load_and_clean  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    s = get_settings()
    try:
        img = load_and_clean(Path(sys.argv[1]).read_bytes(), s)
    except UploadError as e:
        print(f"REJECTED ({e.code}): {e.message}")
        return 1
    faces = YuNetDetector(s.yunet_model_path, s.face_score_threshold).detect(img.bgr)
    print(f"image {img.width}x{img.height} (after orientation fix), faces found: {len(faces)}")
    for f in faces:
        print("  face", f.to_dict())
    results = run_checks(img.bgr, faces, s)
    for r in results:
        print(f"  [{r.status.upper():4}] {r.label}: {r.message}" + ("" if r.value is None else f"  (value {r.value:.3f})"))
    return 0 if not any(r.failed for r in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
