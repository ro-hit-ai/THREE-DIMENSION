# Talking photo (optional, M5)

A video of **your uploaded photo itself** speaking the text. The 3D avatar is a stock head wearing the photo; here a neural model moves the face
in the photo, so every frame is made from the photo's own pixels. It looks much more like a real person on camera.

What it cannot do: turn the head around. The head stays roughly where it is in the photo (small natural movements, blinks, lips, cheeks and jaw).
For a head you can rotate, keep using the 3D avatar.

Off unless you set it up. Without it, everything else works as before, and choosing **Photo** in the recording controls says that it is not set up.

## The model: SadTalker

[OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker) (CVPR 2023), one photo plus speech in, a talking video out.

Why this one:

| | SadTalker | Others looked at (2026-12-21) |
|---|---|---|
| Licence | **Apache-2.0** (code and its own released models; the authors removed the old non-commercial clause) | Wav2Lip: non-commercial only. LivePortrait: MIT, but its face detector (InsightFace) is non-commercial, and it needs a driving video, not audio. Hallo2/3, EchoMimic: open, but diffusion models that need a large NVIDIA GPU (Hallo3's weights are 52 GB). MuseTalk, LatentSync: re-sync the lips of an existing video, they do not animate one photo. Ditto: Apache-2.0 code, built for NVIDIA TensorRT. |
| Input | one photo + audio | |
| Hardware | **runs on the CPU** (slowly) and on an NVIDIA GPU | most of the others need an NVIDIA GPU |
| Download | about 1.2 GB of model files (1.6 GB with the face enhancer) | |

The face enhancer used by "Sharper face" is GFPGAN (Apache-2.0) with face detection and parsing models from facexlib (MIT).
SadTalker's 3D face fitting builds on Deep3DFaceReconstruction and the Basel Face Model. Personal use is fine under these licences;
**before any commercial use, check the licences of those parts yourself**: the Basel Face Model is only licensed for non-commercial research.
Nothing in this note is legal advice.

## Set it up (once)

Needs Python 3.10 or 3.11 (python.org). In PowerShell, at the top of the project:

```powershell
.\backend\scripts\setup_talking.ps1            # CPU only (works on any computer)
.\backend\scripts\setup_talking.ps1 -Sharpen   # plus the face enhancer for "Sharper face"
.\backend\scripts\setup_talking.ps1 -Gpu       # PyTorch for an NVIDIA graphics card instead (much faster, much bigger download)
```

It lists what it will download and asks before it starts. Everything goes in `D:\avatar_tools` (change it with `-Root`); temporary files in `D:\avatar_tmp`.

| | Download | On disk |
|---|---|---|
| Python packages, CPU (PyTorch 2.1.2 and SadTalker's libraries) | about 450 MB (estimate) | about 1.1 GB (estimate) |
| Python packages, NVIDIA (`-Gpu`) | about 2.9 GB (estimate) | about 7 GB (estimate) |
| SadTalker code (pinned to commit `cd4c046`) | about 40 MB | |
| Model files (4) | 1,184 MB | 1,184 MB |
| `-Sharpen`: face enhancer (2 files) | 434 MB | 434 MB |
| `-Size512`: the 512-pixel model | 725 MB | 725 MB |

Every model file is checked against its SHA-256 (listed in `backend/scripts/setup_talking.py`); a file that does not match is deleted, never used.
At the end the script prints two lines; add them to the git-ignored `.env` and restart the backend:

```
TALKING_PYTHON=D:\avatar_tools\talking-venv\Scripts\python.exe
TALKING_SADTALKER_DIR=D:\avatar_tools\SadTalker
```

To remove it: delete `D:\avatar_tools\talking-venv` and `D:\avatar_tools\SadTalker`, and the two lines.

## Use it

1. Upload a photo (the photo video moves the face in that photo).
2. Type the text in the Speak panel, choose a voice.
3. Under **Record video**, set **Of** to **Photo (realistic, slow)**. Tick **Sharper face** if you set up the enhancer.
4. Press **Record video**. The status line shows how far it has got. **Cancel** stops it. When it is done the video opens in the same box as
   the other recordings, with **Save video** and **Discard**.

The video has the size of the photo (scaled down to 1024 pixels on its long side), 25 pictures a second, H.264 and AAC, so it plays in any browser.

## How long it takes

**Not measured yet.** No run of the real model has been made for this project so far (the computer this was built on has no copy of the model).
Expect, roughly, for 10 seconds of speech: a few minutes with an NVIDIA graphics card, and tens of minutes on a laptop CPU. "Sharper face" about doubles it.
The time limit is 15 minutes plus 5 minutes per second of speech; after that the job is stopped.

## How it works

- `backend/app/talking.py`: the job queue (one video at a time, on a background thread) and the engine that runs the worker.
- `backend/app/talking_api.py`: `/api/talking/status`, `/api/talking/jobs` (start), `/api/talking/jobs/{id}` (progress), `.../video`, `DELETE` (cancel and delete).
- `backend/tools/talking_worker.py`: runs **in the SadTalker environment**, never in the project's. It runs SadTalker's steps (find the face,
  work out the movement from the speech, draw the frames, put the face back into the photo, optionally sharpen), then writes the final file with the
  original speech at full quality. It reports progress as JSON lines and **refuses every network connection**, so a missing model is an error,
  never a download.
- `frontend/src/record/talking.js`: starts the job, asks for progress every second, fetches the video and deletes the job.

Settings (in `.env`): `TALKING_DEVICE` = `auto` (NVIDIA when there is one), `cpu` or `cuda`; `TALKING_SIZE` = `256` or `512`; `TALKING_MAX_SIDE` = `1024`.

## Privacy

Everything runs on this computer. When a job starts, the photo and the speech are copied into `storage/avatars/<id>/talking/<job>/` (git-ignored,
private like the photo). That folder is deleted when the video has been fetched, when the job is cancelled, when the avatar is deleted, and when the
backend starts again. The text, the audio and the pictures are never logged.

## What was and was not checked

Checked: the job queue, the API and the worker's process handling, with a stand-in model (backend tests in `tests/test_talking.py`); the page's job
handling (`frontend/test/talking.test.js`); the model files' sizes and SHA-256.

**Not checked:** the real model has not been run for this project, so the pinned package versions in `setup_talking.py`, the speed, and how it looks
on a real face are untested. The controls have not been seen in a browser.
