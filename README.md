# Avatar Studio

A local web app with a 3D avatar. You can rotate it 360 degrees, make it wave, nod, think and show success, upload a photo of a face
to get a character based on it, and have the avatar speak typed text with matching mouth movement. The result can be
recorded to an MP4 video with sound (M4). Everything runs on your own machine: no paid or hosted services, no keys, no GPU.

Status: M0 (avatar and gestures), M1 (photo upload with face checks), M2 (photo-driven avatar and the photo on the face), M3 (local
speech with lip sync) and M4 (recording to video) are built. M5 (trying open-source models) has its first part: an optional talking photo. See [docs/ROADMAP.md](docs/ROADMAP.md).

## What it does

- **Avatar:** a realistic male body (Microsoft Rocketbox "Male_Adult_08", MIT licence, see [docs/MALE_BODY.md](docs/MALE_BODY.md)), plus a stylised
  character and a mannequin. Gestures work on named joints, so the body can be swapped without changing them.
- **Female body:** a realistic woman (Microsoft Rocketbox "Female_Adult_01", MIT licence) under Character > Female. She moves, blinks and speaks (with a female voice), and her skin, hair colour, height and
  face (from a photo) can be changed; she has long hair, long wavy hair and a bob besides her own, and Dress up. See [docs/FEMALE_BODY.md](docs/FEMALE_BODY.md).
- **A woman on the Male body:** Shape: Woman on the Male body gives her shape (narrower shoulders, bust, waist, slimmer neck, softer jaw and brow) and long hair, made
  from the man in code, so photo face, hair from the photo, long hair styles and Dress up all work. See [docs/WOMAN_SHAPE.md](docs/WOMAN_SHAPE.md).
- **Realistic or Stylized:** one button draws the same avatar as a warm cartoon (soft bands of colour, smooth skin, a gentle outline) and back, at once. The face keeps its shape. See [docs/CARTOON_LOOK.md](docs/CARTOON_LOOK.md).
- **Photo upload:** the photo goes to the local backend, a face detector (OpenCV YuNet) finds the face, and checks tell you if there is not exactly one face, or the face is too small,
  too soft, badly lit or badly exposed, not facing the camera, or has an open mouth. See [docs/PHOTO_CHECKS.md](docs/PHOTO_CHECKS.md).
- **Photo-driven character:** skin tone (corrected for exposure), hair colour, face proportions, facial hair and mouth width are measured from the photo and
  shown as sliders you can change. See [docs/AVATAR_SPEC.md](docs/AVATAR_SPEC.md).
- **Photo on the face:** the photo is painted onto the head's texture (levelled, cropped, fitted to the outline of the face and the hairline), with the photo's own eyes.
  See [docs/PHOTO_FACE.md](docs/PHOTO_FACE.md).
- **Moods and reactions:** buttons for happy, surprised, angry and thinking, each with its own face (brows, lids, cheeks and mouth move) and posture, which stay until you pick another and keep while the avatar talks; plus a wave and a laugh that play once. On the Male and Female bodies. See [docs/MOODS.md](docs/MOODS.md).
- **Speech:** typed text is spoken with voices the computer already has (Windows: SAPI, Linux: eSpeak NG) and the mouth follows the audio. See [docs/SPEECH.md](docs/SPEECH.md).
- **Mirror mode:** press **📷 Mirror me** and the avatar (Male or Character > Female) copies your face through the webcam: head turns, blinks and winks, eyes, smiles and the mouth. The face tracker (MediaPipe, Apache-2.0) runs in the browser; the camera picture never leaves the computer and is not saved. See [docs/MIRROR_MODE.md](docs/MIRROR_MODE.md).
- **Magic Mirror:** press **Magic Mirror** at the top (or open `/magic-mirror.html`) to try glasses, earrings and a necklace on your own face, live, through the camera. They follow your head, keep the right size, go behind your face and ears when you turn, and the earrings swing. Swipe to change, compare before and after, take a photo, then press **Wear it in the world** to have your avatar wear them in the World. The camera picture stays in the browser. See [docs/MAGIC_MIRROR.md](docs/MAGIC_MIRROR.md).
- **Friends:** make friends in a virtual world, avatar first (the code and file names still say "dating"); for a test with friends on this computer: sign up (18 and over) with the basics, who you want to meet, values and lifestyle questions with the answers you accept, interests and optional private fields, and link your avatar. Nothing goes online. See [docs/DATING_PROFILES.md](docs/DATING_PROFILES.md).
- **Connecting:** people who fit both ways with a fit score, connect or pass, a chat once both want to connect, and blocking. See docs/DATING_MATCHES.md. Trying it with friends: docs/FRIENDS_TEST.md.
- **Avatar hangouts:** two connected people meet as avatars in a place they pick, with question cards and two small games, and are asked in private whether they would meet again. See docs/DATING_DATE.md.
- **Photos step by step:** the photos of two connected people get clearer in three steps, each only when both say yes. See docs/DATING_PHOTOS.md.
- **Optional face outline:** makes the head as wide and as long as the face in the photo. Off unless you set it up (below). See [docs/FACE_OVAL.md](docs/FACE_OVAL.md).
- **AI chat:** type or say something and the avatar answers out loud with lip sync and a fitting mood (💬 Talk to it). The answer comes from a free model on this computer (Ollama, the default) or, if you choose, a hosted model with your own key in `.env`. See [docs/AI_CHAT.md](docs/AI_CHAT.md).
- **Face shape from a 3D face model:** with the face outline set up, a 3D face model (ICT-FaceKit, MIT) is fitted to the photo's 3D points and the realistic head takes its shape. See [docs/FACE_MODEL.md](docs/FACE_MODEL.md).
- **Optional talking photo:** a video of the uploaded photo itself speaking the text, made by a neural model (SadTalker, Apache-2.0) on this computer. Realistic, but slow without an NVIDIA graphics card, and the head cannot turn around. Off unless you set it up. See [docs/TALKING_PHOTO.md](docs/TALKING_PHOTO.md).
- **Conversation:** the man and the woman stand together and take turns saying the lines of a short script (Him: / Her:), each in their own voice with lip sync, the listener looking at the speaker. Speak > 💬 Conversation. See [docs/CONVERSATION.md](docs/CONVERSATION.md).
- **3D head from a video (beta, optional):** a photo-real head that turns all the way round, talks and blinks, built from a short video of you turning your head.
  The video is checked in the app; the head is built on a computer with an NVIDIA graphics card (free in Google Colab, nothing on yours) and added as a file.
  Personal, non-commercial use only (FLAME, VHAP and GaussianAvatars licences). See [docs/HEAD_3D.md](docs/HEAD_3D.md).
- **Live room:** two people, or a group of up to six, each with Avatar Studio on their own computer, meet in a room with a 6-letter code (🌐 Live room) and see each other's avatars together, live, each voice coming from its avatar: gestures, lips and voice (the Speak button, or a microphone), the photo face if they allow it, and a chat. Direct between the browsers (WebRTC) on the same network; the backend's room server only introduces them. See [docs/ROOMS.md](docs/ROOMS.md).

## Requirements

Python 3.11+ (tested on 3.14), Node 20.19+ (tested on 24), git. Windows, or Linux with eSpeak NG for speech (part of Ubuntu). Commands are for PowerShell.
On the machine this was built on, everything the project creates (virtual environments, caches, temporary and test output) is kept on `D:`; set `TEMP` and `TMP` to a folder
of your choice if your system drive is small.

## Start everything at once (Linux)

`./start.sh` starts the app, the friends' page and its public link; `./start.sh local` only the app. See [docs/START.md](docs/START.md). By hand, or on Windows:

## Run the backend (terminal 1)

```powershell
cd backend
python -m venv .venv                      # first time only
.\.venv\Scripts\python -m pip install -r requirements-dev.txt   # first time only
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Check: http://127.0.0.1:8000/api/health. It reports the app version and an API `schema` number. If the page and the backend disagree (for example the backend was
started before an update), the page shows one banner telling you to restart the backend.

## Run the frontend (terminal 2)

```powershell
cd frontend
npm install                               # first time only
npm run dev
```

Open http://localhost:5173 (use `localhost`, Vite does not listen on 127.0.0.1 by default). `/api` is proxied to the backend;
the badge in the top right shows the backend status.

## Try it with a photo

Press **Photo to avatar** (or My avatar, Photo): choose a photo and tick the consent box; the avatar then builds itself. The best photo is **sharp, evenly lit and frontal, with a
neutral closed mouth, no glasses and the hair off the forehead**. The panel warns when a photo is soft, small or poorly lit. Photos are stored only under `storage/`
on your machine (git-ignored) and can be deleted from the panel.

## Optional: face outline (head as wide and as long as the face)

Without this the app still works: the head width is estimated from the landmarks, and a line in the panel says **"Face outline: not available"** with the reason. To switch it on:

1. Run `backend\scripts\setup_oval.ps1` once. It creates a **separate** virtual environment (default `D:\avatar_tmp\mpvenv`, not the project's), installs `mediapipe` there
   (about 130 MB of downloads with its dependencies, about 400 MB on disk) and downloads the model `face_landmarker.task` (3.76 MB) to `backend\models\` (git-ignored).
   Read the licence note under Limits before relying on that model.
2. Add `OVAL_PYTHON=D:\avatar_tmp\mpvenv\Scripts\python.exe` (or the path of your own environment) to the git-ignored `.env` and restart the backend.

The app calls that environment as a subprocess, about 1.7 s per photo. The project's own dependencies are not changed. Sizes, the no-network checks and an optional firewall step
(with a warning) are in [docs/FACE_OVAL.md](docs/FACE_OVAL.md).

## Tests

```powershell
cd backend;  .\.venv\Scripts\python -m pytest
cd frontend; npm test
```

The backend tests use a fake face detector and generated images. The repository contains no photo of a real person, and none must ever be added.

## Limits (please read)

This is a stylised avatar with a photo painted on it, not a scan of a person.

- **A photo patch on a fixed base head.** The head is one model (Rocketbox Male_Adult_08). The photo is projected onto its face. Width and length can follow the photo
  (with the optional face outline), and nose, lips and chin can follow a side photo, but cheekbones, brow ridge, forehead and the back of the head are the model's.
- **No exact likeness.** Expect "reminds you of the person", not "is the person". It was tuned and checked on only a few photos, mostly through screenshots of a headless browser
  and the owner's own checks. Anything not stated here as checked has not been checked, including other browsers and other computers.
- **Depth needs a side photo.** A front photo says nothing about depth. With the optional side photo (upload panel, measured and not stored) nose, lips and chin follow it in profile; without it the profile is the model's. Tried only on renders, not on a real side photo.
- **Front view works best.** Seen from 3/4 or from the side, the painted photo stretches. The dark streak at the temple in 3/4 and side views (brow tail and eye corner dragged by the turning head) is
  lifted to skin colour near the edge of the face, at the cost of detail there. Dark full-frame glasses are rebuilt in 3D; rimless, half-rim and pale ones smear in 3/4 views.
- **The photo decides the quality.** The best photo is sharp, evenly lit, frontal, with a neutral mouth, no glasses and the hair off the forehead. A **soft photo gives soft skin**
  (the app warns, it never blocks). A long or light fringe over the forehead can leave marks. The colour-cast correction only works when the whites of the eyes can be read, which
  is often not the case.
- **The mouth opens in the texture.** Speech opens a dark mouth cavity with faint teeth in the picture; the lip geometry barely moves. It reads as speech but is stylised.
- **Lighting is tuned, not general.** The light under the jaw and the skin matching were tuned on a few photos; other skin tones may need more adjustment.
- **Hair and facial hair are approximate.** Hair styles are a few shipped or generated shapes tinted to the measured colour; facial hair is painted on.
- **Speech uses the computer's own voices:** SAPI on Windows, eSpeak NG on Linux (which sounds robotic). There is none on macOS unless eSpeak NG is installed.
- **Recording** needs Chrome or Edge (it uses the browser's own H.264 and AAC encoders). Spoken text is drawn frame by frame, so it is smooth at every size; live recording of gestures can stutter at the large sizes. The round Record button on the stage records whatever is on it, live, with its sound (a mood, a conversation, a live room call). See [docs/RECORDING.md](docs/RECORDING.md).
- **Talking photo** (optional) is slow on a CPU: about 67 seconds per second of speech on 4 cloud CPU cores (about 36 with Speed: Quick). It was tested with a computer-generated face, not yet on Windows or with a real photo. See [docs/TALKING_PHOTO.md](docs/TALKING_PHOTO.md).
- **Not built yet:** the rest of M5. Speed was only looked at in a headless browser and on the owner's laptop; no frame rate is promised.
- **The 3D head build has not been run yet.** The viewer was checked on a head drawn in code only; the GPU build scripts are untested. See [docs/HEAD_3D.md](docs/HEAD_3D.md).
- **The face outline model's licence is unconfirmed.** `face_landmarker.task` (MediaPipe Face Landmarker) carries no licence text and its model card could not be fetched. The `mediapipe`
  package is Apache-2.0, but that does not settle the model. **Check the model's licence before making this repository public** or distributing anything built with it. The model file is not in the repository.
- **Privacy.** Photos and everything generated from them (face textures, speech audio) are private: they stay under `storage/`, which is git-ignored. No photo, no screenshot of a real
  person and no model file is committed. Keep it that way, and delete photos from the panel when you are done with them.

## Third-party software

The realistic body is Microsoft Rocketbox (MIT, licence text kept next to the model); the face detector model is YuNet (MIT). Every model and package with its licence, and what is not confirmed, is listed in [THIRD_PARTY.md](THIRD_PARTY.md).

## Configuration

Copy `.env.example` to `.env` (git-ignored) if you want to change settings. No keys are needed. `storage/` holds private data and is git-ignored.

## Layout

- `backend/` FastAPI app (`app/`), tests (`tests/`), the optional face-outline helper (`tools/`, `scripts/`); `backend/models/` holds the YuNet model
- `backend/app/` `avatars.py` (routes), `faces.py` (detector interface), `checks.py`, `analysis.py`, `spec.py`, `texture.py`, `ovals.py` (optional outline), `profile.py` (nose, lips and chin, side photo), `speech.py`, `imaging.py`, `db.py`
- `frontend/src/stage.js` scene, lights, camera and OrbitControls; `frontend/src/avatar/` the avatar module (`index.js` interface and animator, `maleRig.js` realistic body, `headFit.js` outline fit, `faceProfile.js` nose, lips and chin, gestures)
- `frontend/src/upload.js` upload panel, `specEditor.js` character panel, `main.js` wiring
- `frontend/src/heads/` the photo-real 3D head: file format, splat renderer, rig, panel; `backend/app/heads.py` its routes; `gpu/` the build (needs an NVIDIA GPU)
- `docs/` design notes. Project rules for Claude are in `CLAUDE.md`.
