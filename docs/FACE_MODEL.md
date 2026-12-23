# Face shape from a 3D face model (realistic body)

**Status: on when the face outline is set up** (`docs/FACE_OVAL.md`): the same MediaPipe run that reads the outline now also gives the face's
468 points in 3D. Without them (outline not set up, or a photo measured before this change: press "Reset to photo" or upload it again), the head keeps the outline fit, as before.

## What it does

Before, the realistic head was the shipped Rocketbox head, stretched: wider or narrower per row to match the outline, the chin moved, and "fullness"
added for round faces. The head kept its own lean bone structure, and depth was a guess.

Now a statistical 3D face model is fitted to the photo's 3D points and the head takes the model's shape:

1. **Fit** (`frontend/src/avatar/faceModel.js`, `fitFace`): the pose of the face (turn, scale, shift) and the weights of 50 identity shapes and 30
   expression shapes that bring the model's 468 points closest to the photo's. It is a regularised least-squares fit: a face the model finds
   unlikely costs more, so noise and a few bad points cannot make a strange head. The photo's depth counts a third as much as width and
   height (the landmark model guesses depth); the points on the outline of the face and the inner edges of the lips count half.
2. **Expression is read, not kept**: a smile or an open mouth in the photo is explained by the expression shapes, so it does not end up as wide cheeks or a long chin. The avatar gets the identity only.
3. **Shape** (`shapeDeltas`): the identity weights, measured against the shipped head's own weights, move every vertex of the head and its hair.
   Then, as in the rest of the photo fit, everything is in eye distances: the head is scaled and shifted so the eyes stay where they are (the eyeballs are separate and the photo is fitted to them).
   - The weights are not measured against the head's own (`c0`) but against what the same reading gives for pictures of the shipped head itself (`SHIPPED_READING`).
     The landmark model leans towards an average face: without this the shipped head came back from its own picture with the hairline 16 mm lower and the underside of the
     chin 12 mm higher, and so did every person. Read it again when the landmark model, the head or `FIT` changes.
   - Hair built in code (`hairStyles.js`) is moved with the skin (`skinMoves`, `headFit.js`).
   - Known from a front photo: the face (width and height of everything, and some depth). Not known: the back of the head and neck. Behind
     the ears the head only follows the width of the face and keeps its own height and depth; the back of the neck keeps its place.
   - Around the eyes nothing moves (the lids stay round the eyeballs); the end of the neck stays joined to the body.
   - The result is symmetric (a slightly turned head or uneven light must not bend the face).
   - The edge of the face is held to the outline measured in the photo (`trimToOutline`, `headFit.js`): the model's points are least certain there, and a face
     that was right in front could bulge at the jaw corners below the ears. The face narrows from the cheekbones to the chin as in the photo; it is never made wider.
4. The photo is painted on as before (the eyes, nose and mouth of the photo on those of the head); on the chin and jaw it is looked up where each vertex is shown, so the chin is not moved twice (`photoLift`).
5. When the model shapes the head, the outline fit and the fullness step aside (the model has both), and the backend sets the landmark width and jaw estimates back to the base head, as it does for the outline. Ears and the side photo's profile still apply on top.

**Guards** (`checkFit`): the fit is used only when its points are within 0.06 eye distances of the photo's on average, the head is turned or
tilted less than 17 degrees (20 sideways), and every weight is a number; the weights are then clamped to 3.5 standard deviations. The backend
first checks that all 468 points are there, are stable (the same face at 0.75 size moves them by at most 0.04 eye distances, median), and that the head faces the camera.
The panel says which was used: "Face shape: fitted to your photo with a 3D face model", or the outline line with "3D face model: not used (reason)".

## The model

[ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit) (USC Institute for Creative Technologies, **MIT licence**, commit `da5f95a`): a neutral
face with 100 identity shapes (principal components of light-stage scans; weights are about normal with standard deviation 1) and 57 expression shapes. The first 50
identity shapes are used (mode 50 moves the face about 0.15 mm on average, mode 0 about 3.5 mm); the rest stay at the shipped head's own weights.

The 468 points are MediaPipe's: their place on the ICT face was found from MediaPipe's canonical face mesh, `canonical_face_model.obj` (google-ai-edge/mediapipe,
`mediapipe/modules/face_geometry/data/`, **Apache-2.0**, SHA-256 `8bac8044…0c54e618`).

Not used, and why: the Basel Face Model and FLAME (non-commercial licences, sign-up needed), Deep3DFaceRecon and similar networks (need PyTorch
and their own non-commercial models). ICT-FaceKit is MIT, needs no account, and the fit is small enough to run in the browser in a few milliseconds.

## Files

| File | What | Licence |
|---|---|---|
| `frontend/public/models/face-model/face-model.bin`, `.json` (0.84 MB) | 50 identity shapes on the shipped head's 1677 and the hair's 334 vertices (int16), on the 468 points (int16, plus the mean as float32), 30 expression shapes on the 468 points, the eyes, mirror pairs | Derived from ICT-FaceKit (MIT) and MediaPipe's canonical mesh (Apache-2.0): both licence texts are next to the files |
| `frontend/tools/build-face-model.py` | Makes those files (numpy only). How: fits the ICT model to the shipped head (closest points both ways, plus eyes, nose tip, mouth corners, chin and lips as anchors; median 1.7 mm apart on the skin), then takes the identity shapes at the closest point of every head and hair vertex; vertices with no close point (inside the mouth, the end of the neck) take their nearest matched neighbours'. The same for MediaPipe's canonical mesh (median 0.9 mm). | |

To build again: check out ICT-FaceKit and download `canonical_face_model.obj` (both on GitHub, about 400 MB and 46 kB), then

```
python frontend/tools/build-face-model.py --ict <ICT-FaceKit> --canonical <canonical_face_model.obj> --glb frontend/public/models/male08/male08.glb --out frontend/public/models/face-model
```

## Measured (computer-made faces; no real photo)

`frontend/test/facemodel.test.js` makes faces with the model itself (random identity weights), turns them up to 9 degrees, adds noise to the
points (0.012 eye distances, three times that in depth) and scales the depth by 0.8 to 1.2, then fits:

- On the front of the face the fitted head is on average about 2 mm from the made-up face; the shipped head is about 4.6 mm from it.
- A smile or an open mouth moves the fitted head shape by less than 1.2 mm (and much less than a fit without expressions).
- Turned heads and points that are no face are refused.

**Not checked**: a real photo. A real photo's points come from MediaPipe, which has its own errors (it leans towards an average face, and its
depth is a guess), so the shape from a real photo may be closer to average than the person. Perspective (a phone held close makes the nose
look bigger) is not modelled. How it looks in your browser, with your photo: please try it and send a screenshot.

The female head uses the same model through a map of its own: see "Photo face" in [FEMALE_BODY.md](FEMALE_BODY.md).

## Where the eyes of the photo are

The photo is placed on the head by its eyes, so an eye point that is off shows twice: the model's eye and, beside it, the photo's. `frontend/src/avatar/findEyes.js` looks for them:
it starts from the landmark model's irises (`measurements.features.iris_right/left`, only used when near the face detector's points) and corrects them by the edge of the iris.
Without the landmark model a dark spot is searched near the detector's points. Unless the edge of an iris confirms it, it may move an eye by at most 0.07 eye distances: in a photo with pale eyes under
shadowed brows the search took the shadow for the iris and moved one eye by 0.18. Photos measured before this need "Build avatar from photo" once more.

## Brows and loose hair

Dark pixels of the photo above the eyes are painted over with skin, because they are usually a fringe. A brow was told apart by the bright skin above it, which fails when that skin is in
shade or hair hangs beside it: then half a brow was erased, and the shade of the eye socket with it (it looked like a crease between the brows). The face points say where the brows are
(`browsOf` in `maleRig.js`): the brows and everything below them stay, and only what is above them can be hair. Without the face points the old rule applies.
Still visible: a faint line where a lock of hair crossed the forehead, and a hard shadow on the face stays in the picture.

## What ten real photos changed (2026-12)

Tried with ten press-style photos (five men, five women; not in the repository). What was wrong and what the code does now:

- **Eyes too dark** (blue eyes looked black, everybody looked stern): the contrast of the eye is now turned around the brightness of an iris, the lids shade a photo's eye only a quarter,
  and a lamp's reflection is replaced by the usual colour of the iris instead of the darkest spot near it (`eyes.js`, `addEyes` in `maleRig.js`).
- **Brows and lashes drawn out into streaks at the temple**: the edge of the face was read from colours and stopped too early in shade. It is now never narrower than the face points say (`withFaceEdge`).
- **Short beards** were missed or became full ones: `detect_facial_hair` looks at both jaw sides and the roughness of the chin, and `beard_density` (0.2 to 1) sets how long and dense the 3D beard is. Fewer grey hairs.
- **Light from one side** (`measureSideLight`): the dark half is brought to the skin's brightness. Where a hard shadow is too dark for that, the same place on the lit half of
  the face is shown instead, mirrored; in very hard light also around the eye and for the eyeball. Small marks on the shaded side are lost there.
- **An eye of a turned head** came out with an iris as wide as the eye: eyeballs now always use the photo's own scale (`eyeballU`).
- **Flash highlights** no longer end as grey patches: they take the skin's colour.
- **Hair**: a rim light on one side is not grey hair any more, and hair that merges with a dark wall is no longer read as shaved.
- A head turned up to about 17 degrees keeps its 3D points; a soft photo gives a warning, only a really blurred one is refused.

**Limits**: thresholds come from these ten photos only. An open, laughing mouth looks odd at rest (the photo check warns about it). Ears, back of the head and the far sides of the face are not in a front photo.
