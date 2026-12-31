# The Dustwater Frontier

Wonders, then **The Dustwater Frontier**. Dustwater is a small cowboy town of our own: one street, a saloon, a store, a hotel, the sheriff's office, a forge, a bank and a chapel, at sundown. The dead are walking in from the desert, down that street.
Hold the barricade with your old revolver until dawn: five waves. Alone, or with up to three friends in a **posse**.

## How it goes (`waves.js`)
1. **A wave** walks in from the far end of the street, a few at a time. Each wave is larger and a little quicker; from the second one on, some big ones need two shots.
2. **Shoot** them before they reach the barricade. A shot one crumbles to dust and sinks into the ground: there is no blood.
3. Each one that reaches the barricade costs the town one of its ten. At none, the town falls back to the chapel and that wave is played again, with the town whole. Nothing else is lost.
4. **The town fights back** when you keep it safe: after each wave in which at most two got through, a helper joins, in this order:
   - **The lanterns** along the barricade: in their light the dead walk at half speed.
   - **Hattie the blacksmith**, on the forge roof with her rifle: she shoots one every three seconds.
   - **The chapel bell**: ring it once a wave, and everything stands still for three and a half seconds.
5. After the fifth wave the sun comes up and the town is safe.

## Controls
| With | How |
|---|---|
| A tap or a click | on one of them: you shoot at it |
| *Shoot* button, or Space | shoots the one nearest the barricade |
| *Reload*, or R | six rounds, then a reload of under a second and a half; an empty gun reloads by itself |
| *Ring the bell*, or B | once the bell has joined, once a wave |
| A and D, or the arrows | walk along the barricade |

## A posse (`posse.js`)
*Posse*, then *Start a posse*: the room server (`backend/app/rooms.py`, the same one as live rooms and the World) gives a six-letter code. Friends open their own Dustwater, press *Posse* and join with that code. Up to four people.
- Whoever started the posse is the **host**: their page runs the waves and sends what happens ten times a second. The others see the same dead and their shots count; any of them can ask the host to begin a wave or ring the bell.
- Each person sees the others as cowboys in their own shirt colour, with their name over them, standing along the barricade and turning where they aim.
- Each person in a posse walks to a spot of their own on the barricade (1.2 m either side of the middle, then 3.3 m), so nobody stands inside anyone else. On a phone, two walk buttons sit at either end of the Shoot row; with keys, A and D or the arrows.
- If the host leaves, the next person carries on as host from where things stood. A guest who leaves the posse starts a town of their own.
- Nothing new on the server: it only passes messages between the pages, and every page checks what it gets (numbers in range, names cleaned, nothing else). Nothing is stored.
- The friends' page is not changed. A friend needs a Dustwater that can reach the same room server, as for live rooms.

## Files (`frontend/src/wonders/frontier/`)
| File | What | Needs |
|---|---|---|
| `waves.js` | the waves, the town, its helpers, the gun; one snapshot for the posse | nothing |
| `posse.js` | the posse on the room server, and checking what other pages send | nothing |
| `gun.js` | the arm held out and the revolver in the hand | three.js |
| `place.js` | the town, the desert, the dead, the helpers, friends, shots and dust | three.js |
| `index.js`, `frontier.css` | the page | browser |

Four short sounds are new in `story/sound.js`: a shot, the click of a reload, a groan, and the chapel bell.
While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'frontier' }))`, then `__frontier.look()`.

## Checked
- `npm test -- frontier`: five waves to dawn, the helpers join in order only for a town that was kept, a town that falls plays the wave again, big ones need two shots, the lanterns slow, Hattie shoots, the bell stops everything once a wave, the gun reloads, what other pages send is checked, a posse through a stand-in room server (host, guest, shots, the host leaving), and the picture leaves nothing behind.
- In node (outside the repo), against the real room server (`python -m app.rooms`): two pages, one starts a posse, the other joins with its code, the guest asks to begin, both see the same wave, the guest's shot counts, and when the host leaves the guest carries on as host. One page alone played through all five waves to dawn.
- Played in headless Chrome at 1280x720 and 390x780: the town, the dead coming down the street, the revolver in the hand, the lanterns and Hattie, and starting a posse through the app's own room server, which gave a code.
- **Not checked**: aiming with a real tap on a phone, the sounds, how smoothly it runs on the laptop, and a posse between two real computers.
