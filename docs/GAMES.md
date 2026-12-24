# Games in the avatar world

Games the avatars play while people are away together. They need no server of their own: everything goes over the room's line (`rooms.date()`), and each page checks what arrives.

| Game | For | Where | Rules | Stage and panel |
| --- | --- | --- | --- | --- |
| Tic-tac-toe | two on a walk, or at a hangout reached from the square | 🎮 Play | `games/tictactoe.js` | `games/table.js`, `games/duo.js` |
| Draw and guess | a group hangout, from two people | 🎮 Draw and guess | `games/drawGuess.js`, `games/words.js` | `games/board.js`, `games/drawView.js` |

## Tic-tac-toe
- One asks, the other says yes. Whoever asked has the crosses and begins; after that they begin in turn. The score is kept until someone stops.
- Both avatars sit down at a café table and put the pieces down by hand (`avatar.play('reach')`, `avatar/reach.js`). One plays on the table itself or with the fields in the panel.
- Both pages work out the same game from the same moves. A move out of turn, or on a taken field, does nothing.

## Draw and guess
- Everyone draws once. Whoever draws chooses one of three words and has 80 seconds; the others write their guesses where they usually write to everyone.
- The first right guess gets 5 points, the next 4, and so on, at least 1; whoever draws gets 2 for each. A guess with one wrong letter is told "So close!", to that person only.
- The page of whoever started leads: whose turn it is, the time and the score. The page of whoever draws says whether a guess is right. Others see a guess only after that, so a right one gives nothing away.
- When the leader leaves, the game ends for everyone. Whoever comes later sees the drawing so far and draws in the next game. Someone muted neither draws nor guesses (the server passes nothing on), and nobody waits for them.
- **Not protected:** the pages trust each other's word for the score, so someone who changes their own page can cheat. Two who blocked each other do not see each other's drawings.
- On a wide screen the board stands between the avatars, on a phone above them. Its picture is painted only when a line comes in.

## Shared
`games/fit.js` puts the camera so that the game stands where no panel is. `remote.ride(fn, { pets })` says where everyone stands meanwhile (`rooms/remote.js`).
Tests: `frontend/test/games.test.js`.
