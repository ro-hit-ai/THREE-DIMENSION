# Feature development journal

One line per feature: when it came, where to look, what is open. Add a line on the day a feature is merged.

| Feature | First commit | Merged or changed by | Chapter | Open |
| --- | --- | --- | --- | --- |
| Stage, stand-in, gestures | `9886a2d` | `7beeb30`, `071fe59` | [1](features/01-stage-and-avatar.md) | B-001: interrupted gestures dip |
| Photo upload and checks | `f853afa` | `f41d6ed`, `ab76cf5` | [2](features/02-photo-to-avatar.md) | few real photos tried |
| Face and head shape from the photo | `2bff8f3` | `ea634d2`, `0a51f5e`, `2f2a96d` | [2](features/02-photo-to-avatar.md) | |
| Voice and lip sync | `827131a` | `e47294e`, `49f6d25` | [3](features/03-voice-and-lip-sync.md) | |
| Recording to video | `b43e707` | `7f48a38` | [3](features/03-voice-and-lip-sync.md) | |
| Talking photo | `831e216` | pull request 9 | [3](features/03-voice-and-lip-sync.md) | minutes per sentence |
| Realistic man, woman | `a1429d0`, `f895024` | `7572de2` | [4](features/04-bodies-hair-clothes.md) | real cloth since `5e2c09d`, see 14 |
| Hair | `26aad93` | `25c7910`, `48f8334`, `dd4ebeb` | [4](features/04-bodies-hair-clothes.md) | |
| Dress up, now Style | `e424a3f` | `67da40b` | [4](features/04-bodies-hair-clothes.md) | |
| Realistic and Stylized | `6fe81a9` | `2b72221` | [4](features/04-bodies-hair-clothes.md) | |
| Moods and reactions | `f9c6e55` | | [4](features/04-bodies-hair-clothes.md) | |
| Mirror mode, live face | `bd23794` | `37328ad` | [5](features/05-facial-tracking.md) | |
| Live rooms, groups | `148290b` | `99509b8`, `0ba2a40` | [6](features/06-live-rooms.md) | no relay (TURN) across strict networks |
| The World | `5ae5c00` | `6d3c3d0`, `67da40b` | [7](features/07-the-world.md) | ten real voices at once |
| Group hangouts | `1bb9f65` | `191f780` | [7](features/07-the-world.md) | |
| Car ride | `a821825` | `bd041a2`, `406a4ba` | [7](features/07-the-world.md) | |
| Friends (was Dating) | `68837da` | `7d9aa84`, `530a8ec` | [8](features/08-friends-and-social.md) | real accounts before anything public |
| Friends' entrance, owner's page | `22b7adc`, `9c4e132` | `d0230a8` | [8](features/08-friends-and-social.md) | no photos and no AI there, on purpose |
| AI chat | `0b88524` | `18a6a6b`, `e2887e2` | [9](features/09-local-ai.md) | |
| Games, host | `1e767c0`, `c71b804` | `191f780`, `02f9cf9` | [10](features/10-games-and-interactions.md) | pages trust each other's score |
| Pets | `6f42f36` | `0e28bf8` | [10](features/10-games-and-interactions.md) | |
| ABIA | `f5b4aec` | `65269b8` | [11](features/11-abia.md) | paused; records nothing |
| Faster loading | `bb81213` | `9fa7978` | [frontend](frontend.md) | |
| One start command | `147d041` | | [backend](backend.md) | macOS not tried |
| Grown-up style | `67da40b` | `d0758b5`, `e7c504b`, `5db3a47` | [13](features/13-ai-agents.md) | |
| Clothes as real cloth | `fdc1d28` | `5e2c09d`, `bbd47d6` | [14](features/14-cloth-hair-faces.md) | folds do not change with movement |
| Ready faces and builds | `2e04c46` | `e84f4cc` | [14](features/14-cloth-hair-faces.md) | |
| My place | `d2f1ce2` | `a0c9af4` | [15](features/15-my-place.md) | kept in one browser only |
| Map, autopilot, places of the town | `d04bfe8` | `10ab7ac`, `aae6c9f` | [16](features/16-a-ride-with-a-goal.md) | |
| Four cars, ten paints | `76bbce5` | `9d315e0` | [16](features/16-a-ride-with-a-goal.md) | |
| Coffee, sunset, dinner, dance | `0f20df4` | `6c1df80`, `b0c9296` | [17](features/17-together.md) | a real phone; the music by ear |
| Visiting each other | `8941eb0` | `f7f842c` | [17](features/17-together.md) | no pets, games or selfies in a visit; one guest |
| Demo people | `7c74fba` | `6c1df80`, `1a04284` | [18](features/18-when-nobody-is-there.md) | no live voice |
| Five questions at sign-up | `4ba0ee6` | `0241a97` | [18](features/18-when-nobody-is-there.md) | |

**Not yet in a chapter of their own:** presentations (`docs/PRESENTER.md`), the share card (`docs/SHARE_CARD.md`), the 3D head from a video (`docs/HEAD_3D.md`), conversations of two avatars (`docs/CONVERSATION.md`), the living stage (`docs/LIVING_STAGE.md`).
