# Hand tracker model (Magic Mirror, rings and watches)

`hand_landmarker.task` is Google's MediaPipe Hand Landmarker model bundle (palm detector and 21-point hand landmarks, two hands),
used by Magic Mirror for rings and watches (`src/tryon/hand.js`, see `docs/MAGIC_MIRROR.md`).

- Source: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task (downloaded 2026-12-29, approved by Rohith)
- Size: 7,819,105 bytes; SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`
- Licence: Apache-2.0 ([LICENSE-MediaPipe.txt](LICENSE-MediaPipe.txt)), the same as the face tracker beside it.
- Contents: `hand_detector.tflite`, `hand_landmarks_detector.tflite`.
