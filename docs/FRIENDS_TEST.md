# Friends test of Dating: checklist

**One computer.** Dating profiles live on the computer that runs the backend, so for now everyone tests on that one: two windows side by side, or one after
the other. Friends with Avatar Studio on their own computers can meet in a live room (docs/ROOMS.md), but do not find each other in Dating.

## Before

- [ ] Backend and page are running and were restarted after the last update (README.md). The top of the page says *Backend: ok*.
- [ ] Use `http://localhost:5173`. Microphone and camera do not work at another address.
- [ ] Headphones, and the microphone on in one window only: two windows of one computer hear each other.
- [ ] Tell everyone: profiles, messages and photos are stored on this computer, and whoever can open its files can read them.

Two people to try it with, without filling in the questions:

    cd backend
    .venv/bin/python -m scripts.dating_pair add        (Windows: .venv\Scripts\python -m scripts.dating_pair add)

It prints a link for Asha and one for Ravi. Open one in a normal window, the other in a **private window**. More people for the list, whom nobody can
open: `scripts.dating_samples add` (docs/DATING_MATCHES.md).

## Together, in about 20 minutes

| | Do | It should |
| --- | --- | --- |
| [ ] | **Profile** (a friend, in a new private window): Dating, fill in the steps, save | say what is missing in plain words, and refuse anyone under 18 |
| [ ] | **People:** look at a card, press *Hear* | show the avatar, say the hello, and a fit that seems fair |
| [ ] | Go through the five of today | end with a wildcard, then *That is everyone for today* and *Show more* (with more than five people) |
| [ ] | **Like** each other from both windows | stay quiet after the first like and show the match after the second |
| [ ] | **Write** to each other | arrive within a few seconds, with a number on Dating |
| [ ] | **Invite on an avatar date**, in the other window *Go on the date* | put both avatars in one place |
| [ ] | Change the place, play all three games, talk or type | show the same on both sides, with lips that move |
| [ ] | **Photos, step by step** (both need an avatar from a photo, linked in My profile) | show nothing until both say yes |
| [ ] | **Leave the date**, one says yes and one says no | never tell about the no |
| [ ] | Look at People again | order people a little differently, more like a good date (it takes a few dates to notice) |
| [ ] | On another date: **Report**, give a reason | leave the date, block, and not tell the other. `scripts.dating_reports` lists it |
| [ ] | Try **Record** during a date | not work, on both sides |
| [ ] | **My profile:** delete it | take the matches and messages away in the other window too |

## Ask each friend

1. What was the first moment you did not know what to do?
2. Did the people at the top suit you better than those further down?
3. How did the date feel: too long, too short, awkward, fun? What did you do most?
4. Was there anything you would not want the other person, or the owner of this computer, to know?
5. Would you use it again? What is missing?

Write down the answer, the browser, and what was on the screen. No photos or messages of friends go into the project.

## After

- [ ] `scripts.dating_pair remove` and `scripts.dating_samples remove`
- [ ] Friends delete their own profile in *My profile*: only their own window can. A private window forgets it when it is closed, so delete first.
