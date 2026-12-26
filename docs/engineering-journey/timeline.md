# Timeline

Source: the Git history of `main` up to `f7f842c`, 736 commits, 262 of them merges. Dates are the ones in the commits. Two time zones are mixed
(the laptop at +05:30, cloud sessions at UTC), so the order within a day can be off by some hours.

## The days in numbers

| Day (December 2026) | Commits | What the day was about |
| --- | ---: | --- |
| 16 | 18 | From nothing to a talking avatar with a photo face, then a realistic body |
| 17 | 37 | Making the photo face believable: edges, mouth, eyes, light |
| 18 | 3 | Beard, hard light, a receding hair style |
| 19 | 11 | Realism: studio light, hair measured from the photo, glasses, recording to video |
| 20 | 0 | No commits |
| 21 | 45 | Eyes and lips, talking photo, 3D head from a video, 3D face model; the first pull requests |
| 22 | 11 | Hair volume and natural edges |
| 23 | 111 | A woman's body, moods, conversation, mirror mode, AI chat, live rooms |
| 24 | 211 | Dating becomes Friends; places, the World, phones and tablets |
| 25 | 139 | Pets, rides, games, live face, ABIA, faster loading, the grown-up style |
| 26 | 150 | Natural stance and hands; real cloth, ready faces, a home; map, autopilot and cars; coffee, sunset, dinner, dance, visits |

## Turning points

| Commit | Date | What changed |
| --- | --- | --- |
| `9886a2d` | 16 Dec, 11:42 | The first commit: stage, stand-in avatar, four gestures, a backend that says it is alive. [Chapter 1](features/01-stage-and-avatar.md) |
| `f853afa` | 16 Dec, 11:58 | Photo upload with face checks; the first database. [Chapter 2](features/02-photo-to-avatar.md) |
| `2bff8f3` | 16 Dec, 12:45 | The second body: a styled character built from what the photo measures. [Chapter 2](features/02-photo-to-avatar.md) |
| `827131a` | 16 Dec, 13:38 | It speaks, with lip sync. [Chapter 3](features/03-voice-and-lip-sync.md) |
| `02d086d` | 16 Dec, 15:58 | Rented and local GPUs are ruled out; the search for a ready-made body begins. [Chapter 4](features/04-bodies-hair-clothes.md) |
| `a1429d0` | 16 Dec, 16:30 | The third body: a realistic man. [Chapter 4](features/04-bodies-hair-clothes.md) |
| `ea634d2` | 17 Dec | MediaPipe arrives, as an optional part of the backend. [Chapter 2](features/02-photo-to-avatar.md) |
| `b43e707` | 19 Dec | Recording to video, made in the browser. [Chapter 3](features/03-voice-and-lip-sync.md) |
| `0a51f5e` | 21 Dec | The head is shaped by a 3D face model fitted to the photo. [Chapter 2](features/02-photo-to-avatar.md) |
| `f895024` | 23 Dec | A woman's body. [Chapter 4](features/04-bodies-hair-clothes.md) |
| `bd23794` | 23 Dec | Mirror mode: MediaPipe now runs in the browser, on the webcam. [Chapter 5](features/05-facial-tracking.md) |
| `0b88524` | 23 Dec | AI chat with Ollama. [Chapter 9](features/09-local-ai.md) |
| `148290b` | 23 Dec | Live rooms: two avatars meet over the network. [Chapter 6](features/06-live-rooms.md) |
| `68837da` | 24 Dec | Dating profiles: from a tool for one person to a place for several. [Chapter 8](features/08-friends-and-social.md) |
| `6fe81a9` | 24 Dec | One avatar, two ways of drawing it: Realistic and Stylized. [Chapter 4](features/04-bodies-hair-clothes.md) |
| `17c9986` | 24 Dec | The World: a square to walk in and meet others. [Chapter 7](features/07-the-world.md) |
| `3edddc8` | 24 Dec | Dating becomes Friends. [Chapter 8](features/08-friends-and-social.md) |
| `9a081c5` | 24 Dec | Invited friends can join from their own computers. [Chapter 8](features/08-friends-and-social.md) |
| `cee9697` | 25 Dec | The first games in the World. [Chapter 10](features/10-games-and-interactions.md) |
| `65269b8` | 25 Dec | The World can talk to ABIA. [Chapter 11](features/11-abia.md) |
| `e7c504b` | 25 Dec | The grown-up style on every screen. [Chapter 13](features/13-ai-agents.md) |
| `fdc1d28` | 26 Dec | The first garment made as real cloth. [Chapter 14](features/14-cloth-hair-faces.md) |
| `d2f1ce2` | 26 Dec | My place: a home to furnish. [Chapter 15](features/15-my-place.md) |
| `7c74fba` | 26 Dec | Ten demo people: the app can be tried alone. [Chapter 18](features/18-when-nobody-is-there.md) |
| `4ba0ee6` | 26 Dec | Five questions instead of thirty. [Chapter 18](features/18-when-nobody-is-there.md) |
| `1eefca5` | 26 Dec | The car ride gets a map, places and an autopilot. [Chapter 16](features/16-a-ride-with-a-goal.md) |
| `0f20df4` | 26 Dec | The first thing to do for two. [Chapter 17](features/17-together.md) |
| `1a04284` | 26 Dec | Friends visit each other at home. [Chapter 17](features/17-together.md) |

## What the shape of it says

*Inferred.* The work has four phases. First one avatar that looks right (16 to 22 December). Then an avatar that does things with others
(23 and 24 December). Then the places, games and polish around it (24 and 25 December). Then reasons to stay: a home, a goal, something to do for two (26 December). The commit counts jump on the 23rd, when several pieces of
work begin to run on branches of their own. More commits do not mean more progress: from the 23rd on, many of them are merges.
