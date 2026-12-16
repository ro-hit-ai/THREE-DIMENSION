# Avatar Studio

A local web app where a 3D avatar can be rotated 360 degrees, perform gestures (wave, nod, think, success), and later speak,
explain topics and be recorded to video. Everything runs on your machine: no paid or hosted services.

Status: **M2 part 2** (your photo on the face) on top of M2 part 1 (photo-driven stylised avatar), M1 (photo upload with face checks) and M0 (gestures). See [docs/ROADMAP.md](docs/ROADMAP.md).

## Requirements

Python 3.11+ (tested on 3.14), Node 20.19+ (tested on 24), git. Windows commands shown (PowerShell).

## Run the backend (terminal 1)

```powershell
cd backend
python -m venv .venv                      # first time only
.\.venv\Scripts\python -m pip install -r requirements-dev.txt   # first time only
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Check: http://127.0.0.1:8000/api/health

## Run the frontend (terminal 2)

```powershell
cd frontend
npm install                               # first time only
npm run dev
```

Open http://localhost:5173 (use `localhost`, Vite does not listen on 127.0.0.1 by default). `/api` is proxied to the backend;
the badge in the top right shows the backend status.

## Tests

```powershell
cd backend;  .\.venv\Scripts\python -m pytest
cd frontend; npm test
```

## Photo upload (M1)

The right-hand panel uploads a photo, runs local face checks (OpenCV YuNet) and shows the result. Details, API and how to
try your own photo: [docs/PHOTO_CHECKS.md](docs/PHOTO_CHECKS.md). Photos are private and stored under `storage/` (git-ignored).

## Photo-driven avatar (M2, part 1)

After a photo is accepted, "Build avatar from photo" measures skin tone, hair colour and face proportions and shows a stylised
character you can fine-tune in the Character panel. See [docs/AVATAR_SPEC.md](docs/AVATAR_SPEC.md).

## Photo on the face (M2, part 2)

"Photo face" in the Character panel projects the (levelled, cropped, feathered) photo onto the front of the stylised head.
See [docs/PHOTO_FACE.md](docs/PHOTO_FACE.md), including what has and has not been verified.

## Configuration

Copy `.env.example` to `.env` (git-ignored) if you want to change settings. No keys are needed. `storage/` holds private
data (photos, generated files) and is git-ignored.

## Layout

- `backend/` FastAPI app, config, tests
- `frontend/src/stage.js` scene, lights, ground, camera + OrbitControls
- `frontend/src/avatar/` the avatar module: `index.js` (interface and animator), `rig.js` (stand-in body), `gestures.js`
- `backend/app/` `avatars.py` (routes), `faces.py` (detector interface), `checks.py`, `imaging.py`, `db.py`; `backend/models/` YuNet model
- `backend/app/analysis.py`, `spec.py`, `texture.py` photo measurements, the AvatarSpec model, the face texture
- `frontend/src/upload.js` upload panel, `specEditor.js` character panel, `avatar/styledRig.js` + `avatar/spec.js` + `avatar/facePatch.js` stylised character and photo patch
- `docs/` design notes. Project rules for Claude are in `CLAUDE.md`.
