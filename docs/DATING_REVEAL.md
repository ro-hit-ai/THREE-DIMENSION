# The face reveal

One moment late in an evening together: both avatars fade softly into the two real faces, side by side, only when both are ready.

1. **I'm ready to show my face** opens a choice: **My photo** (the photo of the linked avatar) or **My camera**. Without a photo avatar there is only the camera.
2. You see yourself first; nobody else does. **I'm ready** gives your yes, **Not now** ends it. Neither is told to the other.
3. When both are ready, both faces come at the same time. Each shows themselves in the way they chose.
4. **Back to our avatars**, by either, ends it for both. To see each other again, both say so again.

If only one is ready, the other is told nothing: not in words, not by the backend's answer, and not by the line for video, which stays empty. It also ends when one
leaves, blocks, reports or closes the page, when a third person comes in, when the linked photo changes, or when the backend does not answer. A camera needs a
direct line between the two pages, and `localhost` or https; a photo works without a direct line. A demo person has no real face, and the row says so.

The page cannot prevent somebody from filming their screen.

## How it works

`backend/app/dating_reveal.py`, table `dating_reveal`: the two yeses. A yes lasts 12 seconds and the page renews it every two. A yes with a photo counts only for
the photo it was given for. The photo is sent only while both are ready and its owner chose it, with `no-store`; it is kept nowhere else, and the page drops it when the faces
are gone. The camera's picture goes from page to page (WebRTC, encrypted) and never reaches the backend. The photo steps (DATING_PHOTOS.md) and the video after them
(DATING_VIDEO.md) are not needed for this and not changed by it.

API (version 23), with the owner's key and only for two who are connected:

- `GET`, `PUT /api/dating/profiles/{id}/reveal/{other}` `{say: "yes" | "keep" | "no", how: "photo" | "camera"}` (`how` with yes) -> `{mine, both, my_photo}`, and `theirs_how` only when both; 409 `no_photo`
- `GET .../reveal/{other}/photo`: their photo, 403 `not_yet` otherwise, whatever the reason; `GET .../reveal/{other}/preview`: one's own

Page: `dating/reveal.js` has the rules, `dating/revealView.js` the row and the faces; its head says how to use it. Call `tick(dt)` every frame, `cover(right, bottom)` with
what the panel hides of the stage, and `end()` on leaving, Block and Report: after `end()` make a new one.

With somebody who came with an invite (FRIENDS_ONLINE.md) there is only the camera, for both of the two: `dating_reveal.py` offers no photo then, and `app/friends.py` refuses one
as well and has no address that sends one.

Tests: `backend/tests/test_dating_reveal.py`, `frontend/test/dating_reveal.test.js`.
