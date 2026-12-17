# Third-party software and assets

What this project uses that it did not write, and under which licence. Licences were read from the files in this repository or from the installed packages' own
metadata (versions as tested); nothing here is legal advice. Where something is not confirmed, it says so.

## Included in the repository

| What | Where | Licence | Notes |
|---|---|---|---|
| Microsoft Rocketbox "Male_Adult_08" (mesh, skeleton, textures; converted by `frontend/tools/`) | `frontend/public/models/male08/` | MIT, Copyright (c) 2020 Microsoft | The licence text is kept next to the model, as the licence requires: [LICENSE.md](frontend/public/models/male08/LICENSE.md). Source: github.com/microsoft/Microsoft-Rocketbox, commit `0943055d...`, see [docs/MALE_BODY.md](docs/MALE_BODY.md). The licence covers copyright; it does not say whether the avatar's face is based on a real person. |
| YuNet face detector (`face_detection_yunet_2023mar.onnx`, from the OpenCV model zoo) | `backend/models/` | MIT, Copyright (c) 2020 Shiqi Yu | Licence text: [LICENSE-yunet.txt](backend/models/LICENSE-yunet.txt). |

## Installed by `pip` / `npm` (not in the repository)

| Package | Tested version | Licence |
|---|---|---|
| three (Three.js, including the GLTFLoader add-on) | 0.187.0 | MIT |
| vite (dev server and build, dev dependency) | 8.4.4 | MIT |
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
| `face_landmarker.task` (MediaPipe Face Landmarker, 3.76 MB, downloaded by the same script; git-ignored) | **Unconfirmed** | The file carries no licence text and the model card could not be fetched. Check it before making this repository public or distributing anything built with it. |

## Not distributed, used from the machine

- **Windows SAPI voices** (Microsoft David and Zira Desktop): installed with Windows and called through the system; no voice data is copied into the repository. See [docs/SPEECH.md](docs/SPEECH.md).
- **Google Chrome** (headless, for screenshots during development): not part of the project.
