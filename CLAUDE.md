# Avatar Studio - project rules for Claude

Web app: a 3D avatar that can be rotated 360 degrees, perform gestures, and later speak, explain topics and be recorded to video.
Stack: Three.js + Vite, plain JavaScript (no React, no TypeScript); Python + FastAPI backend.
Everything is built by us, slowly. No external or paid services, no hosted AI APIs. Everything runs locally and costs nothing.

## Standing rules (from the owner - always follow)

- Windows machine. Keep free space on C: above 3 GB and stop if it drops below. Report free space when you finish.
- Ask before adding any package or downloading anything, and state the download size first.
- Verify code in temp folders where possible, run the tests, commit per milestone, never push, clean up temp files afterwards.
- Never put keys or secrets in code, logs or git. `.env` stays git-ignored; check with `git check-ignore -v`.
- Photos and any generated files are private; `storage/` stays git-ignored.
- Mark everything you did not run or could not check (for example browser behaviour you could not see).
- Stop after each milestone and wait for the owner.

## Roadmap

M0 skeleton + stand-in avatar + gestures (done) | M1 photo upload with face checks (done when committed) | M2 photo-driven avatar (face landmarks, skin tone, template head, photo texture) | M3 local TTS + lip sync | M4 recording to video | M5 try open-source models locally.
Do only the milestone you are asked for.

## Architecture conventions

- `backend/` FastAPI app (`app/`), pytest in `backend/tests/`. venv in `backend/.venv` (uv is not installed; venv + pip).
- Backend tests never use real photos: behaviour tests use `FakeFaceDetector` and generated images (the real YuNet is only smoke-tested on generated images).
  Real photos are only ever tried manually by the owner (`backend/scripts/check_photo.py`). Never commit a photo.
- `frontend/` Vite + Three.js. The avatar lives in `frontend/src/avatar/` behind the interface in `index.js`
  (named joints + `play(gesture)`). Gestures only touch joints by name, so the stand-in rig can be swapped for a photo-based
  avatar without rewriting gestures. Do not import gesture code from rig internals or vice versa.
- Frontend tests: `npm test` (node's built-in test runner, no extra packages).
- Dev: backend on 127.0.0.1:8000, frontend on 5173 with `/api` proxied to the backend.
