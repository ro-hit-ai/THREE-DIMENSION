# Chapter 10: Games and interactions

**Commits:** `1e767c0` and `c71b804` (25 December, at night), pets `6f42f36` and `01fd202`, host `191f780`
**The one idea to take away:** when several computers play one game, exactly one of them must be right.

## 1. What was asked for

**Recorded** (`docs/GAMES.md`, `docs/PETS.md`). Something to *do* together once people have met: tic-tac-toe, draw and guess, quiz night, truth or dare, beach ball. And a pet at the avatar's side.

## 2. How the requirement was analysed

**Inferred** from the code: games differ in who knows what and how exact the timing must be. Tic-tac-toe is open and slow. A quiz has a hidden answer and a clock. A ball needs the right *moment*. Each therefore gets its own answer to
"who decides?"

## 3. How it was broken into parts

Every game is cut the same way: **rules** (pure, no screen), **what stands on the stage**, **the panel**. For the quiz: `quiz.js`, `board.js`, `quizView.js`. `lead.js` holds what three of the games share.

## 4. What code was studied first

**Recorded.** The line of the live rooms and the hangout's way of sharing a state (`dating/date.js`). The games "need no server of their own".

## 5. Why this technology, and 6. what else

| Way to keep a game in step | Used for | Good | Bad |
| --- | --- | --- | --- |
| Both work it out from the same moves | tic-tac-toe | nobody is boss, nothing to hand over | only if every step is exactly determined |
| One page leads, others follow | quiz, truth or dare, ball | one clock, one score | if the leader leaves, the game ends |
| The server leads | *not used* | cannot be cheated | rules on the server for each game |

**Recorded** as a known weakness: "someone who changes their own page can cheat." Among friends and for points without value, that was accepted. For blocks and mutes it was not ([chapter 7](07-the-world.md)).

## 7. How it was built: the mechanisms

### The leader

Whoever starts leads. The leader's page keeps the *state* (which question, seconds left, points) and sends the **whole** state at each change, not only the difference. So somebody who missed a message is right again with the next. A latecomer says
"hello" and gets the state too.

Two start at the same time? The one who came into the room first leads. Both pages know who that was, so both decide alike, without asking.

The leader vanishes? If the time of a step is over by 8 seconds and nothing came, the others end the game by themselves.

### The page that knows best decides

- **Beach ball.** Whether you caught it is decided by *your* page. A message needs perhaps 80 ms. If the leader decided, you would miss balls you caught on your screen.
- **Draw and guess.** The page of whoever draws knows the word and judges the guesses. Others see a guess only after that. So a right guess gives nothing away.

"One must be right" does not mean "always the same one". It means *one for each question*.

### Hands that reach

In tic-tac-toe the avatar puts the piece down by hand (`avatar/reach.js`). The place on the table is known, so the arm has to be solved backwards: which shoulder and elbow put the hand *there*? That is **inverse kinematics**. Chapter 1's gestures go the
other way: angles first, and the hand ends up somewhere.

### A pet without a model file

The body is made in code: round pieces that melt into each other, one skin, bones inside. Its place is worked out by *every* page from where the owner is. So walking with a pet sends nothing at all. Only tricks and stroking are messages.

## 8. Which files, and why

`games/fit.js` places the camera so that the game stands where no panel is. A small file for a big problem: on a phone the panel covers a third of the picture.

## 9 to 11. What went wrong, why, and the fix

| Problem | What was done | Source |
| --- | --- | --- |
| The model is too slow to announce the answer | the host works one question ahead, then *as far ahead as the AI is slow* | `85b2c40`, `66156cf` |
| The bottle and the pets were cut off in the picture | the camera takes them into account | `85b2c40`, `7db49a2` |
| White on yellow could not be read in the quiz | darker yellow | `5b9ae7a` |

**No record** of how the first two were noticed. The third came from a polishing round on real screen sizes.

## 12. How it was tested

`games.test.js` lets several pretend pages play whole games: moves out of turn, a leader who leaves, two who start at once. Because rules have no screen, a complete quiz night takes a fraction of a second.

## 13. From the first version to today

Three small games on a hangout for two (`82113b9`) → a table and a board in the World → three more with a shared leader → a host who offers the next game → on 25 December questions and dares rewritten for adults (`d0758b5`).

## 14. What to learn from it

1. **For each fact, name the one who decides it.**
2. **Send the whole state** as long as it is small. Differences are quicker and break more easily.
3. **Derive instead of sending.** What everybody can work out needs no message.
4. **Know which cheating matters.** Protect people first, points last.

## Try it yourself

1. Write the rules of rock-paper-scissors as a pure function. Who knows the choices, and when may they be shown?
2. In `lead.js`, send only the changed fields and drop every tenth message. What breaks?
3. Give the beach ball's decision to the leader and imitate 200 ms of delay.

## Sources

`82113b9`, `6f42f36`, `01fd202`, `1e767c0`, `7db49a2`, `c71b804`, `85b2c40`, `66156cf`, `191f780`, `5b9ae7a`, `d0758b5`; `docs/GAMES.md`, `docs/PETS.md`, `docs/DATING_DATE.md`.
