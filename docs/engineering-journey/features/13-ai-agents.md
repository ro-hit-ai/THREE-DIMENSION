# Chapter 13: How the AI agents worked together

**Period:** 16 to 26 December · several Claude Code sessions, one owner, one repository
**The one idea to take away:** agents work well in parallel when each has its own area, its own branch and a written word of what it did *not* check. The decisions stay with a person.

*This chapter shows what can be observed: commits, pull requests, messages between sessions, checks. It does not describe any model's inner reasoning, and nobody could prove such a description.*

## 1. What was asked for

**Recorded** in the request for this book: understand how requests become architecture and code when AI agents do the building. In the project itself, the rules are in `CLAUDE.md`, a file each session reads at its start.

## 2. How the work was divided

**Recorded** (branches, commits, session titles). At first one session, one thing after the other. From 23 December several at once:

| Area | Examples of its branches |
| --- | --- |
| The look of the avatar, Friends | `bare-legs` |
| Hair, later also new users | `hair-repairs`, `relaxed-hands`, `new-user` |
| AI chat, World, games | `ai-chat`, `chat-fps`, `ai-host`, `abia-world` |
| Bundles of features in the cloud | `avatar-moods`, `mirror-mode`, `avatar-rooms`, `group-rooms` |
| Direction and coordination | `admin-page`, `abia-engine`, `grown-up` |

## 3. One task from the inside

What an observer sees again and again, in this order:

1. **Read** the rules, the document of the feature, the code around it.
2. **Name** the parts, and what could go wrong.
3. **Build** in small steps, on an own branch.
4. **Test**, look, often fail, repair.
5. **Write** a document or change one, with "Checked" and "Not checked".
6. **Ask** before merging. The owner says yes or no.

An agent works in a loop: do something, *look at the result*, decide the next step. The tests, the pictures and the measurements are its eyes. That is why projects with good tests are easier for agents, exactly as they are for people.

## 4 to 6. Tools, and why these

| Tool | What for |
| --- | --- |
| `CLAUDE.md` | rules that hold in each session; a new session knows nothing of the old one |
| `docs/*.md` | memory that survives; 2 documents at the start, 46 at the end |
| Branches, worktrees | work side by side without stepping on each other's files |
| Pull requests | 56, of which 54 were merged; 33 with a long description: before, after, how, checked, not checked |
| Messages between sessions | "I am changing this file", "main is now at …" |
| GitHub Actions | eyes for cloud sessions without a screen |

**Alternative:** one long session for everything. Simpler, no conflicts, and slower. Its memory of early details also gets thinner the longer it runs.

## 7. The mechanisms in numbers

**Counted** in the history of `main`:

| Day | Merges | Through a pull request |
| --- | ---: | ---: |
| 21 December | 8 | 7 |
| 22 December | 7 | 6 |
| 23 December | 35 | 22 |
| 24 December | 87 | 19 |
| 25 December | 73 | 0 |
| 26 December | 11 | 0 |

Two readings, both *inferred*. Merging directly was quicker when sessions worked on one laptop beside each other. And something was lost: the long descriptions with their "Not checked" lists end with the pull requests. Of the 389 commits that are no merges, 388 name an AI assistant
as co-author.

### Avoiding a clash before it happens

*Recorded*, 23 December: three features were open at once (moods, conversation, mirror mode), all wanting lines in the same files. The mirror mode session tested the merge with `git merge-tree` against both others and moved its lines to a quieter place (`2ff6ab2`). The chat used moods only
"if the avatar has them", so the order of merging did not matter.

*Recorded*, 25 December: two sessions changed how the group's panel fits a low window. A third noticed it while reading both branches and told them. It asked them to settle on one version.

## 8. The owner's part

What came from the person, and could have come from nobody else:

- **The limits:** no cost, no graphics card, nothing leaves the computer.
- **Judgement of the eye:** 20 ms instead of 120 (B-007).
- **The big turns:** dating becomes friends; ABIA is paused; "it feels made for children".
- **Yes and no** to each merge.

The last turn is a good example of a request without a specification. The answer began with *finding out why*, screen by screen: candy colours in the World, hundreds of emoji used as icons, costumes instead of clothes, childish words. Then came a
before-and-after on its own branch, then the owner's yes, then all screens (`67da40b`, `d0758b5`, `e7c504b`).

## 9 to 11. What went wrong, why, and what helped

| What happened | Why | What helped |
| --- | --- | --- |
| Two female bodies were built on the same day, on two branches (`bb8bca1`, `f895024`) | *inferred:* two sessions, no shared list of who does what | later, one session per area, and messages |
| A polishing round was interrupted (`f69cda4`) | the session ended | committed as "interrupted, not finished", with what was missing |
| A session cannot wake itself | it only runs when somebody writes to it | "send me one message with the commit" |
| This book's first count was wrong: 111 commits instead of 610 | the copy of the repository was *shallow*, with only the newest history | a complete copy; and doubt when a number looks small |
| ABIA's plan spoke of Node.js and React | the plan was written without seeing the code | compare plan and code first ([chapter 11](11-abia.md)) |

## 12. How trust was earned

Not by confidence in the tone, but by things one can check: test numbers, pictures, commit names, a link that answers strangers with "401". The honest sentences, "this does nothing on the two real photos" (`62ed75d`), are the reason to believe the others.

## 13. From the first version to today

One session with one milestone, "stop and wait" → parallel sessions with pull requests → a team of areas that write to each other, and merge directly after a yes.

## 14. What to learn from it

1. **Write rules once, in a file.** Repeating them in each conversation is work and gets forgotten.
2. **A good task names the border:** what to build, what not to touch, when to stop.
3. **Ask for proof, not for assurance.** "Show me the picture", "which test?"
4. **One owner for each file at a time.**
5. **Documents are the memory of the team,** for people and agents alike.
6. **Keep the decision.** Agents make building cheap. Choosing gets more important, not less.

## Try it yourself

1. Read pull request 28 and list what a reviewer could check without running anything.
2. Give the same small task twice, once as one sentence and once with border, test and stop. Compare.
3. `git log --merges --oneline`: find a day on which you would have asked for fewer merges and more descriptions.

## Sources

The history of `main` up to `9cc4344`; the 56 pull requests; `CLAUDE.md`; the coordination session of 24 to 26 December, summarised. Other sessions were only sampled, so their inner course is **not fully covered** here.
