# Profiles (step 1 of making friends as avatars)

The app is for making friends in a virtual world. People connect and hang out; "dating", "match" and "date" are left only in code, file, table and address names.

Sign-up and a profile for the friends test: a few friends each make a profile on this computer, before anything about making friends goes online.
Connecting, messages and meeting in a live room are step 2: docs/DATING_MATCHES.md. Photos step by step: docs/DATING_PHOTOS.md. Everything stays local and free.

## Using it

Press **Friends** in the menu. Whoever has no profile first sees what Friends is for, with **Create my profile** and **Look around the World first**.

**Create my profile** fills the whole screen (`dating/guide.js`, `guide.css`): the avatar stands beside one question at a time, says a few words and moves, and a small card shows what
others will see. Where one picks one thing, a tap goes on by itself. On a phone and an upright tablet the avatar is above the question. **✕** or Escape closes it and keeps what is filled
in; **Go on with my profile** opens it at the same place. Signing up asks only what is needed, so it takes about a minute: 14 screens, 5 of them questions with one tap each.
What is marked *later* below has a sensible answer already or can wait, and is found under **My profile**. The bar at the top leads to its five parts (`dating/screens.js`):

1. **You:** the name others see, birth date (18 or older; others see only the age), gender, city, languages. While signing up, the avatar on the stage takes a woman's or a man's body to
   fit the answer, a moment after the next question has come; one made from a photo stays.
2. **People:** the genders one would like to meet. *Later:* ages (at first 15 years younger to 15 years older than oneself), how far one would travel (at first 1000 km, the most) and what
   one hopes for (at first **New friends first**).
3. **Your life:** five questions: the ideal weekend, how social one is, humour, morning or night, plans or surprises (`ASKED` in `dating_options.py`). At least 3 are needed; any can be skipped.
   To keep it lively (`dating/lively.js`): the choices are dealt like cards, the avatar answers each choice with a movement and a few words, the place around it changes after every second
   question, and after the last open one there is a short pause before Likes. Whoever asked the computer for less motion sees none of it move.
4. **Likes:** up to 15 interests from a fixed list. They count as much as the answers (docs/DATING_MATCHES.md).
5. **Finish:** the avatar on the card (body, skin, hair, beard, clothes, **Suggest a look**; for hats and more use Style, then **Copy the avatar on the stage**; **Show it on the stage**
   does the opposite; untick **Show my avatar on my card** and others see only the first letter). **Optional: an avatar from your photo** links the one built in the Photo panel; it is only
   needed for showing photos step by step (docs/DATING_PHOTOS.md). The last screen names what is missing, asks to agree that the profile is stored, and creates it.
   *Later:* **Say hello** (optional, up to 160 characters) is on the card, and the avatar says it; phone numbers, emails and links are refused.

**A profile from before** (there were 30 questions, with the answers one accepts and how much each matters, and two private ones): the older answers stay stored as they were, also when
something else is changed and saved, but they are neither shown nor counted, and such a profile can be saved however few of the five it has answered. **Religion and politics** are not
asked any more; whoever turned one on still finds it under Finish, and turning it off deletes the answer.

On a hangout the avatar on the stage is seen; when it is not the one on the card, the hangout offers **Wear the one from my card**. Later changes on the stage do not change the card.

**My profile** shows the card and the five parts, each with **Change**; what was changed is saved with **Save**. **Delete my profile** (press twice) removes the profile and its answers;
the avatar stays until it is deleted in the Photo panel.

An unfinished sign-up is kept in this tab (sessionStorage), so a reload does not lose it; closing the tab does.

There are no accounts yet. Sign-up gives this browser a key (kept in localStorage); changing, reading in full or deleting the profile needs it. So
each friend makes their profile in their own browser profile. Clearing the browser's site data loses the key, and the profile can then no longer be
changed from the page. Real sign-in comes before anything goes online.

## What is stored

In the same SQLite file as the avatars (`storage/avatars.db`, git-ignored): tables `users` (name, birth date, when consent was given, the key's
sha256, the linked avatar id), `dating_profiles` (the basics, wishes and interests; a city from the fixed list also gets its centre, rounded to about
a kilometre, for distances later) and `profile_answers` (one row per answered question or private field that is on; older questions too).

`dating_profiles.avatar_look` holds the avatar on the card (`backend/app/dating_look.py`): body, skin and hair colour, hair style, build, height and
clothes. The colours may have been read from the photo when the avatar was built; the proportions of the face, the hair as photographed, words on the
chest and the photo itself are never kept there. The page that shows a card draws the avatar (`frontend/src/dating/portrait.js`).

**The first picture** takes about 12 seconds on a laptop with Intel graphics on battery; until then the card shows the first letter. The page goes on meanwhile: the picture is made in pieces (the
body, the face, the hair, the clothes, each file for the graphics chip), nothing is asked of the chip before it is free, and the stage is not drawn while the first screen or Tonight lies over it
(`stage.covered`). Longest stand-still after pressing Go on a date tonight, on a first visit: 3.0 to 3.4 seconds before, 0.44 to 0.61 now. One visit in twelve had one of 1.65 seconds; its cause was not found.

`intro` and `intro_voice` hold the hello and the picked voice. The sound is made with this computer's voices (docs/SPEECH.md) each time someone presses
**Hear**, and deleted when it has played; the voices speak English, so other languages come out wrong. Code: `frontend/src/dating/intro.js`, `figure.js`.

No photo is stored in Friends, and no field describes or rates how a person looks. The questions, interests, languages and cities are fixed lists in
`backend/app/dating_options.py`; their ids are stored, so never rename or reuse one.

## API (`/api/dating`, since API version 13)

| Call | What it does |
| --- | --- |
| `GET /options` | the questions, lists and limits the page shows |
| `POST /profiles` | sign-up; 201 with `{key, profile}`. 400 `consent_required`, 422 `under_18` or `invalid_profile` with `fields` (field: message) |
| `GET /profiles/{id}` | the public part (name, age, gender, city, intent, languages, interests, whether there is an avatar, `avatar_look`, the one on the card, or null, and `intro` with `intro_voice`); with header `X-Profile-Key`, the whole profile |
| `PUT /profiles/{id}` | replaces the profile (needs the key) |
| `DELETE /profiles/{id}` | deletes the user, profile and answers (needs the key) |

A missing key is 401 `key_required`, a wrong one 403 `wrong_key`. Tests: `backend/tests/test_dating.py`, `frontend/test/dating.test.js`, `frontend/test/dating_screens.test.js`, `frontend/test/dating_look.test.js`, `frontend/test/dating_intro.test.js`.
