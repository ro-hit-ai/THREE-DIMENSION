# Avatar Studio - project rules for Claude

Web app: a 3D avatar that can be rotated 360 degrees, perform gestures, and later speak, explain topics and be recorded to video.
Stack: Three.js + Vite, plain JavaScript (no React, no TypeScript); Python + FastAPI backend.
Everything is built by us, slowly. No external or paid services, no hosted AI APIs. Everything runs locally and costs nothing.

**Decision (owner, 2026-12-16): no GPU and no rented hardware.** Everything must run on this laptop (Intel integrated graphics, CPU only), with no paid or hosted services.
The photo-to-3D GPU work (`docs/M4_FEASIBILITY.md`, `docs/M4_GPU_TRIAL.md`) is parked.

## Standing rules (from the owner - always follow)

- Windows machine. All project files, virtual environments, caches, temp folders, downloads and test output go on D:. Do not write large files to C:. Report free space on D: when you finish, and stop if D: drops below 3 GB. Also confirm C: free space did not drop during the work.
- Per-session locations (set per command or session, no machine-wide changes without asking): `TEMP`/`TMP` = `D:\avatar_tmp`, `npm_config_cache` = `D:\avatar_tmp\npm-cache`, pip with `--no-cache-dir` (or `PIP_CACHE_DIR` = `D:\avatar_tmp\pip-cache`). `D:\avatar_tmp` is the standing temp folder; empty its contents when done.
- Ask before adding any package or downloading anything, and state the download size first.
- Verify code in temp folders where possible, run the tests, commit per milestone, never push, clean up temp files afterwards.
- Never put keys or secrets in code, logs or git. `.env` stays git-ignored; check with `git check-ignore -v`.
- Photos and any generated files are private; `storage/` stays git-ignored.
- Mark everything you did not run or could not check (for example browser behaviour you could not see).
- Stop after each milestone and wait for the owner.

## Roadmap

M0 skeleton + stand-in avatar + gestures (done) | M1 photo upload with face checks (done) | M2 photo-driven avatar (part 1, stylised character from measured tones and proportions: done; part 2, photo texture on the face: done when committed, owner still has to judge likeness on a real face) | M3 local TTS + lip sync (done, Windows SAPI voices) | M4 recording to video (built, WebCodecs in the browser, `frontend/src/record/`, see `docs/RECORDING.md`) | M5 try open-source models locally.
Do only the milestone you are asked for.

## Architecture conventions

- `backend/` FastAPI app (`app/`), pytest in `backend/tests/`. venv in `backend/.venv` (uv is not installed; venv + pip).
- Backend tests never use real photos: behaviour tests use `FakeFaceDetector` and generated images (the real YuNet is only smoke-tested on generated images).
  Real photos are only ever tried manually by the owner (`backend/scripts/check_photo.py`). Never commit a photo.
- `frontend/` Vite + Three.js. The avatar lives in `frontend/src/avatar/` behind the interface in `index.js`
  (named joints + `play(gesture)`). Gestures only touch joints by name, so the stand-in rig can be swapped for a photo-based
  avatar without rewriting gestures. Do not import gesture code from rig internals or vice versa.
- Bodies: `male` (default, `maleRig.js`, Microsoft Rocketbox, MIT; files in `frontend/public/models/male08`, see `docs/MALE_BODY.md`), `styled` (`styledRig.js`, built in code) and `mannequin` (`rig.js`).
  The male body follows the 16 joints through `retarget.js`, so it keeps the joint names and rest pose but has its own bone positions. Keep the licence file next to the model.
- Two ways of drawing, one avatar: `avatar/drawing.js` (Realistic / Stylized, `docs/CARTOON_LOOK.md`) adds its lines to every lit material under an `avatar-root`. A new material needs nothing;
  hair, eyes or a shape cut out in the shader say so in `material.userData.cartoon`. Not the same as the `styled` body.
- Any rig (mannequin or styled) must keep the joint names in `JOINT_NAMES` and the mannequin's joint positions/rest pose; tests enforce it.
- Browser checks: headless Chrome via DevTools (no packages) with a harness kept in `D:\avatar_tmp\harness`, outside the repo.
- Frontend tests: `npm test` (node's built-in test runner, no extra packages). While working only the files concerned (`npm test -- hair`); all of them once, before a merge, not again on a commit that has passed (docs/TESTS.md).
- Dev: backend on 127.0.0.1:8000, frontend on 5173 with `/api` proxied to the backend.
