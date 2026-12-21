#!/usr/bin/env bash
# Sets up everything the 3D head build needs, once, on a Linux computer with an NVIDIA GPU (Google Colab, Kaggle, a rented GPU,
# or Linux/WSL at home). Nothing here runs on a computer without an NVIDIA GPU. See docs/HEAD_3D.md.
#
#   FLAME_DIR=/path/to/flame/files bash gpu/setup_env.sh
#
# FLAME_DIR must hold the FLAME files you downloaded yourself from https://flame.is.tue.mpg.de after signing up and accepting
# its licence (they cannot be shared, so they are not in this repository):
#   flame2023.pkl  (or flame2023_Open.pkl, the CC-BY-4.0 version; untested here)  and  FLAME_masks.pkl
#
# What it installs, in its own folder ($WORK, default ~/head3d), never into the system Python:
#   micromamba (a small conda) -> Python 3.10, the CUDA 12.1 compiler, PyTorch 2.2.0
#   VHAP (face tracking) and GaussianAvatars (the head), at the commits below, with their compiled parts
# Downloads: roughly 6 to 8 GB in all. Time: 30 to 60 minutes, mostly compiling.
set -euo pipefail

WORK="${WORK:-$HOME/head3d}"
FLAME_DIR="${FLAME_DIR:?Set FLAME_DIR to the folder with flame2023.pkl (or flame2023_Open.pkl) and FLAME_masks.pkl}"
VHAP_COMMIT=6e1e770e221d3c3d24498719308d21bd9e6e4c27          # 2026-08-24
GA_COMMIT=29b0021308d45c6dce0b522044a4893e189c7a23            # 2026-02-11
MAMBA_VERSION=2.0.5-0

log() { printf '\n== %s ==\n' "$*"; }

command -v nvidia-smi >/dev/null || { echo "No NVIDIA GPU found (nvidia-smi is missing). This step needs one." >&2; exit 1; }
nvidia-smi --query-gpu=name,memory.total,compute_cap --format=csv
CAP="$(nvidia-smi --query-gpu=compute_cap --format=csv,noheader | head -1 | tr -d ' ')"
export TORCH_CUDA_ARCH_LIST="${TORCH_CUDA_ARCH_LIST:-$CAP}"   # compile only for this GPU: much faster
VRAM_MB="$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | head -1 | tr -d ' ')"
if [ "$VRAM_MB" -lt 11000 ]; then echo "Warning: this GPU has ${VRAM_MB} MB; GaussianAvatars was made on 11 GB cards." >&2; fi

FLAME_PKL=""
for f in flame2023.pkl flame2023_Open.pkl; do [ -f "$FLAME_DIR/$f" ] && { FLAME_PKL="$FLAME_DIR/$f"; break; }; done
[ -n "$FLAME_PKL" ] || { echo "No flame2023.pkl or flame2023_Open.pkl in $FLAME_DIR" >&2; exit 1; }
[ -f "$FLAME_DIR/FLAME_masks.pkl" ] || { echo "No FLAME_masks.pkl in $FLAME_DIR" >&2; exit 1; }

mkdir -p "$WORK"
cd "$WORK"

log "micromamba"
if [ ! -x "$WORK/bin/micromamba" ]; then
  curl -fsSL "https://github.com/mamba-org/micromamba-releases/releases/download/${MAMBA_VERSION}/micromamba-linux-64" -o "$WORK/bin/micromamba" --create-dirs
  chmod +x "$WORK/bin/micromamba"
fi
export MAMBA_ROOT_PREFIX="$WORK/mamba"
MM="$WORK/bin/micromamba"
ENV="$MAMBA_ROOT_PREFIX/envs/head3d"

log "Python 3.10, CUDA 12.1 compiler, dlib"
if [ ! -x "$ENV/bin/python" ]; then
  "$MM" create -y -n head3d -c conda-forge -c "nvidia/label/cuda-12.1.1" python=3.10 cuda-toolkit ninja cmake "gxx<13" dlib ffmpeg
fi
[ -e "$ENV/lib64" ] || ln -s "$ENV/lib" "$ENV/lib64"   # "cannot find -lcudart" otherwise
export CUDA_HOME="$ENV" PATH="$ENV/bin:$PATH"
PY="$ENV/bin/python"
PIP=("$PY" -m pip install --no-cache-dir)
printf 'numpy==1.22.3\ntorch==2.2.0\ntorchvision==0.17.0\n' > constraints.txt  # the versions VHAP and GaussianAvatars were made with

log "PyTorch 2.2.0 (CUDA 12.1)"
"$PY" -c "import torch, sys; sys.exit(0 if torch.__version__.startswith('2.2.0') else 1)" 2>/dev/null \
  || "${PIP[@]}" torch==2.2.0 torchvision==0.17.0 --index-url https://download.pytorch.org/whl/cu121
"$PY" -c "import torch; assert torch.cuda.is_available(), 'PyTorch cannot see the GPU'; print('torch', torch.__version__, torch.cuda.get_device_name(0))"

log "PyTorch3D"
if ! "$PY" -c "import pytorch3d" 2>/dev/null; then
  # a ready-made wheel when one exists for this combination, otherwise compile it (slow: 15 to 30 minutes)
  "${PIP[@]}" -c constraints.txt fvcore iopath
  "${PIP[@]}" -c constraints.txt --no-index --find-links https://dl.fbaipublicfiles.com/pytorch3d/packaging/wheels/py310_cu121_pyt220/download.html pytorch3d \
    || FORCE_CUDA=1 "${PIP[@]}" -c constraints.txt --no-build-isolation "git+https://github.com/facebookresearch/pytorch3d.git@v0.7.6"
fi

log "VHAP (face tracking)"
if [ ! -d VHAP/.git ]; then git clone https://github.com/ShenhanQian/VHAP.git; fi
git -C VHAP fetch -q origin "$VHAP_COMMIT" 2>/dev/null || true
git -C VHAP checkout -q "$VHAP_COMMIT"
# VHAP lists PyTorch3D and dlib as pip packages built from source; both are already here (above), so its own list is installed
# by hand without them. The constraints keep numpy, torch and torchvision at the tested versions while pip picks the rest.
"${PIP[@]}" -c constraints.txt tyro pyyaml matplotlib==3.8.0 scipy pillow opencv-python ffmpeg-python colour-science tensorboard \
  chumpy trimesh pandas gdown face-alignment dearpygui joblib \
  "nvdiffrast @ git+https://github.com/ShenhanQian/nvdiffrast@backface-culling" \
  "BackgroundMattingV2 @ git+https://github.com/ShenhanQian/BackgroundMattingV2" \
  "STAR @ git+https://github.com/ShenhanQian/STAR/"
"${PIP[@]}" --no-deps -e ./VHAP
mkdir -p VHAP/asset/flame
cp "$FLAME_PKL" VHAP/asset/flame/flame2023.pkl
cp "$FLAME_DIR/FLAME_masks.pkl" VHAP/asset/flame/FLAME_masks.pkl

log "GaussianAvatars"
if [ ! -d GaussianAvatars/.git ]; then git clone https://github.com/ShenhanQian/GaussianAvatars.git; fi
git -C GaussianAvatars fetch -q origin "$GA_COMMIT" 2>/dev/null || true
git -C GaussianAvatars checkout -q "$GA_COMMIT"
git -C GaussianAvatars submodule update --init --recursive
grep -v -E '^(numpy|submodules/|git\+https://github.com/NVlabs/nvdiffrast)' GaussianAvatars/requirements.txt > ga-requirements.txt
"${PIP[@]}" -c constraints.txt -r ga-requirements.txt
"${PIP[@]}" -c constraints.txt --no-build-isolation ./GaussianAvatars/submodules/diff-gaussian-rasterization ./GaussianAvatars/submodules/simple-knn
mkdir -p GaussianAvatars/flame_model/assets/flame
cp "$FLAME_PKL" GaussianAvatars/flame_model/assets/flame/flame2023.pkl
cp "$FLAME_DIR/FLAME_masks.pkl" GaussianAvatars/flame_model/assets/flame/FLAME_masks.pkl

log "Check"
"$PY" - <<'EOF'
import numpy, torch, nvdiffrast.torch, diff_gaussian_rasterization, simple_knn, pytorch3d, vhap  # noqa: F401
print("numpy", numpy.__version__, "| torch", torch.__version__, "| CUDA", torch.version.cuda, "| all parts import")
EOF
echo "$PY" > "$WORK/python-path.txt"
log "Ready. Next: bash gpu/build_head.sh /path/to/video.mp4"
