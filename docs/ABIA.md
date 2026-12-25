# ABIA: suggestions that learn from what you choose

**State:** the engine and the "My preferences" panel (`frontend/src/abia/`, tests in `frontend/test/abia.test.js` and `abia_panel.test.js`). Nothing in the app uses them yet: the panel is not placed anywhere, and nothing is recorded.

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

## Not built
The place of the panel in the app, the calls from Friends, the World and My avatar, the place where suggestions show, and figures about the community (they need at least 20 people who agreed).
