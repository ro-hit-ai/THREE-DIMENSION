# Chapter 2: Photo to avatar

**Commits:** `f853afa` (16 December, 11:58) to `65db567` · about nine days, longer than any other feature
**The one idea to take away:** measure what you can, say what you cannot, and let every measurement have a safe value to fall back on.

## 1. What was asked for

**Recorded** (`docs/ROADMAP.md`). Milestone M1: upload a photo, with face checks. Milestone M2: an avatar made from that photo. Everything stays on the
owner's computer, and nobody pays for anything.

## 2. How the requirement was analysed

**Recorded** in the order of the milestones and documents. "Make an avatar from my photo" hides four different questions:

1. Is this picture usable at all? (`docs/PHOTO_CHECKS.md`)
2. What can be measured in it: skin, hair, proportions? (`docs/AVATAR_SPEC.md`)
3. How does the face itself get onto a 3D head? (`docs/PHOTO_FACE.md`)
4. How does the head take the *shape* of the person? (`docs/FACE_MODEL.md`)

Each got its own answer, and each one works without the next.

## 3. How it was broken into parts

| Step | File | In | Out |
| --- | --- | --- | --- |
| Take the picture in | `backend/app/imaging.py` | any upload | a clean JPEG without hidden data |
| Find the face | `backend/app/faces.py` | picture | box and five points |
| Judge it | `backend/app/checks.py` | picture, face | pass, warning or refusal, with a reason |
| Measure | `backend/app/analysis.py`, `spec.py` | picture, face | a small list of numbers, the *spec* |
| Cut out the face | `backend/app/texture.py` | picture, face | a square picture with soft edges |
| Put it on the head | `frontend/src/avatar/facePatch.js`, `maleRig.js` | spec, picture | a head that looks like the person |

## 4. What code was studied first

**Recorded.** For M1 there was only M0 to build on. The new pieces were the detector (YuNet, 232 KB, MIT licence, run by OpenCV) and later MediaPipe's
face landmarks and the ICT-FaceKit face model. For each, licence and size were written down before it was used.

## 5. Why this technology

- **YuNet through OpenCV.** *Recorded:* small, free, no graphics card.
- **SQLite and a folder.** *Recorded:* `storage/avatars/<id>/photo.jpg` and one database file. *Inferred:* one user, one computer, nothing to install.
- **MediaPipe's landmarks as an optional extra, in its own process.** *Recorded:* its package wanted another OpenCV than ours. In its own environment
  the two cannot disturb each other, and without it the app falls back to the five points (`ea634d2`).
- **ICT-FaceKit for the shape.** *Recorded:* MIT licence. The better-known Basel and FLAME models were refused because of their licences.

## 6. What else could have been chosen

**Recorded** in `docs/M4_FEASIBILITY.md`: programs that turn a photo into a whole 3D person. All that were studied needed an NVIDIA graphics card, which
the laptop does not have. They were parked the same day, and measuring plus painting became the way (see [chapter 4](04-bodies-hair-clothes.md)).

## 7. How it was built: the mechanisms

### Trust the content, not the name

An upload is *decoded* to learn what it is; the file name proves nothing. Then it is written again as a new JPEG. That removes hidden data such as the
place where the photo was taken. A refused photo is not kept.

### Measuring a colour without being fooled

One pixel of skin may be a spot, a shine or a shadow. So the skin colour is taken in three layers: three patches of the face; in each, the darkest and
brightest 15% are dropped and the median taken; then the median of the three. A strong shadow on one cheek spoils one patch, and the median ignores
it. Hair that cannot be read with confidence gives `null`, not a guess.

### The square that fits every face

The face is turned until the eyes are level, then cut out as a square. Its side is 2.9 times the distance between the eyes, and the eyes sit 42% from the top.
So in *every* texture the eyes are in the same place, whoever is in the photo. Worked example: eyes 200 pixels apart give a square of
580 pixels, with the eye line 244 pixels below its top edge. An oval fades the edges to nothing, so the photo melts into the painted skin.

### From flat picture to shaped head

A photo is flat; a head is not. MediaPipe estimates 468 points on the face. ICT-FaceKit describes faces as an average plus 50 "sliders" (identity shapes) and
30 more for expression. The fit looks for the slider values whose points lie closest to the measured ones. It is *regularised*: large values cost
something, so noise does not become a strange face. On made-up faces with a known answer the error was 2 mm, against 4.6 mm for the unchanged head.

## 8. Which files, and why

Besides the table above: `avatars.py` (the addresses under `/api/avatars`), `db.py`, `ovals.py` (the outline from MediaPipe), `hair.py`, `glasses.py`,
`profile.py` (a side photo). In the browser: `faceModel.js`, `headShape.js`, `headFit.js`, `findEyes.js`. The rule behind the split: Python looks at the
photo, the browser builds the body, and only the spec and one picture pass between them.

## 9. What went wrong

**Recorded**, and there is a lot of it. The four most instructive:

| Problem | Entry |
| --- | --- |
| A face that fills the photo was not found | [B-003](../debugging.md#b-003) |
| The face was shaped correctly and nothing changed on screen | [B-004](../debugging.md#b-004) |
| A picture of the head came back with a different head | [B-005](../debugging.md#b-005) |
| The iris search moved the eye onto the brow | [B-006](../debugging.md#b-006) |

And smaller ones: a grey block on the cheek, a jaw that bulged (`3e79a47`), a chin about 11% too high that took two corrections (`214617f`, `65db567`), eyes made 30% larger
(`64cc5f5`) and then put back (`81e2f17`).

## 10. How the causes were found

One method appears again and again: **feed the machine something whose answer you know.**

- Known faces at known sizes showed at which sizes YuNet fails (B-003).
- A picture of the app's *own* head, measured as if it were a photo, showed the measuring tool's own error (B-005).
- Made-up faces built from known sliders showed how good the 3D fit is.

The grey cheek was found the other way, by ruling out one cause after another until only the photo stretched around the side of the head was left.

## 11. How it was fixed

See the journal entries. The pattern of the fixes matters too: most of them *limit* a clever step with a plain one. The iris search may move an eye by at most 0.07
unless an edge confirms it. The jaw is held to the measured outline. A detection must also pass a check of its geometry and of how much skin is in it.

## 12. How it was tested

- Backend tests never use a real photo. A `FakeFaceDetector` says where the face is, and the pictures are drawn by code. That keeps private photos out
  of a public repository, and tests get exact answers.
- The price is named in many commits: "not verified on a real face". When ten real photos were finally tried (`ab76cf5`), the sharpness
  limit fell from 40 to 12, with only a warning up to 120 (`0499240`). The drawn faces had been unrealistically crisp.
- One result was negative and written down anyway: correcting a colour cast from the whites of the eyes (`62ed75d`) did nothing on both real test photos.

## 13. From the first version to today

| Date | The face is |
| --- | --- |
| 16 December | five points, a flat patch on a styled head |
| 16 December, afternoon | the same patch on a realistic head |
| 17 December | cut along a measured outline: chin error 0.091 → 0.015 of an eye distance on three photos (`ea634d2`, `ef07803`) |
| 19 December | hair measured from the photo (`25c7910`) |
| 21 December | an optional side photo adds the profile (`fc61177`), and the head itself takes the person's shape (`0a51f5e`) |
| 23 December | the tool's own error is taken off (`2f2a96d`) |

## 14. What to learn from it

1. **Calibrate the ruler.** Before you trust a measurement, measure something you know.
2. **"I don't know" is a result.** `null` for hair is better than brown hair on everybody.
3. **Test pictures are not photos.** Synthetic data finds logic errors. Only real data finds wrong limits.
4. **Write down what did nothing.** It saves the next person the same afternoon.

## Try it yourself

1. In `backend/app/texture.py`, change `SIDE_FACTOR` to 2.0 and build an avatar from a drawn face. What is missing, and why?
2. Take the median out of the skin measurement and use the plain average. Draw a face with one dark cheek and compare.
3. Run `pytest tests/test_detector_scaling.py`, then allow only one working size in `faces.py`. Which faces are lost?

## Sources

`f853afa`, `2bff8f3`, `eff1692`, `f41d6ed`, `ea634d2`, `ef07803`, `25c7910`, `a54eb50`, `0a51f5e`, `2f2a96d`, `3e79a47`, `1d762f6`, `ab76cf5`, `0499240`, `62ed75d`, `fc61177`, `214617f`,
`65db567`, `64cc5f5`, `81e2f17`; `docs/PHOTO_CHECKS.md`, `docs/AVATAR_SPEC.md`, `docs/PHOTO_FACE.md`, `docs/FACE_OVAL.md`, `docs/FACE_MODEL.md`.
