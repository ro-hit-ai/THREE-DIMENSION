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
.\backend\scripts\setup_talking.ps1            # finds an NVIDIA graphics card by itself (see below)
.\backend\scripts\setup_talking.ps1 -Sharpen   # plus the face enhancer for "Sharper face"
.\backend\scripts\setup_talking.ps1 -Cpu       # the small CPU-only PyTorch even if there is an NVIDIA card
```

It first says which PyTorch it picked and why, then lists what it will download and asks before it starts. Everything goes in `D:\avatar_tools` (change it with `-Root`); temporary files in `D:\avatar_tmp`.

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

### With an NVIDIA graphics card

An NVIDIA card makes the video many times faster. You do not need to choose anything:

1. Check that the card's driver is current: open **NVIDIA App** (or GeForce Experience) and install any driver update, or get it from nvidia.com/drivers.
   PyTorch's NVIDIA build needs driver 527.41 or newer on Windows.
2. Run the setup script as above. It asks Windows' `nvidia-smi` (installed with the driver) for the card. It says, for example,
   `PyTorch: NVIDIA build: found NVIDIA GeForce RTX 3060 (driver 551.86)` and downloads the NVIDIA build (about 2.9 GB instead of 450 MB).
   With no card, or a driver that is too old, it says so and takes the CPU-only build.
3. At the end it prints `NVIDIA GPU found: videos are made on it`. The backend's `TALKING_DEVICE=auto` (the default) then uses the card,
   and the CPU when there is none.

If you already set it up for the CPU and then get a card: delete `D:\avatar_tools\talking-venv` and run the script again (the model files stay).
If the card runs out of memory, the video is made again on the CPU by itself; set `TALKING_BATCH=2` in `.env` to make that less likely.
Laptops with Intel graphics only (like this project's) have no NVIDIA card and use the CPU; nothing to do there.

To remove it: delete `D:\avatar_tools\talking-venv` and `D:\avatar_tools\SadTalker`, and the two lines.

## Use it

1. Upload a photo (the photo video moves the face in that photo).
2. Type the text in the Speak panel, choose a voice.
3. Under **Record video**, set **Of** to **Photo (realistic, slow)**. Tick **Sharper face** if you set up the enhancer.
   **Speed**: **Normal** draws every frame. **Quick** draws every second frame and blends the ones in between: about half the drawing time,
   but the mouth moves a little less crisply. Use it to try out a text, then make the final one with Normal.
4. Press **Record video**. The status line shows how far it has got. **Cancel** stops it. When it is done the video opens in the same box as
   the other recordings, with **Save video** and **Discard**.

The video has the size of the photo (scaled down to 1024 pixels on its long side; the face enhancer works at twice that size, then the video is scaled back), 25 pictures a second, H.264 and AAC, so it plays in any browser.

## How long it takes

Measured on 2026-12-21 in a cloud computer with 4 CPU cores and no graphics card, with a computer-generated test face (a render of this
project's 3D head), 7 seconds of speech, an 800 x 872 photo, the 256 model:

| | Time | Per second of speech |
|---|---|---|
| Plain | 849 s (about 14 minutes) | about 2 minutes |
| Sharper face | 1,788 s (about 30 minutes) | about 4 minutes |

Almost all of it is "drawing the frames" (about 5 seconds a frame, 25 frames a second) and, with "Sharper face", the face enhancer (about
5 more seconds a frame). "Sharper face" makes a large difference: eyes, lips and teeth look like a photo instead of a soft video. It can change
small details, though: on the test face it made the grey-green eyes darker. A laptop CPU may be slower or faster than this; an NVIDIA
graphics card should be many times faster, but that was not measured. The time limit is 15 minutes plus 5 minutes per second of speech;
after that the job is stopped.

**Not yet timed:** the faster drawing, the faster "Sharper face", **Quick** and the NVIDIA path (December 2026) have not been run with the real
model yet. The times above are from before them.

## How it works

- `backend/app/talking.py`: the job queue (one video at a time, on a background thread) and the engine that runs the worker.
- `backend/app/talking_api.py`: `/api/talking/status`, `/api/talking/jobs` (start), `/api/talking/jobs/{id}` (progress), `.../video`, `DELETE` (cancel and delete).
- `backend/tools/talking_worker.py`: runs **in the SadTalker environment**, never in the project's. It runs SadTalker's steps (find the face,
  work out the movement from the speech, draw the frames, put the face back into the photo, optionally sharpen), then writes the final file with the
  original speech at full quality. It reports progress as JSON lines and **refuses every network connection**, so a missing model is an error,
  never a download.
- `frontend/src/record/talking.js`: starts the job, asks for progress every second, fetches the video and deletes the job.

Settings (in `.env`): `TALKING_DEVICE` = `auto` (NVIDIA when there is one), `cpu` or `cuda`; `TALKING_SIZE` = `256` or `512`; `TALKING_MAX_SIDE` = `1024`;
`TALKING_THREADS` = CPU threads (0, the default, lets PyTorch choose one per physical core); `TALKING_BATCH` = frames drawn together (0 = 4 on the
CPU, 8 on an NVIDIA card).

### Why it is faster than SadTalker on its own (`backend/tools/talking_fast.py`)

- **Drawing the frames.** SadTalker's face renderer first turns the photo into a 3D block of features (an encoder and six 3D layers), then moves
  that block for the frame and draws it. It did the first part again for every frame, although the photo never changes. Now it runs once
  and is reused, and the frames go through in batches. The pictures are the same (up to rounding).
- **Sharper face.** SadTalker's enhancer searched the whole picture for the face with a large detector in every frame, then doubled every
  frame's size before pasting the sharpened face in (and the video was scaled back down at the end). The head keeps still in the talking photo,
  so the face is now found once, and the face is pasted at the video's own size, straight into the final file. The sharpening model itself still
  runs on every frame.
- **Quick** speed halves the frames that are drawn (see above).
- **Threads.** It used to ask PyTorch for one thread per logical core; with Hyper-Threading that is often slower than PyTorch's own choice of
  one per physical core, which is now the default.

## Privacy

Everything runs on this computer. When a job starts, the photo and the speech are copied into `storage/avatars/<id>/talking/<job>/` (git-ignored,
private like the photo). That folder is deleted when the video has been fetched, when the job is cancelled, when the avatar is deleted, and when the
backend starts again. The text, the audio and the pictures are never logged.

## What was and was not checked

Checked on 2026-12-21, in a cloud computer (Linux, Python 3.11, CPU only):
- The real model, with the package versions pinned in `setup_talking.py`, made videos from a computer-generated test face: the mouth follows the
  speech, the head and eyes move a little, the file is H.264 + AAC with the full-quality speech. Both plain and "Sharper face", the second through the
  backend's own job queue with its progress reports.
- The full backend test suite (including `tests/test_talking.py`, with a stand-in model for the API) and the page's job handling (`frontend/test/talking.test.js`).
- The model files' sizes and SHA-256.

**Not checked** for the faster version (`backend/tools/talking_fast.py`, the new worker steps, **Quick**, the setup's NVIDIA detection): a run
with the real model, its speed, and whether its pictures match SadTalker's. Only its helpers and the setup's choice were tested.

**Not checked:** Windows (the setup script's PowerShell wrapper and the CPU-only PyTorch download, which that cloud computer could not reach, so
PyTorch came from PyPI there), an NVIDIA graphics card, how it looks on a real person's photo, and the new controls in a browser.
