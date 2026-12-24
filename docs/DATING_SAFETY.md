# Safety in Friends

## On every hangout

- **Leave the hangout** ends it at once. The other person sees that you have left, not why.
- **Block** (press twice) leaves the hangout and ends the connection. Neither of you sees the other any more, and the messages are deleted. They are not told.
- **Report** opens a short form: a reason from a list, a note if you like, and whether to block as well (on by default). Your microphone is turned off while
  the form is open. Sending it leaves the hangout; **Back** returns to it.

All three are there while you wait, during the hangout, and Block and Report also on the question at the end. Cards and chats have Block and Report too, always in sight.

## Hangouts are not recorded

While a hangout is on, recording is switched off in the app on both pages: the Record buttons, "Save as video", "record this" typed to the avatar, the share
card and Dress up's photo. A recording that runs when a hangout begins ends there. Someone who enters the room with the code of a hangout, without using
Friends, cannot record it either. Ordinary live rooms can still be recorded.

This stops the app, not the device: another program can still record the screen and the sound. The page cannot prevent or notice that.

## What a report holds, and who sees it

Table `dating_reports` in `storage/avatars.db`: when, who reports whom (ids and names), the reason, the note, their last 20 messages, and up to 20 lines typed on
the hangout. What is spoken into the microphone is not kept anywhere, so it is not in a report. The lines of the hangout come from the reporter's page and prove nothing by
themselves; the messages come from the database.

The person reported is not told and no page shows reports. Whoever runs the test reads them on this computer:

    cd backend
    .venv/bin/python -m scripts.dating_reports              # the open ones; also: all, done 3, delete 3

A report stays when either person deletes their profile, until it is deleted with the script; the page says so beside **Delete my profile**. It also works when the
other person blocked first. At most 10 reports a day from one person.

## API (since version 21)

`POST /api/dating/profiles/{id}/reports/{other}` `{reason, note, lines: [{mine, text}], block}` -> 201 `{reported, blocked}`; the reasons are in `GET /options`
(`report_reasons`). `record/hooks.js` `forbidRecording(why)` switches recording off and returns the function that allows it again.

Tests: `backend/tests/test_dating_reports.py`, `frontend/test/dating_report.test.js`.
