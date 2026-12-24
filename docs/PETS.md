# Pets

A dog, a cat or a rabbit that stays at your avatar's side, walks with it in the avatar world, does tricks and likes to be stroked.

## Using it

1. **My avatar > Pet**: pick an animal, give it a name, a pattern, two colours and a collar. Each animal keeps its own name and coat. **No pet** puts it away.
2. **Stroke it** or touch the animal itself: it comes to your hand, and your avatar crouches. The tricks: sit, give paw, spin, jump, beg, roll over, speak, sleep.
3. It watches your avatar: a wave gets a paw, a dance makes it spin, a laugh makes it jump, and it listens with its head to one side while the avatar talks.
4. In the **World** it walks beside you. The button with its name opens the tricks; the others see them. Touch someone else's pet and your avatar walks up and strokes it; its owner is told who did.

Left alone it sits down, and later it lies down.

## How it works

- `frontend/src/pets/pet.js`: what a pet is (animal, coat, pattern, collar, name) and the check of what another page sends. Kept in this browser (`avatar-studio-pet`), nothing on the server.
- `shape.js` makes the body in code: round pieces that melt into each other, one closed skin round them, and bones. No model files. `coat.js` paints the pattern and the fur in the shader, one shader for all.
- `moves.js` has the poses, the walk and the tricks. The feet are places on the ground and the legs reach for them (`rig.js`), so they do not slide.
- `follow.js`: where it goes. Every page works that out from where the owner is, so walking with a pet sends nothing more.
- `companion.js` joins these for one pet; `index.js` and `panel.js` are our own pet on the stage and its panel; `world/index.js` has everyone's on the square.
- `avatar/stroke.js` is the crouch of the avatar.
- Its root is an `avatar-root`, so Realistic and Stylized, the outline and leaving out what is out of view work as for avatars (`avatar/drawing.js`).
- The server (`backend/app/lobby.py`, `lobby-pet`): a pet's look comes with its owner's avatar when they enter. A trick only for one's own pet; stroking for anyone who sees its owner, is within 3.5 m and is not muted by them; at most one every 0.4 s.
- The pictures on the tiles (`public/ui/pet-*.webp`) come from `pet-test.html`: `pictures()` in the console returns them all.

On a walk or a hangout for two, in a group, a conversation or a presentation the pet is not shown. The share card shows the avatar alone.

## Checked, and not

Checked: `frontend/test/pets.test.js`, `backend/tests/test_lobby.py`, and in Chrome at laptop and phone size: the panel, stroking by button and by touch, tricks, and the square with a second visitor and their pet.
Measured on a laptop with integrated graphics (window 1366 x 768), six people walking: 11.4 ms for one picture with six pets, 8 to 11 without. Making the first pet of a kind takes up to about 0.4 s, once.

Not checked: a real phone, and two real people.
