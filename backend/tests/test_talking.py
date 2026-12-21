"""The talking photo: job queue, API and the worker's helpers, with FakeTalkingEngine (the real model is never run here)."""

import importlib.util
import json
import sys
import threading
import time
from pathlib import Path

import cv2
import numpy as np
import pytest

from app.main import app
from app.talking import Cancelled, FakeTalkingEngine, JobQueue, RenderTask, SadTalkerEngine, TalkingFailed, parse_event, percent
from app.talking_api import get_jobs, prepare_photo

from conftest import make_image, to_bytes


@pytest.fixture
def talking():
    return FakeTalkingEngine()


@pytest.fixture
def jobs(talking):
    return JobQueue(talking)


@pytest.fixture
def tclient(client, jobs):
    app.dependency_overrides[get_jobs] = lambda: jobs
    return client


@pytest.fixture
def avatar(upload):
    r = upload(to_bytes(make_image()))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def speech_id(client, avatar_id=None):
    r = client.post("/api/speech", json={"text": "Hello there. How are you?", "avatar_id": avatar_id})
    assert r.status_code == 200
    return r.json()["id"]


def finished(client, job_id, timeout=5.0):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        j = client.get(f"/api/talking/jobs/{job_id}").json()
        if j["state"] not in ("queued", "running"):
            return j
        time.sleep(0.02)
    raise AssertionError("the job did not finish")


# ---------- progress ----------

def test_percent_grows_through_the_stages_and_stays_below_100():
    order = ["start", "load", "face", "motion", "render", "paste", "encode"]
    values = [percent(s, d, 4, False) for s in order for d in range(5)]
    assert values == sorted(values) and values[0] == 0 and max(values) == 99
    assert percent("render", 2, 4, False) > percent("render", 2, 4, True)  # with sharpening there is more to come
    assert percent("sharpen", 1, 1, False) == 0  # a stage that does not belong to this job
    assert percent("render", 3, 0, False) == percent("render", 0, 1, False)  # no total yet: start of the stage


def test_parse_event_ignores_everything_but_json_objects():
    assert parse_event(b'{"event": "progress", "stage": "render", "done": 1, "total": 2}\n')["stage"] == "render"
    assert parse_event("Face Renderer: 10%") is None
    assert parse_event(b"{not json") is None
    assert parse_event("[1, 2]") is None


# ---------- queue ----------

def task_in(tmp_path: Path, **kw) -> RenderTask:
    return RenderTask(photo=tmp_path / "p.png", audio=tmp_path / "a.wav", out=tmp_path / "v.mp4", work=tmp_path / "work", **kw)


def test_queue_makes_a_video_and_reports_progress(tmp_path, jobs, talking):
    job = jobs.submit("a" * 32, tmp_path, task_in(tmp_path))
    done = jobs.wait(job.id)
    assert done.state == "done" and done.percent == 100 and (tmp_path / "v.mp4").is_file()
    assert done.to_dict()["video_url"] == f"/api/talking/jobs/{job.id}/video"
    assert not (tmp_path / "work").exists()
    assert talking.runs == 1


def test_queue_failure_keeps_the_reason(tmp_path):
    jobs = JobQueue(FakeTalkingEngine(fail="the model found no face it could use in this photo"))
    job = jobs.wait(jobs.submit("a" * 32, tmp_path, task_in(tmp_path)).id)
    assert job.state == "failed" and "no face" in job.error and "video_url" not in job.to_dict()


def test_queue_without_an_engine_says_how_to_set_it_up(tmp_path):
    jobs = JobQueue(None)
    assert "docs/TALKING_PHOTO.md" in jobs.problem()


def test_removing_a_running_job_cancels_it_and_deletes_its_files(tmp_path):
    hold = threading.Event()
    jobs = JobQueue(FakeTalkingEngine(hold=hold))
    folder = tmp_path / "job"
    folder.mkdir()
    job = jobs.submit("a" * 32, folder, task_in(folder))
    while job.state != "running":
        time.sleep(0.01)
    assert jobs.busy() is job
    assert jobs.remove(job.id)
    end = time.monotonic() + 5
    while folder.exists() and time.monotonic() < end:
        time.sleep(0.01)
    assert job.state == "cancelled" and not folder.exists() and jobs.get(job.id) is None
    assert jobs.busy() is None


def test_queue_forgets_old_finished_jobs(tmp_path):
    jobs = JobQueue(FakeTalkingEngine(), keep=2)
    ids = []
    for i in range(4):
        folder = tmp_path / str(i)
        folder.mkdir()
        ids.append(jobs.wait(jobs.submit("a" * 32, folder, task_in(folder)).id).id)
    assert jobs.get(ids[0]) is None and not (tmp_path / "0").exists()
    assert jobs.get(ids[-1]) is not None


# ---------- the real engine's process handling, with a stand-in worker ----------

def stand_in(tmp_path: Path, body: str) -> SadTalkerEngine:
    worker = tmp_path / "worker.py"
    worker.write_text("import json, sys, time\ntask = json.load(open(sys.argv[1]))\n" + body)
    sad = tmp_path / "sadtalker"
    (sad / "src").mkdir(parents=True)
    return SadTalkerEngine(Path(sys.executable), sad, worker)


def test_engine_reads_progress_and_the_result(tmp_path):
    engine = stand_in(tmp_path, (
        "print('noise from a library')\n"
        "print(json.dumps({'event': 'progress', 'stage': 'render', 'done': 3, 'total': 4}), flush=True)\n"
        "open(task['out'], 'wb').write(b'video')\n"
        "print(json.dumps({'event': 'done', 'ok': True, 'device': 'cpu', 'seconds': 1.0}))\n"))
    seen = []
    facts = engine.run(task_in(tmp_path), lambda *a: seen.append(a), threading.Event())
    assert seen == [("render", 3, 4)] and facts == {"device": "cpu", "seconds": 1.0}
    task = json.loads((tmp_path / "work" / "task.json").read_text())
    assert task["preprocess"] == "full" and task["still"] is True and task["sadtalker_dir"] == str(tmp_path / "sadtalker")


def test_engine_passes_on_the_workers_reason(tmp_path):
    engine = stand_in(tmp_path, "print(json.dumps({'event': 'done', 'ok': False, 'reason': 'the model found no face'}))\n")
    with pytest.raises(TalkingFailed, match="no face"):
        engine.run(task_in(tmp_path), lambda *a: None, threading.Event())


def test_engine_reports_a_crash_with_the_last_error_line(tmp_path):
    engine = stand_in(tmp_path, "raise MemoryError('out of memory in the renderer')\n")
    with pytest.raises(TalkingFailed, match="stopped unexpectedly.*MemoryError"):
        engine.run(task_in(tmp_path), lambda *a: None, threading.Event())


def test_engine_stops_the_worker_on_cancel_and_on_the_time_limit(tmp_path):
    engine = stand_in(tmp_path, "time.sleep(60)\n")
    cancel = threading.Event()
    threading.Timer(0.3, cancel.set).start()
    t = time.monotonic()
    with pytest.raises(Cancelled):
        engine.run(task_in(tmp_path), lambda *a: None, cancel)
    assert time.monotonic() - t < 10
    engine.timeout_base_s, engine.timeout_per_speech_s = 0.5, 0.0
    with pytest.raises(TalkingFailed, match="took longer"):
        engine.run(task_in(tmp_path), lambda *a: None, threading.Event())


def test_engine_problem_names_what_is_missing(tmp_path):
    engine = SadTalkerEngine(tmp_path / "nope" / "python.exe", tmp_path, tmp_path / "w.py")
    assert "Python" in engine.problem()
    engine = SadTalkerEngine(Path(sys.executable), tmp_path / "nothing", tmp_path / "w.py")
    assert "SadTalker folder" in engine.problem()


# ---------- API ----------

def test_status_when_not_set_up(client):
    app.dependency_overrides[get_jobs] = lambda: JobQueue(None)
    j = client.get("/api/talking/status").json()
    assert j["available"] is False and "not set up" in j["reason"]
    r = client.post("/api/talking/jobs", json={"avatar_id": "a" * 32, "speech_id": "b" * 32})
    assert r.status_code == 503 and r.json()["error"]["code"] == "talking_unavailable"


def test_make_a_talking_video(tclient, avatar, storage, talking):
    assert tclient.get("/api/talking/status").json() == {"available": True, "reason": None, "engine": "fake", "device": "auto", "busy": None}
    sid = speech_id(tclient, avatar)
    r = tclient.post("/api/talking/jobs", json={"avatar_id": avatar, "speech_id": sid, "sharpen": True})
    assert r.status_code == 202, r.text
    job = r.json()
    assert job["sharpen"] is True and job["speech_seconds"] > 0.5
    folder = storage / "avatars" / avatar / "talking" / job["id"]
    tclient.delete(f"/api/speech/{sid}")  # the page deletes its speech at once; the job has its own copy
    j = finished(tclient, job["id"])
    assert j["state"] == "done" and j["percent"] == 100
    v = tclient.get(j["video_url"])
    assert v.status_code == 200 and v.headers["content-type"] == "video/mp4" and v.headers["cache-control"] == "private, no-store"
    assert (folder / "photo.png").is_file() and (folder / "speech.wav").is_file()
    assert tclient.delete(f"/api/talking/jobs/{job['id']}").status_code == 204
    assert not folder.exists()
    assert tclient.get(f"/api/talking/jobs/{job['id']}").status_code == 404
    assert tclient.get(j["video_url"]).status_code == 404


def test_one_video_at_a_time(tclient, avatar, talking):
    talking.hold = threading.Event()
    first = tclient.post("/api/talking/jobs", json={"avatar_id": avatar, "speech_id": speech_id(tclient, avatar)}).json()
    r = tclient.post("/api/talking/jobs", json={"avatar_id": avatar, "speech_id": speech_id(tclient, avatar)})
    assert r.status_code == 409 and r.json()["job_id"] == first["id"]
    assert tclient.get("/api/talking/status").json()["busy"] == first["id"]
    assert tclient.get(f"/api/talking/jobs/{first['id']}/video").status_code == 404  # not ready
    talking.hold.set()
    assert finished(tclient, first["id"])["state"] == "done"


def test_job_needs_an_avatar_and_its_speech(tclient, avatar):
    sid = speech_id(tclient)
    assert tclient.post("/api/talking/jobs", json={"avatar_id": "f" * 32, "speech_id": sid}).status_code == 404
    assert tclient.post("/api/talking/jobs", json={"avatar_id": "../x", "speech_id": sid}).status_code == 404
    r = tclient.post("/api/talking/jobs", json={"avatar_id": avatar, "speech_id": "0" * 32})
    assert r.status_code == 404 and "speech" in r.json()["error"]["message"]
    assert tclient.get("/api/talking/jobs/not-an-id").status_code == 404
    assert tclient.delete("/api/talking/jobs/" + "0" * 32).status_code == 404


def test_deleting_the_avatar_deletes_its_videos(tclient, avatar, storage):
    job = tclient.post("/api/talking/jobs", json={"avatar_id": avatar, "speech_id": speech_id(tclient, avatar)}).json()
    finished(tclient, job["id"])
    assert (storage / "avatars" / avatar / "talking").is_dir()
    assert tclient.delete(f"/api/avatars/{avatar}").status_code == 204
    assert not (storage / "avatars" / avatar).exists()


def test_prepare_photo_scales_down_to_even_sizes(tmp_path):
    src = tmp_path / "in.jpg"
    cv2.imwrite(str(src), np.full((1501, 2003, 3), 128, np.uint8))
    assert prepare_photo(src, tmp_path / "out.png", 1024) == (1024, 766)
    assert cv2.imread(str(tmp_path / "out.png")).shape == (766, 1024, 3)
    cv2.imwrite(str(src), np.full((641, 481, 3), 128, np.uint8))
    assert prepare_photo(src, tmp_path / "small.png", 1024) == (480, 640)  # never made larger, only evened
    (tmp_path / "bad.jpg").write_bytes(b"not a picture")
    assert prepare_photo(tmp_path / "bad.jpg", tmp_path / "x.png", 1024) is None


# ---------- worker helpers (the worker itself needs the model's environment) ----------

def load_worker():
    path = Path(__file__).resolve().parents[1] / "tools" / "talking_worker.py"
    spec = importlib.util.spec_from_file_location("talking_worker_under_test", path)
    import socket
    keep = socket.socket.connect, socket.getaddrinfo
    module = importlib.util.module_from_spec(spec)
    try:
        spec.loader.exec_module(module)  # it blocks the network for its own process; undo that for the test process
    finally:
        socket.socket.connect, socket.getaddrinfo = keep
    return module


def test_worker_reporter_counts_the_stage(capsys):
    w = load_worker()
    lines = []
    w.EVENTS = type("Sink", (), {"write": lambda self, s: lines.append(json.loads(s)), "flush": lambda self: None})()
    assert list(w.reporter("render")(range(250), "Face Renderer:")) == list(range(250))
    assert lines[0] == {"event": "progress", "stage": "render", "done": 0, "total": 250}
    assert lines[-1]["done"] == 250 and len(lines) <= 102
    lines.clear()
    assert list(w.reporter("sharpen")(x for x in range(3))) == [0, 1, 2]  # a generator without a length still works
    assert lines[-1] == {"event": "progress", "stage": "sharpen", "done": 3, "total": 3}


def test_worker_says_what_is_missing(tmp_path):
    w = load_worker()
    (tmp_path / "src").mkdir()
    out = w.run({"sadtalker_dir": str(tmp_path), "work_dir": str(tmp_path / "w"), "photo": "p.png", "audio": "a.wav", "out": "v.mp4", "sharpen": True})
    assert out["ok"] is False and "SadTalker_V0.0.2_256.safetensors" in out["reason"] and "GFPGANv1.4.pth" in out["reason"]
