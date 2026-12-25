# Chapter 12: Testing and debugging as a system

**Commits:** from the 12 tests of `9886a2d` to about 1,290 at `9cc4344`; pictures on GitHub since `beb4486` (21 December)
**The one idea to take away:** every kind of test is blind to something. Know what yours cannot see, and write it down.

## 1. What was asked for

**Recorded** (`CLAUDE.md`). Run the tests for each milestone, never use real photos in them, and "mark everything you did not run or could not check". The last rule shaped the project more than any tool.

## 2. How the requirement was analysed

**Inferred.** The app has four sides that need different eyes: rules (exact), movement (roughly right), pictures (does it look right?), and several computers at once (timing).

## 3. How it was broken into parts

| Layer | Tool | Sees | Is blind to |
| --- | --- | --- | --- |
| Pure rules | `node --test`, `pytest` | logic, borders | whether it looks right |
| Parts with a stand-in | fake detector, fake model, fake clock | how parts work together | what the real thing does differently |
| Real sockets | Python tests of the room server | protocol, floods | browsers |
| Real browser | headless Chrome on GitHub | WebGL, WebRTC, codecs | real graphics chips, real phones |
| Pictures | the screenshots of those runs | hair over the eyes | movement, feel |
| People | the owner, two phones | what nobody thought of | nothing is counted, nothing repeats itself |

## 4. What code was studied first, 5. Why this technology, and 6. what else

**Recorded:** Node's own test runner, "no extra packages". **Inferred:** the rule about packages made this natural. Tools such as Jest or Cypress would offer more comfort and bring hundreds of files. Playwright is used only on GitHub, outside the project's
own packages.

## 7. How it was built: the mechanisms

### Growth (counted for this book)

| Commit | When | Frontend tests | Backend tests |
| --- | --- | ---: | ---: |
| `9886a2d` | 16 Dec, 11:42 | 10 | 2 |
| `827131a` | 16 Dec, 13:38 | 61 | 84 |
| `b43e707` | 19 Dec | 167 | 188 |
| `0a51f5e` | 21 Dec | 237 | 243 |
| `116f675` | 23 Dec | 385 | 307 |
| `a236b5e` | 24 Dec | 517 | 364 |
| `65269b8` | 25 Dec | 790 | 471 |
| `9cc4344` | 26 Dec | 814 | 478 |

Counted are the written test functions. A run reports more, because some of them run once per case.

### The most useful idea: move the decision out of the page

Look at the first lines of many files: "Pure logic, no DOM". `framePace.js` decides how often to draw, and does not draw. `mirror.js` turns scores into a face, and has no camera. `timeline.js` takes the time as a parameter. What does not touch the screen can be tested in milliseconds.
Testability is not made in the test. It is made in the cut.

### Stand-ins

A test of the photo path must know where the face is. `FakeFaceDetector` simply says so. The speech test has a clock it can stop. The stand-in is also a limit: it does what *you* believe the real thing does. B-014 (the silent friend) passed all stand-ins.

### Feed it what you know

The strongest pattern of the project, four times:

- a drawn head read by the real tracker, copied by a second head (chapter 5)
- the app's own head measured as a photo (B-005)
- made-up faces from known sliders (chapter 2)
- a made-up "a-p-a" for the lips (chapter 3)

### Measuring instead of believing

`stats.js` shows pictures a second *and the slowest moments*. An average of 60 can hide a stop of half a second, and that stop is what people feel.

## 8. Which files, and why

`frontend/test/` (99 files), `backend/tests/` (39), eight workflows in `.github/workflows/`, the scripts in `frontend/tools/`. The workflows run only on named branches: a slow check should not block everything.

## 9 to 11. What went wrong, why, and the fix

### The checks on GitHub

**Recorded:** of 82 runs, 56 passed, 25 failed, 1 was cancelled.

| Workflow | Failed | Passed |
| --- | ---: | ---: |
| Live rooms in two browsers | 11 | 4 |
| Record to video | 7 | 2 |
| Render screenshots | 4 | 37 |
| Mirror mode | 2 | 2 |
| Moods | 1 | 2 |
| Others | 0 | 9 |

Read the titles of the fixing commits and two kinds appear. Some fix the **feature**: the silent voice (`eb26be0`), the missing sound encoder (`7f48a38`). Others fix the **check**: draw less, wait longer, measure from the real start (`a94d806`, `ea4fb5a`, `83c20fa`). A free
machine without a graphics chip draws three 3D pages very slowly. The danger: after five false alarms one stops believing the sixth.

### How the bugs of this book were found

As far as the [debugging journal](../debugging.md) records it: real browsers, real photos, real phones, measurements and looking at the picture. A failing unit test is
not named as the finder of any of them. That is no argument against unit tests. They keep *fixed* things fixed, and what they catch is repaired
before a commit and leaves no trace.

### The method behind good fixes

1. Say exactly what you see, with a number.
2. Make it happen again, as small as possible.
3. Have several suspicions. Test the cheapest first, also when you love another one (B-003).
4. Find the cause that explains *everything* you see.
5. Fix the cause and add a test that fails without the fix.
6. Ask: where else does the same thinking hide?

## 12. How the tests were tested

ABIA's engine was broken on purpose in six ways, and each time a test failed. That was done **once**. For most of the code nobody knows how much its tests would notice.

## 13. From the first version to today

Twelve tests → three layers → pictures on GitHub → a check with two, then three browsers → a trial with two phones. At `9cc4344` there is still no workflow that runs all tests on every change to `main`; they are run by hand before a merge. That is a gap worth knowing.

## 14. What to learn from it

1. **"Not checked" is a valuable sentence.** It tells the next person where to look.
2. **Test the second time:** open again, come back, press twice (B-017, B-019).
3. **Repair unreliable checks at once,** or delete them.
4. **Slowest moment, not average.**

## Try it yourself

1. Break one line in `lobby.py` on purpose and run `pytest tests/test_lobby.py`. Did it notice? Try five lines.
2. Write the missing workflow: both test suites on every push. What would it cost in minutes?
3. Take one bug of the journal and write the test that would have caught it.

## Sources

`9886a2d`, `827131a`, `b43e707`, `0a51f5e`, `116f675`, `a236b5e`, `65269b8`, `9cc4344`, `beb4486`, `eb26be0`, `7f48a38`, `a94d806`, `ea4fb5a`, `83c20fa`; the GitHub Actions runs up to 26 December; `CLAUDE.md`.
