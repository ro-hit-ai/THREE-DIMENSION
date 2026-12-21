# Photo-real 3D head from a video (beta)

A head that looks like a real person on camera and still turns all the way round, talks with the app's voices and blinks. It is built
from a short video of the person turning their head, on a computer with an NVIDIA graphics card, and then shown live in the browser.

**Status (2026-12-21): the viewer, the app panel, the video checks and the exporter are built and tested; the GPU build has not been run
by anyone yet.** Everything marked *not run* below is untested.

## What was chosen, and why

| Need | Choice | Licence |
|---|---|---|
| Fit a head model to every frame of a phone video (shape, expression, head turn, camera) | [VHAP](https://github.com/ShenhanQian/VHAP), commit `6e1e770` | CC BY-NC-SA 4.0, plus Toyota Motor Europe's non-commercial notice |
| A photo-real head that moves | [GaussianAvatars](https://github.com/ShenhanQian/GaussianAvatars) (CVPR 2024), commit `29b0021`: 3D Gaussian splats bound to the triangles of the FLAME head mesh | CC BY-NC-SA 4.0, plus the same notice; it uses Inria's Gaussian splatting rasteriser (research and evaluation only) |
| The head model under both | [FLAME 2023](https://flame.is.tue.mpg.de) | Non-commercial research, education and artistic projects, single user, no sharing. FLAME 2023 **Open** is CC BY 4.0 (see below) |
| Showing it in the browser | Our own splat renderer in three.js (`frontend/src/heads/`) | This project |

Why this pair:

- **It is rigged.** Every splat belongs to a triangle of FLAME, so when the mesh opens the jaw or closes an eyelid, the splats move with it.
  That is what makes lip sync and blinks possible in the browser with no neural network there: the browser only moves a 5,000-vertex mesh.
- **Real back and sides.** The person turns in the video, so the sides and (partly) the back of the head are filmed, not invented.
- **One open toolchain from a phone video to the head**: VHAP was written by GaussianAvatars' author to feed it, and does monocular video.
- **Quality**: GaussianAvatars is one of the best-known methods for photo-real, animatable heads, at real-time speed.

**What the licences allow: personal, non-commercial use only.** That fits this project (a personal app that runs on your own computer
and costs nothing). It rules out selling the app, a service built on it, or heads made with it, and FLAME's licence forbids sharing the
model files. The head files you build contain FLAME-derived data, so keep them to yourself. Every head file carries a note saying so,
which the app shows. Nothing from VHAP, GaussianAvatars or FLAME is copied into this repository: the build script downloads them on the
GPU computer, and the exporter calls GaussianAvatars' code there.

Alternatives looked at and not taken:

- **Single-image heads** (for example LAM, Apache-2.0): faster and need no video, but the back and sides are guessed from one photo. You
  asked for a head built from a video.
- **Static Gaussian splatting** (gsplat, nerfstudio; Apache-2.0): commercially usable and sharp, but not rigged, so the mouth cannot move.
- **FLAME 2023 Open** (CC BY 4.0) removes FLAME's own non-commercial limit. The setup accepts it (`flame2023_Open.pkl`), but it has not
  been tried with VHAP and GaussianAvatars, and those two stay non-commercial anyway.

This changes a standing decision: `CLAUDE.md` says no GPU and no rented hardware. This feature is optional and the app works without it;
the build needs a GPU somewhere (free in Google Colab), never on your laptop.

## How it works

```
phone video ──► (app) checks: length, size, one face, turned both ways ──► kept in storage/heads/<id>/
     │
     └──► GPU computer (Colab notebook, or gpu/setup_env.sh + gpu/build_head.sh on any Linux NVIDIA machine)
            1. frames at 15 a second + person mask (RobustVideoMatting)
            2. VHAP: FLAME fitted to every frame
            3. VHAP: frames + fitted heads in GaussianAvatars' layout
            4. GaussianAvatars: splats bound to FLAME's triangles, trained on the frames (one colour per splat)
            5. gpu/export_head.py: one .gshead file  ──► (app) "Add head file" ──► shown on the stage
```

The `.gshead` file (`frontend/src/heads/format.js`, `gpu/gshead.py`) holds the mesh at rest, its triangles, seven shapes and the splats
(place, size and turn in their triangle's frame, colour and opacity, triangle). The shapes are what the browser drives:

| Shape | From | Driven by |
|---|---|---|
| `jawOpen` | FLAME's jaw turned 0.25 rad | the mouth opening of the speech (`speech/sync.js`) |
| `lipsWide`, `lipsRound` | solved in FLAME's expression space (below) | the mouth shape of the speech ("ee", "oo") |
| `lipsSmile` | solved | a hint while talking, as on the other bodies |
| `blink` | solved | the blinks of `avatar/faceAnim.js` |
| `gazeYaw`, `gazePitch` | FLAME's eyeballs turned 0.2 rad | the gaze of `avatar/faceAnim.js` |

FLAME's 100 expression components have no names, so the lip and lid shapes are found by asking for a movement of the 68 standard face
landmarks (corners out for "wide", in and forward for "round", upper lids down to the lower ones for a blink) while the other landmarks
stay put, and solving for the expression that does it (`gpu/shapes.py`). The targets are a reasoned first guess, not measured on people;
the exporter reports how much of each it achieved (`head.report.json`). If these shapes look wrong, export again with `--no-lip-shapes`:
the head then keeps only the jaw and the eyes (no lip shapes and no blink).

In the app the head is an avatar like the others (`heads/headRig.js`): it sits on the neck joint of the (hidden) mannequin, so gestures,
idle movement, talking head movement, blinks, gaze and lip sync all work unchanged, and Record video records it.

The browser moves the mesh on the CPU (only when the face changes), sends one frame per triangle to the GPU, and the shader moves every
splat with its triangle and projects it (the usual 3D Gaussian splatting maths). The splats are sorted far to near whenever the view or
the face changes.

## Building a head

**Film** 20 to 40 s with the phone at face height, about an arm's length away, the head filling half the picture height. Start facing the
camera, turn slowly to one shoulder, then the other, and back; tilt up and down a little. Keep the mouth relaxed (or talk a little), the
light soft and even from the front, nobody else in view. Add it in the app (**3D head from a video**): it is checked in a few seconds.

**Build, free, in Google Colab** (no setup on your computer): open `gpu/colab_build_head.ipynb` in Colab (File > Open notebook > GitHub,
`ro-hit-ai/three-dimension`), choose a GPU runtime, and follow its cells. You need:

- a Google account (Colab and Drive);
- the FLAME files, which you download yourself after signing up at flame.is.tue.mpg.de and accepting its licence: `flame2023.pkl` (or
  `flame2023_Open.pkl`) and `FLAME_masks.pkl`, in a Drive folder `head3d/flame`;
- your video in `head3d/` on Drive. **It leaves your computer**: it is copied to Google's computer for the session.

**Or on any Linux computer with an NVIDIA GPU** (a rented one, or WSL with a recent NVIDIA card):

```bash
FLAME_DIR=/path/to/flame bash gpu/setup_env.sh          # once: 30 to 60 min, about 6 to 8 GB of downloads
bash gpu/build_head.sh my-video.mp4 /path/to/build      # tracking + training; again with the same folder to continue
```

Hardware: an NVIDIA GPU with compute capability 7.0 or more and **11 GB or more of memory** (GaussianAvatars was made on an RTX 2080 Ti;
a free Colab T4 has 15 GB). Time on a T4, estimated, *not run*: setup 30 to 60 min per session, tracking 1 to 2 h, training 2 to 4 h for
150,000 steps. The scripts keep their progress in the build folder (on Drive in Colab) and continue where they stopped.

Settings: `ITERATIONS` (150000; more is sharper), `FPS` (15), `LANDMARKS` (`star`, or `face-alignment` if STAR's model download from
Google Drive fails). The export alone: `python gpu/export_head.py --ga-root ~/head3d/GaussianAvatars --model-dir BUILD/model --out head.gshead`.

## What was checked, and what was not

Checked (2026-12-21):

- **The viewer** draws a head drawn in code (`heads/synthetic.js`, 60,000 splats) in headless Chrome with software WebGL on GitHub
  (`.github/workflows/render-head.yml`, pictures on the branch `render-shots-head`): front, sides, back, close up, jaw open, round and wide
  lips, blink, talking. The workflow fails if a picture comes out without the head.
- **The splat maths**: turning, moving and scaling the whole mesh moves and turns every splat the same way; every synthetic splat stays on
  its triangle; the triangle frame matches GaussianAvatars' definition (frontend `npm test`, `test/heads.test.js`).
- **The file format**: Python writes, the browser reads the same numbers (a shared fixture, `frontend/test/fixtures/tiny.gshead`).
- **The exporter** with a stand-in head model (`gpu/tests/`): colours, opacity, sizes, dropping faint splats, the jaw's direction, the
  solved shapes moving the right landmarks the right way, refusing a head that does not match its mesh.
- **The video checks** (`backend/tests/test_headfile_capture.py`).

Not run or not seen:

- **The GPU build** (`setup_env.sh`, `build_head.sh`, the notebook): no NVIDIA GPU was available. The commands follow VHAP's and
  GaussianAvatars' own instructions at the pinned commits, but the install (old versions: Python 3.10, PyTorch 2.2, numpy 1.22) is where
  such builds usually fail, and nothing has proven it here.
- **A real head in the viewer**: only the drawn test head has been drawn. How sharp a head from a phone video looks, how far round the back
  holds up, and whether the solved lip and lid shapes look natural on a real face, are unknown until a build is done.
- **The exporter on real FLAME**: tested with a stand-in model only. It relies on GaussianAvatars' FLAME code, the 68 landmarks coming
  first in FLAME's landmark file, and FLAME's jaw turning about x.
- **The backend routes** (`backend/tests/test_heads.py`) were written but not run here (FastAPI and OpenCV are not installed on this
  machine); the video reading uses OpenCV, so which phone formats it reads on Windows is unchecked.
- **Speed on the laptop**: the synthetic head drew in about 2 ms in headless Chrome; a real head has 50,000 to 200,000 splats. Expect it
  to be slower than the body on Intel graphics; not measured.
- **The app panel** in a real browser.

## Known limits

- One colour per splat: no view-dependent shine (the training is set to `--sh_degree 0` to match).
- Lighting is baked in from the video: the head does not follow the stage lights.
- The head floats at standing height without a body.
- The mouth inside (teeth, tongue) is only as good as what the video showed; FLAME's teeth are a simple shape.
- Hair moves with the head as one piece.
