# The Lantern Academy

Wonders, then **The Lantern Academy**. A school of small magics, all our own: its tower, its teacher **Master Ondine Vell**, the paper bird **Quill** and its six spells were made for this app and borrow from no book or film.
Every room of the Lantern Tower locks behind you, and only one spell opens it again. Look at the room, think which spell it needs, and draw that spell.

## The spells (`shapes.js`)
| Spell | Does | Shape |
|---|---|---|
| Ember | a little fire, that warms and melts | a zigzag from top to bottom |
| Brook | water, that puts out fire | a wave, from left to right |
| Rise | lifts what is heavy | a line straight up |
| Bloom | makes things grow | a circle |
| Glimmer | a light that shows what is hidden | a triangle |
| Hush | puts to sleep what is awake | a V, down and up |

A shape is drawn in one line, from either end; a circle or a triangle from anywhere along it. Size and place do not matter, a slightly crooked or shaky line is fine. A scribble, or a shape that is as near two spells as one, casts nothing, and the page says so.

## The rooms (`school.js`)
Six rooms, one for each spell: the Frost Door, the Burning Arch, the Sunken Stair (its low doorway is walled up, the way out is high), the Broken Bridge, the Dark Library (one of its shelves is the door) and the Clockwork Owl. The Frost Door always comes first (Ember is the first spell taught); the others come in a new order each time.
A wrong spell does something of its own (sparks, a splash, little flowers) but the way stays shut. After two wrong spells, or 40 seconds without one, Quill lands on your shoulder with a hint; after three, it names the spell. Nothing can be lost.

## Casting
| With | How |
|---|---|
| Finger or mouse | draw on the picture while a room waits for a spell |
| *Draw with my hand* | before the camera: pinch thumb and first finger together and draw in the air; open them to cast |
| *Spell book* | shows every shape, with a white dot where it begins, and a **Cast** button for each, for whoever cannot draw |

**The camera** is asked for only when *Draw with my hand* is pressed. Its pictures are read on the device by the hand tracker the Magic Mirror already has (no new download); nothing is kept or sent. It goes off with *Stop the camera*, at the end, on leaving and when the page is hidden.

## Files (`frontend/src/wonders/spells/`)
| File | What | Needs |
|---|---|---|
| `shapes.js` | the six shapes, and which one a drawn line is | nothing |
| `school.js` | the lesson, the rooms, what each spell does in each | nothing |
| `pen.js` | from the 21 points of a hand to a pen that is up or down | nothing |
| `camera.js` | the camera and the hand tracker | browser |
| `place.js` | the stone room, its door, what stands in the way, the light of a spell, the bird | three.js |
| `index.js`, `spells.css` | the page | browser |

While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'spells' }))`, then `__spells.look()`, or `__spells.cast('ember')`.

## Checked
- `npm test -- spells`: each of the six shapes, drawn 150 times at random sizes, places, slants and starting points, is read as itself at least 140 times and as another spell at most 4 times; scribbles cast nothing; every room opens to its spell and only to it; the picture is built and leaves nothing behind.
- The page was played through in node with a stand-in for the browser (outside the repo), drawing every spell with the pointer, two wrong ones first.
- Played through in headless Chrome at 1280x720 and 390x780: Ember drawn with the mouse opens the frost door, every room opens to its spell, the spell book opens and closes on both sizes.
- **Not checked**: drawing with a real finger on a phone, drawing in the air with a real hand and camera, and the sounds.
