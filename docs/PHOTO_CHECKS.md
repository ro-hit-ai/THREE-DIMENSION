# M1: photo upload and face checks

## API

| Route | Behaviour |
| --- | --- |
| `POST /api/avatars` | multipart: `file` + `consent=true`. 201 with metadata if accepted. Errors: 400 `consent_required` / `empty_file`, 413 `file_too_large` / `too_many_pixels`, 415 `not_an_image` / `unsupported_type`, 422 `resolution_too_low` / `checks_failed`, 503 `detector_unavailable`. Body is `{"error": {"code", "message"}}`; `checks_failed` also carries `image`, `faces`, `checks` so the UI can explain. |
| `GET /api/avatars/{id}` | metadata, faces, checks |
| `GET /api/avatars/{id}/photo` | the stored JPEG (`Cache-Control: private, no-store`) |
| `DELETE /api/avatars/{id}` | 204; deletes the row and the whole `storage/avatars/{id}/` folder |

## Privacy / storage

- Files: `storage/avatars/<random 32-hex id>/photo.jpg`; table in `storage/avatars.db` (SQLite, standard library). `storage/` is git-ignored.
- The uploaded file name and Content-Type are never used. The format is decided by decoding the bytes (JPEG/PNG/WebP only).
- EXIF orientation is applied to the pixels, then the image is re-encoded as a new JPEG with no metadata (no EXIF, GPS, ICC, XMP).
- Rejected photos are not stored at all.
- IDs are validated as 32 hex characters before touching the file system.

## Checks (all in `app/checks.py`, thresholds in `app/config.py`, results `pass` / `fail` / `skip`)

| id | rule (default) | hard? |
| --- | --- | --- |
| `one_face` | exactly one face | yes |
| `face_size` | face width >= 18% of the image and >= 120 px | yes |
| `sharpness` | variance of the Laplacian of the face crop (normalised to 256 px wide) >= 12; under 120 only a warning | yes |
| `lighting` | mean gray of the face between 50 and 215 | yes |
| `frontal` | nose offset from the eye midpoint <= 0.30 of the eye distance, eye line tilt <= 20 deg; skipped if no landmarks | yes |

Every check currently rejects the upload when it fails. The thresholds are first guesses and are NOT tuned on real photos: run
`backend/scripts/check_photo.py` on a few of your own photos and adjust `Settings` (or `.env`) if good photos are rejected.

## Face detector

`app/faces.py`: `FaceDetector.detect(bgr_image) -> list[Face]` (`box`, `score`, optional `landmarks`).
`YuNetDetector` uses `cv2.FaceDetectorYN` with `backend/models/face_detection_yunet_2023mar.onnx`
(232,589 bytes, SHA-256 `8f2383e4...2552fa4`, MIT license, see `backend/models/LICENSE-yunet.txt`; from github.com/opencv/opencv_zoo).
`FakeFaceDetector` is what all tests use.

## Trying it with your own photo (nothing leaves your computer)

1. Without storing anything: `cd backend; .\.venv\Scripts\python scripts\check_photo.py C:\path\to\photo.jpg`
2. In the app: start both servers, open http://localhost:5173, use the "Your photo" panel. Accepted photos are saved to
   `storage/avatars/...`; use "Delete photo" (or `DELETE /api/avatars/{id}`) to remove them.

## Face detection at several sizes (bug fix)
YuNet only measures faces reliably when they are roughly 20-320 px wide in the image it is given. With one working size
(1024 px) a close-up selfie came back as a half-size box on the forehead/hair with a low score (or nothing), and a 70 px face
in a full-body photo was lost. The coordinate mapping back to the original photo was checked and is correct (see
`tests/test_detector_scaling.py`, which passed before the fix too); the cause was the working size.

Now: the photo is run at working long sides 1600, 1024, 640, 416 and 280 px (small photos are enlarged at most 2x), every
detection is mapped back with separate x and y factors, detections whose width is outside 20-320 px *at that size* are
ignored, the rest are checked for plausibility, duplicates are merged (a box mostly inside another is the same face) and the
confident, highest-scoring face wins. The search stops early once a face with score >= 0.85 that passes every check is found.
Cost: about 0.3-0.6 s per photo (1200x1600 to 3000x4000) against about 0.1 s before.

Plausibility (a failure marks the detection "not confident" and the upload says so instead of passing it):
score >= 0.75; right eye left of left eye; eyes above nose above mouth; mouth at least half an eye distance below the eyes;
eye distance 25-85% of the box width; landmarks inside the box; at least 12% skin-coloured pixels in the box (YCrCb).
Face size: under 120 px wide is rejected ("too small"), under 240 px is accepted with a warning ("texture will be soft").

`backend/scripts/check_photo.py a.jpg b.jpg` prints every working size with the raw detections, the final faces, timing and
checks, and writes a debug image with the boxes to D:\avatar_tmp (never into the repo).
