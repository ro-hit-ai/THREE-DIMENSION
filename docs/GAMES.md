# Games in the avatar world

Games the avatars play while people are away together. They need no server of their own: everything goes over the room's line (`rooms.date()`), and each page checks what arrives.

| Game | For | Where | Rules | Stage and panel |
| --- | --- | --- | --- | --- |
| Tic-tac-toe | two on a walk, or at a hangout reached from the square | 🎮 Play | `games/tictactoe.js` | `games/table.js`, `games/duo.js` |
| Draw and guess | a group hangout, from two people | 🎮 Games | `games/drawGuess.js`, `games/words.js` | `games/board.js`, `games/drawView.js` |
| Quiz night | two or a group | 🎮 Play / 🎮 Games | `games/quiz.js`, `games/questions.js` | `games/board.js`, `games/quizView.js` |
| Truth or dare | two or a group | 🎮 Play / 🎮 Games | `games/truthDare.js`, `games/truths.js` | `games/bottle.js`, `games/truthView.js` |
| Beach ball | two or a group | 🎮 Play / 🎮 Games | `games/ball.js` | `games/ballView.js`, `avatar/ballplay.js` |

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

## Quiz night

Alone in a hangout one can play it too, while waiting (**Play a quiz while you wait**). Whoever joins meanwhile plays along.
- Eight questions, 20 seconds each, everyone answers at once. A right answer is worth 5, 4 or 3 points, the quicker the more.
- The questions are our own, about facts that do not change. The local model was measured first: 6 to 17 seconds for one question, the right answer left out both times, and the same question twice. So it does not write the questions.
- It is the host instead: the page of whoever started asks it, one question ahead of the other, for a sentence that announces the answer. If that is late, does not name the answer, or there is no AI (as on the friends' page), one of our own sentences is used.

## Truth or dare
- A bottle turns on the ground and stops at whoever is next: someone with the fewest turns so far, never the same person twice running. That person chooses, may ask for another one once, and may always pass.
- The questions and dares are made for people who have just met. For some dares the avatar can do it (**My avatar does it**).

## Beach ball
- Whoever has the ball throws it to someone, who presses **Catch!** (or the space bar) when it arrives. Too early or too late, and it falls. The score is the longest rally; the ball gets quicker.
- Whether it was caught is said by the page of whoever it flew to: only there the moment is right, whatever the line's delay.

## The host
A group hangout has a host, so it never goes quiet (`games/host.js`, `games/hostWords.js`, `games/hostView.js`).
- It greets whoever comes. After 35 seconds without a word, a voice, a sticker or a game it asks everyone a light question; if it stays quiet it offers a game, quiz night first. One yes starts it. When a game ends it offers the next one.
- After three times without any answer it waits until someone says something. Anyone may ask it for a question (**🎮 Games**); whoever runs the hangout can turn it off, for everyone.
- The page of whoever runs the hangout decides, and pages take the host's words from that page only. When that person leaves, the next one's page goes on.
- The words come from the AI on that person's computer, written ahead, one at a time. They are used only when they fit: short, one question, nothing about love, money, faith, politics or private things, and nothing that makes one of the group look bad. Otherwise, and on the friends' page, where there is no AI, the host uses our own sentences.
- The AI is told the place and what the hangout is about. It is never told who is there or what anyone said.

## Shared
`games/lead.js` is what the quiz, truth or dare and the ball share: one page leads, the others follow, and the game ends when the leader goes. With two either may stop it. Only one game goes on at a time.
`games/teller.js` tells what the person at this page did in a game: joined it, came to its end, stopped it. It is silent unless somebody listens, and tells nothing when a game is over because of someone else (docs/ABIA.md).
`games/fit.js` puts the camera so that the game stands where no panel is. `remote.ride(fn, { pets })` says where everyone stands meanwhile (`rooms/remote.js`).
Tests: `frontend/test/games.test.js`.
