# Chapter 15: My place, a home to furnish

**Commits:** `d2f1ce2`, `a959695`, later `a0c9af4`, `4041c4f` · **Date:** 26 December
**The one idea to take away:** when the rules are plain data and pure functions, everything else (screen, saving, visits) can lean on them.

## 1. What was asked for

**Recorded** (summarised): after faces and bodies, a home. A flat of one's own to furnish, walk in and sit down in.

## 2. How the requirement was analysed

**Recorded** in the first commit: "Visits by friends are designed for but not built." So the question was not only "how does it look?" but "what must another computer know to show the same flat?" The answer is a short list: the *plan*.

## 3. How it was broken into parts

| Question | File |
| --- | --- |
| Which pieces exist? | `pieces.js`: 30 pieces as numbers |
| What is allowed? | `plan.js`: the rules |
| Where can one walk? | `walk.js` |
| How does it look? | `flat.js`, `shapes.js`, `stuff.js` |
| How does one use it? | `index.js` |

The first three know nothing of a screen.

## 4. What code was studied first

**Inferred** from the imports: the places of chapter 7 (`places/kit.js`) for building rooms, and `lobby.js` for walking.

## 5. Why this technology, and 6. what else

The furniture is made in code from simple shapes, like the pets and the cars. Ready-made models would have been quicker and prettier in places, with downloads and licences as the price. *Inferred*, but it is the same choice each time in this project.

## 7. How it was built: the mechanisms

### Boxes that may not share room

Each piece is a box in the room, turned by some angle. Two boxes may never share room. Because boxes have a *height*, a lamp may hang over a table. Put down where there is no room, a piece goes to the nearest free spot up to 0.7 m away; otherwise back to where it was.

### Never trust what was saved

`readPlan` turns *whatever* comes back into a plan that keeps the rules. Damaged, unknown or overlapping pieces are left out, never more than 40. This was written for the browser's storage. On the same day it became the guard for flats that arrive **from other people** ([chapter 17](17-together.md)), without a change.

### Finding the way round the sofa

The floor is a grid of 12 cm squares, free or not. From where one stands, all reachable squares are counted outward step by step, until the goal is found. The path found that way is jagged. So it is **straightened**: from each point go directly to the farthest later point one can reach in a straight line.

### A wall that steps aside

From outside, a room is closed. The app leaves out each wall one looks at from behind, with what hangs on it.

## 8. Which files, and why

All in `frontend/src/home/`, loaded only when the door is first opened (`door.js`). So the start of the page got no slower.

## 9 to 11. What went wrong, why, and the fix

**Recorded:** the card of the chosen piece lay over the furniture on a phone, so one could not see what one was moving. It is now one compact block below the room (`a959695`). Other mistakes on the way: **no record**.

## 12. How it was tested

`place.test.js` builds every piece in every cover, checks that it is no larger than it claims, and that one can walk all round it. The five sample flats must pass a harder test: every seat can be reached. **Measured by the project** (`docs/MY_PLACE.md`): 12 to 13 ms a picture on the laptop.

## 13. From the first version to today

26 pieces → 30 with four small gifts that stand *on* tables → five sample flats → visits.

## 14. What to learn from it

1. **Decide early what the smallest complete description is.** It is what you save, send and test.
2. **One gate for all input.** `readPlan` does not ask where the data comes from.
3. **Prepare for the next step in the data, not in the code.** Nothing for visits was built too early, only made possible.

## Try it yourself

1. In the browser's storage, change `myPlace` so that two sofas overlap. Reload. What happened to them?
2. Change the grid in `walk.js` from 12 cm to 40 cm. Which ways disappear?
3. Write a plan for a room in which one cannot reach the bed. Which function notices?

## Sources

The commits above; `docs/MY_PLACE.md`; `frontend/test/place.test.js`.
