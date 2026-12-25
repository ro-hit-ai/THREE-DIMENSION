# Chapter 5: Facial tracking and mirror mode

**Commits:** `ea634d2` (17 December, in the backend), `bd23794` (23 December, in the browser), `37328ad` (25 December, with friends)
**The one idea to take away:** a tracker gives you noisy opinions, not facts. The work is what you do between its numbers and the avatar.

## 1. What was asked for

**Recorded** (`docs/MIRROR_MODE.md`, pull request 28). The avatar should copy the user's face through the webcam, live. Later the same on a walk, in the car and in groups, so
friends see each other's real expressions without seeing each other's camera.

## 2. How the requirement was analysed

**Recorded.** Three questions: how to read a face (somebody else's model), how to turn readings into an avatar (our own work), and what may leave the computer (the picture: never).

## 3. How it was broken into parts

| Part | File | Knows about |
| --- | --- | --- |
| Tracker | `frontend/src/mirror/tracker.js` | MediaPipe only |
| Meaning | `frontend/src/avatar/mirror.js` | numbers only: no camera, no page, no 3D |
| Avatar | `setMirror(state)` in `avatar/index.js` | how to give the head and face to the state |
| Camera and button | `frontend/src/mirror/panel.js`, `follow.js` | permission, errors, preview |

The middle part is *pure*: numbers in, numbers out. So nearly all of it can be tested without a camera.

## 4. What code was studied first

**Recorded.** MediaPipe's own package was opened and read before use. Versions from 1.0.0 on send usage figures to a Google server every minute. Version 0.10.35 has no such code, so
exactly that one is pinned. Two other open pull requests (moods, conversation) were read as well, so that the new lines would not collide with them.

## 5. Why this technology, and 6. what else

**Recorded:** MediaPipe Face Landmarker is free (Apache-2.0), runs in the browser, and its model is 3.76 MB. The files are served by our own app.

*For your own study*, the alternatives: sending the video to a server (against the project's rules and against privacy), or training a tracker (needs thousands of faces). **No record** that other
ready-made trackers were compared.

## 7. How it was built: the mechanisms

### What MediaPipe gives

For each picture: 468 and more points on the face, 52 *blendshape* scores from 0 to 1 (`jawOpen`, `eyeBlinkLeft`, `mouthSmileRight` …), and a 4 × 4 table of numbers, the *transform*, that says how the head is turned.
It works in two steps. A small network finds the face; a second one places the points inside that area. In the next picture it looks near the last place first, which saves time.

### From score to lid

A shut eye should score 1. In the check it scored 0.35 to 0.4, and an open eye 0.05 to 0.15. Used directly, the avatar would never quite close its eyes and never quite open them. So the lid follows a
*ramp*: a little above the person's own open value counts as 0, about 0.4 counts as 1, and everything between is stretched. Smiles and jaw lose the person's resting value in the same way.

### Straight ahead is something you learn

A webcam sits above the screen, so a person looking at the screen seems to look down. The first 0.6 seconds are taken as "straight ahead" and subtracted. This is the kitchen scale from B-005 again.

### Calm and quick at once

Raw readings tremble. A plain smoothing filter calms them and makes everything late. The *One Euro filter* changes its strength with speed: slow movement, much smoothing; fast movement, little.

**Measured** for this book with the app's own filter: trembling of ±0.01, 30 readings a second, then a quick turn.

| Filter | Trembling left | Reaches 90% of the turn after |
| --- | ---: | ---: |
| plain (same strength always) | 0.0014 | 0.40 s |
| One Euro | 0.0014 | 0.23 s |

Equally calm, and almost twice as quick.

### Share the turn

35% of a head turn goes to the neck and 65% to the head. A neck that does nothing looks stiff. Turn, nod and tilt are limited (0.75, 0.5 and 0.45 radians), because beyond that the model's neck folds badly.

## 8. Which files, and why

`setMirror` is one more method on the avatar's interface. In a live room the *state* is sent, never a picture: a few numbers for head, eyes, lids, brows and mouth (`cleanMirror` in `rooms/protocol.js`), and
the receiving page gives them to its copy of the avatar with the same `setMirror`.

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| Blinks did not close the eye | [B-012](../debugging.md#b-012) |
| The stage stuttered while the camera was on | [B-013](../debugging.md#b-013) |

Also recorded: the first two runs of the check failed (`bd23794`, `dbdaf0a`), one of them over file paths of the pinned version. And in the backend, MediaPipe had to move into a process of its own
because it wanted another OpenCV.

## 12. How it was tested

The nicest test in the project is a closed loop (`tools/render-mirror.mjs`, on GitHub):

1. The avatar's head is drawn in a known pose.
2. The *real* tracker reads that picture.
3. A second avatar copies the reading.
4. Is it in the pose of the first?

31 checks passed that way without any real face. What it could not show is named in the document: a real webcam, a real face, and how it feels.

## 13. From the first version to today

Outline from one photo, in Python (17 December) → live in the browser (23 December) → eyebrows and wide eyes, read beside the page instead of on it, in hangouts (25 December). MediaPipe is used twice
for different things: once to *measure* a photo, once to *follow* a face.

## 14. What to learn from it

1. **Read what a package sends home.** Pinning a version was a privacy decision.
2. **Calibrate to the person,** not to the ideal.
3. **Send meaning, not raw data.** Twenty small messages a second instead of a video, and nobody's face leaves the room.
4. **Close the loop.** If you can draw what you want to detect, you have a free test.

## Try it yourself

1. In `mirror.js`, set `beta` to 0 in `oneEuro`. Shake your head. Then set `minCutoff` to 10 and hold still.
2. Set `NECK_SHARE` to 0, and to 1.
3. Print the score `eyeBlinkLeft` while you close one eye. What is *your* range?

## Sources

`ea634d2`, `bd23794`, `dbdaf0a`, `3cb5c09`, `2ff6ab2`, `37328ad`; `docs/MIRROR_MODE.md`, `docs/FACE_OVAL.md`; pull request 28; the runs of "Mirror mode check".
