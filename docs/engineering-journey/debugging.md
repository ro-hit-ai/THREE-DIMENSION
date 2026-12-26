# Debugging journal

Each entry goes from symptom to cause to fix. If a step has no record, the entry says so.

<a id="b-001"></a>
### B-001: An interrupted gesture dips before the next one

- **Status:** open. Found while writing chapter 1; not reported by anybody. Present in `9886a2d` and still in `9cc4344`.
- **Symptom:** play `wave`, and after 1.2 s play `success`. The right arm should go from raised to higher. It sinks first.
- **Measured** (`shoulder_r` z in radians; more negative is higher):

| Time | Arm | |
| ---: | ---: | --- |
| 1.20 s | -1.430 | waving; `success` starts |
| 1.27 s | -1.390 | |
| 1.37 s | **-1.022** | lowest point |
| 1.50 s | -2.424 | |
| 1.67 s | -2.839 | arms up |

- **Cause:** both gestures are weighed against the *idle* pose, where the arm hangs down. The old one fades out in 0.3 s, the new one fades in over
  0.45 s. At 1.37 s the old weight is about 0.33 and the new one about 0.22. Together they do not hold the arm up, so idle pulls it down.
  Check it: -1.35 × 0.325 = -0.439; then -0.439 × 0.784 - 2.75 × 0.216 = -0.938; with the rest pose of -0.08 that is -1.018.
- **Why the test missed it:** "interrupting a gesture blends instead of snapping" compares only the *first frame* after the interruption.
- **A possible fix (not made, not tried):** remember the pose at the moment of the interruption and blend from it to the new gesture, so idle takes
  no part. The test would then follow the arm through the whole change and demand that it never goes below where it started.
- **Lesson:** "does not jump" and "goes the right way" are two different questions.

### B-002: The stand-in's hair covers its eyes

- **Status:** never fixed; the stand-in is no longer the body people see by default.
- **Symptom:** in the first version the eyes are hidden under the hair. See the picture in [chapter 1](features/01-stage-and-avatar.md).
- **Cause (inferred from `rig.js`):** the hair is a slightly larger ball around the skull, open at the bottom, with its edge about 10.4 cm above
  the head joint all the way round. The eyes sit at 13 cm, so they are inside it. The front needs a higher edge than the back, and one level cut
  cannot give both.
- **Why the tests missed it:** they check joints and numbers, never the picture.
- **Lesson:** look at it. Later work made pictures part of checking (`beb4486`, 21 December, renders screenshots on GitHub).

<a id="b-003"></a>
### B-003: A large, clear face is not found

- **Status:** fixed in `f41d6ed`, 16 December.
- **Symptom:** a good close-up photo was refused with "no face".
- **First suspicion, and it was wrong:** the points were being scaled back to the photo incorrectly. That was tested and was right.
- **Cause:** YuNet is reliable only for faces roughly 20 to 320 pixels wide. Every photo was first made 1024 pixels long. A face 2400 pixels wide in
  a 3000 × 4000 photo is still 614 pixels wide then: too *large*.
- **Fix:** look at several sizes (1600, 1024, 640, 416, 280), translate each find back, and check whether it is plausible (score, geometry, at least 12%
  skin). At 416 the same face is 250 pixels wide and is found. Searching stops early when a find is very sure.
- **Price:** 0.3 to 0.6 s instead of 0.1 s.
- **Lesson:** a detector has a range, like a pair of glasses. And test the first suspicion before you rebuild around it.

<a id="b-004"></a>
### B-004: The face is fitted, and nothing changes on screen

- **Status:** fixed in `a54eb50`, 19 December.
- **Symptom:** the numbers of the head shape were right, but the picture stayed the same.
- **Cause:** Three.js sends a mesh's morph shapes to the graphics card once. Changing them later in memory changes nothing on the card.
- **Fix:** the shapes are put in place so that the card gets the changed ones.
- **Lesson:** there are two copies of every shape, yours and the graphics card's. "Calculated" does not mean "shown".

<a id="b-005"></a>
### B-005: The measuring tool measures itself

- **Status:** fixed in `2f2a96d`, 23 December.
- **Symptom:** heads made from photos had the hairline a little low and the chin a little high, whoever was in the picture.
- **How it was found:** a picture of the app's *own* head was measured like a photo. The answer should have been "no change". Instead the hairline came
  back 16 mm lower and the underside of the chin 12 mm higher.
- **Fix:** that reading (`SHIPPED_READING`) is subtracted from every measurement, as one sets a kitchen scale to zero with the bowl on it.
- **Lesson:** an error that is the same for everybody belongs to the tool, not to the person.

<a id="b-006"></a>
### B-006: The eye moves onto the brow

- **Status:** fixed in `1d762f6`.
- **Symptom:** one eye sat clearly too high.
- **Cause:** the search for the dark, round iris found the shadow under the brow, which is dark too, and moved the eye by 0.18 of an eye distance.
- **Fix:** start from the irises MediaPipe reports and move at most 0.07, unless a clear edge confirms more.
- **Lesson:** give a search a good starting point and a short leash.

<a id="b-007"></a>
### B-007: The mouth runs ahead of the voice

- **Status:** fixed in two steps, `5f4585d` and `f678ead`.
- **Symptom:** lips slightly before the sound.
- **Cause:** `currentTime` says what has been handed to the sound card. The card and the speakers need a moment more.
- **First fix:** a delay of 120 ms, with a slider. Now the lips came too late: over-corrected.
- **Second fix:** the owner moved the slider until it looked right and stopped at 20 ms. That became the default.
- **Lesson:** ship the knob together with the guess, and let the eyes that will use it turn it.

<a id="b-008"></a>
### B-008: Windows' mouth times do not match the sound

- **Status:** fixed in `e47294e`, 21 December.
- **Symptom:** the shapes were right and their times were stretched.
- **Cause:** Windows gives the times as if the sound had 16,000 samples a second, also when the voice uses another rate.
- **Fix:** convert from 16,000 to the real rate. A second of sound at 22,050 would otherwise be reported as 1.38 s.
- **Lesson:** a number without its unit is a bug waiting for you.

<a id="b-009"></a>
### B-009: Recorded videos stand still for seconds

- **Status:** solved by choosing another way, `b43e707`, 19 December.
- **Symptom:** videos from the browser's `MediaRecorder` froze for 2 to 5 seconds.
- **Cause:** it records live, and drawing and encoding at once were too much for the laptop. (The cause is recorded only in outline.)
- **Fix:** do not record live. Draw a picture, encode it, draw the next (D-009).
- **Lesson:** when the result does not have to be ready in real time, do not make it in real time.

<a id="b-010"></a>
### B-010: The new hairline is still straight

- **Status:** fixed in `513d191`, 26 December.
- **Symptom:** the hairline looked like the edge of a cap, although its corners had been raised at the temples.
- **Cause:** the skull curves away at the sides. Seen from the front, a line that rises along the skull and a skull that falls away cancelled each other
  out almost exactly.
- **Fix:** the line got a shape of its own: lower in the middle, set back above the temples, and slightly different left and right.
- **Lesson:** judge a shape where people see it, not in the numbers that make it.

<a id="b-011"></a>
### B-011: Several people on the stage are too much

- **Status:** fixed in `2b72221`, 24 December.
- **Symptom:** with several bodies the picture rate fell; six in the stylized look came to 26 pictures a second.
- **Cause:** every body was drawn in full, also parts nobody could see and people far away. In all, 2.68 million triangles.
- **Fix:** leave out what cannot be seen and draw far people more simply: 1.48 million triangles, 25.6 ms instead of 29.1 ms for one picture in that
  measurement. Later measurements for the World are in `docs/WORLD.md`.
- **Lesson:** halving the triangles did not halve the time. Triangles were only a part of the cost, and measuring both shows it.

<a id="b-012"></a>
### B-012: The avatar does not close its eyes

- **Status:** fixed in `3cb5c09`, 23 December, before the feature was merged.
- **Symptom:** in the first check a shut eye on the tracked face left the avatar's eye half open.
- **Cause:** the tracker's score for a shut eye was only 0.35 to 0.4. It is a score, not a percentage of closing.
- **Fix:** a ramp: a little above the person's own open value is "open", about 0.4 is "shut".
- **Lesson:** look at the real range of a number before you use it.

<a id="b-013"></a>
### B-013: The picture stutters while the camera is on

- **Status:** fixed in `37328ad`, 25 December.
- **Symptom:** in hangouts drawing was held up again and again.
- **Cause:** reading one face took about 45 ms on the page's own thread. At 60 pictures a second there are 17 ms for everything.
- **Fix:** the tracker moved into a *worker*, a second thread, and reads at most 20 times a second. Browsers that cannot do that read on the page, as before.
- **Lesson:** what takes longer than one picture must not run where pictures are drawn.

<a id="b-014"></a>
### B-014: The other avatar talks silently

- **Status:** fixed in `eb26be0`, 23 December, 15 minutes after the feature's first commit.
- **Symptom:** the other avatar's lips moved, and nothing was heard. The check in two real Chrome pages found it.
- **Cause:** the sound line is set up empty and gets its sound later by *replacing* the track. A track added like that arrives without a "stream", and our code took the sound from the stream.
- **Fix:** if there is no stream, make one from the track itself.
- **Lesson:** two pretend browsers in a test agree with *your* idea of the rules. Real browsers have their own.

<a id="b-015"></a>
### B-015: Alone with two windows, you hear yourself

- **Status:** fixed in `37af5a9`, completed in `0ba2a40`.
- **Symptom:** echo when trying a room with two windows on one computer.
- **Cause:** each window played the other's voice through the same speakers, back into the same microphone.
- **Fix:** windows of one browser find each other through a `BroadcastChannel` and do not play each other. A private window or another browser is recognised by the room server.
- **Lesson:** the way *you* test is not the way it will be used. Both have to work.

<a id="b-016"></a>
### B-016: The noise filter cuts off words

- **Status:** improved in steps: `0ba2a40`, `3bae08a`, `f0fcd97`.
- **Symptom:** background noise was gone, and so were parts of words; speech to text understood less.
- **Cause:** one filter had two listeners with opposite needs. People want silence between words. Speech recognition is made for untouched sound: with a quiet background it got 3 of 35 words wrong untouched and 20 with our filter.
- **Fix:** recognition gets the untouched sound again; in rooms the filter cuts less.
- **Lesson:** "better sound" for whom?

<a id="b-017"></a>
### B-017: After one trip, Report, Group hangouts and Where to? do nothing

- **Status:** fixed in `c171c6f`, 25 December.
- **Symptom:** the first time everything works. Come back from a trip, and three buttons on the square open nothing.
- **Cause:** the report form was put away with "remove the element of the class `world-report`". Group hangouts and "Where to?" had borrowed that class for its looks. So the clean-up after a trip removed whichever came
  first, for good. And Report did not open, because it looked for that class to see whether it was open already.
- **Fix:** the form has a class of its own, `world-report-form`, and only that is removed.
- **Lesson:** a class name for *looks* must not also be the name code searches for. And test the second time, not only the first.

<a id="b-018"></a>
### B-018: Two invited friends cannot find each other

- **Status:** fixed in `530a8ec`, 25 December.
- **Symptom:** both have a profile, both were invited by the same person, and neither appears in the other's list.
- **Cause:** every profile says how far one would travel. Friends of one person can live in different cities, and the distance rule did exactly what it was told.
- **Fix:** if one of the two came with an invitation, distance no longer hides anybody. It only puts them after the others, the nearest first.
- **Lesson:** a rule that is right for a million strangers can be wrong for a handful of friends.

<a id="b-019"></a>
### B-019: A woman's avatar comes back as the standard man

- **Status:** fixed in `33215f4`, 25 December, after a test with two phones.
- **Symptom:** somebody chose a woman's body, came back later, and stood there as the man. Her friends in the World saw him too.
- **Cause:** the choice of the body was not kept in the browser; each visit began with the standard one.
- **Fix:** the chosen body is kept and is there from the first moment. Older profiles take it once from their card.
- **Lesson:** "it works" includes tomorrow. Close the page and open it again, every time.

<a id="b-020"></a>
### B-020: Stop does not stop

- **Status:** fixed in `64e87cc`, 23 December. It had been named as a known problem in pull request 37 before.
- **Symptom:** press Stop during "thinking", and a moment later the avatar speaks.
- **Cause:** an answer passes three workers: the model writes, the voice is made, the sound plays. Stop reached the first and the last. A voice being made in between finished and was played.
- **Fix:** Stop also cancels the voice in the making.
- **Lesson:** draw the line of workers, and ask for each: does it hear "stop"?

<a id="b-021"></a>
### B-021: The AI host embarrasses somebody

- **Status:** fixed in `02f9cf9`, 25 December.
- **Symptom:** the host could ask a group something like "who is the worst singer here?" (the example in the code's comment).
- **Cause:** the model was told to be funny. Funny is often at somebody's cost.
- **Fix:** a list of unkind words and patterns. If one appears, the sentence is thrown away and a written one is used.
- **Limit:** a list of words does not understand meaning. It catches the known ways of being unkind.
- **Lesson:** an instruction is a wish; a check is a rule. You need both.

<a id="b-022"></a>
### B-022: The history has only 111 commits

- **Status:** solved while preparing this book, 26 December.
- **Symptom:** the first count said 111 commits on `main`, and the project seemed to begin late.
- **Cause:** the copy was *shallow*: Git had fetched only the newest part. Git does not warn when you count in such a copy.
- **How to check:** `git rev-parse --is-shallow-repository` says it plainly.
- **Fix:** a complete copy: 610 commits.
- **Lesson:** before you count, ask whether you have everything.

<a id="b-023"></a>
### B-023: A card shows yesterday's clothes

- **Status:** fixed in `bbd47d6`, 26 December.
- **Symptom:** a person wears the new hoodie of cloth, and their card in Friends shows the old drawn one. It stays so.
- **Cause:** the card's picture is taken once and kept. The garment's files came a moment later.
- **Fix:** the picture waits up to eight seconds for the clothes. A picture taken without them is not kept.
- **Lesson:** when something begins to load later, look for everybody who assumed it was there. And never *keep* an unfinished result.

<a id="b-024"></a>
### B-024: A failing test takes 15 GB and the laptop with it

- **Status:** fixed in `38093ea` and `f6c15ef`, 26 December.
- **Symptom:** the laptop stopped, twice, and with it the app and the friends' page.
- **Cause:** a test compared a whole garment with "nothing". When it failed, the test program tried to write out the garment, number by number, for the error message.
- **Fix:** the test asks yes or no instead; long lists are counted, not printed; each test file has a memory limit and each test two minutes.
- **Limit:** the limit does not count the memory of typed arrays (`docs/TESTS.md`).
- **Lesson:** the way of failing is code too. And do not let experiments share a machine with something people use.

<a id="b-025"></a>
### B-025: The car that changes its mind

- **Status:** fixed in `10ab7ac`, 26 December.
- **Symptom:** the autopilot missed a turn now and then and went round the block.
- **Cause:** it worked out the shortest way anew in *every* picture. In the middle of a turn the car stands differently on the road, another way looks shorter for a moment, and the car follows that one.
- **Fix:** it keeps to the way it chose.
- **Lesson:** a decision that is repeated needs a reason to change. Engineers call this *hysteresis*; a thermostat has it too.

<a id="b-026"></a>
### B-026: The guest who leaves in the middle of dinner

- **Status:** fixed in `6c1df80`, 26 December, after a first fix (`f575883`) that was only half.
- **Symptom:** a demo person vanished from the table after some minutes.
- **First suspicion:** their time in the *car* was up. True, and repaired. It happened again.
- **Cause:** a second clock, that of the *square*, also decided when somebody's turn was over, and did not know that they were with someone.
- **Fix:** whoever is with someone is not on the square's list. Checked by sitting at the table for 346 seconds.
- **Lesson:** after a fix, wait longer than the bug needed. And ask: who else may end this?
