# An avatar hangout (step 3 of making friends as avatars)

Two people who connected (docs/DATING_MATCHES.md) meet as avatars in a live room of their own (docs/ROOMS.md), with things to do together. The photo face
stays off until both have reached the last photo step (docs/DATING_PHOTOS.md).

## Using it

1. In the chat with a connection, press **Invite to hang out**. The invitation goes into the chat; the other person presses **Go to the hangout** there
   (for three hours). While you wait, you can close the panel or just stay.
2. **Where you are:** candlelight, rooftop, sunset, beach, festival, forest, stars or disco. Either of you changes it for both.
3. **What to do:** *Question cards* (36, who answers first alternates), *This or that* (both pick; the choices show once both have picked) and *Guess me*
   (one picks, the other guesses). Either of you turns the card or skips it. When a pick is the same, the avatars smile.
4. **Talk** with the microphone, or type a line and your avatar says it. The other person also reads it.
5. **Leave the hangout:** each is asked **Would you like to meet again?** Nobody is told about a no, or about a yes that is not returned. When both say
   yes, the chat of both says so.

If the avatar on the stage is not the body that goes with the gender in the profile, the hangout offers the other one with one press.

**Block** and **Report** are always there too, and a hangout is never recorded: docs/DATING_SAFETY.md.

## How it works

- `date.js` holds what both pages share: `{rev, seed, place, game, turn}`. A change raises `rev` and is sent whole; the higher `rev` wins, and with the same
  one the person with the higher room id, so two presses at once end the same on both pages. The seed gives both the same order of cards. Picks travel on
  their own. They are sent when made and hidden by the page until both are there: hidden from a person, not from someone who reads the network traffic.
- It goes over the room's event line as `{type: 'date', data}` (at most 4000 characters), checked in `rooms/protocol.js` and again in `date.js`.
- `dateView.js` is the screen. `party.js` `DATE_PLACES` draws the two places made for hangouts. Nothing said or picked on a hangout is stored; only its length, how
  long each talked (docs/DATING_MATCHES.md, "Learning from hangouts") and the answer at the end are (`dating_again`, `PUT /api/dating/profiles/{id}/again/{other}` `{again}` -> `{again, both}`, API
  version 15). With the connection or a block all of it goes but one number, how good the hangout was; that goes with the profile.

Tests: `frontend/test/dating_date.test.js`, `backend/tests/test_dating_matches.py`.

**Invite to my place**, beside **Invite to hang out**, opens your own flat instead: [MY_PLACE.md](MY_PLACE.md), "Friends come to visit".
