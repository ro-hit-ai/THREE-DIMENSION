# 3D places

Six of the backdrops in Dress up (Party tab) are places the avatar stands in, not pictures: **Beach**, **Café**, **Stage**, **Rooftop**, **Disco** and **Festival**. The view can turn all the way round. On a hangout, *Beach*, *Rooftop*, *Disco* and *Festival* are the same ones and *Candlelight* is the café in the evening. The others (Sunset, Space, Forest, Candy) are still pictures behind the avatar. "Take me to a café" or "put me on stage" works in the line on the stage.

Code: `frontend/src/places/`. `party.js` puts a place up and takes it away; `real:` in its tables names the place.

- `kit.js`: what they are built with. All shapes of a place are joined into a few meshes, and the light on every corner is worked out once while building (sky, sun, lamps with a reach). So there are no extra lamps and no extra shadows; only the avatar's own shadow is drawn, on a clear disc over the painted floor. Every picture (sand, boards, bricks, sky) is painted in code: nothing is downloaded.
- `beach.js`: the sea is one small shader (waves, foam, glitter), the palm crowns sway.
- `cafe.js`: day, or evening with candles. Walls and ceiling are seen from inside only, so the camera can go outside and still look in.
- `rooftop.js`: a terrace at night, strings of lamps, and the town all round: some hundred houses in one mesh with one picture of windows. No house stands before the moon.
- `disco.js`: the room and the floor of lit squares are two small shaders; the mirror ball's dots are worked out from where it hangs.
- `festival.js`: a courtyard at Diwali: oil lamps, a rangoli, marigolds, paper lanterns (one mesh, drawn 64 times), and fireworks as one cloud of points.
- `things.js`: chairs, candles, glasses, plants, floorboards and light beams, which more than one place uses.
- `concert.js`: the screen, the lamps' beams, and the crowd, which is drawn only when the view can see it.

**The avatar's light** follows the place while no mood is set (`light` of a place, `setPlace` in `living/light.js`): the lamps behind carry the colour, the one on the face changes little. A mood or a dance has its own light, as in the studio.

**A new place**: a function that returns `{ group, background, fog, light, update, dispose }`, one line in `places/index.js`, one in `party.js` and one in `WARDROBE.backdrop`. Keep everything higher than 10 cm at least 1.9 m away from the middle. `test/places.test.js` checks that, the number of triangles, and that everything is freed.

With "reduce motion" on nothing moves in them. The share card's Polaroid shows the place too.
