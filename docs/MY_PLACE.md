# My place

A flat of one's own, high over an evening city: the avatar stands and walks in it, sits down, the pet comes along, and its owner furnishes it. It is behind **My place** on the
home screen. Nothing is downloaded, nothing costs anything, and nothing is sent: it is kept in this browser (`myPlace`). Its look is our own; no brand's furniture is copied.

Code: `frontend/src/home/`. It is loaded when it is first opened (`door.js`), so the page starts as before.

- `pieces.js`: the 26 pieces as numbers: size, covers, where one sits, what light it gives. Also the walls and floors.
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

**A new piece**: a line in `PIECES` and a function of the same name in `MAKE` (`shapes.js`), the front toward +z. `test/place.test.js` builds it in every cover and checks that it is no
larger than it says, and that all of it can be walked round.

**With the keyboard**, while furnishing: arrows move the chosen piece 10 cm, R turns it (with Shift the other way), Delete removes it, Ctrl+Z takes back, Escape lets go, then ends.

## Next: friends come to visit

Not built. What is ready for it: a plan is under 4,000 letters of plain numbers, `readPlan` makes anything received safe, and `createFlat(() => plan)` builds any plan, not only one's own.
What it needs: the plan sent once when a visitor joins a room of the kind `places/sits.js` serves; seats taken by number (`seatsOf` gives every seat a fixed name); furnishing only for
the owner. The server need not know what is in a flat, only pass it on, with a limit on its length.

## What it costs

About 80,000 triangles in up to 60 draws with the first furniture. Measured on the laptop with integrated graphics, 1366 x 768, one avatar in it: 12 to 13 ms a picture; the square of the World in the
same test 10 ms. Building it takes about 0.25 s, once on entering, and again when a lamp is moved in the evening or walls, floor or light change; any other piece takes a few ms.
