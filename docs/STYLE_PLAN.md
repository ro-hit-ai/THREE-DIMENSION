# The style plan

One plan for two sessions, written on 26 December 2026. Starting point: `main` at `9ea498d`.
It is made to be carried out without questions to the owner. Section 3 says what stays closed, section 8 what to do in doubt.

## 1. The aim

Avatar Studio is a fun 3D social app for adults: one makes an avatar, dresses it, walks into a beautiful place and meets people there.
The app has enough in it. What is missing is style. **So: no new systems. Everything that is there gets much better to look at and simpler to use.**

The test for every change: *would an adult show this picture to a friend without explaining it?*

Avakin Life is the inspiration for the **feeling**:

| What we learn from it | What it means here |
|---|---|
| The avatar is the star, large and well dressed | One's own avatar fills the first screen; the panels stay small |
| Places one wants to be in | Each place has one strong idea: a light, a view, a glow |
| In the World within seconds | One main button on the first screen |
| There is always somebody, and something to look at | The demo people look like guests of a good evening |

**Never copied:** its models, textures, clothes, places, names, logos, icons, wording, screen layouts or pictures. Do not trace its screenshots or put them in the repository.
Everything is drawn or built by us. Stylish, not explicit; adults only; no childish shapes, no real brands.

## 2. The look, the same for both

- **Time and light:** a warm evening. A deep blue to amber sky, warm lamps, one cool counter-light. No grey daylight on the square.
- **Colours:** the app's own (ivory, ink, warm gold, dark glass) with one accent per place: square amber, café copper, rooftop violet, beach coral, streets teal.
- **People:** slightly idealised, polished, not photo-real and not cartoon. A clear outline of light, eyes with life, clothes that fit.
- **Surfaces:** three kinds that catch light differently in every picture (matt, satin, shining). Nothing large in one flat colour.
- **Panels:** dark glass, round corners, small, at the edges. At most a fifth of a phone screen while nothing is opened.
- **Words:** short and plain. No text below 12 px. The variables in `style.css`, no colours of one's own.
- **Movement:** calm. `prefers-reduced-motion` keeps switching it off.

## 3. What nobody touches

1. **Dating stays as it is:** `frontend/src/dating/`, `world/evening.js`, `backend/app/dating*.py`. It keeps working and stays reachable. `evening-fixes` is not merged.
2. **The friends' page is not updated.** The owner says yes to that each time, and there is no yes now. Its server is not restarted; no `./start.sh` and no reboot of the laptop.
3. **The chat, branch `chat-first`,** is made by the leading session. It is merged only when that session says it is ready.
4. Not merged either: `portrait-smooth` (it changes a dating file), `newcomer`, `first-screen`, the learning branch, anything of ABIA.
5. No coins, shop, contests, new games or new places. No paid services, no hosted AI.
6. No new packages and no downloads. If something seems to need one: leave it out and write it down.
7. Nothing private in git: no photos, keys, `.env`, `storage/`, databases, names or addresses. The repository is public.
8. No force-push, no deleting of branches or files made by somebody else. `demo off` is not used: it deletes chats.

## 4. Who does what

| | People | Places and screens |
|---|---|---|
| Session | the **Hair session** | the **look session** |
| Branch | `style-people` | `style-places` |
| Owns | `src/avatar/`, clothes, hair, `public/models/`, the looks in `backend/app/demo.py` | `src/places/`, `src/ui/`, `src/home/`, `index.html`, `style.css`, `world/world.css`, `stage.js`, `party.js`, `quality.js` |
| Also | merges, updates the laptop | the panels in `world/index.js` |

**Only the owner of a file edits it.** Whoever needs something in the other's file sends one message with the file, the line and the wish; the other makes it.
Both need the light: the look session owns the lamps, the Hair session how skin, hair and cloth answer them. The number, order and names of the lamps in `stage.js` stay, because the materials rely on them.

### Part A: people (Hair session)

Finish what is begun, in this order. Each step ends with a before and after picture at phone size.

1. **Figure and fit.** Clothes follow the body, sleeves and collars lie close, no box shape. *Done when* every garment shows no skin through it and no open seam, standing, walking, sitting, waving and dancing, on every body shape.
2. **Standing and walking.** Weight on one leg, loose shoulders, a relaxed walk; man and woman differ a little. *Done when* no foot slides visibly and nobody sinks into a seat, a car or the ground.
3. **Faces.** Light in the eyes, clean brows and lashes, a soft shine on the lips, warm skin that is neither wax nor plaster. *Done when* the face reads from the distance of the square and holds in the close-up. Speaking, moods and mirror mode move as before.
4. **Hair.** Shine that moves with the light, a soft hairline, no helmet outline.
5. **Cloth.** Denim, wool, leather, silk and knitwear are told apart at a glance.
6. **The demo people.** Each has a complete, different outfit and suitable hair, as for an evening out. Names, count and the "(demo)" mark stay.

**Saved avatars:** every one opens as before with the same choices. No option is renamed or removed. A new default is only for new avatars.

### Part B: places and screens (look session)

1. **The square.** Evening sky, glowing shop fronts and signs of our own, lights in the trees, ground that catches the light, a fountain worth walking to, designed seating. *Done when* a phone picture from the starting point looks inviting with nobody in it.
*Changed by the owner, 2026-12-27: points 2 and 3 are taken back. The first screen has five pictures and the menu six buttons, see docs/LAYOUT.md.*

2. **The first screen.** One's own avatar large in a beautiful place; one main button, **Enter the World**; two small ones, **Clothes** and **My place**. Somebody without an avatar gets to making one with the same press.
3. **The menu:** Home, World, Chats, Me. My place, clothes, pet and Tonight are reached from Home or Me. *Done when* everything reachable today is still reachable in at most three presses; write the list down and go through it.
4. **The World's panels.** The large black box goes; small round glass buttons at the edges, each with a name for screen readers. The signs (wave, heart and so on) open from one button. Keep 64 px free above the menu for a line to write in later.
5. **Café, rooftop, beach, streets,** in this order, in the hand of the square, each with its accent.
6. **My place, wardrobe and the small screens:** same glass, distances and buttons; no old style left over.
7. **Voice steps back:** *Talk* and *Voice note* move under *More*. Nothing of the voice code is removed. Where the chat branch changes the same lines (section 3.3), only the place of the button changes, not what it does.

**Positions stay:** seats, walls, paths, the starting point and the car's roads keep their places, because the server and the tests know them. If the look needs a change there, leave it out.

## 5. Nothing may break

**Measured before and after, on the laptop, same view, same number of people:**

| | Limit |
|---|---|
| Pictures a second on the square, six people walking (`docs/WORLD.md`: 60) | 55 or more |
| Time for one picture there (15 ms) | 17 ms at most |
| Longest freeze on opening a place or a wardrobe | not longer than before |
| First download (`docs/LOADING.md`: 2.9 MB) | 3.2 MB at most |

Over a limit: make it cheaper or leave it out. "It looks better" is no reason. The lower quality step (`quality.js`) goes on working. A real phone cannot be measured here: say so in the report.

**While working:** the test files that belong to the change, through `npm test -- words` (`docs/TESTS.md`). A test is changed only when the behaviour was meant to change, and the commit says why. No test is deleted or skipped to get through.

**Walk through before asking for a merge,** at 390 x 760 and 1366 x 768, with no error in the browser's console:

1. first screen, Enter the World, walk, sit, a sign, leave
2. make a new avatar; open a saved one; change clothes and hair; reload: all still there
3. hang out in a group; start and end a game
4. drive: by hand and by itself, stop at a place, get out
5. my place, a pet, a visit
6. chats: open, write, read
7. Tonight opens, and a date with a demo person can still be begun: looked at, not changed
8. all by keyboard, and once with reduced motion

## 6. The order

| Step | What | Who |
|---|---|---|
| 1 | A1 and A2 pushed; B1 and B2 pushed | both, side by side |
| 2 | **First merge**, as in section 7 | Hair session |
| 3 | A3 and A4; B3 and B4 | both |
| 4 | **Second merge** | Hair session |
| 5 | A5 and A6; B5, B6 and B7 | both |
| 6 | **Third merge**, final pictures and report | Hair session |

After every merge both take the new `main` into their branch before going on. Whoever is ready first goes on with the next step; nobody waits idle.
If one part is not good enough at a merge, the other goes in alone.

## 7. Merging and the laptop

Merging into `main` and updating the laptop are allowed under this plan, for these two branches and this document. Only the Hair session does it:

1. Both branches and `style-plan` are merged on a trial branch, not on `main`. Conflicts are settled with the owner of the file.
2. All page tests, all server tests and the build, once, on exactly that commit. A failure is repaired, not explained away.
3. The walk of section 5 on the laptop's test copy, not on the running app.
4. The commit `main` stood on is written down, and the laptop's database is backed up.
5. `main` is pushed (no force) and the laptop's app updated. The backend is restarted only if it changed. The friends' entrance is left alone.
6. First screen, square and one saved avatar are looked at in the running app.
7. **If anything is wrong:** the laptop goes back to the commit written down, `main` gets a revert commit, and the repair happens on the branch.

## 8. In doubt

- Two ways are possible: the simpler one that can be undone.
- Something needs a yes (section 3, money, a download, the friends' page): leave it out, write it down, go on with the next step.
- A step fails twice: put it aside, note why, go on.
- Two sessions disagree about a file: its owner decides.
- The laptop runs short of memory: one browser and one test run at a time.

## 9. Reports

After each merge, one message to the leading session: the commit; what looks different, with pictures before and after at phone size; the four measurements; which tests ran, with numbers; what was not done or not checked.
A step counts as done only when its *Done when* was looked at, not when the code is written.
