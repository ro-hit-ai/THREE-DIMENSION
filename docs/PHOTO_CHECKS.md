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
| `sharpness` | variance of the Laplacian of the face crop (normalised to 256 px wide) >= 40 | yes |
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
