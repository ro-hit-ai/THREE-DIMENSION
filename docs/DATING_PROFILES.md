# Profiles (step 1 of making friends as avatars)

The app is for making friends in a virtual world. People connect and hang out; "dating", "match" and "date" are left only in code, file, table and address names.

Sign-up and a profile for the friends test: a few friends each make a profile on this computer, before anything about making friends goes online.
Connecting, messages and meeting in a live room are step 2: docs/DATING_MATCHES.md. Photos step by step: docs/DATING_PHOTOS.md. Everything stays local and free.

## Using it

Press **Friends** in the menu. Whoever has no profile first sees what Friends is for, with **Create my profile** and **Look around the square first**; a form already begun opens where it was left. Six short steps, then **Create my profile** (afterwards they are under **My profile**):

1. **About you:** the name others see, birth date (18 or older; others see only the age), gender, city, languages, and agreeing that the profile is
   stored on this computer.
2. **Who you want to meet:** genders, ages, how far you would travel, and what you are looking for (serious, casual, friends first).
3. **Questions:** 30 values and lifestyle questions; answer at least 20 and skip any. For each: your answer, the answers you accept from a friend, and
   how much it matters (not at all, a little, somewhat, very, dealbreaker).
4. **Interests:** up to 15 from a fixed list.
5. **Private fields:** religion and political views, both off. Turned on, they work like a question and are used only for suggesting people, never shown.
   Turning one off deletes the answer.
6. **Avatar and save:** build your avatar by hand; no photo is needed to join, connect or hang out. The body follows the gender you gave (Woman, Man or
   Cartoon; change it there); pick skin, hair, beard and clothes, or press **Surprise me**. For hats, jewellery and more use Dress up, then **Copy the
   avatar on the stage**. **Show it on the stage** does the opposite. On a hangout the avatar on the stage is seen; when it is not the one on your card, the hangout
   offers **Wear the one from my card**. **Optional: an avatar from your photo** links the one built in the Photo panel; it is only needed for showing
   photos step by step (docs/DATING_PHOTOS.md) and can be added any time later. Untick **Show my avatar on my card** and others see only your first letter. Later changes on the stage do not change the card.
   **Say hello** (optional, up to 160 characters) is written on your card, and your avatar says it when someone presses **Hear**. Pick a voice, or
   leave the one that fits your avatar; **Hear it** tries it. Phone numbers, emails and links are refused, because everyone who sees the card can read it.

Open the panel again to change anything (**Save changes**) or to **Delete my profile** (press twice). Deleting removes the profile and its answers;
the avatar stays until it is deleted in the Photo panel.

An unfinished sign-up is kept in this tab (sessionStorage), so a reload does not lose it; closing the tab does.

There are no accounts yet. Sign-up gives this browser a key (kept in localStorage); changing, reading in full or deleting the profile needs it. So
each friend makes their profile in their own browser profile. Clearing the browser's site data loses the key, and the profile can then no longer be
changed from the page. Real sign-in comes before anything goes online.

## What is stored

In the same SQLite file as the avatars (`storage/avatars.db`, git-ignored): tables `users` (name, birth date, when consent was given, the key's
sha256, the linked avatar id), `dating_profiles` (the basics, wishes and interests; a city from the fixed list also gets its centre, rounded to about
a kilometre, for distances later) and `profile_answers` (one row per answered question or private field that is on).

`dating_profiles.avatar_look` holds the avatar on the card (`backend/app/dating_look.py`): body, skin and hair colour, hair style, build, height and
clothes. The colours may have been read from the photo when the avatar was built; the proportions of the face, the hair as photographed, words on the
chest and the photo itself are never kept there. The page that shows a card draws the avatar (`frontend/src/dating/portrait.js`).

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

A missing key is 401 `key_required`, a wrong one 403 `wrong_key`. Tests: `backend/tests/test_dating.py`, `frontend/test/dating.test.js`, `frontend/test/dating_look.test.js`, `frontend/test/dating_intro.test.js`.
