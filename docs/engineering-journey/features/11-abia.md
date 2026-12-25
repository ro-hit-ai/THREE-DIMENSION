# Chapter 11: ABIA, a design journey

**Commits:** engine `f5b4aec`, panel `8857f21`, World `dff1a48` and `f863a5e` (25 December) · **State: paused.** Nothing in the app records anything.
**The one idea to take away:** the most important work on a learning system happens before it learns: deciding what it must never know.

## 1. What was asked for

**Recorded** (session of 25 December). The owner brought a finished plan: ABIA, an "Adaptive Behavioural Intelligence Algorithm". It should learn what each person likes to do, find patterns in the community, and improve the app. With firm limits: everything
local, no judgement about personality or feelings, no messages, sound, video or faces, and community figures only with consent and from enough people.

## 2. How the requirement was analysed

**Recorded.** The plan was held against the real project before a line was written:

| The plan said | The project had | Result |
| --- | --- | --- |
| Node.js backend, React page | Python and plain JavaScript | that layer is not needed |
| a Python service keeps each profile "on the person's device" | friends only open a link; Python runs on the owner's laptop | contradiction! |
| community insights | too few people for figures nobody can be found in | later, from 20 people who agreed |

The second line is the heart of this chapter. Built as drawn, the plan would have collected everyone's behaviour on one laptop, which its own rules forbid. The question went to the owner, and the decision was: **in each person's own browser.**

## 3. How it was broken into parts

| Part | File in `frontend/src/abia/` | Question |
| --- | --- | --- |
| What may be known | `events.js` | a fixed list; anything else is refused |
| Learning | `learn.js` | how do events become estimates? |
| Suggesting | `suggest.js` | what comes first, and why? |
| Control | `panel.js` | on, paused, off, see, correct, delete |
| Listening in the World | `world/noted.js`, `games/teller.js` | what counts as "done"? |

## 4. What code was studied first

**Recorded.** The three other sessions each reviewed the plan for the part they knew. Some of what came back:

- *Avatars:* learn only from finished choices, never from clicking through; never record looks.
- *World:* only pressing Leave counts as leaving. A closed page looks like a lost connection.
- *Friends:* never record a pass, a block, a report, or a yes that was not returned. "Starts things with others" comes close to judging a personality.

## 5. Why this technology, and 6. what else

*Recorded* in the plan and `docs/ABIA.md`: no neural network. A simple rule can explain itself, needs little data and can be recalculated after something was deleted. The storage is the browser's own `localStorage`: no server, no sending.

## 7. How it was built: the mechanisms

### Learning in one line

```
new estimate = a · X + (1 − a) · old estimate        a = 0.15 × quality
```

X is what was seen (1 = did it, 0 = did not want it). It starts at 0.5, "don't know". This is a *moving average*: new things count, old ones fade.

**Measured** with the rule: choosing the same thing again and again.

| Times chosen | Estimate | Confidence n / (n + 10) |
| ---: | ---: | ---: |
| 1 | 0.57 | 0.09 |
| 3 | 0.69 | 0.23 |
| 4 | 0.74 | 0.29 |
| 10 | 0.90 | 0.50 |

An estimate is not used below a confidence of 0.25. So the engine says nothing before the *fourth* clear choice. After 30 days half of the evidence is gone: people may change.

### Quality: not every event says the same

Finishing a game counts fully. Joining one: 0.3. Being taken along by somebody else: 0.3 of that. Never having seen something is *unknown*, not *disliked*. Mixing these two up is a classic mistake of such systems.

### Suggesting with a reason

A weighted sum: 0.40 preference, 0.20 fits here, 0.15 not done lately, 0.15 somebody is free, 0.10 what they said. Plus up to 0.10 for the unknown. Without that last bonus the system would only ever repeat what it knows ("filter bubble").

### Deleting means deleting

Estimates are not stored. They are worked out from the list of events each time. Remove an event, and everything learned from it is gone. Had only the estimates been stored, nobody could take one event back out.

### The leak nobody sees at once

*Recorded* from the review and `f863a5e`: a hangout between two people with Friends profiles is **not** noted as a visit to a place. The note would show that there had been a hangout. And a suggestion must not disappear because somebody blocked you: its
disappearing would tell you.

## 8. Which files, and why

The World calls `abia: () => engine or null`. With `null`, it behaves exactly as before. That is why the code could be merged (`65269b8`) while the feature is off.

## 9 to 11. What went wrong, why, and the fix

**Recorded.** The first engine mixed up two things: the *activity* "seeing a new place" and the *habit* of exploring. They were separated in `8857f21`, with a test.

## 12. How it was tested

28 tests for engine and panel. And a check of the tests themselves: the engine was broken on purpose in six ways, and each time a test failed. That is called **mutation testing**. It answers "would my tests notice?"
**Not tested:** whether the suggestions are any good. All weights are first guesses, and the document says which ones.

## 13. From the first version to today

Plan → contradiction found → decision → three reviews → engine → panel → World connected → **paused by the owner**, who wanted the avatars and the look first. Not built: the panel's place in the app, community figures. One review point (stop learning "starts
things with others") was agreed as a proposal and is still in the code.

## 14. What to learn from it

1. **Hold a plan against the real code first.** Reading first saved a whole service that would have broken the plan's own rule.
2. **Where data lives is the design.** Everything else follows from it.
3. **Make the list of the allowed, not of the forbidden.** You cannot think of everything forbidden.
4. **Pausing is not failing.** Behind a clean border, unfinished work harms nobody.

## Try it yourself

1. Work out the estimate after: chosen, chosen, dismissed (quality 0.5). Then check it with `learn.js`.
2. Leave out the bonus for the unknown and simulate 100 evenings. How many activities ever appear?
3. Add an event with a field `mood`. What happens, and in which line?

## Sources

`f5b4aec`, `8857f21`, `dff1a48`, `f863a5e`, `65269b8`; `docs/ABIA.md`; the session of 25 December, summarised.
