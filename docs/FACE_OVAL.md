# Face outline (optional): a head as wide and as long as the person's face

**Status: optional, off unless set up.** Without it nothing changes: the head width comes from the landmark-ratio estimate, as before.

## What it does

MediaPipe Face Landmarker (478 points) measures the outline of the face in the photo: half widths in eye distances at nine rows from
0.2 above to 1.4 below the eye line, and the chin. The realistic head is then made that wide and that long (`frontend/src/avatar/headFit.js`,
one morph target, `shape_fit`, on head and hair). The head's own outline is the middle of two readings with the same model: a render of the bare head and one of the head with a photo on it and only this fit switched off (see PHOTO_FACE.md),
so photo and head are read alike.

- **Known from a front photo:** width at each height, length to the chin. **Guessed:** depth (nose, cheekbones, brow ridge, back of the head) - left as the model has it.
- **Guards:** a reading is used only when it is complete (rows -0.2 to 1.2), stable (the same outline at 0.75 size within 0.06 eye distances),
  and plausible (cheek half width 0.7 to 1.35, chin 1.3 to 2.2 below the eyes, head not turned, narrowing from cheek to chin). Otherwise: no outline, and the landmark-ratio estimate is used.
  The per-row scale is clamped to +-20 %, the chin to +-0.25 eye distances (about 1.6 cm), smoothed along the face, and symmetric (it depends on |x|).
  The eyes, the middle of the face and the neck do not move; ears and hair follow the side of the face.
- The same run also gives the points where the lips meet (`measurements.lips`, see `PHOTO_FACE.md`); they are used even when the outline is refused.
- It also gives the size and place of nose, lips and chin (`measurements.features`).
- The same run also gives the 468 points of the face in 3D (`measurements.face_mesh`): with them a 3D face model shapes the whole head and this outline fit steps aside (see [FACE_MODEL.md](FACE_MODEL.md)).
- When the outline is used, the measured `face_ratio` and `jaw_width` step aside (set to the defaults); their sliders stay as manual changes on top.

## Setup (once, by hand)

`backend\scripts\setup_oval.ps1` creates the separate environment (default `D:\avatar_tmp\mpvenv`), installs `mediapipe` there, and downloads the model to
`backend\models\face_landmarker.task` (git-ignored). Then put `OVAL_PYTHON=<venv>\Scripts\python.exe` in the git-ignored `.env` and restart the backend.
The app calls `backend/tools/oval_worker.py` with that Python as a subprocess (about 1.7 s per photo); the project's own environment is not touched, so the
`opencv-python-headless` of the backend and the `opencv-contrib-python` that MediaPipe pulls in never meet.

| Item | Size | Licence |
|---|---|---|
| `mediapipe` 1.4.0 (Windows wheel, py3-none, installs on Python 3.14) | 34.7 MB (about 130 MB with dependencies, about 400 MB installed) | Apache-2.0 |
| `face_landmarker.task` (float16) | 3.76 MB | **not confirmed**: the file carries no licence text and the model card could not be fetched; Google's documentation licenses its code samples under Apache 2.0 and its text under CC-BY 4.0 |

Decide on the model's licence before relying on this beyond local use.

## No network

The worker replaces `socket.connect` and `getaddrinfo` with a refusal, and reads the photo from stdin (nothing is written to disk). Checked on this machine: no
connection attempts from Python, and no TCP or UDP endpoints on the worker's process during 800 inferences. Not proven for the native library (it mentions `wininet.dll`).
To block it at the operating system, see below.

### Optional: block outbound network access in Windows Firewall (not recommended as a default)

The worker already refuses every connection in Python and showed no network activity in the checks above, so this step is **not needed** and **not recommended for normal use**.
The reason: a venv's `python.exe` is only a launcher, and the process that actually runs is the base interpreter (`C:\Python314\python.exe` here). A rule on the venv's file
does not match it, and a rule on the base interpreter **blocks every other Python program on this machine that runs on it** (other venvs, pip, scripts), not just the worker.
If you still want an operating-system block, in an administrator PowerShell (remove it again before installing anything with pip):

```powershell
New-NetFirewallRule -DisplayName "Block Python 3.14 outbound (oval worker)" -Direction Outbound -Action Block -Program "C:\Python314\python.exe"
Remove-NetFirewallRule -DisplayName "Block Python 3.14 outbound (oval worker)"   # undo
```

A rule that covers only the worker needs the environment to have its own copy of the interpreter (copy `C:\Python314` to a folder of its own, create the venv from that copy, block that `python.exe`).
Not tested here (needs administrator rights).

## Calibration

The photo's outline comes from the landmark model's face oval, which sits a little inside the true skin edge. The fit does not use the raw number: it divides it by the
same model's readings of the head (`MODEL_OVAL` in `headFit.js`), so the inside bias is in both and cancels. (The bare head reads narrower than the head with a photo on it;
the bare reading made fitted faces too wide, the photo reading too thin, so the middle of the two is used.) What is not calibrated: the bias may differ between a photograph and a stylised render, and there is no
independent ground truth for a real face here, so a few per cent of residual error is possible.

## Measured (benchmark, photo 2, new photo)

Mean absolute width error over the nine rows (eye distances; the head's geometry against the photo's outline): before (estimate from landmarks) 0.148, 0.169, 0.029; after 0.015, 0.009, 0.010.

Chin length (the bottom of the chin on the middle line of the head's geometry, on the landmark model's scale; 1 eye distance is about 6.5 cm in the model): error before +0.012, +0.077, -0.185; after
-0.015, -0.013, -0.018 (mean 0.091 before, 0.015 after). The fit plans the chin from where the photo fit left it. Three photos only; real-Chrome behaviour is unchecked.
The panel shows one line saying whether the outline was used ("Face outline: used" or "not available" with the reason), so a fallback is never silent.

## The photo follows the fit

The photo is laid on the head by its eyes, nose and mouth, so its chin already sits as far below the eyes as in the photo. The fit then
moves the chin (and the jaw) to the measured length. Each vertex looks the photo up at the place the fit moves it to (`photoLift` in
`headFit.js`), so the painted chin stays where the photo has it. Before, the photo was looked up at the vertex's place before the fit,
and the fit carried the painted chin with it a second time: an outline read with a chin of 1.55 eye distances drew the photo's chin
about 0.16 eye distances (about 11 %) too high.
