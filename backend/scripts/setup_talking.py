"""Optional: sets up the talking photo (SadTalker) in its OWN virtual environment, outside the project's. See docs/TALKING_PHOTO.md.

Run it yourself when you want the feature; nothing in the app runs it. It says what it will download and asks before it starts.
Use Python 3.10 or 3.11 (the model's libraries do not support newer ones yet):

    py -3.10 backend\\scripts\\setup_talking.py                     (Windows; or .\\backend\\scripts\\setup_talking.ps1, which keeps temp files on D:)
    python3.10 backend/scripts/setup_talking.py --root ~/avatar_tools  (Linux, macOS)

    (no flag)    looks for an NVIDIA graphics card (with nvidia-smi): with one whose driver is new enough, PyTorch for NVIDIA (CUDA 12.1),
                 otherwise the small CPU-only PyTorch. It says which before it asks.
    --gpu        PyTorch for an NVIDIA graphics card even when none is found (for example to move the folder to another computer)
    --cpu        the CPU-only PyTorch even when a card is found (about 2.5 GB less to download)
    --sharpen    also the face enhancer (GFPGAN), for the "Sharper face" option
    --openvino   also Intel's OpenVINO (about 61 MB): on a computer without an NVIDIA card it draws the frames about 20% faster, same pictures
    --size512    also the 512-pixel model (sharper, about four times slower)
    --yes        do not ask

Every model file is checked against its SHA-256 before it is used, and a file that does not match is deleted.
Uses only the standard library, so it runs with any Python of the right version.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

SADTALKER_COMMIT = "cd4c0465ae0b54a6f85af57f5c65fec9fe23e7f8"  # OpenTalker/SadTalker main, checked 2026-12-21
SADTALKER_ZIP = f"https://github.com/OpenTalker/SadTalker/archive/{SADTALKER_COMMIT}.zip"
REL = "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/"
FACEXLIB = "https://github.com/xinntao/facexlib/releases/download/"

# (where in the SadTalker folder, url, bytes, sha256). Sizes and hashes measured on 2026-12-21.
MODELS = {
    "base": [
        ("checkpoints/SadTalker_V0.0.2_256.safetensors", REL + "SadTalker_V0.0.2_256.safetensors", 725066984,
         "c211f5d6de003516bf1bbda9f47049a4c9c99133b1ab565c6961e5af16477bff"),
        ("checkpoints/mapping_00109-model.pth.tar", REL + "mapping_00109-model.pth.tar", 155779231,
         "84a8642468a3fcfdd9ab6be955267043116c2bec2284686a5262f1eaf017f64c"),
        ("gfpgan/weights/alignment_WFLW_4HG.pth", FACEXLIB + "v0.1.0/alignment_WFLW_4HG.pth", 193670248,
         "bbfd137307a4c7debd5c283b9b0ce539466cee417ac0a155e184d857f9f2899c"),
        ("gfpgan/weights/detection_Resnet50_Final.pth", FACEXLIB + "v0.1.0/detection_Resnet50_Final.pth", 109497761,
         "6d1de9c2944f2ccddca5f5e010ea5ae64a39845a86311af6fdf30841b0a5a16d"),
    ],
    "sharpen": [
        ("gfpgan/weights/GFPGANv1.4.pth", "https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth", 348632874,
         "e2cd4703ab14f4d01fd1383a8a8b266f9a5833dacee8e6a79d3bf21a1b6be5ad"),
        ("gfpgan/weights/parsing_parsenet.pth", FACEXLIB + "v0.2.2/parsing_parsenet.pth", 85331193,
         "3d558d8d0e42c20224f13cf5a29c79eba2d59913419f945545d8cf7b72920de2"),
    ],
    "size512": [
        ("checkpoints/SadTalker_V0.0.2_512.safetensors", REL + "SadTalker_V0.0.2_512.safetensors", 725066984,
         "0e063f7ff5258240bdb0f7690783a7b1374e6a4a81ce8fa33456f4cd49694340"),
    ],
}

OPENVINO = "openvino==2026.5.1"  # tested with the rest on 2026-12-22 (Python 3.11, Linux, CPU)
OPENVINO_MB = 61
TORCH = ["torch==2.1.2", "torchvision==0.16.2"]  # torchvision 0.17 removed a module that basicsr (under gfpgan) still imports
PACKAGES = [  # tested together on 2026-12-21 (Python 3.11, Linux, CPU). SadTalker needs numpy below 1.24; scikit-image 0.21 needs imageio 2.27 or newer
    "numpy==1.23.5", "scipy==1.10.1", "scikit-image==0.21.0", "librosa==0.9.2", "resampy==0.4.2", "numba==0.57.1",
    "kornia==0.6.8", "yacs==0.1.8", "pyyaml", "tqdm", "imageio==2.31.6", "imageio-ffmpeg==0.4.9", "pydub==0.25.1", "safetensors",
    "facexlib==0.3.0", "gfpgan==1.3.8", "opencv-python==4.8.1.78", "joblib",
]
PIP_ESTIMATE_MB = {"cpu": 450, "gpu": 2900}  # rough download of the packages (PyTorch is most of it)
# PyTorch's CUDA 12.1 build needs at least this NVIDIA driver (NVIDIA's CUDA 12 release notes, minor version compatibility)
MIN_DRIVER = {"nt": (527, 41), "posix": (525, 60)}


def find_nvidia(run=subprocess.run) -> tuple[str, str] | None:
    """The first NVIDIA graphics card's name and driver version, from nvidia-smi (installed with NVIDIA's driver), or None."""
    exe = shutil.which("nvidia-smi")
    if not exe:
        return None
    try:
        out = run([exe, "--query-gpu=name,driver_version", "--format=csv,noheader"], capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.SubprocessError):
        return None
    lines = [ln.strip() for ln in (out.stdout or "").splitlines() if ln.strip()] if out.returncode == 0 else []
    if not lines or "," not in lines[0]:
        return None
    name, driver = (p.strip() for p in lines[0].rsplit(",", 1))
    return name, driver


def driver_ok(driver: str, system: str = os.name) -> bool:
    try:
        have = tuple(int(x) for x in driver.split(".")[:2])
    except ValueError:
        return False
    return have >= MIN_DRIVER.get(system, MIN_DRIVER["posix"])


def choose_torch(gpu_flag: bool, cpu_flag: bool, card: tuple[str, str] | None) -> tuple[bool, str]:
    """(use the NVIDIA build?, why) from the flags and the card found."""
    if cpu_flag:
        return False, "CPU only, as asked (--cpu)"
    if gpu_flag:
        return True, "NVIDIA build, as asked (--gpu)"
    if card is None:
        return False, "CPU only: no NVIDIA graphics card found"
    name, driver = card
    if not driver_ok(driver):
        need = ".".join(map(str, MIN_DRIVER.get(os.name, MIN_DRIVER["posix"])))
        return False, f"CPU only: found {name}, but its driver {driver} is older than {need}. Update the NVIDIA driver and run this again for the much faster NVIDIA build"
    return True, f"NVIDIA build: found {name} (driver {driver})"


def mb(n: int) -> str:
    return f"{n / 1e6:,.0f} MB"


def venv_python(venv: Path) -> Path:
    return venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def download(url: str, dest: Path, size: int | None = None, digest: str | None = None) -> None:
    if dest.is_file() and digest and sha256(dest) == digest:
        print(f"  have {dest.name}")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    print(f"  downloading {dest.name}" + (f" ({mb(size)})" if size else ""), flush=True)
    with urllib.request.urlopen(url, timeout=60) as r, open(part, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    if digest and sha256(part) != digest:
        part.unlink()
        raise SystemExit(f"{dest.name} does not match its expected SHA-256, so it was deleted. Nothing was installed from it.")
    part.replace(dest)


def pip(python: Path, *args: str) -> None:
    subprocess.run([str(python), "-m", "pip", "install", "--no-cache-dir", *args], check=True)


def main() -> None:
    home = Path("D:/avatar_tools") if os.name == "nt" else Path.home() / "avatar_tools"
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=home, help=f"folder for the environment and the model (default {home})")
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--cpu", action="store_true")
    ap.add_argument("--sharpen", action="store_true")
    ap.add_argument("--openvino", action="store_true")
    ap.add_argument("--size512", action="store_true")
    ap.add_argument("--yes", action="store_true")
    args = ap.parse_args()

    if sys.version_info[:2] not in ((3, 10), (3, 11)):
        raise SystemExit(f"This needs Python 3.10 or 3.11 (this is {sys.version.split()[0]}). On Windows: py -3.10 {Path(__file__).name}")
    root = args.root.expanduser().resolve()
    venv, sadtalker = root / "talking-venv", root / "SadTalker"
    files = MODELS["base"] + (MODELS["sharpen"] if args.sharpen else []) + (MODELS["size512"] if args.size512 else [])
    model_bytes = sum(f[2] for f in files)
    if args.gpu and args.cpu:
        raise SystemExit("Use --gpu or --cpu, not both.")
    gpu, why = choose_torch(args.gpu, args.cpu, find_nvidia())
    pip_mb = PIP_ESTIMATE_MB["gpu" if gpu else "cpu"] + (OPENVINO_MB if args.openvino else 0)
    print(f"""PyTorch: {why}.
This sets up the talking photo in {root}:
  - a Python environment ({venv}) with PyTorch ({'NVIDIA CUDA 12.1' if gpu else 'CPU only'}) and SadTalker's libraries:
    about {pip_mb:,} MB to download, about {pip_mb * 2.5:,.0f} MB on disk
  - the SadTalker code (OpenTalker/SadTalker at {SADTALKER_COMMIT[:7]}, Apache-2.0): about 40 MB
  - the model files: {mb(model_bytes)} ({len(files)} files, each checked against its SHA-256)
Nothing is changed outside that folder.""")
    if not args.yes and input("Continue? [y/N] ").strip().lower() not in ("y", "yes"):
        raise SystemExit("Nothing was done.")

    root.mkdir(parents=True, exist_ok=True)
    py = venv_python(venv)
    if not py.is_file():
        print("Creating the environment...")
        subprocess.run([sys.executable, "-m", "venv", str(venv)], check=True)
    pip(py, "--upgrade", "pip", "wheel", "setuptools<70")
    pip(py, *TORCH, "--index-url", "https://download.pytorch.org/whl/" + ("cu121" if gpu else "cpu"))
    pip(py, "--no-build-isolation", "basicsr==1.4.2")  # its setup imports torch, so it must see the one installed above
    pip(py, *PACKAGES)
    if args.openvino:
        pip(py, OPENVINO)

    if not (sadtalker / "src").is_dir():
        print("Downloading the SadTalker code...")
        with urllib.request.urlopen(SADTALKER_ZIP, timeout=60) as r:
            data = r.read()
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            top = z.namelist()[0].split("/")[0]
            tmp = root / "_sadtalker_unpack"
            shutil.rmtree(tmp, ignore_errors=True)
            z.extractall(tmp)
        (tmp / top).replace(sadtalker)
        shutil.rmtree(tmp, ignore_errors=True)
    print("Model files:")
    for rel, url, size, digest in files:
        download(url, sadtalker / rel, size, digest)

    check = subprocess.run([str(py), "-c", "import torch, gfpgan, facexlib, librosa, kornia, safetensors; print(torch.__version__, torch.cuda.is_available())"],
                           capture_output=True, text=True)
    if check.returncode != 0:
        print(check.stderr[-1500:])
        raise SystemExit("The environment was made, but its libraries do not load (see above).")
    torch_version, cuda = check.stdout.split()
    print(f"\nReady. PyTorch {torch_version}, NVIDIA GPU {'found: videos are made on it' if cuda == 'True' else 'not found (the CPU will be used)'}.")
    if gpu and cuda != "True":
        print("The NVIDIA build is installed, but PyTorch cannot use the card (an old driver?). Videos are made on the CPU until that is fixed.")
    print("Add these lines to the git-ignored .env at the top of the project, then restart the backend:")
    print(f"TALKING_PYTHON={py}")
    print(f"TALKING_SADTALKER_DIR={sadtalker}")
    if args.size512:
        print("TALKING_SIZE=512")


if __name__ == "__main__":
    main()
