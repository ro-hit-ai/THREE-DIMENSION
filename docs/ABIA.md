# ABIA: suggestions that learn from what you choose

**State:** the engine and the "My preferences" panel (`frontend/src/abia/`, tests in `frontend/test/abia.test.js` and `abia_panel.test.js`). The World can use the engine, but nobody gives it one yet: the panel is not placed anywhere, and nothing is recorded.

It learns which activities somebody tends to choose in the app and suggests some. It makes no claim about personality, mood or wellbeing, and it does not count time spent.

## What it keeps, and where
- In the person's own browser (`localStorage`, one entry for each profile id). Nothing is sent to the server or the AI. Clearing the browser's data deletes it, and another device starts anew. Anyone who uses the same browser could read it.
- Off until the person turns it on. **Paused:** suggestions go on, nothing more is recorded. **Off:** nothing is recorded and the suggestions are the same for everybody; what was learned stays until it is deleted.
- Only the events in `events.js`, each with its few fixed fields. Any other field, and the whole event is refused. Never: messages, sound, video, face values, looks, photos, or who somebody was with.
- At most 600 events, for at most 90 days. The estimates are worked out from them each time and are not stored, so what is deleted is gone from them too.

## How it learns (`learn.js`)
- An event is evidence: a value X (0 to 1) with a quality q. New estimate = `a·q·X + (1 − a·q)·P`, with a = 0.15, starting at 0.5.
- With time an estimate goes back towards 0.5 and its evidence fades; half is gone after 30 days.
- Confidence = n / (n + 10), n being the faded sum of the qualities. Under 0.25 an estimate is not used for suggestions.
- What was never seen is unknown, not disliked. Being taken along by others counts 0.3 of choosing.
- A change is the last 7 days against the 30 before: a difference over 0.25, with 5 events in 3 visits on each side. It is only ever a question to the person. Making avatars is left out.

## How it suggests (`suggest.js`)
Score = 0.40 preference + 0.20 fits here + 0.15 not done lately + 0.15 someone is free for it + 0.10 what they said, plus up to 0.10 for what is not known yet.
- The plan gave no number for that last bonus. 0.10 is my choice, as are the qualities in `events.js`, the 14 days for "not done lately" and the days below. They have not been tried with real people.
- Dismissed: away for 7 days, then 14, 28 and 56. Doing it by choice brings it back. What somebody set to 0 themselves is never suggested.
- Each suggestion has one plain reason, about the person only.

## Using it
`createAbia({ storage: localStorage, owner: profileId })`:
`mode`, `setMode`, `record(event)`, `suggestions(offers, { people })`, `learned()`, `history()`, `correct(key, value)`, `changes()`, `answerChange(key, yes)`, `reset(key?)`, `forget()`.
None of them throws. The page has to do three things itself: call `forget()` when a profile is deleted, hide a dismissed suggestion for the visit while learning is paused or off (it is not recorded then), and never show or send one person's suggestions to others.

## My preferences (`panel.js`, `preferences.css`)
`createPreferences({ root, abia })` fills an empty box and returns `{ refresh }`; call `refresh()` when the panel is opened. It has:
- What it does, where that stays and what is never kept, before anyone turns it on; then On, Paused and Off.
- Everything that can be learned, in words. Each can be set to "I like this", "It's okay" or "Not for me", given back to learning, or forgotten.
- Every note it made, the question when a choice seems to have changed, starting from zero, and deleting everything. Both deletions ask once more.

## The World (`world/noted.js`, `games/teller.js`)
`initWorld({ abia: () => engine or null })`. Without an engine the World does what it did before. Who makes the engine, and for which profile, is not decided there.

| Event | When |
| --- | --- |
| `place_visited` | once together with someone at the place; a ride counts as the streets. Not for a hangout between two with a Friends profile: its places would tell that there was one |
| `walk_completed` | when they are back, after 3 minutes together or more |
| `ride_completed` | when they are back, after 2 minutes together or more; getting out and hopping back in is the same ride |
| `hangout_joined` | after 30 seconds together in a group, with the number of people at that moment (8 at most) |
| `game_joined` | whoever starts it, at once; the others at the first thing they do in it. Someone who only stands there has not joined |
| `game_completed` | quiz night, draw and guess: at the end. Tic-tac-toe: each round. Truth or dare: 2 answers or dares of one's own. Beach ball: 5 throws and catches of one's own |
| `game_abandoned` | only when they press Stop, Leave, Back or Get out themselves, in a game they joined that had not counted as completed (tic-tac-toe: in the first round) |
| `pet_interaction` | stroking one's own pet on the square, or a trick |

- The minutes and turns only decide whether something counts. They are not kept. The numbers are first guesses and were not tried with real people.
- When something ends because others left, blocked, stopped it or lost the line, nothing is recorded about the end. What had counted before stays.
- `chosen: false`: someone else asked for the walk or the ride, or began the game, or the host of a hangout brought it up. `started` is only sent when it is true: joining others is no sign against starting things.
- A walk or a ride that ends with the person's own Block says nothing about liking it.
- The host knows nothing of all this, and nothing of it goes to the server, the room or the AI.
- **Suggestions** stand at the top of "Where to?", two at most, on that person's own page. Only what can be done at that moment is offered: a walk or a ride when the square shows someone who can be asked, a hangout when there is one with room or there are people for one, a place not seen yet, one's own pet. Who can be asked is read from the same list that "Where to?" shows. A suggestion never names anyone.
- One put away is recorded as `suggestion_dismissed`, and is gone for the visit in any case.

## Not built
The place of the panel in the app, the calls from Friends and My avatar, and figures about the community (they need at least 20 people who agreed).
