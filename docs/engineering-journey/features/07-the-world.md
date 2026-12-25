# Chapter 7: The World

**Commits:** lobby `5ae5c00` and `6d3c3d0` (24 December), places `c2226b0`, groups `1bb9f65`, rides `a821825`, new square `67da40b` (25 December)
**The one idea to take away:** the server decides what protects people; the page decides what it looks like.

## 1. What was asked for

**Recorded** (`docs/WORLD.md`). A place where people walk about as avatars, meet, and go somewhere together: beach, mountains, a drive. Later: groups, sitting down, pets, games, and a
square for adults.

## 2. How the requirement was analysed

**Recorded** in the first two commits: first only the *rules* (`5ae5c00`: who sees whom, who may be asked, when a question ends), tested without a picture, and 24 minutes later the square to
look at (`6d3c3d0`).

## 3. How it was broken into parts

| Part | Where | Example |
| --- | --- | --- |
| Rules of the square | `backend/app/lobby.py` | two people within 1.4 m are asked |
| Rules of groups | `backend/app/groups.py` | whoever is muted is not passed on |
| Link to Friends | `backend/app/lobby_dating.py` | who has blocked whom |
| Walking and showing | `frontend/src/world/` | own avatar in the middle, the square moves |
| Places | `frontend/src/places/` | beach, café, rooftop, streets |

## 4. What code was studied first

**Recorded.** The room server from chapter 6. The lobby runs *inside* it, and when two people agree, the server makes an ordinary live room for exactly two. So voices, lips and chat existed before the
World did. The question cards of Friends came along the same way.

## 5. Why this technology, and 6. what else

- **Rules on the server.** *Recorded:* "Everything that protects people is decided there."
- **Places painted in code.** *Recorded:* nothing is downloaded, and each place is a few merged meshes with its light worked out once.
- **No game engine.** *Inferred:* the avatar already lived in Three.js. A second engine would have meant a second avatar.
- **Not chosen:** believing each page about where it is. That is simpler and quicker, and anyone could jump up to anyone.

## 7. How it was built: the mechanisms

### Walking under supervision

The page moves its avatar at once, so it feels direct, and tells the server. The server checks:

- one message may move somebody 1.5 m at most. More is shortened to 1.5 m, not refused;
- nobody gets further than 9 m from the middle;
- somebody sitting has to stand up first.

**Worked example.** You stand at (0, 0) and a cheating page says (6, 8). That is 10 m. The server scales it by 1.5 / 10 and puts you at (0.9, 1.2). A normal walk never notices this rule.

### Meeting without pushing

Closer than 1.4 m: both are asked. Further than 2.6 m: the question ends. Why two numbers? With one, somebody standing on the line would be asked, un-asked and asked again with every little step. A gap between "on"
and "off" is called *hysteresis*; the heating at home has it too. After a "no", the same two are left alone for 60 seconds.

### Things the server refuses to tell

A design for safety shows in what is *not* said:

- If you were blocked, you do not see that person and are not told.
- A seat taken by somebody who blocked you is not shown as taken, because the empty-looking taken seat would give them away.
- An invitation that cannot be delivered gives always the same answer: "it does not work just now". Muted, busy or not wishing to be asked: you cannot tell which.

### Feet that do not slide

The pose of a walk depends on the *distance gone*, not on time (`avatar/walk.js`). One full cycle is 4 × 0.9 m × sin(0.42) = 1.47 m. Walk slower and the legs move slower, by themselves. Stop, and they stop.

### Who drives?

Only one page moves the car and says 8 times a second where it is; the other checks and follows. If both steered, the two cars would slowly drift apart. One owner for each thing that moves: that rule comes back in the games (chapter 10).

## 8. Which files, and why

`world/seats.js` and `lobby.py` hold the same table of seats, and the tests on both sides check it. That is the price of rules on the server: some numbers live twice. `roads.js` has the measures of the streets without any 3D, so both the drawing and the
driving read the same.

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| After one trip, three buttons are dead | [B-017](../debugging.md#b-017) |
| Two people sit down on the same seat | not a bug but planned for: on the square the server decides, on a trip whoever came first keeps it |

The history also shows a stubborn small thing: the line to write in kept disappearing from the group's panel. Five commits on 25 December are about it (`27a09c0`, `1a5f4c9`, `a70988d`, `61a840d`, and `191f780` before them), until it
was pinned to the bottom for all sizes.

## 12. How it was tested

The rules without any page (`test_lobby.py`, `test_lobby_dating.py`, `test_groups.py`), the page without a server (`world.test.js`), and real Chrome windows that met and went off together. Ten people were tried with stand-ins.
**Not tested:** ten real voices.

## 13. From the first version to today

A plain square and three places (24 December, afternoon) → groups that evening → seats, rides, pets, games during the night → "Where to?", because finding somebody on foot was slow (`2b2adc2`) → an evening city square for adults
(`67da40b`) → fixes after watching new users and two real phones (`530a8ec`, `33215f4`).

## 14. What to learn from it

1. **Never trust a page with a rule.** Anybody can change their page.
2. **Rules first, picture second.** Rules are cheap to change while nobody has seen them.
3. **Silence can tell a secret.** Think about what an answer gives away.
4. **Reuse the floor.** The World is new on top and old underneath, and that is why it took hours.

## Try it yourself

1. In `lobby.py`, set `APART` equal to `NEAR` and walk along the edge of somebody.
2. In the browser's console, send a `lobby-move` with x = 6, z = 8 and see where you end up.
3. Make `walkPose` depend on time instead of distance, and watch the feet.

## Sources

`5ae5c00`, `6d3c3d0`, `c2226b0`, `1bb9f65`, `c847352`, `b4473a7`, `a821825`, `2b2adc2`, `191f780`, `c171c6f`, `67da40b`, `530a8ec`, `33215f4`; `docs/WORLD.md`, `docs/PLACES.md`, `docs/PETS.md`.
