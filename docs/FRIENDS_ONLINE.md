# Friends on their own computers

Your computer stays the one home of Friends. Invited friends open a link in their browser and find the page there; they install nothing. ngrok gives the page
its public address and carries everything between them and your computer. The owner decided on ngrok on 2026-12-24, as an exception to "no external services".

**Once it is set up,** `./start.sh` opens it and everything else with one command ([START.md](START.md)); `./start.sh stop` closes it.

**State:** the entrance, the invites and the page are built and were tried on one computer. *Not tried:* ngrok itself, a second computer, sound and
microphone between two networks.

## Good to know before opening it

- **The address is public.** Anyone who has it gets as far as a page that says it is for invited friends, and no further.
- **ngrok can read what passes through.** It ends the encryption on its own servers and sends the traffic on. The sign-up page tells friends so.
- **A free account is small.** By ngrok's own description: about 1 GB and 20,000 requests a month, and a warning page before the first visit, which friends
  have to click away. Measured here: a first visit loads about 4 MB, a later one
  about 10 KB, as the browser keeps the rest; sound comes on top. An open chat asks every four seconds: 900
  requests an hour for each person. It is enough for a test with a few friends.
- **Your computer is reachable while it runs.** Close both programs (Ctrl+C) when nobody is using it. Do not do this on a computer that belongs to an
  employer without asking them.

## What friends can reach

`backend/app/friends.py` is a program of its own, off unless started, on 127.0.0.1:8020. It gives out the built page, `/api/dating`, the voices and the live
rooms. Saved photos, 3D heads, the AI chat and the talking photo open without a password in the usual backend, so they are **not** there at all.

- **Everything needs an invite,** the page and the live rooms too. Opening the link leaves a cookie in the browser for 60 days. A link opens in three
  browsers at most, within a week, and makes one profile. Only hashes of the code and the cookie are stored.
- **An avatar from a photo** (`backend/app/friends_photo.py`, `frontend/src/friendPhotos.js`): My avatar > Photo, after a tick that says where the photo goes. The browser
  draws the photo anew, at most 2200 px, so the place and time in it stay behind; it is sent once, measured **in memory**, and the answer holds everything: the measurements and
  the face cut out. On your computer **nothing of it is kept**: no file, no row in the database, no numbers in the log, and there is no address to fetch one again. The friend's browser keeps
  the answer (not the photo) and puts the avatar on the stage again next time; "Remove my face" deletes it. Limits: 4 MB, 12 photos an hour for one invite, 60 for everyone, one at a time.
  **Others do not see the photo face**, only the shape, skin and hair measured from it. The side photo, the 3D head and the talking photo are not there.
- **Photos between friends:** the photo steps, and video on a hangout, which comes after them, need a stored photo and are therefore not available with these friends. Showing one's face at the end of a date (DATING_REVEAL.md) works with the camera only: the picture goes straight between the two pages.
- **Limits:** 64 KB for a message to it (a photo: above), 60 spoken sentences a minute for everyone together. At most six people are in the avatar world at once.

## What is stored on your computer

Their profile, answers, choices and messages, and reports with their note and last messages (docs/DATING_SAFETY.md). Whoever can open the files of this
computer can read them; the sign-up page says so. Also when each browser first opened its invite and when it was last here, for the owner's page (docs/ADMIN.md); the
sign-up page says that too. What someone types on a hangout is made into sound here and deleted after it has played. Hangouts are not
recorded, and speech from the microphone goes from browser to browser.

## Setting it up

1. **ngrok**: make an account at ngrok.com, download the program (about 12 MB) and connect it to the account with the command its dashboard shows
   (`ngrok config add-authtoken ...`). That token is a password: it does not belong in chat, code or git. The dashboard also shows your fixed address.
2. **Build the page**, again after every update:

       cd frontend
       npm run build:friends

3. **Start** the usual backend, and next to it the entrance (Ctrl+C closes it):

       cd backend
       .venv/bin/python -m app.friends

4. **Open the address.** Only ever port 8020: any other would open the whole app. `--inspect=false` keeps ngrok's local viewer from recording messages.

       ngrok http 8020 --url=https://your-name.ngrok-free.app --inspect=false

5. **Invite**, one link for each friend, sent to that friend only:

       cd backend
       .venv/bin/python -m scripts.friends add "Meera" https://your-name.ngrok-free.app
       .venv/bin/python -m scripts.friends                 everyone invited
       .venv/bin/python -m scripts.friends remove 1        takes an invite back, or says what removing the friend deletes

   Whoever is removed is shut out of the page and the rooms within half a minute.

A friend who clears the browser's data loses the key of their profile, and needs a new invite.

## First try, before inviting anyone

- [ ] Open the bare address on a second device of your own, on another network (a phone's mobile data): only the page for invited friends shows.
- [ ] Open an invite there: the page opens and no banner says that the studio is not answering.
- [ ] `/api/heads` after the address says that it is not part of the friends' page.
- [ ] Make a profile; the same link in another browser does not make a second one.
- [ ] My avatar > Photo: a photo of oneself becomes the avatar; after closing the page it is there again; "Remove my face" takes it away. The other device sees no photo face.
- [ ] A connection and a hangout between both devices: both avatars, the typed words, then the microphone.
- [ ] If the voice does not come through: note it. It needs a direct line between the browsers; everything else goes through the room server.

Then docs/FRIENDS_TEST.md, without "Photos, step by step".

## How it is made

`npm run build:friends` is the ordinary page built with `__FRIENDS__` on (`frontend/src/friends.js`, `friends.css`). The code is in the part of the address
after `#`, which browsers do not send; the gate page takes it out of the address and posts it once. `/rooms` goes through the entrance (`RoomLine`), which
checks the cookie, passes the bytes on to the room server and looks again every half minute. Tests: `backend/tests/test_friends.py`,
`frontend/test/friends.test.js`.
