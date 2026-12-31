# Your Future Self

Wonders, then **Your Future Self**. A portal takes you to a place of the future, chosen by chance, where an older version of your own avatar is waiting. They ask you for help. When the mission is done, the portal opens again and you walk back home.

## How it goes
1. **Through the portal**: you step out onto a round floor that floats over the clouds of a city of the future. Which place it is changes each visit (`mission.js`, `PLACES`):
   the Sky Street (2090, night), the Garden Terrace (2071, dusk, with trees) or the Glass Harbour (2112, with masts for flying ships).
2. **Meet them**: someone waits on a round step across the floor. It is you, years older: the same body, face proportions, skin and clothes, with grey hair and a little less tall (`older.js`). Walk up to them.
3. **The mission**, also by chance (`MISSIONS`): three letters you never sent, the last three seeds of a tree, three notes of a song you used to hum, or three lamps that only light for someone young. They lie in different places each time.
4. **Bring them back**: walk up to each one, then back to your older self. They say a few last words, and the portal opens.
5. **Home**: walk through the portal. *Another visit* goes somewhere new.

About two to four minutes. Nothing can be lost and there is no timer.

## Walking
| With | How |
|---|---|
| Keys | the arrow keys or W A S D |
| A tap | on the floor: you walk there |
| Buttons | *Go to them*, *Walk to the next one*, *Walk to the portal*: you walk there by yourself, for anyone who cannot tap or use keys |

A column of light always stands where to go next. You walk round your older self, not through them.

## The older one
They are built from your own avatar's settings (the spec and, for the realistic bodies, what you wear), with `buildBody` from `rooms/remote.js`, the same one that builds other people in a room. Hair goes most of the way to grey, more the further the year is; height goes down by up to 2.5 %.
A photo face that you put on your own avatar is **not** carried over: the older one has the face proportions of your settings but not the photo itself. Until the body is built (or if it cannot be), a figure of light stands in its place.

## Files (`frontend/src/wonders/future/`)
| File | What | Needs |
|---|---|---|
| `mission.js` | the places, the missions, where the things lie, what follows what | nothing |
| `roam.js` | walking on a round floor, with keys or to a point, round obstacles | nothing |
| `older.js` | your spec, years on | nothing |
| `place.js` | the floor, the city, the portal, the things | three.js |
| `index.js`, `future.css` | the page | browser |

`main.js` gives the Wonders two more things for this: `spec` (the avatar's settings) and `look` (what it wears).
While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'future' }))`, then `__future.look()` to see where things stand, `__future.go(x, z)` to walk.

## Checked
- `npm test -- future`: every place and mission comes up, the things lie apart and away from the portal and the older one, a whole visit plays from the portal to home, walking stays on the floor and goes round the older one, the older spec, the picture is built and leaves nothing behind.
- The page was played through in node with a stand-in for the browser (outside the repo), from the portal to home and *Another visit*, six times.
- Played through in headless Chrome at 1280x720 and 390x780 (laptop and phone): the older body appears with grey hair, the portal stands aside, the camera shows the way to go, every thing can be found and the way home works.
- **Not checked**: the music, a real phone's touch, and how smoothly it runs on the laptop (the test browser drew about one picture a second, so movement could not be judged).
