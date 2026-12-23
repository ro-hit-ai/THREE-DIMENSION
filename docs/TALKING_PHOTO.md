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
.\backend\scripts\setup_talking.ps1 -Sharpen -OpenVino   # plus Intel's OpenVINO: frames drawn about 20% faster without an NVIDIA card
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
| `-OpenVino`: Intel's OpenVINO 2026.5.1 (Apache-2.0) | 61 MB | about 200 MB (estimate) |

### On Linux

Needs Python 3.10 or 3.11 with its `venv` module (`python3.11 --version`). Ubuntu 22.04 has 3.10 (`sudo apt install python3.10-venv`);
newer Ubuntu releases come with 3.12, so install 3.11 next to it first (for example from the deadsnakes PPA: `sudo apt install python3.11 python3.11-venv`).
At the top of the project:

```bash
python3.11 backend/scripts/setup_talking.py --root ~/avatar_tools --sharpen --openvino
```

The same flags as above, written in lower case with two dashes (`--sharpen`, `--openvino`, `--cpu`, `--gpu`, `--size512`). Without `--root` it
uses `~/avatar_tools`. It finds an NVIDIA card the same way (with `nvidia-smi`; the driver needs to be 525.60 or newer). At the end it prints the
two lines for `.env`, here with `bin/python`:

```
TALKING_PYTHON=/home/<you>/avatar_tools/talking-venv/bin/python
TALKING_SADTALKER_DIR=/home/<you>/avatar_tools/SadTalker
```

The timings below were measured on Linux with Python 3.11, so this is the tested way.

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
Laptops with Intel graphics only (like this project's) have no NVIDIA card and use the CPU. For them `-OpenVino` is the one that helps
(it works on any recent Intel or AMD processor). Already set up? Run the script again with `-Sharpen -OpenVino`: it keeps what is there and
only adds OpenVINO. The first video after that takes about a minute longer while OpenVINO prepares the model (it is kept in
`SadTalker\checkpoints\openvino` for next time). `TALKING_OPENVINO=gpu` in `.env` would run those parts on Intel graphics instead;
that has not been tested, and `off` switches OpenVINO off.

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

Measured on 2026-12-22 in a cloud computer with 4 CPU cores and no graphics card, with a computer-generated test face (a render of this
project's 3D head), 7 seconds of speech, an 800 x 1020 photo, the 256 model. "Before" is the version from pull request 5, run on the same
computer the same day:

| | Before | Now (with `-OpenVino`) | Per second of speech, now |
|---|---|---|---|
| Normal | 714 s (12 minutes) | 470 s (8 minutes) | about 67 s |
| Normal, Sharper face | 1,286 s (21 minutes) | 699 s (12 minutes) | about 100 s |
| Quick | (did not exist) | 253 s (4 minutes) | about 36 s |

Without OpenVINO, drawing the frames takes about 15% longer. The same computer can be 10 to 20% faster or slower from one run to the next, so
the side-by-side figures below are the more exact comparison. On 2026-12-21 the "before" version took 849 s and 1,788 s on a similar
computer. The first video after installing OpenVINO takes about a minute longer (it prepares the model once).

"Sharper face" makes a large difference: eyes, lips and teeth look like a photo instead of a soft video. It can change small details, though:
on the test face it made the grey-green eyes darker. A laptop CPU may be slower or faster than this; an NVIDIA graphics card should be many
times faster, but that was not measured. The time limit is 15 minutes plus 5 minutes per second of speech; after that the job is stopped.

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

### Where the time goes, and what was done about it (`backend/tools/talking_fast.py`)

Measured side by side in one program, on the same frames (4 CPU cores, the 256 model):

| Step | SadTalker's own | Now | Same picture? |
|---|---|---|---|
| Drawing a frame | 3.2 s | 2.5 s with OpenVINO (`-OpenVino`), 3.0 s without | yes, up to rounding (largest difference 0.0002 of full brightness) |
| Sharpening a frame ("Sharper face") | 4.1 s | 1.5 s | almost: 40 dB apart (a difference you cannot see) |
| Putting the face back into the photo | 0.2 s | 0.2 s | yes |

- **Drawing the frames** is most of the time. About four fifths of it is one part of SadTalker's renderer (its SPADE decoder), which has to run
  for every frame; nothing can be skipped there without changing the pictures. What could be saved: the part that only looks at the photo now
  runs once instead of every frame (a few per cent), and with Intel's **OpenVINO** (optional, `-OpenVino`) the two heaviest parts run about
  1.4 times faster at the same precision. Drawing several frames together did not help on a CPU (it is used on an NVIDIA card).
- **Sharper face.** SadTalker's enhancer searched the whole picture for the face with a large detector in every frame, ran a face-parsing model
  for the blending mask in every frame, and doubled every frame's size before pasting (the video was scaled back down at the end). The head keeps
  still in the talking photo, so the face is now found once, the mask is made once a second (measured against a new mask every frame: at most 7
  of 255 brightness levels apart, 0.1 on average), and the face is pasted at the video's own size, straight into the final file.
  The sharpening model itself (GFPGAN) still runs on every frame.
- **Quick** draws only every second frame, which halves the drawing time.
- **Threads.** It used to ask PyTorch for one thread per logical core; with Hyper-Threading that is often slower than PyTorch's own choice of
  one per physical core, which is now the default. (Not measured: the test computer has no Hyper-Threading.)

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

The faster version (2026-12-22): all three modes made working videos with the real model (above); the frames it draws match SadTalker's own
(side by side, same input); the sharpened frames are 40 dB from SadTalker's enhancer; the setup's NVIDIA choice and the worker's device choice
are tested with stand-ins. **Not checked** for it: an NVIDIA card, OpenVINO on Intel graphics (`TALKING_OPENVINO=gpu`), Hyper-Threading,
and the Speed control in a browser.

**Not checked:** Windows (the setup script's PowerShell wrapper and the CPU-only PyTorch download, which that cloud computer could not reach, so
PyTorch came from PyPI there), an NVIDIA graphics card, how it looks on a real person's photo, and the new controls in a browser.
