# My place

A flat of one's own, high over an evening city: the avatar stands and walks in it, sits down, the pet comes along, and its owner furnishes it. It is behind **My place** on the
home screen. Nothing is downloaded, nothing costs anything, and nothing is sent: it is kept in this browser (`myPlace`). Its look is our own; no brand's furniture is copied.

Code: `frontend/src/home/`. It is loaded when it is first opened (`door.js`), so the page starts as before.

- `pieces.js`: the 30 pieces as numbers: size, covers, where one sits, what light it gives. Also the walls and floors.
- `plan.js`: the rules. A **plan** is `{ v, wall, floor, light, pieces }`; a piece is `{ id, kind, cover, x, z, turn }`, on a wall `{ id, kind, cover, wall, u, y }`. Each piece is a box in the
  room, and two boxes never share room (`trouble`); so a hanging lamp fits over a table and a picture over a sideboard. Rugs lie under everything but other rugs. The window, the door and
  the floor inside it stay free. Put down where there is no room, a piece goes to the nearest free spot up to 0.7 m away (`settle`), else back.
- `readPlan`: whatever comes back from storage becomes a plan that keeps the rules. Damaged, unknown or overlapping pieces are left out, and there are never more than 40.
- `walk.js`: where one can stand, the way round the furniture (over a grid of 12 cm, then straightened), and the seats. A seat counts when one can get beside it.
- `flat.js`: the room, built with `places/kit.js`; the light on every corner is worked out while building. Lamps one puts in really light the room, so moving one makes the light anew.
  A wall one looks at from behind is left out, with what hangs on it. The town is three painted rings, drawn only through the window (`throughWindow`).
- `shapes.js`: the furniture, each piece a group of its own so that it can be moved. `stuff.js`: one shader for all of it: weave, velvet, leather, grain, marble, and the window's
  light on the floor.
- `index.js`: the screen: walking, and the furnish mode. `thumbs.js`: the pictures in the panel, taken from the pieces themselves.

**Small things** (`on: 'small'`, the group Gifts) stand on a table where its top is free (`top: { high, free }` in `pieces.js`), else on the floor. Their height `y` is worked out by `plan.js` (`rest`) and never taken
from what was saved. `fresh(kind, plan, [x, z])` finds the nearest table with room. A table takes along what stands on it (`putIn`); when it is removed, that stands on the floor (`takeOut`).

**A new piece**: a line in `PIECES` and a function of the same name in `MAKE` (`shapes.js`), the front toward +z. `test/place.test.js` builds it in every cover and checks that it is no
larger than it says, and that all of it can be walked round.

**With the keyboard**, while furnishing: arrows move the chosen piece 10 cm, R turns it (with Shift the other way), Delete removes it, Ctrl+Z takes back, Escape lets go, then ends.

## Friends come to visit

On a car ride (docs/WORLD.md) the map has **Home**. In front of the house one asks the other: to my place, or to yours? Only with a yes does the plan of that flat go to the other page, over the line
for two, and only for this visit: the guest's page keeps nothing of it, and the server does not know what is in it. Then both are in the same flat. Only its owner furnishes it, and not during a visit.

Both walk by touching the floor (or with the keys) and sit down by touching a seat or with **Sit**. A seat is one person's. The guest can leave one small gift, flowers, sweets, a candle or a cactus: it stands on a
table where there is room, the owner keeps it, and can move it or put it away like anything else. Either one ends the visit with **Back to the car**.

- `world/visit.js`, the rules: who asks, whose place, the yes, the plan in two parts, the gift. `visit.state` is `{ phase: none | asked | asks | sending | on, host: me | them, plan, gift }`.
- `home/company.js`, two people walking in one flat. Only where somebody wants to go is sent, `{ walk: { to: [x, z] } | { seat: id } }`, and said again every two seconds, so both pages show the same. If both want one seat at once, the host has it.
- `world/visitStage.js`, the picture: the camera goes along between the two and keeps both in sight; `home/between.js` leaves out furniture that stands before one of them.
- `places/townGoals.js`, the house in the town; `home/gifts.js`, the gifts; `home/samples.js`, five furnished flats for the demo people (`backend/app/demo.py`), who only say its number.

- `home/tea.js`, what one sees of tea at home: `teaSeats` finds two seats near each other, `createTea` puts a cup before each one's right hand (on the table they sit at, or on a slim side table over the knees) and the pot
  on the nearest table with room, or on a little one of its own. Masala chai, green tea, black tea or coffee. It is never part of the plan. Its head says how to call it; the cups are those of `places/doingView.js`.

- `home/selfie.js`, where a selfie is taken from: `selfieSpot` gives the camera inside the room and a place for both, where they sit when they sit side by side, else standing next to each other near by, with nothing in front of either face.
- `home/pets.js`, where the pets go: along with their owners round the furniture, then lying near them, not under feet, not in each other and not before the camera. `rooms/remote.js` lets a pet be led that way (`pet` beside
  a place in `ride`), and `pets/follow.js` still knows when it is stroked. Each page works it out for itself; nothing about it is sent.

**From the chat, without the car.** In the Friends chat, **Invite to my place** puts the invitation in the chat and opens your own flat; the other one presses **Go to their place** and comes in at the door. **Back to the chat** ends it. When the guest leaves, the door stays open.

**What two can do there.** **Have tea together** (masala chai, green tea, black tea, coffee): one asks, the other says yes, both sit down near each other and it is poured. **Games** has tic-tac-toe and truth or dare, on the free part of the floor; what is in the way there is not drawn meanwhile, and afterwards both stand where they played. **Selfie** is taken when both want one, from inside the room; where they sit at tea and it cannot be taken from there, the button is not shown. Pets come along.

Not in a visit yet: the quiz and the beach ball, and more than one guest.

## What it costs

About 80,000 triangles in up to 60 draws with the first furniture. Measured on the laptop with integrated graphics, 1366 x 768, one avatar in it: 12 to 13 ms a picture; the square of the World in the
same test 10 ms. Building it takes about 0.25 s, once on entering, and again when a lamp is moved in the evening or walls, floor or light change; any other piece takes a few ms.
