"""Writes frontend/test/fixtures/tiny.gshead (and tiny.json with the expected numbers) with the Python writer, so the frontend test
can check that the browser reads what Python writes. Deterministic: running it again gives the same bytes (tests/test_gshead.py checks).

    python gpu/make_fixture.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gshead import write_head  # noqa: E402

FIXTURES = Path(__file__).resolve().parents[1] / "frontend" / "test" / "fixtures"


def tiny():
    vertices = np.array([[0, 0, 0], [0.02, 0, 0], [0, 0.02, 0], [0.02, 0.02, 0.01]], dtype=np.float32)
    faces = np.array([[0, 1, 2], [1, 3, 2]], dtype=np.uint32)
    jaw = np.zeros_like(vertices)
    jaw[0, 1] = -0.005
    splats = {
        "position": np.array([[0.1, 0.0, 0.2], [-0.1, 0.01, 0.0], [0.3, -0.02, 0.25]], dtype=np.float32),
        "scale": np.array([[0.2, 0.05, 0.2], [0.1, 0.1, 0.1], [0.3, 0.02, 0.3]], dtype=np.float32),
        "rotation": np.array([[1, 0, 0, 0], [0.7071068, 0, 0.7071068, 0], [1, 0, 0, 0]], dtype=np.float32),
        "color": np.array([[200, 150, 120, 255], [10, 20, 30, 128], [255, 0, 255, 1]], dtype=np.uint8),
        "binding": np.array([0, 1, 1], dtype=np.uint32),
    }
    return dict(vertices=vertices, faces=faces, shapes={"jawOpen": jaw}, splats=splats, pivot=(0.01, -0.02, 0.0),
                info={"angles": {"jawOpen": 0.25}, "source": {"method": "fixture written by gpu/make_fixture.py"}})


def write(folder: Path = FIXTURES) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    h = tiny()
    path = folder / "tiny.gshead"
    write_head(path, **h)
    expected = {
        "counts": {"vertices": 4, "faces": 2, "splats": 3},
        "shapes": ["jawOpen"],
        "faces": h["faces"].reshape(-1).tolist(),
        "vertices": [float(x) for x in h["vertices"].reshape(-1)],
        "position": [float(x) for x in h["splats"]["position"].reshape(-1)],
        "color": h["splats"]["color"].reshape(-1).tolist(),
        "binding": h["splats"]["binding"].tolist(),
        "jawOpen": [float(x) for x in h["shapes"]["jawOpen"].reshape(-1)],
    }
    (folder / "tiny.json").write_text(json.dumps(expected, indent=1) + "\n")
    return path


if __name__ == "__main__":
    print("wrote", write())
