# The owner's page: who is using it

A small page for whoever runs the friends test. It shows who was invited, who joined and under what name, who is online now, when each friend was last active,
in how many browsers they opened the link, and how many reports wait to be read. It only reads. It shows no messages and no answers.

## Opening it

    cd backend
    .venv/bin/python -m app.admin                 (Windows: .venv\Scripts\python -m app.admin)

The first time it asks for a new password (at least 10 characters). Then open http://127.0.0.1:8030 on this computer. Ctrl+C closes it.

    .venv/bin/python -m app.admin password        changes the password, also when it is forgotten

## Why friends cannot open it

- **It is not in their page.** Friends come in through `app/friends.py` on port 8020. The owner's page is another program (`app/admin.py`) on another port, and
  the friends' page has no link to it and none of its code.
- **It answers this computer only.** It listens on 127.0.0.1, and refuses requests that carry the marks of a tunnel or another address.
- **It needs the password,** as friends may also sit at this computer. Five wrong ones in a row close it for a minute. Signing in lasts 12 hours, or until the
  program is closed. Only a salted hash is kept, in `storage/admin.json`, which git ignores.

**Only ever give port 8020 to ngrok, never 8030.** Whoever can open the files of this computer can read the database, with or without this page.

## What "online" means

A friend's open page asks for something at least once a minute. The entrance notes the time at most every 30 seconds (`dating_visits.last_at`), and *online* means
within the last two and a half minutes. So someone who closes the page still shows as online for up to that long, and an open page nobody looks at counts too.
Nothing was noted before this was added: those friends have no "last active" until they come back.

Profiles made on this computer have no invite, so they are listed without a time.

Tests: `backend/tests/test_admin.py`.
