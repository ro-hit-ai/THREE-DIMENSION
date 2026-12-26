# Chapter 17: Things to do together, and visiting each other

**Commits:** coffee and sunset `0f20df4` to `ceef801`, dinner `158301f` to `6c1df80`, dance `f1cc134` to `b0c9296`, visits `8941eb0` to `f7f842c` · **Date:** 26 December, afternoon and evening
**The one idea to take away:** one small machine of "ask, yes, together, stop" carries four very different experiences.

## 1. What was asked for

**Recorded** (summarised). A car ride led to places, and in the places there was nothing to do. So: a coffee, a sunset, a dinner, a dance; then visits to each other's home.

## 2. How the requirement was analysed

All four have the same bones. One **asks**. The other says **yes or not now**. Both see the **same**. Either one can **stop**. The differences are small: a coffee has choices and sips, a sunset only a clock, a dance its own steps.

## 3. How it was broken into parts

| Part | Who made it | Knows of a screen? |
| --- | --- | --- |
| Rules: `world/doing.js`, `world/visit.js` | one session | no |
| Movements: `avatar/hold.js`, `dance.js`; walking for two | a second | only the skeleton |
| Things: table, cups, sun, house, gifts, flats | a third | yes |

The meeting points were written down *before* the work ("Visiting each other: how the parts meet", `8941eb0`). Simple stand-ins for the missing parts let the first session try a whole visit before the others were done.

## 4. What code was studied first

The line of the live rooms (chapter 6), the shared state of the games (chapter 10), `home/plan.js` (chapter 15).

## 5. Why this technology, and 6. what else

A new thing could have been a new screen each time. Instead `THINGS` is a table: a coffee is one line of data. The dinner came less than an hour after the coffee was merged, because only its line, its dishes and its movements were new.

## 7. How it was built: the mechanisms

### A yes that both pages understand alike

The states are *none → asked | asks → choose → on*. If both ask at the same moment, that counts as two yeses. After a "not now" one cannot ask again for 20 seconds. That is a rule about people, written as a number.

### Dancing on one clock

Two people hand in hand cannot be sent as positions: with 80 ms of delay the hands would never meet. So nothing of the movement is sent. Both pages share only **when the dance began**. Every step follows from that time, by the same formula. This is chapter 10's "derive instead of sending" in its purest form.

The close dance needs a second yes. The lively one, side by side, does not.

### Music without a file

`danceMusic.js` makes the music from plain tones: a kick is a falling note, a hat is a hiss, four chords. No download, no rights, and it is in step with the dance because it counts the same beats.

### A flat is sent only with a yes

The host's *plan* goes to the guest after the yes, over the line for two, in two parts because a message may have at most 4,000 characters. The guest's page checks it with `readPlan` and keeps nothing. Two pages of one guest and one host decide where a gift stands by the same rule, so they need not discuss it.

### Two people walking in one room

Only *where somebody wants to go* is sent, not each step. Each page walks both people itself. The goal is said again every two seconds, so a lost message heals. When two want the same seat at the same moment, the host has it: on both pages, without a word.

### The camera is a third guest

It stays between the two, goes further back when they are apart, turns when one hides the other, and leaves out a cupboard that stands before somebody.

## 8. Which files, and why

`doing.js` and `visit.js` are rules, `doingStage.js` and `visitStage.js` are pictures. The tests play two pages of rules against each other without drawing anything.

## 9 to 11. What went wrong, why, and the fix

| Problem | Cause | Fix |
| --- | --- | --- |
| A demo person left in the middle of a dinner ([B-026](../debugging.md#b-026)) | two clocks decided about the same person | `6c1df80` |
| Cups moved twice | the movement was sent by the rules *and* by the room | `d0ba6c4` |
| On one of the two screens the dancers walked through each other | the way to one's place crossed the other one's | `b0c9296` |
| With pets, a door filled the picture | the camera had moved behind a wall | `b0c9296` |
| Two who walked to the same spot stood inside each other | each looked where the other one *was*, not where they would *be* | in `b1ae13d`, found by a test before it was merged |
| A cupboard hid the sitting guest | the camera knew people, not furniture | `1a04284` |

## 12. How it was tested

Rules by two pretend pages with a delay between them. The look with demo people in a phone-size window. Then **two real windows** side by side, which found what nothing else had: errors that show on only *one* of the two screens. **Not tested:** a real phone, how the music sounds, a visit over the public link.

## 13. From the first version to today

Coffee and sunset → dinner with bites → dance with two yeses → visits with gifts. Merged one after the other on one day.

## 14. What to learn from it

1. **Find the common bones** before you build the second one.
2. **Share a start time instead of a movement.**
3. **Look with both people's eyes.** A bug on one screen of two is still a bug.
4. **Consent is a feature.** It has states, numbers and tests like any other.
5. **Agree on the seam first,** then build apart with stand-ins.

## Try it yourself

1. Add a line to `THINGS` for a place that has none. How far do you get without other code?
2. In `dance.js`, let one page's clock be 0.3 seconds late. Where do you see it first?
3. Take away the "say it again every two seconds" in `home/company.js` and drop every fifth message in the test. What fails?

## Sources

The commits above; `docs/WORLD.md`, `docs/MY_PLACE.md`; the reports of the sessions, summarised.
