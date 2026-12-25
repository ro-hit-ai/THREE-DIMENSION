# Chapter 3: Voice and lip sync

**Commits:** `827131a` (16 December, 13:38) to `e47294e` (21 December), recording `b43e707`, talking photo `831e216`
**The one idea to take away:** never count time yourself when something else already owns it. Ask the sound where it is.

## 1. What was asked for

**Recorded** (`docs/ROADMAP.md`, M3 and M4). The avatar says typed text with lip sync, made on the owner's computer. Then its speech can be
recorded to video.

## 2. How the requirement was analysed

**Recorded** in `docs/SPEECH.md`. Three problems that can be solved one by one: *make* the sound, *find out* what the mouth does during it, and *show* that at the
right moment. The third is where most lip sync fails.

## 3. How it was broken into parts

| Part | File | Job |
| --- | --- | --- |
| Voice | `backend/app/tts.py` | text → sound file, behind an interface `SpeechEngine` |
| Mouth, by loudness | `backend/app/lipsync.py` | sound → how far open, every 25 ms |
| Mouth, by speech sounds | `backend/app/visemes.py` | what the voice engine says it is pronouncing → mouth shapes |
| Gestures | `backend/app/beats.py` | which words get a hand movement |
| Timing | `frontend/src/speech/sync.js` | which value belongs to *now* |

## 4. What code was studied first

**Recorded** only in results: the avatar's `play()` from M0 was used for the hands without change. **No record** of other lip sync projects being read.

## 5. Why this technology

**Recorded.** The laptop already has the Windows voices (SAPI): nothing to download and nothing to pay. On Linux eSpeak NG and Piper took that place (`49f6d25`), with the
licence of each voice checked. Because the page only knows `SpeechEngine`, it did not notice the change.

## 6. What else could have been chosen

- *Recorded, for the talking photo:* a table of alternatives led to SadTalker (Apache-2.0).
- *For your own study:* lip sync could also come from a speech-recognition model that listens to the sound and names its parts. That works for any recording,
  but needs a model and time. Here the voice engine already knows what it is saying, so asking it is both cheaper and exact.

## 7. How it was built: the mechanisms

### Loudness to mouth

The sound is cut into pieces of 25 ms. For each, the average strength is measured. Quiet noise is cut off, the loudest 5% are not allowed to set the
scale, and the result is smoothed: quick to open (35 ms), slower to close (70 ms), as a jaw does.

### The clock that cannot drift

`sync.js` has no timer. Every frame it asks the audio element for its `currentTime` and looks up the mouth at that moment.

- Sound starts late → the time stays 0 → the mouth stays shut.
- Sound stalls → `playing` is false → the mouth relaxes.
- Somebody jumps back → the next look-up is simply at the new time.

A timer would need special code for each of the three. A look-up needs none.

### From loud to correct: visemes

Say "apa". Your lips *must* close for the p. But the sound during a p is short, and the smoothing from above fills the gap. A *viseme* is the mouth shape that belongs to a speech sound. Windows
reports 22 of them, with times (`e47294e`).

**Measured** for this book, with a made-up "a-p-a" whose lips are closed from 300 to 380 ms (1 = wide open, 0 = shut):

| Time | By loudness | By visemes |
| ---: | ---: | ---: |
| 312 ms | 0.70 | 0.04 |
| 338 ms | 0.49 | 0.00 |
| 362 ms | 0.34 | 0.01 |

The first method never closes the lips. That is the difference between "it moves when it talks" and "it says that".

## 8. Which files, and why

`tts.py` writes the text to a temporary file and never puts it on a command line, so a sentence with quotes or symbols cannot become a command. `speech.py` holds
the address `/api/speech`. In the browser, `speech/act.js` lets the hands act out some words (`71cea15`).

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| The mouth runs ahead of the sound, and the first correction was too strong | [B-007](../debugging.md#b-007) |
| Windows' mouth times do not fit the sound | [B-008](../debugging.md#b-008) |
| Recorded videos freeze for seconds | [B-009](../debugging.md#b-009) |

Also recorded: one Piper voice was 40 ms late and got a correction of its own (`b7fd46f`).

## 12. How it was tested

`sync.js` has no DOM and no sound: its clock is any object with `time()` and `playing()`. So a test can say "the sound is now at 1.2 s, now it stalls, now it jumps
back". The video path was tested in real Chrome on GitHub, and it took 10 runs of which 7 failed (see [chapter 12](12-testing.md)). What no test could tell is
whether it *looks* in time. The owner judged that with a slider, and that gave the final number.

## 13. From the first version to today

Loudness and three mouth shapes (16 December) → a mouth that opens inside the photo (`7953369`) → a corrected sound delay → visemes (21 December) → other
voices and Linux → the same lip sync used by the AI chat, two talking avatars and the voices of friends in live rooms. The interface held each time.

**Side road: the talking photo.** SadTalker makes a video from a photo and a sound. It is good-looking and slow: 7 seconds took 714 s on a processor, and 470 s after tuning.
It stayed an extra beside the 3D avatar. *Inferred:* at that speed it can
never answer in a conversation.

## 14. What to learn from it

1. **One clock.** Two clocks always drift. Pick the one people *hear*.
2. **Ask whoever knows.** The voice engine knew the sounds all along; loudness was guessing from outside.
3. **A person is a measuring tool.** 120 ms was reasoned, 20 ms was seen. The slider made that possible.

## Try it yourself

1. In `sync.js`, replace the look-up with your own counter that adds `dt` each frame. Pause the sound for a second. What happens?
2. Add 0.15 s to the look-up time, then take 0.15 s away. Which one looks worse? (Most people notice sound that comes *before* the mouth sooner.)
3. Say "mama, papa" with the visemes switched off, and watch the lips.

## Sources

`827131a`, `7953369`, `5f4585d`, `f678ead`, `e47294e`, `49f6d25`, `b7fd46f`, `71cea15`, `b43e707`, `831e216`; `docs/SPEECH.md`, `docs/RECORDING.md`, `docs/TALKING_PHOTO.md`; pull request 9.
