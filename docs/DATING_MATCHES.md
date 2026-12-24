# Dating matches (step 2 of avatar-first dating)

Once there is a profile (docs/DATING_PROFILES.md), the **Dating** panel has three parts: **People**, **Matches** and **My profile**. Everything stays on
this computer, for the friends test.

## Using it

- **People** shows one person at a time, the best fit first: name, age, city, the fit, what you both like, and what they are looking for. **Like** or
  **Pass**; a pass can be undone, and everyone you passed can be shown again. They are not told about a like unless they like you too, and never about a pass.
- **Matches** lists everyone who likes you back. Open one to write to each other. Until the first message there are a few ideas for one, made from
  the interests you share. A number on **Dating** in the menu tells of new matches and messages (looked up every 20 seconds, every 4 in an open chat).
- **Meet as avatars in a live room** starts a room (docs/ROOMS.md) and sends its code; the other person gets a **Join the room** button. The photo face
  stays off there unless its owner ticks it.
- **End this match** deletes the messages between you. **Block** does too, and neither sees the other any more; the other person is not told. You can
  unblock under **Blocked** in People.

## Who is suggested

Both must be what the other asked for: gender, age, distance (each one's limit; a city that is not in the list leaves nobody out) and every dealbreaker,
private fields included. A dealbreaker question the other did not answer leaves nobody out. Someone serious and someone casual still see each other, but last.

## The fit

For every question both answered: how much of what matters to you do their answers meet, and the other way round. A question weighs 0, 1, 10, 50 or 50 points
(not at all, a little, somewhat, very, dealbreaker). The fit is the geometric mean of the two shares, less 1/n for n questions in common, in steps of 5 %. It is
the same number for both. Looks play no part, and nobody sees another's answers.

## Trying it alone

    cd backend
    .venv/bin/python -m scripts.dating_samples add      (remove: takes them away again)

On Windows: `.venv\Scripts\python`. It adds twelve made-up people whose names end in "(sample)" to this computer's database. Half of them like everyone who already has a profile, so
make yours first. They do not write back. For two real people, use two browsers or browser profiles.

## API (`/api/dating/profiles/{id}/...`, API version 14, all with `X-Profile-Key`)

| Call | What it does |
| --- | --- |
| `GET people` | `{suggestions, matches, blocked, passed, liked}`; a card is the public profile with `fit`, `distance_km`, `shared_interests`, `shared_languages`; a match also `matched_at`, `unread`, `last` |
| `PUT choices/{other}` | `{choice: 'like' or 'pass'}` -> `{choice, matched}`; a pass on a match ends it |
| `DELETE choices/{other}`, `DELETE passes` | undo one pass, or all |
| `PUT` / `DELETE blocks/{other}` | block, unblock |
| `GET messages/{other}?after=id`, `POST messages/{other}` | the messages of a match (`{text}`, up to 1000 characters); reading marks them as seen |

Someone who blocked you, is gone or does not suit is always the same 404 `not_found`. Tables: `dating_choices`, `dating_blocks`, `dating_messages`; deleting a
profile deletes its rows in all three. Messages are stored as plain text in `storage/avatars.db`: anyone with access to this computer's files can read them.

Code: `backend/app/dating_matches.py`, `frontend/src/dating/people.js` (the screens) and `talk.js` (the words). Tests: `backend/tests/test_dating_matches.py`,
`frontend/test/dating_talk.test.js`.
