Parked: the project runs on a lightweight machine with no GPU

# M4 feasibility spike: photo to 3D person

Research and measurement only. Nothing was installed or downloaded, and the app is unchanged.
Date of research: 2026-12-16. Sources were official repos, model cards, papers and project pages, read through a web-fetch helper.
**"NV" means "not verified": the pages I read did not state it, or I could not open the source.** Third-party summaries are labelled as such.

## Corrections (later on 2026-12-16)

The LHM repo was re-checked for the runbook, `M4_GPU_TRIAL.md`. Where they differ, the runbook is right:

- **Weights licence:** three official sources conflict. The model card says CC BY-NC 4.0, Hugging Face says cc-by-4.0, and a maintainer says Apache-2.0 (issue #175). SMPL-X, FLAME and Sapiens still block commercial use.
- **Export:** LHM's "mesh" export writes a Gaussian splat `.ply` in T-pose, not a mesh or GLB.
- **Download size:** 18.8 GB of support files plus 2.8 to 6.9 GB of weights.
- **Result size:** about 3 MB for 40,000 splats, far below the 240 MB per million general estimate below.
- **Last commit:** 2026-03-17.
- **Decisions by the owner:** LHM on an RTX 4090 first, PSHuman skipped, own photo only, static result first.

## 1. This machine (measured)

| Item | Result |
|---|---|
| GPU | **No NVIDIA GPU.** Only Intel UHD Graphics (about 1 GB shared). `nvidia-smi` not found |
| CUDA | None. `nvcc` not found, `CUDA_PATH` unset, no toolkit folder |
| CPU / RAM | Core i5-1035G1, 4 cores / 8 threads, 19.8 GB RAM |
| Disk | C: 12.35 GB free of 144 GB. D: 35.94 GB free of 93 GB |
| Software | Python 3.14.4 (system and project venv), Node 24.15.0, npm 11.12.1, git 2.54 |
| PyTorch | Not installed in the project venv or system Python. A bounded search of the user's Python folders, C:\Python* and D: (depth 6) found none. The search is not exhaustive |

**Consequence:** every model below needs an NVIDIA GPU with CUDA. Most need 16 to 24 GB or more of VRAM. This machine cannot run any of them. The one theoretical exception is OpenSplat's CPU mode, which its README calls about 100x slower, and it only does the splat-training step of the photo route. Python 3.14 is also newer than anything these repos support (they pin 3.10 or 3.11), so even on a GPU box the model code would run in its own environment, not in our venv.

## 2. Single-photo models

### Comparison

| Model | Output | Min VRAM / CUDA | Speed | Animatable | Code licence | Weights licence | Activity | Windows |
|---|---|---|---|---|---|---|---|---|
| **LHM** (Alibaba, ICCV 2025) | Animatable 3D Gaussians. Mesh export script exists, format NV | 16 GB GPU (MINI), 18 to 22 GB (500M/1B). Model card lists 24 GB VRAM for every row. Python 3.10, PyTorch 2.3, CUDA 11.8 or 12.1 | README table: 1.4 s (MINI), 2.0 s (500M), 6.6 s (1B). GPU named: NV | Yes, driven by SMPL-X motion | Apache-2.0 | **CC BY-NC 4.0, "cannot be used commercially"** (model card). HF page says cc-by-4.0, which conflicts. Check LICENSE_WEIGHT before relying on it | 2.7k stars, 47 open issues, 22 commits. Last commit date NV. Training code unreleased | README has a Windows section (`install_cu121.bat`). INSTALL.md says "Linux". Issue #151 reports an RTX 5060 Ti install failure |
| **LHM++** (2026) | Gaussian splats from one or more images | "8 views on 8 GB" claimed in the README | Under 0.79 s claimed (GPU NV) | NV | NV | NV | Open-sourced March 2026 | NV |
| **IDOL** (CVPR 2025) | Animatable full-body Gaussians | 24 GB+ recommended. CUDA 11.8, PyTorch 2.3.1, Python 3.10 | "Instantly" (no number) | Yes | MIT | NV. Training data HuGe100K has no-commercial-use terms | 20 open issues. Last commit 2025-08-29 | Linux only. Issues about CUDA mismatch and `simple_knn` build |
| **PSHuman** (CVPR 2025) | **Textured mesh**, full body, SMPL-X-initialised | **Over 40 GB** at 768 px (README). A 512 px model for a 4090 is "being considered", not released. CUDA 12.1 wheels | "Within one minute" (GPU NV) | No | MIT | cc-by-4.0 on HF. SMPL-X files come via ECON/SIFU, licences not checked | **Last commit 2024-12-11**, 22 open issues | Not mentioned. Linux shell commands |
| **GUAVA** (ICCV 2025) | Animatable Gaussian **upper body only** | **6 GB** for inference. CUDA 11.8 | About 0.1 s claimed | Yes, needs a tracked pose from video | Apache-2.0 | NV | Last commit 2025-10-08, 3 commits | Tested on Ubuntu 20.04 only |
| **HumanNOVA** (CVPR 2026, arXiv 2606.02573) | Triplane avatar. Mesh mentioned, format NV | NV. Built for CUDA 12.1 | Under 1 s claimed | NV | **No licence file found** | NV | 66 stars, 6 commits, code released May 2026 | Bash scripts, Windows not mentioned |
| **SAM 3D Body** (Meta, Nov 2025) | Parametric body mesh (MHR), not a textured person | NV. Python 3.11, detectron2 built from a pinned commit | NV | Skeleton parameters exist, export format NV | SAM License | SAM License. Gated on Hugging Face | 3.8k stars | NV |
| **TRELLIS.2** (Microsoft) | PBR textured GLB, generic object | At least 24 GB, CUDA 12.4 | About 17 s at 1024³ on an H100 | No | MIT | MIT | Active | Tested on Linux only |
| **Hunyuan3D-2** (Tencent) | Textured GLB, generic object | 6 GB for shape, 16 GB for shape plus texture | NV | No | Custom licence, **not valid in the EU, UK or South Korea** | Same | Active | README lists Windows. Community bundles exist |

### Notes on each

- **LHM** is the closest match to the goal. It takes one photo and produces an animatable Gaussian person in seconds.
  - Its prior models (SAM2, Sapiens, BiRefNet, YOLOv8, ViTPose, DINOv2, a body-prior tar) must be downloaded as well. No sizes are stated, so the total download is NV. Expect tens of GB. I could not confirm this.
  - The paper and README do not discuss back-view quality, so I could not verify it. See the quality section.
  - The weights licence is the main legal question. CC BY-NC means personal and research use only.
  - SMPL-X's own licence (below) also restricts commercial use.
- **PSHuman** is the only model with a real textured mesh. A mesh is the simplest thing to show in Three.js (GLB). The cost is the 40 GB VRAM requirement, which means an A100 80 GB class card. The repo has had no commits since Dec 2024.
- **GUAVA** is attractive on VRAM but shows only the upper body, and needs a pose-tracking step for animation. It does not meet "full body photo, rotate 360".
- **HumanNOVA** exists and is recent, but licence, VRAM and output details are unstated. It is too uncertain to recommend.
- **SAM 3D Body, TRELLIS.2 and Hunyuan3D-2** are not single-image human avatar models. They are listed only because they are good open projects someone may suggest. TRELLIS and Hunyuan3D do generic objects and will not reliably reconstruct a clothed person's face and hands.
- **SMPL / SMPL-X licence** (read on the official page): academic research only. Commercial use, including "incorporation in a commercial product, use in a commercial service", is prohibited. A commercial licence goes through Meshcapade. LHM, IDOL, PSHuman and GUAVA all depend on it. The MHR licence used by SAM 3D Body was not verified.
- I did not find, and did not search for, newer models beyond the above. The research tool could read named pages but not run open-ended GitHub searches, so a better model may exist that I have not seen.

## 3. Multi-photo / video route (real back)

Method: walk around a person who stands still, take 60 to 150 photos or a video, reconstruct camera poses with COLMAP, train a Gaussian splat or build a mesh.

| Piece | Licence | GPU / Windows | Notes |
|---|---|---|---|
| **COLMAP** (poses) | BSD | Windows binaries exist (GUI and CLI, unsigned). CUDA recommended for the Windows source build. Whether the prebuilt zip includes CUDA: NV. Whether SfM runs CPU-only: not stated | Photo count and runtime: NV |
| **Original 3D Gaussian Splatting** (Inria) | **Non-commercial** | CUDA 7.0+ GPU, 24 GB VRAM for paper quality (~8 GB claimed possible, not achieved per its FAQ). Tested on Windows 10, needs Visual Studio 2019 and CUDA 11.8. Known `cl.exe` build failures | Full paper evaluation took 7 hours on an A6000 |
| **nerfstudio splatfacto** | Apache-2.0 | About 6 GB (`splatfacto`) or 12 GB (`splatfacto-big`) per its docs. Exports `.ply`. Windows: NV | Wants COLMAP points to initialise |
| **gsplat** | Apache-2.0 | CUDA. Pre-built Windows wheels exist for some Python/torch/CUDA combinations. Claims about 4x less memory than the original | Needs PyTorch 2.7+ in v1.6 |
| **OpenSplat** | **AGPL-3.0** | CUDA, ROCm, Metal, or CPU (about 100x slower). Windows build is a long manual chain (VS2022, CUDA 11.8, libtorch). The maintainers sell a prebuilt version | About 2 GB of GPU memory per million Gaussians |
| **Meshroom / AliceVision** | MPL-2.0 | Prebuilt Windows binaries. Whether depth maps need CUDA: NV | Photogrammetry mesh, no splats |
| **2DGS, SuGaR** (mesh from splats) | Non-commercial (Inria text) | SuGaR says its code is not compatible with Windows | SuGaR meshes take about 30 min on one GPU. `.ply` about 500 MB |

Capture reality (my inference, not from a source page): the person must hold still for the whole capture. Hair, loose clothes, shiny fabric and skin are hard cases. COLMAP fails if limbs move between photos. A turntable setup (person on a rotating stool, fixed camera) breaks COLMAP because the background does not move, so a walk-around is needed. No source I read gave a recommended photo count for people. The 60 to 150 figure is my estimate.

Expected result: a real back and real sides, face as good as the photos. Splat quality is high for viewing, but splats are not rigged, so they cannot do our gestures. A person captured this way is a "statue" you can rotate, not an avatar that waves.

## 4. Showing the result in Three.js, and running the job

### Viewing

| Output | How to show it | Notes |
|---|---|---|
| Mesh (GLB) | `GLTFLoader`, already part of Three.js, no extra package | Smallest integration. PSHuman, TRELLIS and Hunyuan3D give this |
| Gaussian splats (`.ply`, `.splat`, `.spz`, `.ksplat`) | **Spark** (`@sparkjsdev/spark`, MIT, plugs into Three.js, actively maintained). The older GaussianSplats3D (MIT) says it is no longer in active development | Needs a new npm package, so I must ask before adding it. File size per person: NV. My unverified estimate is about 240 MB per million Gaussians uncompressed, so `.spz` or `.ksplat` compression would be needed |
| Animated Gaussian (LHM) | No off-the-shelf viewer found. LHM drives splats with SMPL-X inside its own PyTorch code | Practical route is to render pre-baked turntable views or a short video on the GPU box, or export a static splat. Live animation in the browser is a separate research task |

The 360° rotation goal is satisfied by either a GLB or a splat in an orbit-controls viewer.
Our existing joint-based gestures do **not** apply to either output. Neither a Gaussian blob nor a PSHuman mesh has our named joints. Connecting them would need a skinning/rigging step, which none of these single-image tools gives us in GLB form.

### Backend job design (not built)

- `POST /api/bodies` stores the full-body photo (private, `storage/`, as now) and creates a job row in SQLite with status `queued`.
- A **separate worker process**, never inside the web server. It polls the job table, runs the model in its own Python environment (3.10 with CUDA PyTorch) and writes progress to the row: `queued`, `preparing`, `running` with a stage name and percent, `exporting`, `done` or `failed` with a short reason.
- `GET /api/bodies/{id}` returns status and progress. The frontend polls every second or two and shows a bar. On `done`, it loads the GLB or splat from `/api/bodies/{id}/model`.
- Two worker placements:
  1. **Rented GPU box**: the worker runs there and talks to our backend over HTTP, or we copy files by hand for the first trials. Photos leave this machine. That conflicts with "photos are private" unless the user accepts it for rented hardware, and we must delete files from the box afterwards. Needs a decision from the owner.
  2. **Local worker**: only possible with an NVIDIA GPU. Not possible today.
- Progress from the models themselves is thin. LHM and PSHuman print no standard progress. Stage-level progress (a few steps) is realistic. Per-percent progress is not.

## 5. Recommendation

### Primary route for this machine: rent a GPU, run a single-photo model, show the result in Three.js

The machine has no usable GPU, so nothing runs locally. Of the single-photo models:

1. **Try LHM-MINI or 500M first** on a rented RTX 4090 (24 GB). It is the best fit: full body, animatable, seconds per person, 16 to 18 GB. Export a static splat or mesh, view with Spark. Check the weights licence first (CC BY-NC means fine for a personal project, not for selling).
2. **Try PSHuman in the same rental day if a mesh is wanted**: it needs an 80 GB A100.

Listed RunPod prices (page dated 2026-12-11): RTX 4090 24 GB $0.89/h, L40S 48 GB $1.09/h, A100 80 GB $2.09 to $2.19/h, billed per second. Storage $0.10 per GB-month while running, $0.20 idle, network volume $0.09 to $0.14. Egress: not found. Vast.ai prices could not be read (the page loads prices with JavaScript), so they are NV.

Rough budget (my arithmetic from those prices, assuming no failed installs):
- A 4 to 6 hour trial on a 4090: about $3.60 to $5.40.
- The same on an A100 80 GB: about $8.40 to $13.
- A whole 24 hours would be about $21 (4090) or $50 (A100). Set up the environment once on a network volume and shut the pod down between sessions.
- Plan for the first session to be mostly installation. Pinned old versions (Python 3.10, PyTorch 2.3, `diff-gaussian-rasterization`, PyTorch3D builds) fail often. Several repos have open issues about exactly that.

### Fallback routes

- **Real back needed, willing to take 60+ photos:** photos, COLMAP, then **nerfstudio splatfacto / gsplat (Apache-2.0)** on a rented 24 GB card, view with Spark. Avoid the original Inria code if the project could ever be commercial. Result is a rotatable static capture, not a gesturing avatar.
- **No rental at all:** keep the M2 stylised avatar. Improving it (better hair, a stylised body from measurements) costs nothing and runs on this laptop.

### Honest expected quality

- **Front:** good for LHM and PSHuman when the photo is a clean, full-body, front-facing shot with a plain background.
- **Back:** invented. A single photo contains no information about the back, so every single-image model fills it in from training data. Expect the right colours carried around, and plausible but generic back details. I could not find a statement of back accuracy in any README, and I have not seen a result. Treat this as a hard limit.
- **Face:** a full-body photo gives a small face (often 60 to 150 px wide). The Gaussian and mesh outputs will look soft and not clearly like the person. Hands and fingers are typically poor. Our own M2 face-photo patch will probably look more like the person than any of these. The fair expectation is "recognisable silhouette and clothes, soft face". I did not run any model, so this is a prediction from how the methods work, not a measurement.
- **Rotation 360°:** works for all outputs. Animation only works for LHM-style outputs inside their own code, not in our current rig.

### Open questions for the owner

1. Is it acceptable to send photos to a rented GPU machine, given the "photos are private" rule? (It is not a hosted AI API, but the file leaves this PC.)
2. Is the goal personal use only? That decides whether the CC BY-NC weights and SMPL-X licences matter.
3. Static rotation (splat or mesh) enough, or must the 3D person also gesture and speak? The latter has no ready path with these outputs.
4. Which first trial: LHM on a 4090 (cheapest) or also PSHuman on an A100?

## 6. What was not verified

- LHM total download size, GPU used for its timings, last commit date, and whether it exports GLB/PLY.
- Any measured back or face quality (no model was run).
- Weights licences for IDOL, GUAVA, HumanNOVA, SAM 3D Body (MHR).
- Vast.ai prices, RunPod egress fees, rental availability on a given day.
- COLMAP prebuilt-Windows CUDA support, Meshroom CUDA need, nerfstudio on Windows.
- Per-person splat file sizes. The 240 MB per million Gaussians figure is my estimate.
- Any model newer than those listed.
