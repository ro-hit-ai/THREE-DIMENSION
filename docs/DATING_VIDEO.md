# Video on a hangout (the last step of making friends as avatars)

Avatar, then photo face (docs/DATING_PHOTOS.md), then video: each only when both privately say yes.

1. On a hangout, press **Video, if you both want it**. It works once both have reached "The photo" with each other; before that it says so, and the camera stays off.
2. The camera opens and only you see it. **Yes, if ... says yes too** gives your yes; **Not now** closes the camera.
3. The other person is not told. They find out by saying yes too. Until then nothing of your camera is sent.
4. With both yeses you see each other within about two seconds. The avatars stay on the stage.

**Turn the video off for both** ends it for both, and both must say yes again. It also ends when one leaves, blocks, reports or closes the page, when the photos
are hidden again, when a third person enters the room, or when the backend does not answer. The avatar's voice and the microphone are not changed by the video.

A hangout is not recorded in the app (docs/DATING_SAFETY.md), but another program or a phone can still film the screen. The page cannot prevent that.

## How it works

The two yeses are in the backend (`backend/app/dating_video.py`, table `dating_video`). A yes lasts 12 seconds and the page renews it every two; a page is told
only its own yes and whether there are both. The page (`frontend/src/dating/video.js`) puts the camera on the line only then, to that one person, and shows the
other's picture only then. The pictures go straight from page to page (WebRTC, encrypted); the backend and the room server never get them, and nothing is stored.
The line for video is made with the voice's line and stays empty otherwise (`rooms/peer.js`). Without a direct line there is no video.

The camera needs `localhost` or https, as the microphone does (docs/ROOMS.md).

API (version 22): `GET` and `PUT /api/dating/profiles/{id}/video/{other}` `{say: "yes" | "keep" | "no"}` -> `{ready, mine, both}`; 409 `photo_first`.

Tests: `backend/tests/test_dating_video.py`, `frontend/test/dating_video.test.js`, `frontend/test/rooms.test.js`.
