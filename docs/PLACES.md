# 3D places

Six of the backdrops in Dress up (Party tab) are places the avatar stands in, not pictures: **Beach**, **Café**, **Stage**, **Rooftop**, **Disco** and **Festival**. The view can turn all the way round. On a hangout, *Beach*, *Rooftop*, *Disco* and *Festival* are the same ones and *Candlelight* is the café in the evening. The others (Sunset, Space, Forest, Candy) are still pictures behind the avatar. "Take me to a café" or "put me on stage" works in the line on the stage.

Code: `frontend/src/places/`. `party.js` puts a place up and takes it away; `real:` in its tables names the place.

- `kit.js`: what they are built with. All shapes of a place are joined into a few meshes, and the light on every corner is worked out once while building (sky, sun, lamps with a reach). So there are no extra lamps and no extra shadows; only the avatar's own shadow is drawn, on a clear disc over the painted floor. Every picture (sand, boards, bricks, sky) is painted in code: nothing is downloaded.
- `beach.js`: the sea is one small shader (waves, foam, glitter), the palm crowns sway.
  `sunset(k)` (0 to 1) lets the sun go down into it, with the colours and the sky of `dusk.js`; the evening sky is made when it is first wanted, and at 0 the beach is exactly as before. `party.sunset(k)` calls it and hands the new light, sky and haze to the stage.
- `cafe.js`: dusk, or evening with candles (Candlelight). At dusk the last sun comes in low from the windows on the right and lies on the boards (`sunny`); the lamps are globes of milk glass, each with its own pool of light. Wine velvet, walnut, brass, stone tops. Its furniture is in `things.js` (`velvetChair`, `stoneTable`, `globe`); `kit.block` is a box without sharp edges. Walls and ceiling are seen from inside only, so the camera can go outside and still look in.
- `doingView.js`: what two people do together there (`world/doing.js`). At the café a small table with two chairs in the middle of the room, and for each a cup of what they chose: it gets emptier, and hot ones steam (not with "reduce motion"). Each cup's origin is at its handle, on the side of the sitter's right hand (`avatar/hold.js`). At the beach the two loungers of `sits.js` are used.
- `dinner.js`: the dinner `doingView.js` serves on the rooftop, at a table with a cloth and a candle before the lights of the town. Five dishes, each on its plate and with water or juice. A dish is one mesh of many small pieces, sorted by when they are eaten, so eating is drawing less of it; whoever eats sits at the dish's own -z. `createTool` gives what one eats it with: a fork, chopsticks, or for biryani and dosa the fingers; always the right hand, which puts it down before it takes the glass (`avatar/hold.js`, `play('bite')`).
- `rooftop.js`: a terrace at night, strings of lamps, and the town all round: some hundred houses in one mesh with one picture of windows. No house stands before the moon.
- `plaza.js` (the square): a warm evening, deep blue above and amber at the horizon. The floor is polished: over its picture lies what stands round it, upside down (`polish`). That is worked out in the
  floor's own shader from one small painted picture of the houses, the eight lamps and the moon on the fountain; nothing is drawn twice. The names over the shops are our own. Lights in the trees and
  round the trunks are points. A street lies open in every fourth place, so the sky is seen. It is built in steps (`plazaInSteps`) behind the first screen.
- All of them share one evening, each with an accent: the square amber, `cafe.js` copper, `rooftop.js` brass and wine, `beach.js` coral, `streets.js` lamp light on dark tarmac. The café is at dusk; as the Candlelight of a date
  (`evening: true`) it looks as before. One comes to the beach late in the day (`LATE`): `sunset(k)` goes on from there, and 0 is as one finds it.
  The beach's light is baked from the side of the sun, over the sea. Its things keep to few colours: teak, ivory, wine and brass; the sand and the hills stay quiet, so the sea and the sky are what one looks at.
- `shine` (kit.js) makes a floor polished or wet: it adds the light of the horizon, the sky and up to a dozen lamps, upside down, worked out in the floor's own shader.
- `disco.js`: the room and the floor of lit squares are two small shaders; the mirror ball's dots are worked out from where it hangs. `mood('slow')` makes it warm and dim with a soft spot on the two in the middle, `mood('lively')` lets the colours of floor and lamps move, `mood(null)` is the club as always; `party.mood(name)` calls it and hands its light on. Nothing in it flashes more than three times a second, and with "reduce motion" it all stands still.
- `festival.js`: a courtyard at Diwali: oil lamps, a rangoli, marigolds, paper lanterns (one mesh, drawn 64 times), and fireworks as one cloud of points.
- `things.js`: chairs, candles, glasses, plants, floorboards and light beams, which more than one place uses.
- `concert.js`: the screen, the lamps' beams, and the crowd, which is drawn only when the view can see it.

**The avatar's light** follows the place while no mood is set (`light` of a place, `setPlace` in `living/light.js`): the lamps behind carry the colour, the one on the face changes little. A mood or a dance has its own light, as in the studio.

**A new place**: a function that returns `{ group, background, fog, light, update, dispose }`, one line in `places/index.js`, one in `party.js` and one in `WARDROBE.backdrop`. Keep everything higher than 10 cm at least 1.9 m away from the middle. `test/places.test.js` checks that, the number of triangles, and that everything is freed.

With "reduce motion" on nothing moves in them. The share card's Polaroid shows the place too.

## The streets

`frontend/src/places/streets.js`, for rides in the avatar world: a small town in the evening, about 120 m across. A loop with round corners, two roads that cross in the middle, houses with flat roofs, a park, trees and lamps. Traffic keeps left: arrows, stop lines and signs say so.

- `frontend/src/world/roads.js` has the measures, without three.js: `START` (left lane, on the way to the crossing), `onRoad(x, z, r)` (the nearest spot where something of radius r is wholly on the road), `LANE`, `MEETS`, `leftOf(yaw)`. A lane is 3.9 m wide. The place is drawn from the same numbers, and `test/roads.test.js` checks that nothing stands on the road.
- The road is flat at y = 0, the lines on it lie at 3 mm. `update(dt, camera)` takes the sky along with the viewer.
- What one can drive to (`frontend/src/world/goals.js`) stands where that list says, built in `frontend/src/places/townGoals.js`: the **hotel** (the tallest house, a lit entrance under a canopy, strings of light on its roof), the **café** (awning, two tables outside, warm windows, its name on a wire over the road, for it lies beside the road), the **flats** one lives in (home: brick and stone, two bays with lit windows and flowers, a small roof with a lamp over the door, doorbells beside it; it stands where one of the houses was, `house(…, false)` in `streets.js`), the **dance club** (dark, with an outline of neon) and the **gates** to the beach (sand, palms, the sea) and the mountains (firs, rocks, peaks). The gates stand over a short road that leads out of town; a car stays on the loop (`onRoad`).
- Their names are on boards 3 to 4 m up, as high as a camera behind a car still sees, and on the road in the lane that leads there. All of them are one mesh with one picture; there is no fog on it, for they are lit. The high mountains in the west and the open sea in the east are painted into the sky, so they are seen from the whole town.
- About 82,600 triangles in seven draw calls (75,000 in six before the places one can drive to). Measured before that while moving through it (1366 x 768, laptop with integrated graphics, busy with tests at the time): 8 to 9 ms for one picture; building it took about 1.7 s then.
