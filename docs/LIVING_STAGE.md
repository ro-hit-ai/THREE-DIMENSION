# The living stage

The avatar itself is the menu, the camera follows what happens, and the light follows the mood. Code: `frontend/src/living/`, joined to the page by `index.js`; `main.js` calls `living.update(dt)` once for every picture.

## Touch to change (`touch.js`, `parts.js`)
- Point at the hair, face, skin, top, trousers or shoes: the part lights up along its edges and shows its name. Click or tap it: its quick choices open. A drag of more than 6 pixels turns the view and picks nothing.
- The light is an extra thin layer over the part, there only while it is needed. The avatar's own materials and shapes are not changed.
- Finding the part: some 3,000 points of the avatar are followed, not its triangles, at most 12 times a second and only after the pointer moved. `parts.js` says which part a point belongs to. `body.userData.skinMask` (set by both realistic bodies) tells bare arms from cloth.
- While choices are open the part does not light up, so its real colours can be judged.

## Quick choices (`fan.js`, `wheel.js`, `choices.js`)
- Pictures on an arc on the right, colours on the left. The mouse wheel, dragging an arc and the arrow keys turn it. Escape, ×, a click beside the avatar or on the same part closes it. "All choices" opens the drawer at that part (`ui/open.js`).
- A stage narrower than 620 pixels gets two rows at the bottom instead. With the phone's drawer open they are smaller, without names, and the view tools make room until they close.
- The pictures of clothes are made from the avatars: `PICTURES=wear node tools/make-pictures.mjs http://localhost:5173/`.

## Film camera (`camera.js`)
- What it shows, most important first: the touched part, a dance (further back, swinging slowly), talking (head to waist, so the hands are seen), the AI chat's model writing (a little wider), the open section of Dress up. It holds 1.4 seconds over a pause and then goes back to where it was.
- The person wins: turning, zooming or a view button stops it. A new scene moves it again only when the view was left alone for 6 seconds; a part they click is shown at once.
- It never moves during a recording, a conversation of two avatars, a live room, mirror mode, auto-rotate or with "reduce motion" on. The button in the view tools switches it off; the browser remembers that.

## Mood light (`light.js`)
See the table `LIGHTS`: the lamps behind the avatar and the floor carry the colour, the lamp on the face changes little. Dances get the stage light, and so does nothing else; while the chat's model writes, the light is the one for thinking.

## Photo reveal (`reveal.js`)
Starts when a photo was accepted (or with "Build again") and ends by itself.
1. The stored photo stands in front of the head, its eyes on the avatar's eyes and levelled. A line of light goes over it as long as the photo is really being measured.
2. The 468 measured points (`measurements.face_mesh`) light up from the nose outwards, then turn, so their depth shows, until the avatar wears the photo's face. Without points (the optional landmark model is not set up) this step is left out.
3. The line goes down once: below it is the photo, above it the avatar. Then the camera looks round the head, the avatar smiles, and mood and view go back to what they were.

Skip and Escape end it at once; the avatar is built all the same. It does not show with "reduce motion" on, during a recording, a conversation, a live room or mirror mode, or when the photo has no eye positions. With the film camera switched off the view still goes to the face for this, and back. The photo stays in this page and on this computer; nothing about it is sent or kept anywhere new.

## Tell it what to change (`ask.js`, `understand.js`)
The line at the bottom of the stage. `/` goes there; examples show while it is empty; arrow up brings back what was said before.
- Type or say wishes, several at once: "long red hair, a leather jacket and dance", "no hat", "make it blue", "take me to the beach", "dress me like a rockstar", "write HELLO on my shirt", "say good morning", "undo". It understands hair, skin, beard, clothes, patterns, hats, glasses, jewellery, backdrops, ready-made looks, moods, moves, the man and the woman, how the avatar is drawn ("stylized", "realistic"; the body called Cartoon is "cartoon"), taller and smaller, the view, a photo, confetti and a surprise.
- It is a list of words and rules (`understand.js`), not a model: it answers at once and nothing is sent anywhere. English only. What it does not understand it says, and offers to put the words into the AI chat; they are not sent until the person presses Send there.
- The microphone uses the browser's own speech to text, like the AI chat. When the browser does that on its maker's servers, the first press says so and listens only at the second.
- It goes away while choices are open on the avatar, during the photo reveal, a recording, a conversation, a live room and mirror mode, and on a phone while a panel is open.

## Undo and redo (`history.js`)
The two arrows in the line, Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y). Every change of the body, the character values and the clothes is a step, wherever it was made: `history.js` looks at the avatar's state for every picture and takes a step when it has stood still for half a second, so a dragged slider is one step. 60 steps are kept, only while the page is open. Moods, moves and the view are not steps. Another photo, or deleting it, starts afresh.
