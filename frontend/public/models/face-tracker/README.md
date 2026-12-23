# Face tracker model (mirror mode)

`face_landmarker.task` is Google's MediaPipe Face Landmarker model bundle (face detector, 478-point face mesh, 52 blendshape scores),
used by mirror mode in the browser (`src/mirror/tracker.js`, see `docs/MIRROR_MODE.md`).

- Source: https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task (downloaded 2026-12-23)
- Size: 3,758,596 bytes; SHA-256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`
- Licence: Apache-2.0 ([LICENSE-MediaPipe.txt](LICENSE-MediaPipe.txt)), as stated on the model card that Google's Face Landmarker guide links
  (huggingface.co/litert-community/MediaPipe-FaceLandmarker, which quotes Google's model card PDFs).
- Contents: `face_detector.tflite`, `face_landmarks_detector.tflite`, `face_blendshapes.tflite`, `geometry_pipeline_metadata_landmarks.binarypb`.
