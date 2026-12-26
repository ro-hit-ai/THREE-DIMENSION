# The engineering journey of THREE-DIMENSION

A textbook made from the project's own history: how requests became architecture, how architecture became code, and what went wrong on the way.
It lives on the branch `learning/three-dimension-engineering-journey` and changes nothing in the app.

## How to read it

1. Start with the [timeline](timeline.md) to see the whole journey on two pages.
2. Read the feature chapters in order. Each one answers the same 14 questions.
3. Keep the [glossary](glossary.md) open beside you.
4. Use the [decision journal](decisions.md) and the [debugging journal](debugging.md) to follow one kind of thinking across all features.

## How far you can trust a sentence

Every answer in a chapter carries one of these marks:

| Mark | Meaning |
| --- | --- |
| **Recorded** | A commit, a document, a pull request or a session record says so. The source is named. |
| **Measured** | The old version was run again while this book was written, and this is what it did. |
| **Inferred** | An explanation that fits the code. Nobody wrote it down at the time. |
| **No record** | We looked and found nothing. The gap stays a gap. |

Codes such as `9886a2d` are commits. `git show 9886a2d` shows one; `git show 9886a2d:frontend/src/stage.js` shows a file as it was then.

## Chapters

| No. | Chapter | State |
| --- | --- | --- |
| 1 | [The stage and the stand-in avatar](features/01-stage-and-avatar.md) | written |
| 2 | [Photo to avatar: face checks, measurements, the photo on the head](features/02-photo-to-avatar.md) | written |
| 3 | [Voice and lip sync](features/03-voice-and-lip-sync.md) | written |
| 4 | [Bodies, hair and clothes](features/04-bodies-hair-clothes.md) | written |
| 5 | [Facial tracking (MediaPipe) and mirror mode](features/05-facial-tracking.md) | written |
| 6 | [Live rooms and multiplayer](features/06-live-rooms.md) | written |
| 7 | [The World](features/07-the-world.md) | written |
| 8 | [Friends and social systems](features/08-friends-and-social.md) | written |
| 9 | [Local AI and Ollama](features/09-local-ai.md) | written |
| 10 | [Games and interactions](features/10-games-and-interactions.md) | written |
| 11 | [ABIA: the design journey](features/11-abia.md) | written |
| 12 | [Testing and debugging as a system](features/12-testing.md) | written |
| 13 | [How the AI agents worked together](features/13-ai-agents.md) | written |
| 14 | [Real cloth, softer hair and ready faces](features/14-cloth-hair-faces.md) | written |
| 15 | [My place, a home to furnish](features/15-my-place.md) | written |
| 16 | [A ride with a goal: map, autopilot, cars](features/16-a-ride-with-a-goal.md) | written |
| 17 | [Things to do together, and visiting each other](features/17-together.md) | written |
| 18 | [When nobody is there: demo people, fewer questions, faster tests](features/18-when-nobody-is-there.md) | written |

Chapters 1 to 13 describe the project up to `9cc4344`, chapters 14 to 18 up to `f7f842c` (both 26 December 2026). Later work is not in the book yet.

## Overviews and journals

| Page | What it answers |
| --- | --- |
| [Architecture](architecture.md) | how the whole grew, which borders held, where it hurts |
| [Frontend](frontend.md) | life without React, the drawing loop, Three.js, loading |
| [Backend](backend.md) | the programs, the way of a request, data, protection |
| [Feature journal](feature-journal.md) | every feature on one line, with what is open |
| [Decisions](decisions.md) | why it is the way it is, and the price |
| [Debugging](debugging.md) | symptom, cause, fix, lesson |
| [Glossary](glossary.md) | the words |

## Keeping it growing

For a new feature, copy [the template](features/TEMPLATE.md), fill it in while the work is fresh, and add its line, decisions, bugs and new words to
the journals. What is not written down on the day is mostly lost: chapter 1 shows how much.

## What is left out on purpose

This repository is public. Requests are summarised, not quoted from chats. Names, addresses, invitation links and anything about friends stay out.
The assistants' private reasoning is not part of the evidence either: only what they did, wrote and measured.
