# Architecture decision journal

One entry per decision that later work depended on. "Reason" says whether it was written down at the time.

### D-001: Everything runs locally and costs nothing
- **When:** 16 December, `9886a2d` (`CLAUDE.md`). Made stricter the same afternoon in `02d086d`: no GPU and no rented hardware.
- **Reason:** recorded as the owner's rule. The rule names the laptop: integrated graphics, processor only.
- **What followed:** the photo-to-3D work on GPUs was parked, a ready-made body was adapted instead, and AI chat later used Ollama.
- **Price:** quality and speed are limited by one laptop.

### D-002: Plain JavaScript, no React, no TypeScript
- **When:** 16 December, `9886a2d`.
- **Reason:** not recorded. Inferred: most of the screen is drawn by the 3D loop, and the page around it was tiny.
- **What followed:** two runtime packages in the frontend at `9cc4344`: `three` and `@mediapipe/tasks-vision`.
- **Price:** no framework decides where page code goes. `main.js` grew from 73 to 641 lines.

### D-003: Sixteen named joints are the contract
- **When:** 16 December, `9886a2d` (`docs/AVATAR.md`).
- **Reason:** recorded: "swap the procedural stand-in for a photo-based avatar later without touching gestures."
- **What followed:** the styled body and the realistic man used the same gestures the same day.
- **Price:** a body with another skeleton needs a translator (`retarget.js`), and fingers and face are not among the 16.

### D-004: Gestures are functions of time, not animation files
- **When:** 16 December, `9886a2d`.
- **Reason:** the form is recorded, the reason is not. Inferred: testable without a screen, and easy to calm down for reduced motion.
- **Price:** every movement is written by hand as numbers.

### D-005: One milestone, one commit, then stop
- **When:** 16 December, `9886a2d` (`CLAUDE.md`).
- **Reason:** recorded as a rule: "Stop after each milestone and wait for the owner."
- **What followed:** the owner could judge each step before the next one was built on it.
- **Price:** the history of M0 to M3 shows results, not the way there.

### D-006: The spec is the only thing between photo and body
- **When:** 16 December, `2bff8f3` (`docs/AVATAR_SPEC.md`).
- **Reason:** inferred from the layout: Python measures, the browser builds, and a short list of numbers passes between them.
- **What followed:** the same spec dresses the styled body, the realistic man and the woman. It can also be edited by hand, without any photo.
- **Price:** whatever is not in the spec does not exist for the body, so the spec and `API_SCHEMA` had to grow with every new measurement.

### D-007: Real photos never enter tests or Git
- **When:** 16 December, `f853afa`; a rule in `CLAUDE.md`.
- **Reason:** recorded as the owner's rule: photos are private.
- **What followed:** a fake detector and drawn faces. Real photos are tried only by the owner, by hand.
- **Price:** wrong limits stayed hidden until ten real photos were tried (`ab76cf5`).

### D-008: The sound's own clock drives the mouth
- **When:** 16 December, `827131a` (`frontend/src/speech/sync.js`).
- **Reason:** recorded in the file: nothing is counted by us, "so the mouth cannot drift away from the sound".
- **What followed:** late starts, stalls and jumps need no special code. Later features reuse it.
- **Price:** the clock tells when sound is handed to the sound card, not when it is heard; that needed a correction (B-007).

### D-009: Record frame by frame, not live
- **When:** 19 December, `b43e707`.
- **Reason:** recorded: the browser's live recorder froze for 2 to 5 seconds.
- **What followed:** each picture is drawn, then encoded with WebCodecs, however long that takes. The video is smooth on a slow laptop.
- **Price:** much more code of our own, and browser differences to handle, such as a missing AAC encoder (`7f48a38`).

### D-010: Adapt a ready-made body instead of generating one
- **When:** 16 December, `02d086d`, then `a1429d0`.
- **Reason:** recorded: no graphics card, no rented hardware. Rocketbox has the MIT licence and a tenth of the triangles of the other candidate.
- **What followed:** several people fit on the stage of an ordinary laptop, which made the World possible.
- **Price:** the likeness must come from measuring, shaping and painting (chapter 2), and hair and clothes are made by us.

### D-011: One model with a switch for the drawing style
- **When:** 24 December, `6fe81a9`.
- **Reason:** recorded: one shared number in the shader and no second model.
- **What followed:** every new piece of clothing has both looks at once.
- **Price:** each lit material has to carry the extra lines.

### D-012: Pin MediaPipe to 0.10.35
- **When:** 23 December, `bd23794`.
- **Reason:** recorded: from 1.0.0 on the package reports usage to a Google server every minute.
- **What followed:** the check also fails if the page loads anything from elsewhere.
- **Price:** no improvements from newer versions until somebody reads them as carefully.

### D-013: Only face values leave the computer, never a picture
- **When:** 23 December for live rooms (`148290b`), 25 December for hangouts (`37328ad`).
- **Reason:** recorded: privacy.
- **What followed:** little data, and the receiver checks a short list of numbers. A camera is off until pressed, each time, with a sign while it is on.
- **Price:** what the 52 scores do not contain, nobody sees.

### D-014: Browsers talk directly, up to six, each to each
- **When:** 23 December, `148290b` and `99509b8`.
- **Reason:** recorded: a forwarding server would be hosted and paid.
- **What followed:** the server stays small and hears no voices.
- **Price:** lines grow with the square of the group: 15 for six, 28 for eight. Hangouts for ten show six avatars at most.

### D-015: A WebSocket server on the standard library
- **When:** 23 December, `148290b`.
- **Reason:** recorded: the installed server had no WebSocket support, and a new package needs permission.
- **What followed:** its own port (8001), which later made it possible to open *only* the rooms to others.
- **Price:** we maintain a piece of internet standard ourselves, with its tests.

### D-016: Whatever protects people is decided on the server
- **When:** 24 December, `5ae5c00` (`docs/WORLD.md`).
- **Reason:** recorded in that sentence.
- **What followed:** blocks, mutes, distances and secret picks hold even against a changed page. Games were left out on purpose: there the pages trust each other's score.
- **Price:** some tables exist twice, in Python and in JavaScript, and the tests on both sides must guard them.

### D-017: Six on the square at once
- **When:** 24 December, `5ae5c00`; measured later (`docs/WORLD.md`).
- **Reason:** recorded: each person is a whole body to draw.
- **What followed:** drawing far people more simply (B-011) kept six at 60 pictures a second on the laptop.
- **Price:** a seventh visitor has to wait.

### D-018: Every step needs two yeses, and a lone yes stays secret
- **When:** 24 December, `21d6d37` to `3829b6e`.
- **Reason:** recorded for photos, meeting again and video: the other person is not told.
- **What followed:** the same small mechanism serves connecting, photos, selfies and video.
- **Price:** people may wait for each other without knowing. "Ask" lets them put the question into words.

### D-019: Friends enter through a program of their own
- **When:** 24 December, `22b7adc`, `9a081c5`.
- **Reason:** recorded: the usual backend opens photos and heads without a password.
- **What followed:** a short list of allowed addresses, and the owner's page on yet another port that only answers the computer itself.
- **Price:** the friends' page has fewer features (no photos, no AI chat) and must be rebuilt after updates.

### D-020: Dating becomes Friends, in words only
- **When:** 24 December, `7d9aa84`.
- **Reason:** recorded: "code, routes and tables keep their names".
- **What followed:** no data had to be moved.
- **Price:** newcomers to the code read `dating` and must know that it means Friends.

### D-021: The language model runs on the user's own computer
- **When:** 23 December, `0b88524`.
- **Reason:** recorded: free, and nothing leaves the computer.
- **What followed:** all the work on waiting (stream, warm up, fewer pictures).
- **Price:** a small, sometimes wrong model, and 2.6 GB of memory while it is loaded.

### D-022: The AI is a guest, never a foundation
- **When:** 25 December, `c71b804` and `191f780`.
- **Reason:** recorded with measurements: wrong or slow quiz questions.
- **What followed:** each AI sentence has a written replacement, and the friends' page works without any AI.
- **Price:** all replacements have to be written by hand.

### D-023: One page leads a game, and pages trust its score
- **When:** 25 December, `c71b804` (`frontend/src/games/lead.js`).
- **Reason:** recorded: games need no server of their own.
- **What followed:** new games are quick to add.
- **Price:** cheating is possible, and the game ends when the leader goes. Both are written in `docs/GAMES.md`.

### D-024: What ABIA learns stays in each person's browser
- **When:** 25 December, before the first line; the owner's decision.
- **Reason:** recorded: friends only open a link, so any server would be the owner's laptop, and the plan's own rule forbids collecting there.
- **What followed:** no new service, plain JavaScript, deleting is real.
- **Price:** another device starts anew, and clearing the browser forgets everything.

### D-025: ABIA is paused
- **When:** 25 December; the owner's decision.
- **Reason:** recorded: avatars, clothes and a grown-up look came first.
- **What followed:** the code is in the app without an engine and records nothing.
- **Price:** the longer it rests, the more the World changes around it.

### D-026: Pictures are part of checking
- **When:** 21 December, `beb4486`.
- **Reason:** inferred: tests with numbers had passed while things looked wrong (B-002).
- **What followed:** eight workflows that draw or play in a real browser; the pictures land on branches of their own.
- **Price:** they are slow, sometimes fail for their own reasons, and somebody has to *look*.

### D-027: Several sessions, one area each, and a person's yes before `main`
- **When:** from 23 December (branches and pull requests); messages between sessions on 25 December.
- **Reason:** recorded in part: the owner asked for communication between the running sessions.
- **What followed:** 111 commits on one day, 211 on the next.
- **Price:** coordination becomes work of its own, and some things are built twice.

### D-028: Cloth is computed once, by the maker
- **When:** 26 December, `fdc1d28`.
- **Reason:** recorded in part: a light mesh, the folds in a normal map. That live cloth would be too much for phones is inferred.
- **What followed:** twenty-two garments in 9.3 MB, fetched only when worn.
- **Price:** folds stay as they are when one moves, and making a garment needs a tool of about 430 MB.

### D-029: No real car makers
- **When:** 26 December, `9d315e0`.
- **Reason:** recorded: "our own shapes, no real maker's". Names, badges and shapes of real cars belong to somebody.
- **What followed:** four cars of the project's own, each in ten paints.
- **Price:** nobody recognises their dream car.

### D-030: The autopilot uses the driver's controls
- **When:** 26 December, `1eefca5`.
- **Reason:** recorded in the file: "so the car's own rules hold".
- **What followed:** one can take the wheel at any moment, and new roads needed no new rules.
- **Price:** it can make a driver's mistakes (B-025).

### D-031: Demo people are marked and come in by the front door
- **When:** 26 December, `7c74fba`; the owner asked for them.
- **Reason:** recorded: nobody should write to a person who does not exist without knowing it.
- **What followed:** they test the real line, and every feature for two can be tried alone.
- **Price:** each new feature needs its lines for them, and a busy square is not proof of interest.

### D-032: Five questions instead of thirty
- **When:** 26 December, `4ba0ee6`; the owner's decision after trying it.
- **Reason:** recorded: people would leave.
- **What followed:** older answers stay stored but no longer count.
- **Price:** the fit between two people says less than before.

### D-033: Movement for two follows from one clock
- **When:** 26 December, `98c72f4`.
- **Reason:** recorded in `avatar/dance.js`: both people and both screens are always in step.
- **What followed:** hands meet within a few centimetres on both screens (measured by the check before `b0c9296`).
- **Price:** nobody can step out of the dance's figures by themselves.

### D-034: A home is shown only after a yes, and leaves nothing behind
- **When:** 26 December, `8941eb0`, before the first line of code.
- **Reason:** recorded in `docs/MY_PLACE.md`.
- **What followed:** the plan goes over the line for two, for this visit only; the server does not know what is in it.
- **Price:** one can visit only somebody who is there.
