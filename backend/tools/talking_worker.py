"""Talking-photo worker. Runs in its OWN virtual environment (the one set up by scripts/setup_talking.py), never in the project's venv.

    <that venv>/python backend/tools/talking_worker.py <task.json>

Makes a video of the photo speaking the audio with SadTalker (github.com/OpenTalker/SadTalker, Apache-2.0): the model moves the face
in the photo itself, so every frame is made from the photo's own pixels. task.json says where the photo, the audio, the SadTalker
folder and the result go (see app/talking.py, RenderTask.to_worker). Everything stays on this computer: the worker refuses every network
connection, so a missing model file is an error and never a download.

stdout carries only JSON lines for the backend:
    {"event": "progress", "stage": "render", "done": 40, "total": 250}
    {"event": "done", "ok": true, "device": "cpu", "seconds": 412.3}
    {"event": "done", "ok": false, "reason": "..."}
Everything SadTalker and its libraries print goes to stderr. The worker imports nothing from the app.
"""
import json
import os
import shutil
import socket
import subprocess
import sys
import time
import traceback
from pathlib import Path


def _no_network(*_a, **_k):
    raise OSError("the talking-photo worker does not use the network")


socket.socket.connect = _no_network  # defence in depth: a missing model fails loudly instead of being fetched from the internet
socket.getaddrinfo = _no_network

EVENTS = None  # the real stdout; set up in main() before SadTalker is imported


def emit(**event):
    EVENTS.write(json.dumps(event) + "\n")
    EVENTS.flush()


def reporter(stage):
    """A stand-in for tqdm that reports how far a stage has got (at most about 100 lines a stage)."""

    def tq(iterable=None, *_a, total=None, **_k):
        items = list(iterable) if iterable is not None and not hasattr(iterable, "__len__") else iterable
        count = len(items) if items is not None else (total or 0)
        step = max(1, -(-count // 100))  # at most 100 steps, rounded up
        emit(event="progress", stage=stage, done=0, total=count)
        for i, x in enumerate(items or [], 1):
            yield x
            if i % step == 0 or i == count:
                emit(event="progress", stage=stage, done=i, total=count)

    return tq


def counted(stage, frames):
    """Wraps the face enhancer's frames so that its progress is reported too."""
    count = len(frames) if hasattr(frames, "__len__") else 0

    class Counted:
        def __len__(self):
            return count

        def __iter__(self):
            return iter(reporter(stage)(frames, total=count))

    return Counted()


def find_ffmpeg():
    """ffmpeg on PATH, or the copy that comes with imageio-ffmpeg. SadTalker calls it as "ffmpeg" through the shell, so a copy with that
    name is put in a folder inside the worker's environment and that folder goes first on PATH."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    import imageio_ffmpeg

    exe = Path(imageio_ffmpeg.get_ffmpeg_exe())
    folder = Path(sys.prefix) / "ffmpeg-bin"
    target = folder / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg")
    if not target.is_file():
        folder.mkdir(parents=True, exist_ok=True)
        shutil.copy2(exe, target)
    os.environ["PATH"] = str(folder) + os.pathsep + os.environ.get("PATH", "")
    return str(target)


def encode(ffmpeg, video, audio, out, crf):
    """The final file: H.264 picture (plays in every browser; SadTalker's own file may be MPEG-4 part 2, which Chrome cannot play),
    the original speech at its full quality (SadTalker's copy is cut to 16 kHz), index at the front so the page can play it at once."""
    cmd = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-i", str(video), "-i", str(audio), "-map", "0:v:0", "-map", "1:a:0",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(crf), "-preset", "medium", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
           "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", str(out)]
    proc = subprocess.run(cmd, capture_output=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if proc.returncode != 0 or not Path(out).is_file():
        raise RuntimeError("ffmpeg could not write the video: " + proc.stderr.decode("utf-8", "replace")[-300:])


def run(task):
    started = time.monotonic()
    root = Path(task["sadtalker_dir"]).resolve()
    work = Path(task["work_dir"]).resolve()
    photo, audio, out = Path(task["photo"]).resolve(), Path(task["audio"]).resolve(), Path(task["out"]).resolve()
    size = int(task.get("size", 256))
    preprocess = task.get("preprocess", "full")
    enhancer = "gfpgan" if task.get("sharpen") else None
    checkpoints = root / "checkpoints"
    needed = [checkpoints / f"SadTalker_V0.0.2_{size}.safetensors",
              checkpoints / ("mapping_00109-model.pth.tar" if "full" in preprocess else "mapping_00229-model.pth.tar"),
              root / "gfpgan" / "weights" / "alignment_WFLW_4HG.pth", root / "gfpgan" / "weights" / "detection_Resnet50_Final.pth"]
    if enhancer:
        needed += [root / "gfpgan" / "weights" / "GFPGANv1.4.pth", root / "gfpgan" / "weights" / "parsing_parsenet.pth"]
    missing = [p.name for p in needed if not p.is_file()]
    if not (root / "src").is_dir() or missing:
        return {"ok": False, "reason": "the model is not set up completely (missing: " + (", ".join(missing) or "the SadTalker code") + "). Run backend/scripts/setup_talking.py again."}

    ffmpeg = find_ffmpeg()
    import torch

    device = task.get("device", "auto")
    if device == "auto":
        device = "cuda" if torch.cuda.is_available() else "cpu"
    elif device == "cuda" and not torch.cuda.is_available():
        return {"ok": False, "reason": "TALKING_DEVICE is cuda, but this environment has no working NVIDIA GPU"}
    if device == "cpu":
        torch.set_num_threads(max(1, os.cpu_count() or 1))

    os.chdir(root)  # SadTalker finds gfpgan/weights relative to its own folder, and writes some temporary files there
    sys.path.insert(0, str(root))
    from pydub import AudioSegment

    AudioSegment.converter = ffmpeg
    import src.facerender.animate as animate
    import src.facerender.modules.make_animation as make_animation
    import src.generate_batch as generate_batch
    import src.utils.paste_pic as paste_pic
    import src.utils.preprocess as preprocess_mod
    from src.facerender.animate import AnimateFromCoeff
    from src.generate_batch import get_data
    from src.generate_facerender_batch import get_facerender_data
    from src.test_audio2coeff import Audio2Coeff
    from src.utils.init_path import init_path
    from src.utils.preprocess import CropAndExtract

    preprocess_mod.tqdm = reporter("face")
    generate_batch.tqdm = reporter("motion")
    make_animation.tqdm = reporter("render")
    paste_pic.tqdm = reporter("paste")
    with_len, as_list = animate.enhancer_generator_with_len, animate.enhancer_list
    animate.enhancer_generator_with_len = lambda images, **k: counted("sharpen", with_len(images, **k))
    animate.enhancer_list = lambda images, **k: list(counted("sharpen", as_list(images, **k)))

    emit(event="progress", stage="load", done=0, total=1)
    paths = init_path(str(checkpoints), str(root / "src" / "config"), size, False, preprocess)
    crop_and_extract = CropAndExtract(paths, device)
    audio_to_coeff = Audio2Coeff(paths, device)
    animate_from_coeff = AnimateFromCoeff(paths, device)
    emit(event="progress", stage="load", done=1, total=1)

    first_frame_dir = work / "first_frame"
    first_frame_dir.mkdir(parents=True, exist_ok=True)
    emit(event="progress", stage="face", done=0, total=1)
    first_coeff_path, crop_pic_path, crop_info = crop_and_extract.generate(str(photo), str(first_frame_dir), preprocess, source_image_flag=True, pic_size=size)
    if first_coeff_path is None:
        return {"ok": False, "reason": "the model found no face it could use in this photo"}
    emit(event="progress", stage="face", done=1, total=1)

    still = bool(task.get("still", True))
    batch = get_data(first_coeff_path, str(audio), device, None, still=still)
    coeff_path = audio_to_coeff.generate(batch, str(work), int(task.get("pose_style", 0)), None)
    data = get_facerender_data(coeff_path, crop_pic_path, first_coeff_path, str(audio), int(task.get("batch_size", 2)), None, None, None,
                               expression_scale=float(task.get("expression_scale", 1.0)), still_mode=still, preprocess=preprocess, size=size)
    result = animate_from_coeff.generate(data, str(work), str(photo), crop_info, enhancer=enhancer, background_enhancer=None,
                                         preprocess=preprocess, img_size=size)

    emit(event="progress", stage="encode", done=0, total=1)
    encode(ffmpeg, result, audio, out, int(task.get("crf", 18)))
    emit(event="progress", stage="encode", done=1, total=1)
    return {"ok": True, "device": device, "seconds": round(time.monotonic() - started, 1)}


def main():
    global EVENTS
    EVENTS = os.fdopen(os.dup(1), "w", buffering=1, encoding="utf-8")
    os.dup2(2, 1)  # whatever SadTalker, its libraries and the programs they start print goes to stderr, never into the events
    sys.stdout = sys.stderr
    try:
        task = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
        outcome = run(task)
    except Exception as e:  # noqa: BLE001 - every failure becomes a reason for the backend
        traceback.print_exc()
        outcome = {"ok": False, "reason": f"the model stopped with an error ({type(e).__name__}: {str(e)[:200]})"}
    emit(event="done", **outcome)


if __name__ == "__main__":
    main()
