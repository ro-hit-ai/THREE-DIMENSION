# Third-party software and assets

What this project uses that it did not write, and under which licence. Licences were read from the files in this repository or from the installed packages' own
metadata (versions as tested); nothing here is legal advice. Where something is not confirmed, it says so.

## Included in the repository

| What | Where | Licence | Notes |
|---|---|---|---|
| Microsoft Rocketbox "Male_Adult_08" (mesh, skeleton, textures; converted by `frontend/tools/`) | `frontend/public/models/male08/` | MIT, Copyright (c) 2020 Microsoft | The licence text is kept next to the model, as the licence requires: [LICENSE.md](frontend/public/models/male08/LICENSE.md). Source: github.com/microsoft/Microsoft-Rocketbox, commit `0943055d...`, see [docs/MALE_BODY.md](docs/MALE_BODY.md). The licence covers copyright; it does not say whether the avatar's face is based on a real person. |
| Microsoft Rocketbox "Female_Adult_01" (mesh, skeleton, textures; converted by `frontend/tools/`) | `frontend/public/models/female01/` | MIT, Copyright (c) 2020 Microsoft | Licence text next to the model: [LICENSE.md](frontend/public/models/female01/LICENSE.md). Same source and commit as above, see [docs/FEMALE_BODY.md](docs/FEMALE_BODY.md). The licence does not say whether the avatar's face is based on a real person. |
| ICT-FaceKit face model (identity and expression shapes, converted by `frontend/tools/build-face-model.py`) | `frontend/public/models/face-model/` | MIT, Copyright (c) 2020 USC Institute for Creative Technologies | Licence text next to the files: [LICENSE-ICT-FaceKit.txt](frontend/public/models/face-model/LICENSE-ICT-FaceKit.txt). Source: github.com/ICT-VGL/ICT-FaceKit, commit `da5f95a`. See [docs/FACE_MODEL.md](docs/FACE_MODEL.md). |
| MediaPipe canonical face mesh (where its 468 points sit; used to build the face model) | `frontend/public/models/face-model/` (derived) | Apache-2.0 (Google) | Also Magic Mirror's canonical face (`frontend/src/tryon/faceCanon.js`, read from this file by `tools/make-face-canon.mjs`). Licence text: [LICENSE-MediaPipe.txt](frontend/public/models/face-model/LICENSE-MediaPipe.txt). Source: google-ai-edge/mediapipe, `mediapipe/modules/face_geometry/data/canonical_face_model.obj`. |
| MediaPipe Face Landmarker model (`face_landmarker.task`: face detector, face mesh and blendshapes; for mirror mode) | `frontend/public/models/face-tracker/` | Apache-2.0 (Google) | Licence text: [LICENSE-MediaPipe.txt](frontend/public/models/face-tracker/LICENSE-MediaPipe.txt). Source and checksum: [README.md](frontend/public/models/face-tracker/README.md). The licence is the one Google's model card states (linked from Google's Face Landmarker guide). |
| YuNet face detector (`face_detection_yunet_2023mar.onnx`, from the OpenCV model zoo) | `backend/models/` | MIT, Copyright (c) 2020 Shiqi Yu | Licence text: [LICENSE-yunet.txt](backend/models/LICENSE-yunet.txt). |

## Installed by `pip` / `npm` (not in the repository)

| Package | Tested version | Licence |
|---|---|---|
| three (Three.js, including the GLTFLoader add-on) | 0.187.0 | MIT |
| vite (dev server and build, dev dependency) | 8.4.4 | MIT |
| @mediapipe/tasks-vision (face tracker for mirror mode, runs in the browser) | 0.10.35 (pinned: from 1.0.0 the package sends usage reports to Google) | Apache-2.0 |
| fastapi | 0.168.1 | MIT |
| starlette (pulled in by fastapi) | 1.10.0 | BSD-3-Clause |
| pydantic (pulled in by fastapi) | 2.14.4 | MIT |
| pydantic-settings | 2.16.4 | MIT |
| uvicorn | 0.57.0 | BSD-3-Clause |
| python-multipart | 0.0.34 | Apache-2.0 |
| opencv-python-headless | 5.1.0.95 | Apache-2.0. The wheel also contains other libraries under their own licences, listed in the wheel's `LICENSE-3RD-PARTY.txt` (in its `dist-info` folder). |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 |
| pillow | 13.0.0 | MIT-CMU |
| pytest, httpx (development and tests) | 9.2.0, 0.29.0 | MIT, BSD-3-Clause |

Their own dependencies are not listed one by one.

## Optional face outline (not in the repository, not installed by default)

| What | Licence | Notes |
|---|---|---|
| `mediapipe` 1.4.0 (installed by `backend/scripts/setup_oval.ps1` into its own environment, with its dependencies such as opencv-contrib-python, which is Apache-2.0) | Apache-2.0 | See [docs/FACE_OVAL.md](docs/FACE_OVAL.md). Its further dependencies were not checked one by one. |
| `face_landmarker.task` (MediaPipe Face Landmarker, 3.76 MB, downloaded by the same script; git-ignored) | Apache-2.0 | Most likely the same file as mirror mode's copy in `frontend/public/models/face-tracker/` (see there; this script takes the "latest" address, so it may be a newer version): Google's model card states Apache-2.0. |

## Optional talking photo (not in the repository, not installed by default)

Set up by `backend/scripts/setup_talking.py` in its own environment; see [docs/TALKING_PHOTO.md](docs/TALKING_PHOTO.md). Licences as stated by each project on 2026-12-21.

| What | Licence | Notes |
|---|---|---|
| SadTalker code (OpenTalker/SadTalker, commit `cd4c046`) and its released models (`SadTalker_V0.0.2_256/512.safetensors`, `mapping_00109-model.pth.tar`) | Apache-2.0 | Its 3D face fitting builds on Deep3DFaceReconstruction and the Basel Face Model, which is licensed for non-commercial research only: check before any commercial use. |
| GFPGAN 1.3.8 and `GFPGANv1.4.pth` (face enhancer, only with "Sharper face") | Apache-2.0 | |
| facexlib 0.3.0 and its models `alignment_WFLW_4HG.pth`, `detection_Resnet50_Final.pth`, `parsing_parsenet.pth` | MIT | The models' training data have their own terms; not checked. |
| basicsr 1.4.2 | Apache-2.0 | |
| PyTorch 2.1.2, torchvision 0.16.2 | BSD-3-Clause | |
| librosa, numba, scipy, scikit-image, kornia, imageio, imageio-ffmpeg, pydub, safetensors, opencv-python and others | permissive (ISC, BSD, MIT, Apache-2.0) | Not checked one by one. imageio-ffmpeg brings an ffmpeg program built with GPL parts; it is run as a separate program. |

## Optional 3D head build (`gpu/`, not in the repository; downloaded on the GPU computer)

Used only by `gpu/setup_env.sh` and `gpu/build_head.sh`, which run on a separate Linux computer with an NVIDIA GPU (or Google Colab). Nothing from
these is copied into this repository. See [docs/HEAD_3D.md](docs/HEAD_3D.md). **Together they allow personal, non-commercial use only.**

| What | Licence | Notes |
|---|---|---|
| VHAP (head tracking), commit `6e1e770` | CC BY-NC-SA 4.0, plus Toyota Motor Europe's notice against commercial use | Read from its LICENSE and README |
| GaussianAvatars, commit `29b0021` | CC BY-NC-SA 4.0, plus the same notice | Read from its LICENSE.md and README |
| diff-gaussian-rasterization and simple-knn (Inria, GaussianAvatars' submodules) | Gaussian-Splatting licence: research and evaluation, non-commercial | Read from GaussianAvatars' LICENSE_GS.md |
| FLAME 2023 head model (`flame2023.pkl`, `FLAME_masks.pkl`), downloaded by the user after signing up | Non-commercial research, education and artistic projects; single user; no sharing | Read on flame.is.tue.mpg.de (model licence page). FLAME 2023 Open is CC BY 4.0 (same page); untested here |
| STAR face landmarks (`ShenhanQian/STAR`, with dlib's 68-point predictor, downloaded from Google Drive at first use) | **Not checked** | The 68-point predictor is trained on iBUG 300-W, whose terms restrict commercial use (not re-read here) |
| face-alignment (optional instead of STAR) | BSD-3-Clause (not re-read here) | |
| RobustVideoMatting (person masks, downloaded through torch.hub at first use) | GPL-3.0 (not re-read here) | Used as a tool on the GPU computer, not distributed |
| PyTorch 2.2.0, torchvision 0.17.0, PyTorch3D 0.7.x, nvdiffrast (VHAP's fork) | BSD-3-Clause; BSD-3-Clause; BSD-3-Clause; NVIDIA Source Code License (non-commercial) | nvdiffrast's licence is from memory, not re-read |
| micromamba, CUDA toolkit 12.1 (conda), dlib, ffmpeg | BSD-3-Clause; NVIDIA EULA; Boost; LGPL/GPL | Installed into the build's own folder |

## Not distributed, used from the machine

- **Windows SAPI voices** (Microsoft David and Zira Desktop): installed with Windows and called through the system; no voice data is copied into the repository. See [docs/SPEECH.md](docs/SPEECH.md).
- **eSpeak NG** (GPL-3.0-or-later): on Linux, the system's own library, loaded by a separate helper process; nothing of it is copied into the repository. See [docs/SPEECH.md](docs/SPEECH.md).
- **Piper** (piper-tts 1.9.2, GPL-3.0-or-later; onnxruntime, MIT) with the voices en_US-joe-medium (dataset CC0) and en_US-kristin-medium (public domain), per their model cards: optional, installed into its own environment and run as a separate process; not in the repository.
- **Google Chrome** (headless, for screenshots during development): not part of the project.
