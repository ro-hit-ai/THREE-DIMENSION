"""/api/heads: video upload with checks, head file upload and import, list, download, delete. Generated video only (no person)."""

from pathlib import Path

import cv2
import numpy as np
import pytest

from app.avatars import get_detector
from app.faces import Face
from app.main import app
from conftest import good_face

FIXTURE = Path(__file__).resolve().parents[2] / "frontend" / "test" / "fixtures" / "tiny.gshead"


def make_video(path: Path, seconds=8.0, size=(720, 1280), fps=10) -> bytes:
    """A generated video (coloured noise), written with OpenCV's own MP4 encoder."""
    w, h = size
    out = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    rng = np.random.default_rng(0)
    for _ in range(int(seconds * fps)):
        out.write(rng.integers(0, 256, (h, w, 3), dtype=np.uint8))
    out.release()
    return path.read_bytes()


class TurningDetector:
    """Each call returns the test face turned a little further, from one side to the other."""

    def __init__(self, span=0.45):
        self.k, self.span = 0, span

    def detect(self, image):
        f = good_face()
        shift = self.span * 100 * np.sin(self.k * 0.4)
        self.k += 1
        lm = dict(f.landmarks)
        lm["nose"] = (lm["nose"][0] + shift, lm["nose"][1])
        return [Face(box=f.box, score=f.score, landmarks=lm)]


@pytest.fixture
def turning(client):
    app.dependency_overrides[get_detector] = lambda: TurningDetector()
    return client


def post_video(client, data, name="head.mp4", consent="true"):
    return client.post("/api/heads", files={"file": (name, data, "video/mp4")}, data={"consent": consent})


def test_a_turning_head_video_is_checked_and_kept(turning, tmp_path, storage):
    r = post_video(turning, make_video(tmp_path / "v.mp4"))
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "needs_build" and body["model"] is None
    assert body["capture"]["video"]["width"] == 720
    checks = {c["id"]: c for c in body["capture"]["checks"]}
    assert checks["turn"]["status"] == "pass"
    assert checks["length"]["status"] == "warn"  # 8 s: accepted, with advice
    assert (storage / "heads" / body["id"] / "capture.mp4").is_file()
    assert [h["id"] for h in turning.get("/api/heads").json()["heads"]] == [body["id"]]


def test_videos_need_consent_a_video_type_and_a_face(client, tmp_path, storage):
    data = make_video(tmp_path / "v.mp4")
    assert post_video(client, data, consent="false").json()["error"]["code"] == "consent_required"
    assert post_video(client, data, name="head.txt").status_code == 415
    assert post_video(client, b"not a video").json()["error"]["code"] == "unreadable_video"
    app.dependency_overrides[get_detector] = lambda: type("NoFace", (), {"detect": lambda self, img: []})()
    r = post_video(client, data)
    assert r.status_code == 422 and r.json()["error"]["code"] == "checks_failed"
    assert not any((storage / "heads").glob("*/capture.*")), "a rejected video is not kept"


def test_the_built_head_is_added_to_its_video_then_served_and_deleted(turning, tmp_path, storage):
    head = post_video(turning, make_video(tmp_path / "v.mp4")).json()
    r = turning.put(f"/api/heads/{head['id']}/model", files={"file": ("me.gshead", FIXTURE.read_bytes(), "application/octet-stream")})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "ready" and body["model"]["splats"] == 3 and body["model_url"] == f"/api/heads/{head['id']}/model"
    got = turning.get(body["model_url"])
    assert got.status_code == 200 and got.content == FIXTURE.read_bytes()
    assert "no-store" in got.headers["cache-control"]
    assert turning.delete(f"/api/heads/{head['id']}").status_code == 204
    assert not (storage / "heads" / head["id"]).exists()
    assert turning.get(f"/api/heads/{head['id']}").status_code == 404


def test_a_head_built_elsewhere_can_be_imported_without_a_video(client):
    files = {"file": ("me.gshead", FIXTURE.read_bytes(), "application/octet-stream")}
    assert client.post("/api/heads/import", files=files).json()["error"]["code"] == "consent_required"
    r = client.post("/api/heads/import", files=files, data={"consent": "true"})
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "ready" and r.json()["capture"] is None


def test_damaged_head_files_are_refused_and_not_kept(client, storage):
    r = client.post("/api/heads/import", files={"file": ("x.gshead", FIXTURE.read_bytes()[:-20], "application/octet-stream")},
                    data={"consent": "true"})
    assert r.status_code == 422 and "cut short" in r.json()["error"]["message"]
    assert not any((storage / "heads").glob("*")) if (storage / "heads").exists() else True


def test_ids_cannot_reach_outside_the_heads_folder(client):
    for bad in ("..", "..%2F..%2Fetc", "0" * 31, "g" * 32):
        assert client.get(f"/api/heads/{bad}").status_code == 404
        assert client.delete(f"/api/heads/{bad}").status_code in (404, 405)
