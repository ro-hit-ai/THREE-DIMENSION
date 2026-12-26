# A date, from the invitation to the goodbye

"Go on the date before you meet. Meet as avatars. Take a drive, share a chai, watch the sunset. Show your face when you're ready."

## For the two

1. **Ask.** In a chat, **Go on a date** offers three evenings: chai at the café, sunset at the beach, dinner on the rooftop. The invitation goes into the chat and you wait in the car. The other one presses **Go on the date**.
   For later, the invitation says the day and time; each sees it in their own time, and from ten minutes before until three hours after, either of the two can set out.
2. **A drive.** The car drives by itself, round the town first. **I'll drive** takes the wheel. After two and a half minutes, or with **Go there now**, it heads for the place. **Somewhere else** (or the small map) changes the place, for both.
3. **There.** Something to do for two: a drink, the sunset (the stars stay out until they leave), dinner. **Just talk** skips it.
4. **A quiet moment.** After that, or after five minutes. Nobody is sent home. This is the moment for showing one's face, when both want to (docs/DATING_REVEAL.md).
5. **Goodbye**, from either one and at any time. Each is asked in private whether they would like to see the other again; only two yeses are told. An answer counts for this evening: when the two are together again, the old ones are put aside.

**Block** and **Report** are under **More** all the time. Whoever leaves can come back with the same invitation while the other one is still there.

## How it works

- `frontend/src/world/evening.js`: the steps `pickup, drive, way, there, quiet, goodbye`, which only go forward, so both pages end at the same one whatever arrives first; the place (the later change counts, at the same moment that of whoever asked);
  and the words of the panel (`eveningWords`). It goes over the room's line for two as `{evening: {step, place, rev}}` and is said again every three seconds.
- `frontend/src/world/index.js`: `goOut` opens the room and the car. The car is `ride.js`, what one does at the place `doing.js`; the evening only tells them where to go and when.
- `frontend/src/dating/talk.js`: the invitation in the chat, `dateNow` and `datePlan`, and reading them back. The time is written with its distance from UTC, so it is the same moment for somebody in another country.
- `frontend/src/dating/panel.js`: `askOut(person, { place, at })` for the date button.
- How long the two were together, and for how long each talked, goes to `dates/{id}` as after a hangout (docs/DATING_MATCHES.md); never what was said.

The demo people come when asked out, say a word at each step and stay until the goodbye. To a plan for later they say yes; ask them again when it is time.

Tests: `frontend/test/evening.test.js`, `backend/tests/test_demo.py`.
