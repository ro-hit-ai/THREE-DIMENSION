"""The optional face outline: the reading is only trusted when complete, stable and plausible; any failure falls back to today's estimate.
No real photos and no MediaPipe here: a fake provider and a tiny fake worker script."""

import sys
import textwrap

import numpy as np
import pytest

from app.avatars import get_oval_provider
from app.main import app
from app.ovals import MESH_POINTS, FakeOvalProvider, MediaPipeOvalProvider, OvalResult, ROWS, build_oval_provider, check_mesh, check_oval
from app.spec import AvatarSpec
from conftest import make_image, to_bytes

GOOD = {"half": [0.99, 1.0, 1.0, 0.99, 0.97, 0.94, 0.89, 0.79, 0.6], "centre": [0.0] * 9, "chin": 1.62, "top": 0.75, "spread": 0.01}


def raw(**kw):
    return {**GOOD, **kw}


def test_a_complete_stable_plausible_reading_is_accepted():
    r = check_oval(raw())
    assert r.oval is not None and r.reason is None
    assert r.oval.rows == ROWS and r.oval.half[3] == 0.99 and r.oval.chin == 1.62


def test_the_last_row_may_be_past_the_chin():
    r = check_oval(raw(half=GOOD["half"][:8] + [None]))
    assert r.oval is not None and r.oval.half[-1] is None


@pytest.mark.parametrize("bad,why", [
    (raw(half=GOOD["half"][:6] + [None] + GOOD["half"][7:]), "incomplete"),
    (raw(spread=0.2), "not stable"),
    (raw(spread=None), "stability"),
    (raw(half=[1.6] * 9), "plausible"),
    (raw(half=[0.4] * 9), "plausible"),
    (raw(chin=1.0), "plausible"),
    (raw(chin=3.0), "plausible"),
    (raw(centre=[0.3] * 9), "turned"),
    (raw(half=[0.99, 1.0, 1.0, 0.8, 0.97, 0.94, 0.89, 0.79, 0.6]), "smooth"),
    (raw(half=GOOD["half"][:5]), "wrong shape"),
    ({"half": "x"}, "unreadable"),
    ({}, "unreadable"),
])
def test_a_doubtful_reading_gives_no_outline_and_a_reason(bad, why):
    r = check_oval(bad)
    assert r.oval is None and why in r.reason


def _worker(tmp_path, body: str):
    path = tmp_path / "worker.py"
    path.write_text(textwrap.dedent(body))
    return path


def test_the_subprocess_provider_reads_the_workers_json(tmp_path):
    import json

    w = _worker(tmp_path, f"import sys, json\nsys.stdin.buffer.read()\nprint('noise')\nprint(json.dumps({{'ok': True, **{GOOD!r}}}))\n")
    p = MediaPipeOvalProvider(sys.executable, tmp_path / "m.task", w, 20)
    r = p.measure(np.zeros((40, 40, 3), np.uint8))
    assert r.oval is not None and r.oval.chin == 1.62
    assert json.loads(json.dumps(r.oval.to_dict()))["rows"] == ROWS


@pytest.mark.parametrize("body,why", [
    ("import sys\nsys.exit(3)\n", "could not be run"),
    ("print('not json')\n", "could not be run"),
    ("import json\nprint(json.dumps({'ok': False, 'reason': 'no face'}))\n", "no usable face"),
    ("import time\ntime.sleep(30)\n", "too long"),
])
def test_the_subprocess_provider_never_raises(tmp_path, body, why):
    p = MediaPipeOvalProvider(sys.executable, tmp_path / "m.task", _worker(tmp_path, body), 1.5)
    r = p.measure(np.zeros((40, 40, 3), np.uint8))
    assert r.oval is None and why in r.reason


def test_a_missing_python_is_a_reason_not_a_crash(tmp_path):
    p = MediaPipeOvalProvider(tmp_path / "nope.exe", tmp_path / "m.task", tmp_path / "w.py", 5)
    assert p.measure(np.zeros((40, 40, 3), np.uint8)).oval is None


def test_the_provider_is_off_unless_everything_is_set_up(tmp_path):
    py, model, worker = tmp_path / "py.exe", tmp_path / "m.task", tmp_path / "w.py"
    assert build_oval_provider(None, model, worker, 5) is None
    assert build_oval_provider(py, model, worker, 5) is None
    for f in (py, model, worker):
        f.write_text("x")
    assert isinstance(build_oval_provider(py, model, worker, 5), MediaPipeOvalProvider)


# ---------- through the API ----------

@pytest.fixture
def built(client, upload):
    def _go(provider):
        app.dependency_overrides[get_oval_provider] = lambda: provider
        avatar_id = upload(to_bytes(make_image())).json()["id"]
        return client.post(f"/api/avatars/{avatar_id}/spec").json()

    return _go


def test_without_the_provider_the_spec_is_what_it_always_was(built):
    body = built(None)
    assert "face_oval" not in body["measurements"] and "not set up" in body["measurements"]["face_oval_reason"]


def test_a_good_outline_goes_into_the_measurements_and_hands_width_over(built):
    fake = FakeOvalProvider(raw=GOOD)
    body = built(fake)
    m = body["measurements"]
    assert fake.calls == 1 and m["face_oval"]["half"][3] == 0.99 and m["face_oval_reason"] is None
    assert body["spec"]["face_ratio"] == AvatarSpec.model_fields["face_ratio"].default
    assert body["spec"]["jaw_width"] == AvatarSpec.model_fields["jaw_width"].default
    assert any("outline of the face" in n for n in body["notes"])


def test_a_doubtful_outline_keeps_todays_estimate(built):
    plain = built(None)["spec"]
    body = built(FakeOvalProvider(raw=raw(spread=0.3)))
    assert body["measurements"]["face_oval"] is None and "not stable" in body["measurements"]["face_oval_reason"]
    assert body["spec"]["face_ratio"] == plain["face_ratio"] and body["spec"]["jaw_width"] == plain["jaw_width"]


def test_a_provider_that_raises_never_breaks_building(built):
    class Boom:
        def measure(self, image):
            raise RuntimeError("boom")

    body = built(Boom())
    assert body["source"] == "photo" and body["measurements"]["face_oval"] is None


def test_the_lip_points_travel_even_when_the_outline_is_refused(tmp_path):
    body = {"ok": True, **GOOD, "spread": 9.0, "lips": {"upper_inner": [[1, 2]]}}
    r = MediaPipeOvalProvider(sys.executable, __file__, _worker(tmp_path, f"import json\nprint(json.dumps({body!r}))\n"), 20).measure(np.zeros((8, 8, 3), np.uint8))
    assert r.oval is None and r.lips == {"upper_inner": [[1, 2]]}


# ---------- the 3D points (for the 3D face model) ----------

def face_mesh(turn=0.0):
    """468 made-up points: the sides of the face at the cheekbones (234, 454) and the nose tip (1) where a face facing the camera has them."""
    pts = [[0.01 * (i % 7) - 0.03, 0.01 * (i % 11), 0.0] for i in range(MESH_POINTS)]
    pts[234], pts[454], pts[1] = [-1.1, 0.5, 0.3], [1.1, 0.5, 0.3], [turn, 0.9, -0.6]
    return pts


def test_good_3d_points_are_kept():
    mesh, why = check_mesh(face_mesh(), 0.01)
    assert why is None and len(mesh) == MESH_POINTS and mesh[454] == [1.1, 0.5, 0.3]


def test_a_slightly_turned_head_is_kept():
    """About 17 degrees: the fit finds the turn itself (faceModel.js), so the shape can still be read."""
    mesh, why = check_mesh(face_mesh(turn=0.49), 0.01)
    assert why is None and len(mesh) == MESH_POINTS


@pytest.mark.parametrize("pts,spread,why", [
    (None, 0.01, "no 3D points"),
    (face_mesh()[:400], 0.01, "no 3D points"),
    ([[0, 0]] * MESH_POINTS, 0.01, "unreadable"),
    ([[float("nan"), 0, 0]] * MESH_POINTS, 0.01, "unreadable"),
    (face_mesh(), None, "stability"),
    (face_mesh(), 0.2, "not stable"),
    (face_mesh(turn=0.6), 0.01, "turned"),
    ([[0, 0, 0]] * MESH_POINTS, 0.01, "do not look like a face"),
])
def test_doubtful_3d_points_are_refused_with_a_reason(pts, spread, why):
    mesh, reason = check_mesh(pts, spread)
    assert mesh is None and why in reason


def test_the_3d_points_travel_even_when_the_outline_is_refused(tmp_path):
    body = {"ok": True, **GOOD, "spread": 9.0, "mesh": face_mesh(), "mesh_spread": 0.01}
    r = MediaPipeOvalProvider(sys.executable, __file__, _worker(tmp_path, f"import json\nprint(json.dumps({body!r}))\n"), 20).measure(np.zeros((8, 8, 3), np.uint8))
    assert r.oval is None and len(r.mesh) == MESH_POINTS and r.mesh_reason is None


def test_3d_points_go_into_the_measurements_and_hand_width_over(built):
    mesh, _ = check_mesh(face_mesh(), 0.01)
    body = built(FakeOvalProvider(result=OvalResult(reason="the outline is not smooth", mesh=mesh)))
    m = body["measurements"]
    assert m["face_oval"] is None and len(m["face_mesh"]) == MESH_POINTS and m["face_mesh_reason"] is None
    assert body["spec"]["face_ratio"] == AvatarSpec.model_fields["face_ratio"].default
    assert any("3D face model" in n for n in body["notes"])


def test_without_3d_points_the_reason_is_given(built):
    assert "not set up" in built(None)["measurements"]["face_mesh_reason"]
    m = built(FakeOvalProvider(raw=GOOD))["measurements"]
    assert m["face_mesh"] is None and m["face_mesh_reason"]
