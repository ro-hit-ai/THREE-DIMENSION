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

import numpy as np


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


def _encode_cmd(ffmpeg, video_input, audio, out, crf, size):
    """The final file: H.264 picture (plays in every browser; SadTalker's own file may be MPEG-4 part 2, which Chrome cannot play),
    the photo's size (scaling keeps the sharper detail), the original speech at its full quality (SadTalker's copy is cut to 16 kHz),
    index at the front so the page can play it at once."""
    scale = f"scale={size[0] // 2 * 2}:{size[1] // 2 * 2}:flags=lanczos" if size else "scale=trunc(iw/2)*2:trunc(ih/2)*2"
    return [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", *video_input, "-i", str(audio), "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(crf), "-preset", "medium", "-vf", scale,
            "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", str(out)]


def _check(proc, out, err=b""):
    if proc.returncode != 0 or not Path(out).is_file():
        raise RuntimeError("ffmpeg could not write the video: " + (err or b"").decode("utf-8", "replace")[-300:])


def encode(ffmpeg, video, audio, out, crf, size=None):
    proc = subprocess.run(_encode_cmd(ffmpeg, ["-i", str(video)], audio, out, crf, size), capture_output=True,
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    _check(proc, out, proc.stderr)


def encode_frames(ffmpeg, frames, width, height, fps, audio, out, crf, size=None):
    """Like encode, but the pictures come one by one (RGB arrays of width x height) instead of from a file: nothing in between is
    compressed or kept in memory."""
    raw = ["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(fps), "-i", "-"]
    proc = subprocess.Popen(_encode_cmd(ffmpeg, raw, audio, out, crf, size), stdin=subprocess.PIPE, stderr=subprocess.PIPE,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        for frame in frames:
            proc.stdin.write(np.ascontiguousarray(frame, dtype=np.uint8).tobytes())
    finally:
        proc.stdin.close()
        err = proc.stderr.read()
        proc.wait()
    _check(proc, out, err)


def read_frames(path):
    """The frames of a video as RGB arrays, one at a time."""
    import cv2

    cap = cv2.VideoCapture(str(path))
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                return
            yield cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    finally:
        cap.release()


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
    timings = {}
    mark = [time.monotonic()]

    def lap(name):
        now = time.monotonic()
        timings[name] = round(timings.get(name, 0.0) + now - mark[0], 1)
        mark[0] = now

    import torch

    device = pick_device(task.get("device", "auto"), torch)
    if device is None:
        return {"ok": False, "reason": "TALKING_DEVICE is cuda, but this environment has no working NVIDIA GPU (see docs/TALKING_PHOTO.md)"}
    threads = int(task.get("threads") or 0)
    if device == "cpu" and threads > 0:
        torch.set_num_threads(threads)  # otherwise PyTorch's own choice: one per physical core, which beats one per logical core
    if device == "cuda":
        torch.backends.cudnn.benchmark = True  # every frame has the same size, so the fastest method is worth looking for once
    fast = bool(task.get("fast", True))  # False runs SadTalker's own (slower) steps, kept to compare against
    step = 2 if task.get("speed") == "quick" else 1
    batch = int(task.get("batch_size") or (8 if device == "cuda" else 1))  # on a CPU, batches are no faster (measured)

    os.chdir(root)  # SadTalker finds gfpgan/weights relative to its own folder, and writes some temporary files there
    sys.path.insert(0, str(root))
    sys.path.insert(0, str(Path(__file__).resolve().parent))  # talking_fast.py, next to this file
    from pydub import AudioSegment

    AudioSegment.converter = ffmpeg
    import src.facerender.animate as animate
    import src.facerender.modules.make_animation as make_animation
    import src.generate_batch as generate_batch
    import src.utils.paste_pic as paste_pic
    import src.utils.face_enhancer as face_enhancer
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
    face_enhancer.tqdm = reporter("sharpen")  # its loop over the frames (SadTalker's streaming version fails with this imageio and falls back to it)

    emit(event="progress", stage="load", done=0, total=1)
    paths = init_path(str(checkpoints), str(root / "src" / "config"), size, False, preprocess)
    crop_and_extract = CropAndExtract(paths, device)
    audio_to_coeff = Audio2Coeff(paths, device)
    animate_from_coeff = AnimateFromCoeff(paths, device)
    emit(event="progress", stage="load", done=1, total=1)
    lap("load")

    first_frame_dir = work / "first_frame"
    first_frame_dir.mkdir(parents=True, exist_ok=True)
    emit(event="progress", stage="face", done=0, total=1)
    first_coeff_path, crop_pic_path, crop_info = crop_and_extract.generate(str(photo), str(first_frame_dir), preprocess, source_image_flag=True, pic_size=size)
    if first_coeff_path is None:
        return {"ok": False, "reason": "the model found no face it could use in this photo"}
    emit(event="progress", stage="face", done=1, total=1)
    lap("face")

    still = bool(task.get("still", True))
    data_batch = get_data(first_coeff_path, str(audio), device, None, still=still)
    coeff_path = audio_to_coeff.generate(data_batch, str(work), int(task.get("pose_style", 0)), None)
    data = get_facerender_data(coeff_path, crop_pic_path, first_coeff_path, str(audio), 2 if fast else int(task.get("batch_size") or 2), None, None, None,
                               expression_scale=float(task.get("expression_scale", 1.0)), still_mode=still, preprocess=preprocess, size=size)
    lap("motion")

    parts = None
    if fast:
        import talking_fast

        parts = openvino_parts(talking_fast, animate_from_coeff.generator, checkpoints / "openvino", task.get("openvino", "auto"), device, size)
        original = original_of(animate, "make_animation")

        def drawn(source_image, source_semantics, target_semantics, generator, kp_detector, he_estimator, mapping,
                  yaw_c_seq=None, pitch_c_seq=None, roll_c_seq=None, **kw):
            if yaw_c_seq is not None or pitch_c_seq is not None or roll_c_seq is not None:  # head turns asked for: SadTalker's own way
                return original(source_image, source_semantics, target_semantics, generator, kp_detector, he_estimator, mapping,
                                yaw_c_seq, pitch_c_seq, roll_c_seq, **kw)
            return talking_fast.make_animation_fast(
                source_image, source_semantics, target_semantics, generator, kp_detector, mapping, make_animation.keypoint_transformation,
                frame_count=int(data["frame_num"]), batch=batch, step=step, parts=parts,
                progress=lambda done, total: emit(event="progress", stage="render", done=done, total=total))

        animate.make_animation = drawn
    else:
        animate.make_animation = original_of(animate, "make_animation")
    # The renderer's own steps, then the face put back into the photo. Sharpening is done below, straight into the final file.
    timed = TimedPaste(paste_pic, animate, lap)
    result = animate_from_coeff.generate(data, str(work), str(photo), crop_info, enhancer=None if fast else enhancer, background_enhancer=None,
                                         preprocess=preprocess, img_size=size)
    timed.finish()

    import cv2

    picture = cv2.imread(str(photo))
    photo_size = (picture.shape[1], picture.shape[0]) if picture is not None else None
    crf = int(task.get("crf", 18))
    if fast and enhancer:
        sharpener = talking_fast.Sharpener(str(root / "gfpgan" / "weights" / "GFPGANv1.4.pth"), device, still)
        cap = cv2.VideoCapture(str(result))
        count, width, height = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)), int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        cap.release()
        lap("other")

        def sharpened():
            emit(event="progress", stage="sharpen", done=0, total=count)
            for i, frame in enumerate(read_frames(result), 1):
                yield sharpener(frame)
                if i % max(1, count // 100) == 0 or i == count:
                    emit(event="progress", stage="sharpen", done=i, total=count)

        encode_frames(ffmpeg, sharpened(), width, height, 25, audio, out, crf, photo_size)
        lap("sharpen")
        emit(event="progress", stage="encode", done=1, total=1)
    else:
        emit(event="progress", stage="encode", done=0, total=1)
        encode(ffmpeg, result, audio, out, crf, photo_size)
        emit(event="progress", stage="encode", done=1, total=1)
        lap("encode")
    return {"ok": True, "device": device + (f" + OpenVINO {parts.device}" if parts else ""), "seconds": round(time.monotonic() - started, 1),
            "fast": fast, "speed": "quick" if step == 2 else "normal", "timings": timings}


def openvino_parts(talking_fast, generator, cache, mode, device, size):
    """Intel's OpenVINO for the renderer's heaviest parts, when it is installed (setup_talking.py --openvino) and the video is made on the CPU.
    mode: auto (use it when installed), off, gpu (on Intel graphics; not tested). Anything going wrong means PyTorch, as before."""
    if mode == "off" or device != "cpu":
        return None
    try:
        import openvino  # noqa: F401
    except ImportError:
        return None
    try:
        parts = talking_fast.OpenVinoParts(generator, cache, "GPU" if mode == "gpu" else "CPU")
        s = size // 4
        dm = generator.dense_motion_network
        parts.compiled("decoder", torch_zeros(1, generator.fourth.out_channels, s, s))
        parts.compiled("motion", torch_zeros(1, (dm.num_kp + 1) * (dm.compress.out_channels + 1), generator.reshape_depth, s, s))
        return parts
    except Exception:  # noqa: BLE001 - an OpenVINO problem must not stop the video
        traceback.print_exc()
        return None


def torch_zeros(*shape):
    import torch

    return torch.zeros(*shape)


def pick_device(wanted, torch):
    """cuda when asked for or (auto) when PyTorch sees an NVIDIA GPU, else cpu; None when cuda is asked for and there is none."""
    has_cuda = bool(torch.cuda.is_available())
    if wanted == "cuda":
        return "cuda" if has_cuda else None
    if wanted == "cpu":
        return "cpu"
    return "cuda" if has_cuda else "cpu"


def original_of(module, name):
    """SadTalker's own function, also when an earlier run in this process (the retry on the CPU) has put a wrapper in its place."""
    key = "_sadtalker_" + name
    if not hasattr(module, key):
        setattr(module, key, getattr(module, name))
    return getattr(module, key)


def out_of_gpu_memory(e: BaseException) -> bool:
    return "out of memory" in str(e).lower() and ("cuda" in str(e).lower() or type(e).__name__ == "OutOfMemoryError")


class TimedPaste:
    """Splits the time SadTalker's generate() takes into drawing the frames and putting the face back (and, the slow way, sharpening),
    by noting when its paste and enhancer steps start."""

    def __init__(self, paste_pic, animate, lap):
        self.lap = lap
        original_paste, original_list = original_of(animate, "paste_pic"), original_of(animate, "enhancer_list")

        def paste(*a, **k):
            lap("render")
            outcome = original_paste(*a, **k)
            lap("paste")
            return outcome

        def enhance(*a, **k):
            lap("other")
            outcome = original_list(*a, **k)
            lap("sharpen")
            return outcome

        animate.paste_pic, animate.enhancer_list = paste, enhance

    def finish(self):
        self.lap("other")


def main():
    global EVENTS
    EVENTS = os.fdopen(os.dup(1), "w", buffering=1, encoding="utf-8")
    os.dup2(2, 1)  # whatever SadTalker, its libraries and the programs they start print goes to stderr, never into the events
    sys.stdout = sys.stderr
    try:
        task = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
        try:
            outcome = run(task)
        except Exception as e:  # noqa: BLE001
            if not (out_of_gpu_memory(e) and task.get("device", "auto") == "auto"):
                raise
            traceback.print_exc()  # the graphics card has too little memory for this: start again on the CPU
            import torch

            torch.cuda.empty_cache()
            shutil.rmtree(Path(task["work_dir"]), ignore_errors=True)
            outcome = run({**task, "device": "cpu"})
            outcome["note"] = "the graphics card ran out of memory, so this video was made on the CPU (lower TALKING_BATCH, or set TALKING_DEVICE=cpu)"
    except Exception as e:  # noqa: BLE001 - every failure becomes a reason for the backend
        traceback.print_exc()
        outcome = {"ok": False, "reason": f"the model stopped with an error ({type(e).__name__}: {str(e)[:200]})"}
    emit(event="done", **outcome)


if __name__ == "__main__":
    main()
