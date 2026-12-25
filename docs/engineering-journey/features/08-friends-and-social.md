# Chapter 8: Friends and social systems

**Commits:** `68837da` (24 December) to `d0230a8` (25 December)
**The one idea to take away:** in a social system the hard part is not connecting people. It is what each person is *not* told.

## 1. What was asked for

**Recorded** (`docs/DATING_PROFILES.md` and the pull requests of 24 December). People make a profile, find others who fit, write, and meet as avatars. First as a dating app; the same day the purpose changed
to *making friends* (`7d9aa84`, `3edddc8`). Then real friends should join from their own computers, and the owner should see who is using it.

## 2. How the requirement was analysed

**Recorded** as steps, each usable alone: 1 profile, 2 connecting, 3 hangout, 4 photos step by step, 5 video. The rule through all of them: *each step only when both say yes.*

## 3. How it was broken into parts

| Step | Backend | What it adds |
| --- | --- | --- |
| Profile | `dating.py`, `dating_options.py` | 30 questions, interests, an avatar on a card |
| Who fits | `dating_matches.py` | the fit, five people a day, chat |
| Learning | `dating_learn.py` | the order follows your own good hangouts |
| Photos, video | `dating_photos.py`, `dating_video.py` | three photo steps; two yeses for video |
| Safety | `dating_reports.py` | block, report |
| Friends from outside | `friends.py` | an entrance with invitations |
| The owner | `admin.py` | who was invited, who is online |

## 4. What code was studied first

**Recorded** in what was reused: the SQLite file of chapter 2, the live rooms of chapter 6 for hangouts, the avatar's spec for the card. **No record** of other apps studied for this feature.

## 5. Why this technology, and 6. what else

- **A key instead of an account.** *Recorded:* the browser keeps a secret, the server only its hash. No passwords or e-mail for a test among friends. The document is clear that real sign-in must come before anything public.
- **ngrok for the public address.** *Recorded:* the owner allowed it as an exception to "no external services". The alternative, opening the home router, exposes more and is harder to undo.
- **A separate program as entrance.** The easy way was to give ngrok the whole backend. *Recorded* reason against it: photos, 3D heads and the AI chat open there without a password.

## 7. How it was built: the mechanisms

### The fit, worked out

For each question both answered: does your answer meet what matters to me, and mine what matters to you? Questions weigh 0, 1, 10 or 50. Say Asha's wishes are met to 90%, Ravi's to 80%, with 10 questions in common, 3 of 9 interests
shared, 10 km apart, both wanting the same:

| Part | Sum | Counts |
| --- | --- | ---: |
| Answers | √(0.9 × 0.8) × 10 / (10 + 5) = 0.566 | × 0.6 = 0.339 |
| Interests | 3 / 9 = 0.333 | × 0.2 = 0.067 |
| Distance | e^(−10/20) = 0.607 | × 0.1 = 0.061 |
| Looking for | 1 | × 0.1 = 0.100 |
| | **0.567, shown as 55%** | |

Three ideas are hidden in it. The *geometric mean* punishes one-sidedness: 100% and 0% gives 0, not 50. *n / (n + 5)* says "few answers, little certainty". And the number is shown in steps of 5, so that nobody can change one answer and calculate the other's from the difference.

### A yes nobody hears about

If you say yes to a photo step and the other has not, *you alone* know. The other finds out only by saying yes as well. The same holds for connecting, for "meet again?" and for video. Nobody can be pressed about a yes the app never mentions.

The photo itself is protected on the server. The hint of step 1 is made there: 5 × 5 pixels. The clear photo is *not sent* before step 3. Blurring in the page would be decoration; anyone could take the blur off.

### Learning without giving away

After a hangout your own answer changes your own order a little. The other person's "no" is *never* used. If it were, somebody dropping in your list would tell you what they answered.

### The door for friends

1. An invitation is a link with a secret after the `#`. Browsers do not send that part to servers, so it does not appear in logs on the way.
2. The page posts it once and gets a cookie. The database holds only hashes of both.
3. The entrance passes on a short list of addresses. Everything else "is not part of the friends' page".
4. One link: three browsers, one week, one profile.

## 8. Which files, and why

The code still says `dating`, `match` and `date`. **Recorded:** words were changed for people, names in code, addresses and tables stayed. Renaming tables would have risked real data and gained nothing for anybody.

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| Two invited friends cannot find each other | [B-018](../debugging.md#b-018) |
| A woman comes back as a man | [B-019](../debugging.md#b-019) |

Also recorded: an unfinished sign-up was lost on reload and is now kept in the tab.

## 12. How it was tested

Rules in Python, screens in JavaScript, made-up people for the lists (`scripts/dating_samples.py`), a pair of test people for two windows, and a checklist for humans (`docs/FRIENDS_TEST.md`). The most useful finds came from going through it *as a new user*
and from two phones (`530a8ec`, `33215f4`). No unit test asks "would a new person know what to press?"

## 13. From the first version to today

24 December: profile, matches, dates, photos, video, learning, reports, new purpose, entrance. All in one day, in small steps on branches. 25 December: the owner's page (`9c4e132`), one question at a time with the avatar beside it, and the new-user fixes.

## 14. What to learn from it

1. **Design the silence.** For each action write down who learns what.
2. **Protect at the source.** What must not be seen must not be sent.
3. **Keep only what you need.** Hashes instead of secrets, one number instead of a history.
4. **Admit the limits.** The app cannot stop a phone from filming the screen, and it says so.
5. **Changing the purpose is cheap in words and expensive in tables.** Change the words.

## Try it yourself

1. Work out the fit for two people with 2 questions in common, all met. Why is it so low?
2. Add the sample people (`scripts/dating_samples.py add`), like some, and find out which rule brings the wildcard.
3. Take one screen of any app you use and write down what each person learns when somebody presses "no".

## Sources

`68837da`, `21d6d37`, `82113b9`, `8af448a`, `87be9bb`, `3829b6e`, `7d9aa84`, `3edddc8`, `22b7adc`, `9a081c5`, `9c4e132`, `530a8ec`, `33215f4`, `d0230a8`; `docs/DATING_*.md`, `docs/FRIENDS_ONLINE.md`, `docs/FRIENDS_TEST.md`, `docs/ADMIN.md`; pull request 43.
