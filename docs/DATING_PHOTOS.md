# Photos, step by step (step 4 of making friends as avatars)

People who connected (docs/DATING_MATCHES.md) know each other's avatars. Under **Photos, step by step** in their chat, the photos behind the avatars appear in
three steps, and each step only when both say yes to it.

| Step | What the other gets |
| --- | --- |
| 1 A first hint | soft colours: 5 x 5 pixels, enlarged |
| 2 Clearer | the outline of head, hair and clothes: 12 x 12 pixels, enlarged |
| 3 The photo | head and shoulders, up to 640 pixels; on a hangout the avatar wears its photo face |

- Before saying yes you see your own photo as the other would see it.
- The other person is not told that you said yes. They find out by saying yes too. **Ask** puts a polite question into the message line; you send it.
- **Hide our photos again** hides both at once. After that both must say yes again, from step 1. What someone has seen or saved cannot be taken back.
- Both need an avatar made from a photo, linked in **My profile**, step 6. A yes counts only for that photo: link another or delete it and it is gone.
- On a hangout (docs/DATING_DATE.md) the photo face follows these steps, not the tick in the Live room panel, and only when the avatar on the stage is the linked one.

## How it keeps the photo

The picture for a step is made in the backend (`backend/app/dating_photos.py`) from the stored photo: cut to the head and shoulders, made small, enlarged
smoothly. The clear photo is not sent before step 3, so nothing on the page can uncover it. Others never learn the id of a linked avatar, only whether there is
one (`has_avatar`): with the id, `/api/avatars/{id}/photo` would show the photo. There are no accounts yet, and anyone with access to this computer's files
can open the photos in `storage/`; that is fine for a test among friends and must change before anything goes online.

## API (version 16, with `X-Profile-Key`, only between connections)

`PUT /api/dating/profiles/{id}/photos/{other}` `{step: 0..3}` -> `{step, mine, steps, my_photo, their_photo}` (`step`: what both reached, `mine`: your own yes);
409 `one_step` or `no_photo`. `GET .../photos/{other}`: their picture, 403 `not_yet` before step 1. `GET .../photos/{other}/preview?step=n`: your own.
The same state is in every connection of `GET people` as `photos`. Table `dating_photos`; its rows go with the connection, a block or the profile.

Tests: `backend/tests/test_dating_photos.py`, `frontend/test/dating_photos.test.js`.
