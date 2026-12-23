"""Talking photo (optional): a video of the uploaded photo itself speaking, made by a neural talking-head model.

The 3D avatar is a stock head wearing the photo; this mode instead moves the face in the photo, so every frame is made from the photo's
own pixels. The model is SadTalker (Apache-2.0). It lives in its OWN virtual environment and is run as a subprocess
(tools/talking_worker.py), like the face outline: the project's environment is not changed. When it is not set up the feature is off and
the page says how to set it up (docs/TALKING_PHOTO.md).

It is slow without an NVIDIA graphics card (minutes for a few seconds of speech), so videos are made one at a time in the background:
JobQueue runs them, and the page asks how far a job has got. Nothing here imports FastAPI (talking_api.py is the HTTP side), and nothing
ever logs text, pixels or audio.

TalkingEngine.run(task, report, cancel) makes one video. FakeTalkingEngine is what the tests use.
"""

from __future__ import annotations

import json
import logging
import shutil
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Protocol

log = logging.getLogger("avatar-studio")

# Stages the worker reports, in order, with their share of the time it takes, measured on a 4-core CPU (2026-12-22, 7 s of speech:
# drawing the frames about 520 s, the face enhancer about 290 s, everything else under a minute). "sharpen" only with the face enhancer.
STAGES = {"start": 1, "load": 2, "face": 1, "motion": 1, "render": 50, "paste": 3, "sharpen": 28, "encode": 1}
STAGE_TEXT = {"start": "starting", "load": "loading the model", "face": "finding the face", "motion": "working out the movement",
              "render": "drawing the frames", "paste": "putting the face back into the photo", "sharpen": "sharpening the face",
              "encode": "writing the video"}


class TalkingFailed(RuntimeError):
    """A video could not be made; the message is shown to the user."""


class Cancelled(RuntimeError):
    pass


def percent(stage: str, done: int, total: int, sharpen: bool) -> int:
    """How far a job has got, 0..99 (100 only when the file is written), from the stage and the progress within it."""
    names = [s for s in STAGES if sharpen or s != "sharpen"]
    if stage not in names:
        return 0
    whole = sum(STAGES[s] for s in names)
    before = sum(STAGES[s] for s in names[: names.index(stage)])
    part = min(max(done / total, 0.0), 1.0) if total else 0.0
    return min(99, int(100 * (before + part * STAGES[stage]) / whole))


@dataclass
class RenderTask:
    photo: Path  # the photo, scaled (talking_api.py prepares it)
    audio: Path  # the speech, WAV
    out: Path  # where the finished MP4 goes
    work: Path  # a folder for the model's intermediate files (deleted afterwards)
    sharpen: bool = False  # run the face enhancer (GFPGAN) over every frame: sharper teeth and eyes, slower
    seconds: float = 0.0  # length of the speech
    size: int = 256  # SadTalker's face size: 256 or 512
    device: str = "auto"  # auto (NVIDIA when there is one), cpu or cuda
    speed: str = "normal"  # normal (every frame drawn) or quick (every second frame drawn, the ones between blended: about half the time)
    threads: int = 0  # CPU threads for the model; 0 = PyTorch's own choice (one per physical core)
    batch_size: int = 0  # frames drawn together; 0 = the worker's choice (1 on the CPU, 8 on an NVIDIA card)
    openvino: str = "auto"  # auto (Intel's OpenVINO for the heaviest parts on the CPU, when it is installed), off, or gpu (Intel graphics, not tested)

    def to_worker(self, sadtalker_dir: Path) -> dict:
        return {"sadtalker_dir": str(sadtalker_dir), "photo": str(self.photo), "audio": str(self.audio), "out": str(self.out),
                "work_dir": str(self.work), "sharpen": self.sharpen, "size": self.size, "device": self.device, "speed": self.speed,
                "threads": self.threads, "batch_size": self.batch_size, "openvino": self.openvino, "fast": True,
                "preprocess": "full", "still": True, "pose_style": 0, "expression_scale": 1.0}


Report = Callable[[str, int, int], None]


class TalkingEngine(Protocol):
    name: str

    def problem(self) -> str | None:
        """None when the engine can be used, otherwise why not (shown to the user)."""
        ...

    def run(self, task: RenderTask, report: Report, cancel: threading.Event) -> dict:
        """Make task.out. Raises TalkingFailed (with a reason) or Cancelled. Returns facts for the log (device, seconds)."""
        ...


@dataclass
class FakeTalkingEngine:
    """Writes a small stand-in file and reports a few steps. Used by the tests; never looks at the photo or the audio."""

    name: str = "fake"
    fail: str | None = None  # a reason: every run fails with it
    unavailable: str | None = None
    hold: threading.Event | None = None  # when set by a test, a run waits for it before finishing (to test cancelling)
    runs: int = 0

    def problem(self) -> str | None:
        return self.unavailable

    def run(self, task: RenderTask, report: Report, cancel: threading.Event) -> dict:
        self.runs += 1
        for stage in ("load", "face", "render"):
            report(stage, 1, 1)
        if self.hold is not None:
            while not self.hold.wait(0.01):
                if cancel.is_set():
                    raise Cancelled()
        if cancel.is_set():
            raise Cancelled()
        if self.fail:
            raise TalkingFailed(self.fail)
        task.out.write_bytes(b"\x00\x00\x00\x18ftypisom" + b"fake video")
        return {"device": "none"}


@dataclass
class SadTalkerEngine:
    """Runs tools/talking_worker.py with the Python of the separate SadTalker environment."""

    python: Path
    sadtalker_dir: Path
    worker: Path
    name: str = "sadtalker"
    timeout_base_s: float = 900.0  # loading the model and the first frames
    timeout_per_speech_s: float = 300.0  # per second of speech; a CPU can need over a minute for one

    def problem(self) -> str | None:
        if not self.python.is_file():
            return f"the Python of the talking-photo environment is not there ({self.python})"
        if not (self.sadtalker_dir / "src").is_dir():
            return f"the SadTalker folder is not there ({self.sadtalker_dir})"
        if not self.worker.is_file():
            return "the talking-photo worker is missing"
        return None

    def run(self, task: RenderTask, report: Report, cancel: threading.Event) -> dict:
        task.work.mkdir(parents=True, exist_ok=True)
        spec = task.work / "task.json"
        spec.write_text(json.dumps(task.to_worker(self.sadtalker_dir)), encoding="utf-8")
        timeout = self.timeout_base_s + self.timeout_per_speech_s * task.seconds
        with open(task.work / "worker.log", "wb") as err:
            try:
                proc = subprocess.Popen([str(self.python), str(self.worker), str(spec)], stdout=subprocess.PIPE, stderr=err,
                                        cwd=str(self.sadtalker_dir), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            except OSError as e:
                raise TalkingFailed(f"the talking-photo model could not be started ({e.strerror or e})") from None
            outcome: dict = {}
            stop, timed_out = threading.Event(), threading.Event()

            def watch():  # the reading below blocks, so cancelling and the time limit are watched from here
                deadline = time.monotonic() + timeout
                while not stop.wait(0.5):
                    if cancel.is_set() or time.monotonic() > deadline:
                        if not cancel.is_set():
                            timed_out.set()
                        proc.kill()
                        return

            watcher = threading.Thread(target=watch, daemon=True)
            watcher.start()
            try:
                for line in proc.stdout:
                    event = parse_event(line)
                    if event is None:
                        continue
                    if event.get("event") == "progress":
                        report(str(event.get("stage", "")), int(event.get("done", 0)), int(event.get("total", 0)))
                    elif event.get("event") == "done":
                        outcome = event
                proc.wait()
            finally:
                stop.set()
                watcher.join(timeout=2)
        if cancel.is_set():
            raise Cancelled()
        if timed_out.is_set():
            raise TalkingFailed(f"the model took longer than {timeout / 60:.0f} minutes and was stopped")
        if not outcome:
            raise TalkingFailed(_last_error(task.work / "worker.log"))
        if not outcome.get("ok"):
            raise TalkingFailed(str(outcome.get("reason") or "the model failed"))
        if not task.out.is_file():
            raise TalkingFailed("the model finished but wrote no video")
        return {k: outcome[k] for k in ("device", "seconds", "speed", "timings", "note") if k in outcome}


def parse_event(line: bytes | str) -> dict | None:
    """One JSON line from the worker, or None for anything else."""
    try:
        text = line.decode("utf-8", "replace") if isinstance(line, bytes) else line
        text = text.strip()
        if not text.startswith("{"):
            return None
        event = json.loads(text)
        return event if isinstance(event, dict) else None
    except ValueError:
        return None


def _last_error(log_file: Path) -> str:
    """The model stopped without saying why: the last line of its error output, without paths, as a hint."""
    try:
        lines = [ln.strip() for ln in log_file.read_text(encoding="utf-8", errors="replace").splitlines() if ln.strip()]
    except OSError:
        lines = []
    last = lines[-1][:200] if lines else "no message"
    return f"the talking-photo model stopped unexpectedly ({last})"


def build_talking_engine(python: Path | None, sadtalker_dir: Path | None, worker: Path) -> TalkingEngine | None:
    """The real engine when it is configured, otherwise None (the feature is off)."""
    if python is None or sadtalker_dir is None:
        return None
    return SadTalkerEngine(Path(python), Path(sadtalker_dir), Path(worker))


# ---------- jobs ----------

ACTIVE = ("queued", "running")


@dataclass
class Job:
    id: str
    avatar_id: str
    folder: Path  # everything of this job: photo, audio, work files, the video
    task: RenderTask
    state: str = "queued"  # queued, running, done, failed, cancelled
    stage: str = "start"
    done: int = 0
    total: int = 0
    percent: int = 0
    error: str | None = None
    created: float = field(default_factory=time.time)
    finished: float | None = None
    cancel: threading.Event = field(default_factory=threading.Event)

    def to_dict(self) -> dict:
        d = {"id": self.id, "avatar_id": self.avatar_id, "state": self.state, "stage": self.stage, "stage_text": STAGE_TEXT.get(self.stage, self.stage),
             "done": self.done, "total": self.total, "percent": self.percent, "error": self.error, "sharpen": self.task.sharpen,
             "speed": self.task.speed, "speech_seconds": round(self.task.seconds, 2), "elapsed": round((self.finished or time.time()) - self.created, 1)}
        if self.state == "done":
            d["video_url"] = f"/api/talking/jobs/{self.id}/video"
        return d


class JobQueue:
    """Makes videos one at a time on a background thread. Jobs live in memory: a restart forgets them (their files are removed then)."""

    def __init__(self, engine: TalkingEngine | None, keep: int = 20):
        self.engine = engine
        self.keep = keep  # finished jobs remembered; older ones are forgotten and their files removed
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()
        self._wake = threading.Condition(self._lock)
        self._thread: threading.Thread | None = None

    def problem(self) -> str | None:
        if self.engine is None:
            return "the talking-photo model is not set up (see docs/TALKING_PHOTO.md)"
        return self.engine.problem()

    def busy(self) -> Job | None:
        with self._lock:
            return next((j for j in self._jobs.values() if j.state in ACTIVE), None)

    def submit(self, avatar_id: str, folder: Path, task: RenderTask, job_id: str | None = None) -> Job:
        job = Job(id=job_id or uuid.uuid4().hex, avatar_id=avatar_id, folder=folder, task=task)
        with self._lock:
            self._jobs[job.id] = job
            self._forget_old()
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._loop, name="talking-photo", daemon=True)
                self._thread.start()
            self._wake.notify_all()
        return job

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def remove(self, job_id: str) -> bool:
        """Cancel the job if it is not finished, forget it and delete its files (once the model has let go of them)."""
        with self._lock:
            job = self._jobs.pop(job_id, None)
        if job is None:
            return False
        job.cancel.set()
        if job.state == "queued":
            job.state = "cancelled"
        if job.state != "running":
            shutil.rmtree(job.folder, ignore_errors=True)
        return True  # a running job's files go when its run ends (see _loop)

    def wait(self, job_id: str, timeout: float = 5.0) -> Job | None:
        """For tests: wait until the job is no longer queued or running."""
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            job = self.get(job_id)
            if job is None or job.state not in ACTIVE:
                return job
            time.sleep(0.01)
        return self.get(job_id)

    def _forget_old(self) -> None:
        finished = sorted((j for j in self._jobs.values() if j.state not in ACTIVE), key=lambda j: j.created)
        for j in finished[: max(0, len(finished) - self.keep)]:
            self._jobs.pop(j.id, None)
            shutil.rmtree(j.folder, ignore_errors=True)

    def _next(self) -> Job:
        with self._lock:
            while True:
                queued = sorted((j for j in self._jobs.values() if j.state == "queued"), key=lambda j: j.created)
                if queued:
                    job = queued[0]
                    job.state = "running"
                    return job
                self._wake.wait()

    def _loop(self) -> None:
        while True:
            job = self._next()
            self._run(job)

    def _run(self, job: Job) -> None:
        def report(stage: str, done: int, total: int) -> None:
            job.stage, job.done, job.total = stage, done, total
            job.percent = max(job.percent, percent(stage, done, total, job.task.sharpen))

        started = time.monotonic()
        try:
            if self.engine is None:
                raise TalkingFailed(self.problem() or "not set up")
            facts = self.engine.run(job.task, report, job.cancel)
            job.state, job.percent = "done", 100
            log.info("talking photo %s: made in %.0f s (%s)", job.id, time.monotonic() - started, facts)
        except Cancelled:
            job.state = "cancelled"
        except TalkingFailed as e:
            job.state, job.error = "failed", str(e)
            log.info("talking photo %s: failed after %.0f s: %s", job.id, time.monotonic() - started, e)
        except Exception as e:  # noqa: BLE001 - a bug here must not stop the queue
            job.state, job.error = "failed", f"unexpected error ({type(e).__name__})"
            log.exception("talking photo %s: unexpected error", job.id)
        finally:
            job.finished = time.time()
            shutil.rmtree(job.task.work, ignore_errors=True)
            with self._lock:
                forgotten = job.id not in self._jobs
            if forgotten or job.state == "cancelled":
                shutil.rmtree(job.folder, ignore_errors=True)
