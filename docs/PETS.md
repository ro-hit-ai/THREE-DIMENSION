# Pets

A dog, a cat or a rabbit that stays at your avatar's side, walks with it in the avatar world, does tricks and likes to be stroked.

## Using it

1. **My avatar > Pet**: pick an animal, give it a name, a pattern, two colours and a collar. Each animal keeps its own name and coat. **No pet** puts it away.
2. **Stroke it** or touch the animal itself: it comes to your hand, and your avatar crouches. The tricks: sit, give paw, spin, jump, beg, roll over, speak, sleep.
3. It watches your avatar: a wave gets a paw, a dance makes it spin, a laugh makes it jump, and it listens with its head to one side while the avatar talks.
4. In the **World** it walks beside you. The button with its name opens the tricks; the others see them. Touch someone else's pet and your avatar walks up and strokes it; its owner is told who did.

5. On a **walk for two**, in a **hangout** and in a **group** everyone's pet stands with them. The button with its name has the tricks; touch any pet to stroke it, and it comes to your hand. The selfie goes down to the ground, so the pets are on it.
6. The **share card** has it at your side, with something that fits the pose. **With (its name)** in the card's window leaves it out.

Left alone it sits down, and later it lies down.

**Made of light**: a small lion like Noor of the story, a little higher than the knee. It has no coat and no collar; one chooses the colour of its light (warm gold, ivory, blue, rose). Its tricks are its own: it roars, and it does not beg. A small elephant, as high as the hip, raises its trunk and trumpets. A small whale floats at the height of the shoulder and swims along; it comes down to the hand when it is stroked, and it rolls and leaps. On the square, on a narrow upright screen, it swims on the left: at the right it would be behind the round buttons.

## How it works

- `frontend/src/pets/pet.js`: what a pet is (animal, coat, pattern, collar, name) and the check of what another page sends. Kept in this browser (`avatar-studio-pet`), nothing on the server.
- `shape.js` makes the body in code: round pieces that melt into each other, one closed skin round them, and bones. No model files. `coat.js` paints the pattern and the fur in the shader, one shader for all.
- `moves.js` has the poses, the walk and the tricks. The feet are places on the ground and the legs reach for them (`rig.js`), so they do not slide.
- `follow.js`: where it goes. Every page works that out from where the owner is, so walking with a pet sends nothing more.
- `companion.js` joins these for one pet; `index.js` and `panel.js` are our own pet on the stage and its panel; `world/index.js` has everyone's on the square.
- In a room (`rooms/`): a pet's look goes with its owner's (`meet.js`), tricks and stroking are the event `pet` (checked in `protocol.js`, at most one every 0.3 s from each person, nothing from whom one muted; in a group the server drops those of someone muted for all). `remote.js` moves all pets there, `group.js petSpot` says where they stand, `play.js` is the button with the tricks.
- The card: `card/shot.js takePetShot` makes a second pet for the picture, cuts it out by itself, and `designs.js` puts it beside the avatar.
- `avatar/stroke.js` is the crouch of the avatar.
- Its root is an `avatar-root`, so Realistic and Stylized, the outline and leaving out what is out of view work as for avatars (`avatar/drawing.js`).
- The server (`backend/app/lobby.py`, `lobby-pet`): a pet's look comes with its owner's avatar when they enter. A trick only for one's own pet; stroking for anyone who sees its owner, is within 3.5 m and is not muted by them; at most one every 0.4 s.
- The pictures on the tiles (`public/ui/pet-*.webp`) come from `pet-test.html`: `pictures()` in the console returns them all.

Pets of light (`frontend/src/pets/light/`):

- The shapes and the light are those of the story (`story/holo/`), imported, not copied. `stand.js` is all that is in the first load: a place that answers like any pet. When someone has such a pet it loads `body.js` and makes the skin a little in every frame, so nothing stands still; then it comes up as light does.
- `body.js` is its life: walking as fast as it is moved, sitting, lying, tricks. `lion.js`, `elephant.js` and `whale.js` have the poses, the size and, for the whale, the height at which it floats; `blend.js` mixes them with the animal's own way of moving.
- Further away than 4.4 m a lighter skin on the same bones is drawn. The root is no `avatar-root`: Realistic and Stylized are the same for it, and it has no outline.
- What is sent is `{ animal, light, name }`. A page that does not know the animal shows no pet; the server looks only at the tricks.

In a conversation of two avatars or a presentation the pet is not shown.

## Checked, and not

Checked: `frontend/test/pets.test.js`, `backend/tests/test_lobby.py`, and in Chrome at laptop and phone size: the panel, stroking by button and by touch, tricks, the square with a second visitor and their pet, a walk for two and a group with two browsers (tricks, stroking the other's pet, the selfie), and the four card designs.
Measured on a laptop with integrated graphics (window 1366 x 768), six people walking: 11.4 ms for one picture with six pets, 8 to 11 without. Making the first pet of a kind takes up to about 0.4 s, once.

Not checked: a real phone, and two real people.
