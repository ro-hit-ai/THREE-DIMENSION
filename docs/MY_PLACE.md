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

Who makes what (the three parts meet only in these lines):

- `world/visit.js`, the rules: who asks, whose place, the yes, the plan in two parts, a gift. `visit.state` is `{ phase: none | asked | asks | sending | on, host: me | them, plan, gift }`.
- `home/company.js`, two people walking in one flat: `createCompany({ plan, first, send, calm })` returns `{ me, them, seats, go(x, z), sit(seatId), stand(), take(data), tick(dt, push), lay(ids), near }`.
  `first`: whether we are the host, who comes in first. `send({ walk: { to: [x, z] } | { seat: id } | { up: true }, at: [x, z] })` goes to the other page, `take` is given what comes from there. `lay(ids)` gives
  `[{ x, z, yaw, speed, sit }]` for `rooms/remote.js`, with ourselves in the middle of the stage; the flat goes to `(-me.x, 0, -me.z)`. No DOM and no three.js.
- `places/townGoals.js`, the house in the town (`GOALS.home`), and `home/gifts.js` + shapes: what a guest can leave: `GIFTS = { key: { name, kind } }`, each `kind` a small piece of `PIECES` that stands on the floor or on a table.
- `home/samples.js`: `SAMPLES`, five furnished flats, for the demo people: `[{ name, plan }]`, each `plan` as `readPlan` gives it. The test checks that one can walk to every free spot and sit on every seat, and that each has a table with room for a gift.

## What it costs

About 80,000 triangles in up to 60 draws with the first furniture. Measured on the laptop with integrated graphics, 1366 x 768, one avatar in it: 12 to 13 ms a picture; the square of the World in the
same test 10 ms. Building it takes about 0.25 s, once on entering, and again when a lamp is moved in the evening or walls, floor or light change; any other piece takes a few ms.
