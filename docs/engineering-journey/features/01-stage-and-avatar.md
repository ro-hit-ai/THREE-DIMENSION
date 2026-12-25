# Chapter 1: The stage and the stand-in avatar

**Commit:** `9886a2d`, 16 December 2026, 11:42 · 25 files, 1,755 lines, of which 830 are the package lock file
**The one idea to take away:** a simple body with a good interface outlives a beautiful body with a bad one.

![The first version, run again: standing, wave, think, success](../pictures/m0-first-version.webp)

*The first version, run again for this book. "Backend: offline" is correct here: only the page was started.*

## 1. What was asked for

**Recorded** (README and `CLAUDE.md` in the first commit). A web app with a 3D avatar that can be turned 360 degrees and make gestures, and that later
speaks, explains topics and is recorded to video. Everything built by us, on one's own computer, at no cost, with no hosted AI.

**No record** of the first request in its own words. The session records found so far begin on 21 December.

## 2. How the requirement was analysed

**Recorded.** The wish was cut into what is needed now and what comes later. `docs/ROADMAP.md` lists M0 (skeleton, stand-in, gestures), M1 (photo),
M2 (avatar from the photo), M3 (speech), M4 (video) and M5 (local models), with the rule "One milestone at a time; stop and review after each."

**Inferred.** The hard part was the avatar that looks like a photo. M0 leaves it out completely and asks a smaller question first: *can we show a
body, move it, and later replace it without starting again?*

## 3. How it was broken into parts

**Recorded** in the file layout:

| Part | File | Its only job |
| --- | --- | --- |
| Stage | `frontend/src/stage.js` | light, ground, camera, turning |
| Body | `frontend/src/avatar/rig.js` | 16 named joints with shapes hung on them |
| Gestures | `frontend/src/avatar/gestures.js` | numbers over time, no shapes |
| Animator | `frontend/src/avatar/index.js` | mixes gestures and moves the joints |
| Page | `frontend/src/main.js` | buttons and the drawing loop |
| Backend | `backend/app/main.py` | one address, `/api/health` |

## 4. What code was studied first

There was none: this is the first commit. **No record** of other projects or examples that were looked at.

## 5. Why this technology

**Recorded** as rules, without reasons: Three.js and Vite, plain JavaScript, "no React, no TypeScript"; Python and FastAPI.

**Inferred** reasons:

- **Three.js** gives lights, shadows and a tree of objects over WebGL, so nobody has to write graphics-card code by hand.
- **No React.** React is good at keeping a page of text and buttons in step with data. Here nearly everything on screen is redrawn 60 times a second
  by the 3D loop, and the page around it was six buttons and a badge.
- **FastAPI** is Python, and the next milestones needed Python's image tools: OpenCV came in with M1.
- **Vite** serves the page and passes `/api` on to the backend, so the browser sees one address and no cross-origin rules get in the way.

## 6. What else could have been chosen

**No record** that alternatives were compared for M0. For your own study, these were the real options:

| Choice made | Alternative | What the alternative would have cost |
| --- | --- | --- |
| Gestures as functions in code | Animation clips made in a 3D program | Files to make and load, and clips fit the skeleton they were made for |
| A body from simple shapes | A downloaded character at once | Licences, file loading and a skeleton to understand before anything moves |
| Own small animator | Three.js `AnimationMixer` | It plays clips; gestures here are functions, and they change with reduced motion |

## 7. How it was built: the mechanisms

### A body is a tree of joints

A joint is an empty `THREE.Group` with a position. The wrist is a child of the elbow, the elbow of the shoulder, the shoulder of the spine.
Turn the shoulder and everything below it follows. Two conventions make the numbers readable: the avatar faces +Z, and every limb hangs down along
-Y from its joint. So "raise the right arm sideways" is one number, `shoulder_r` z = -1.35 radians (about 77 degrees).

### A gesture is a function of time

```js
pose(t, ctx) -> { rot: { jointName: [x, y, z] }, rootY? }
```

The same `t` always gives the same pose. Nothing is remembered between frames, which is why a test can ask for the pose at any moment without a
screen. A gesture names only the joints it needs. The others keep breathing.

### Mixing: layers and weights

Each frame, `update(dt)` does this:

1. Work out the idle pose (breathing and a slight sway).
2. For each playing gesture, work out a weight from 0 to 1: rising while it fades in, 1 in the middle, falling while it fades out.
3. Move each named joint from where it is towards the gesture's value by that weight: `lerp(current, target, weight)`.
4. Add the rest pose and write the result to the joints.

**A worked example (measured).** `wave` fades in over 0.4 s. After 0.1 s the raw weight is 0.25. The easing curve turns that into
4 × 0.25³ = 0.0625. The shoulder moves by 0.0625 × -1.35 = -0.084 from its rest value of -0.08, which gives -0.164. The program gave -0.166; the
small rest is breathing. After 0.2 s it is at -0.757, after 0.4 s at -1.430. Slow, fast, slow: that is what makes it look alive.

### Two small protections

- `dt` is limited to 0.1 s. When a browser tab sleeps and wakes, the first `dt` can be minutes long, and a gesture would jump to its end.
- `play()` returns a promise that resolves when the avatar is back at rest. Interrupted gestures resolve too, so nobody waits for ever.

## 8. Which files, and why

All of them were new. The one to study is `avatar/index.js`. Its first line says "the ONLY thing the rest of the app talks to". Its header also
says how to replace the body: return the same shape from another factory. That is a plan for M2, written into M0.

## 9. What went wrong

**No record.** M0 arrived as one finished commit, so every mistake made before 11:42 is gone.

**Measured** while writing this chapter, two flaws that shipped:

1. **The hair covers the eyes.** Look at the picture: the dark cap comes down over them. No test looks at the picture, so all of them pass.
2. **An interrupted gesture dips.** Start `success` during `wave`: the right arm goes *down* first, then up. See [B-001](../debugging.md#b-001).

## 10 and 11. Debugging and fixes

**No record** for M0 itself. The analysis of flaw 2 is in the debugging journal as a worked example. It is still in today's version, and this branch
does not change it, because it changes nothing in the app.

The mannequin's hair was never changed either: `rig.js` has had no commit since the first one. The bodies people see today have other heads.

## 12. How it was tested

**Recorded:** 10 frontend tests and 2 backend tests. **Measured:** all 12 pass today, on Node 22 and the same Three.js version (0.187).

The interesting part is *how* one tests something that is meant to look right:

- `wave`: the wrist is more than 10 cm above the shoulder.
- `think`: the wrist is less than 20 cm from the chin.
- `success`: both hands are above the head and the body leaves the ground.
- Reduced motion: no hop at all.
- Every gesture, every 0.05 s: only known joints, only finite numbers.

They test the *meaning* of a pose instead of its exact numbers, so somebody may adjust a gesture without breaking them. `docs/AVATAR.md` is honest
about the limit: "visual quality is not judged by tests." The covered eyes prove it.

## 13. From the first version to today

| File | Lines then | Lines at `9cc4344` | Commits (no merges) |
| --- | ---: | ---: | ---: |
| `avatar/rig.js` | 124 | 124 | 1 |
| `avatar/gestures.js` | 110 | 191 | 6 |
| `avatar/index.js` | 98 | 281 | 37 |
| `stage.js` | 78 | 224 | 23 |
| `main.js` | 73 | 641 | 79 |

- **The body was replaced and the gestures stayed.** The styled body came 63 minutes later (`2bff8f3`) without touching `gestures.js`.
- **The realistic man had a foreign skeleton.** `retarget.js` (`a1429d0`) turns its bones after our 16 joints, "so the existing gestures work on it
  unchanged".
- **Breathing became less mechanical.** `7beeb30` replaced the sine wave: "A plain sine reads as a machine."
- **Standing became a pose of its own.** On 26 December `stand.js` put the weight on one leg (`071fe59`).
- **The page became the crowded place.** `main.js` grew almost nine times. It has no interface protecting it, and every feature adds a line there.

## 14. What to learn from it

1. **Build the replaceable version first.** The stand-in is ugly, and it was never wasted: it fixed the 16 names that every later body obeys.
2. **Put the border where the change will come.** The project knew the body would change, so the border runs between body and gestures.
3. **Pure functions are easy to test.** No screen, no waiting: ask for t = 1.4 and measure the wrist.
4. **Tests answer only what they are asked.** "No snap in the first frame" passed. Nobody had asked about the next ten.
5. **One commit per milestone hides the journey.** The result is clean, and the mistakes that taught something are lost.

## Try it yourself

```bash
git worktree add ../m0 9886a2d
```

Then, in `../m0/frontend`, run `npm install`, `npm test` and `npm run dev`.

1. Give `wave` the joint name `elbow_right`. Which test fails, and what does it say?
2. Take out the 0.1 s limit on `dt`, start `success`, and leave the tab for a minute.
3. Write a gesture `shrug` with the two shoulders and elbows. You should not need to open `rig.js`.
4. Write the test that would have caught the dip in B-001.

## Sources

`9886a2d`, `2bff8f3`, `a1429d0`, `7beeb30`, `071fe59`; `docs/AVATAR.md`, `docs/ROADMAP.md`, `README.md` and `CLAUDE.md` as they were in `9886a2d`.
Measured with the files of `9886a2d` in a separate folder, in headless Chromium for the pictures.
