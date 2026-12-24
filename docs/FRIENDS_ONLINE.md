# Friends on their own computers

Your computer stays the one home of Friends. Invited friends open a link in their browser, over a private network, and find the page there: nothing of the
project is installed on their side. The owner agreed to this on 2026-12-24, as an exception to "no external services": the private network (Tailscale) is one.

**State:** the entrance, the invites and the page are built and were tried on one computer, with a stand-in for Tailscale. *Not tried:* Tailscale itself,
a second computer, sound and microphone between two networks.

## What friends can reach

`backend/app/friends.py` is a program of its own, off unless started, on 127.0.0.1:8020. It gives out the built page, `/api/dating` and the voices. Saved
photos, 3D heads, the AI chat and the talking photo open without a password in the usual backend, so they are **not** there at all.

- **Making a profile** needs an invite; each makes one profile. Only a hash of the code is stored.
- **Photos:** none leave a friend's computer. The photo steps, and video on a hangout, which comes after them, are therefore not available with these friends.
- **Limits:** 64 KB for a message to it, 60 spoken sentences a minute for everyone together. At most six people are in the avatar world at once.
- **The room server** is open to everyone in the private network, with or without a profile, as live rooms need none.

## What is stored on your computer

Their profile, answers, choices and messages, and reports with their note and last messages (docs/DATING_SAFETY.md). Whoever can open the files of this
computer can read them; the sign-up page says so. What someone types on a hangout is made into sound here and deleted after it has played. Hangouts are not
recorded, and speech from the microphone goes from browser to browser.

## Setting it up

1. **Tailscale** (free for personal use, up to six people): the owner makes the account and installs it; each friend installs it too and accepts the
   owner's invitation to the network. Never use *Funnel*: it would open the page to the whole internet.
2. **Build the page**, again after every update:

       cd frontend
       npm run build:friends

3. **Start** the usual backend, and next to it the entrance (Ctrl+C closes it):

       cd backend
       .venv/bin/python -m app.friends

4. **Give it an address** inside the private network. *(From Tailscale's documentation; not run here yet.)*

       tailscale serve --bg 8020
       tailscale serve --bg --set-path=/rooms 8001
       tailscale serve status          shows the https:// address
       tailscale serve reset           closes it again

5. **Invite**, one link for each friend, sent to that friend only:

       cd backend
       .venv/bin/python -m scripts.friends add "Meera" https://your-computer.your-net.ts.net
       .venv/bin/python -m scripts.friends                 everyone invited
       .venv/bin/python -m scripts.friends remove 1        takes an invite back, or says what removing the friend deletes

   To shut somebody out, also remove them in Tailscale: the page itself and the live rooms need no invite.

A friend who clears the browser's data loses the key of their profile, and needs a new invite.

## First try, before inviting anyone

- [ ] Open the address on a second device of your own, on another network (a phone's mobile data). The page opens and says *Backend: ok*.
- [ ] `/api/heads` after the address says that it is not part of the friends' page.
- [ ] Make a profile with an invite; the same link does not work a second time.
- [ ] A connection and a hangout between both devices: both avatars, the typed words, then the microphone.
- [ ] If the voice does not come through: note it. It needs a direct line between the browsers; everything else goes through the room server.

Then docs/FRIENDS_TEST.md, without the photo step.

## How it is made

`npm run build:friends` is the ordinary page built with `__FRIENDS__` on (`frontend/src/friends.js`, `friends.css`). The invite is in the part of the address
after `#`, which browsers do not send, and is taken out of the address at once. Tests: `backend/tests/test_friends.py`, `frontend/test/friends.test.js`.
