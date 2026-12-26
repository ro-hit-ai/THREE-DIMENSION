# Connecting (step 2 of making friends as avatars)

Once there is a profile (docs/DATING_PROFILES.md), the **Friends** panel has three parts: **People**, **My friends** and **My profile**. Everything stays on
this computer, for the friends test.

## Using it

- **People** shows five people a day, one at a time, the best fit first and a wildcard last; **Show more** goes on with the others: name, age, city, the fit, what you both like, and what they are looking for. **Connect** or
  **Pass**; a pass can be undone, and everyone you passed can be shown again. They are not told that you want to connect unless they do too, and never about a pass.
- **My friends** lists everyone who wanted to connect too. Open one to write to each other. Until the first message there are a few ideas for one, made from
  the interests you share. A number on **Friends** in the menu tells of new connections and messages (looked up every 20 seconds, every 4 in an open chat).
- **Invite to hang out** sends an invitation; the other person gets a **Go to the hangout** button. See docs/DATING_DATE.md.
- **End this connection** deletes the messages between you. **Block** does too, and neither sees the other any more; the other person is not told. You can
  unblock under **Blocked** in People.

## Who is suggested

The two must share a language, and both must be what the other asked for: gender, age, distance (each one's limit; a city that is not in the list leaves nobody out, and neither does distance when one of the two came with an invite: those who live farther than asked for come after the others, the nearest first) and every dealbreaker,
which only the private fields of an older profile can still have. One the other did not answer leaves nobody out. Someone serious and someone casual still see each other, but last.

Each day has five people: the best four and one **wildcard** from further down the list, the same all day. Every like or pass uses up one of the five. `GET
people` still returns everyone who suits, today's first, with `today` (how many are today's) and `wildcard` (an id or null), since API version 19. From the sixth like someone gets in a day, each further one puts them a little lower in everybody's list
until midnight; the fit that is shown does not change, or it would tell how many likes they got.

## The fit

Only the five questions of the sign-up count (`ASKED` in `dating_options.py`), and only the answer itself: the same answer as yours counts whole, another one half. What an older
profile said it accepts, or how much a question matters, no longer counts, nor do its answers to other questions. Religion and politics count only for those who turned them on before,
as they were set then: an answer you accept meets what matters to you, another does not, weighed 0, 1, 10, 50 or 50 points (not at all, a little, somewhat, very, dealbreaker).
Q is the geometric mean of the two shares (how well theirs suits you, and yours them), times n / (n + 1) for n questions in common. The fit is

    0.4 Q + 0.4 interests + 0.1 distance + 0.1 intent

- interests: those both have, as a share of all the two have; distance: e^(-km / 20), or 0.5 when a city is not in the list
- intent: 1 for the same, 0.5 for close ones, 0 for serious with casual

It is the same number for both and shown in steps of 5 %, so that it does not tell which answers another gave; without a question in common none is shown. It hardly ever gets above
about 95 %, because all five in common count for 5 / 6. Looks play no part, and nobody sees another's answers.

## Learning from hangouts

After a hangout, your answer to **Would you like to meet again?** also changes who comes first in People: people like your good hangouts a little earlier, people
like the bad ones a little later (`backend/app/dating_learn.py`). How good a hangout was, 0 to 1:

    0.5 your yes + 0.15 a yes from both + 0.1 photo steps both reached + 0.15 how evenly you both talked + 0.1 length (full from 15 minutes)

- *Like* means what a card shows: interests (60 %), what they look for (20 %), age (20 %). It moves the order by at most 0.15 of the score, less after only a
  few hangouts, and never the fit that is shown. The wildcard stays.
- It uses only what you may know yourself. The other's no, or a yes that was not returned, is never used, or the order would give it away.
- Stored: seconds together and how long each talked (`dating_dates`), never what was said. When the connection ends only the one number stays, until either
  profile is deleted. **Not now** teaches nothing.
- **Report** (docs/DATING_SAFETY.md) with a block makes the hangout count as 0.

## Trying it alone

    cd backend
    .venv/bin/python -m scripts.dating_samples add      (remove: takes them away again)

On Windows: `.venv\Scripts\python`. It adds twelve made-up people whose names end in "(sample)" to this computer's database. Half of them like everyone who already has a profile, so
make yours first. They do not write back. For two real people, use two browsers or browser profiles.

## API (`/api/dating/profiles/{id}/...`, API version 14, all with `X-Profile-Key`)

| Call | What it does |
| --- | --- |
| `GET people` | `{suggestions, today, wildcard, matches, blocked, passed, liked}`; a card is the public profile with `fit`, `distance_km`, `shared_interests`, `shared_languages`; a connection also `matched_at`, `unread`, `last`, `again` (both would meet again) |
| `PUT choices/{other}` | `{choice: 'like' or 'pass'}` -> `{choice, matched}`; a pass on a connection ends it |
| `DELETE choices/{other}`, `DELETE passes` | undo one pass, or all |
| `PUT` / `DELETE blocks/{other}` | block, unblock |
| `PUT dates/{other}` | `{seconds, mine, theirs}` after a hangout, from each one's own page (since version 20) |
| `POST reports/{other}` | docs/DATING_SAFETY.md (version 21) |
| `GET messages/{other}?after=id`, `POST messages/{other}` | the messages of a connection (`{text}`, up to 1000 characters); reading marks them as seen |

Someone who blocked you, is gone or does not suit is always the same 404 `not_found`. Tables: `dating_choices`, `dating_blocks`, `dating_messages`; deleting a
profile deletes its rows in all three. Messages are stored as plain text in `storage/avatars.db`: anyone with access to this computer's files can read them.

Code: `backend/app/dating_matches.py`, `frontend/src/dating/people.js` (the screens) and `talk.js` (the words). Tests: `backend/tests/test_dating_matches.py`,
`frontend/test/dating_talk.test.js`.
