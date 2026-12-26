# Chapter 18: When nobody is there: demo people, fewer questions, faster tests

**Commits:** demo people `7c74fba`, `4ba0ee6`, `f575883`, `6c1df80`; sign-up `4ba0ee6`, `0241a97`; tests `f6c15ef`, `38093ea` · **Date:** 26 December
**The one idea to take away:** a product for many is built by few. Make it possible to try it alone, quickly, every day.

## 1. What was asked for

**Recorded** (summarised), three requests of one day: people to test with, because hardly anybody was online; far fewer questions at sign-up, after the owner had tried it and found thirty of them bad; and tests that do not take so long.

## 2. How the requirement was analysed

All three are the same problem seen from three sides: *waiting*. Waiting for other people, waiting to be let in, waiting for a check.

## 3 to 6. The parts, and what else was possible

| Question | Chosen | Not chosen, and why |
| --- | --- | --- |
| Who plays the other people? | a program that joins as a normal visitor | special code inside the page: it would test itself, not the real way |
| What do they say? | ready-made sentences | the language model: slow, and it would run for ten people |
| Do they look real? | every name ends in "(demo)" | unmarked: a friend would write to somebody who does not exist |
| Who meets them? | the owner in Friends; friends only in the World, marked | everybody |
| How many questions? | five, each can be skipped | thirty: the fit was finer, and people would have left |

## 7. How it was built: the mechanisms

### A visitor without a browser

A demo person is about as much as a page is to the server: a connection that sends the same messages. That makes them a constant test of the protocol. Each new feature needs its few lines ("say yes after two seconds"), and those lines show how simple its rules are.

### Making room for real people

Six fit on the square. Demo people take at most four places, and one always stays free. They get into a car only when the real people nearby had their chance.

### Fewer questions without throwing answers away

The older answers stay stored. Only five count now. Nobody had to begin again. **Recorded** (`0241a97`): the woman's body, which took 4.6 seconds to appear at sign-up, comes after 0.6, because it is prepared while one reads the next question.

### Why the tests were slow

**Recorded** in `docs/TESTS.md` and `f6c15ef`. Whole heads of hair were built again for each question about them. Now each style is built once and looked at many times. And a rule was written: only the files that belong to the change while working; everything *once*, on the commit that is merged; never again on a commit that has passed.

## 9 to 11. What went wrong, why, and the fix

See [B-024](../debugging.md#b-024) (a test that took the laptop down) and [B-026](../debugging.md#b-026) (a guest called away from the table). In the second one the *first* explanation was only half right. It was reported as solved, seen again, and corrected in the open.

## 12. How it was tested

`test_demo.py` lets a demo person ride, drink a coffee and receive a visit in about 16 seconds, with the waiting times shortened. At `c686313`, the last commit on which both suites belong together: 998 tests of the page, 635 of the server, 8 skipped.

**What demo people cannot test:** whether something is *fun*, live voices, and what happens when somebody does the unexpected.

## 13. From the first version to today

They stood on the square and waved → came along for rides → said where they would like to go → drink, eat, dance → invite one to their home and bring flowers.

## 14. What to learn from it

1. **Build your own other half.** A feature for two that needs two people to try is tried too rarely.
2. **Say what is made up.** A mark costs seven letters.
3. **Count what you ask of people.** Each question needs a reason that *they* would accept.
4. **A slow check is skipped.** Speed is part of quality.
5. **A first explanation is a suspicion.** Look again after the fix.

## Try it yourself

1. Give a demo person a new habit: say goodbye before leaving. Where does it belong?
2. Take the five questions. Which one would you give up next, and what would the fit lose?
3. Find the slowest test file today. What does it build more than once?

## Sources

The commits above; `docs/DEMO_PEOPLE.md`, `docs/TESTS.md`, `docs/DATING_PROFILES.md`; the coordination session, summarised.
