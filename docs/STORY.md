# Story mode

Wanted by the Commander on 27 December 2026: holographic phones, a circus of holographic animals, flying cars and the time after the end of the world, as stories one plays, not as
places one only looks at. All four are one world.

**The year is 2090.** The city floats above the clouds. Real animals are only remembered; people know them as light. Below the clouds lies the old city, dark and empty.
Each story is about ten minutes, for one or two, in five or six short scenes: read a line, do something, choose something. The choices lead to different ends. First: *The Last Circus*
(12 ways, 4 ends). Nothing here needs a language model or an outside service: words, pictures and animals are our own.

It is for grown-ups: wonder, night, some unease. No blood, no weapons, nobody dies on screen. Not a children's cartoon and not a neon arcade: few colours, dark, light with a direction.

## Noor's years

Three stories with Noor, picked on the first card (*Which story?*); the one who invites a friend picks, and the friend's page plays the same one
(`story` in every message). Each is shown in the colours of its year (`era`, `story.css`):

| Year | Story | What happens | Ends |
|---|---|---|---|
| 1934 | *The Lamplighter* (`lamplighter.js`) | a travelling circus in a town of gas lamps; you light the lamps; Noor is a real young lion who has run to the light. Hanna keeps the animals. No phone, no whale | 3 |
| 2049 | *The Last Roar* (`lastRoar.js`) | the night the city is lifted above the clouds; Noor is the last real lion, left in the closed zoo below. Mina, Zoya's grandmother, sends her car | 4 |
| 2090 | *The Last Circus* (`lastCircus.js`) | the lion of light, made after the real one, runs away from the Circus of Light | 4 |

They hang together: the small lamp Noor takes in 1934 is the one that "is older than the city" in 2090; in 2049 Mina's whistle is answered for the last
time for forty years; the roar recorded in 2049 is what the Circus of Light plays. A scene of a new story says which scene of its place it plays (`look`,
`stories.js actOf`): the places, the animals and the music know those of the first story. `real` names the animals that are real, not made of light;
`hide` those that are not there at all; `cast` says what the animals do where it is not what goes with the place's scene (`stories.js castOf`); `cut: true` lets it get dark for a
moment although the place stays; `built` names the places that stand as they were in the story's year (`placeOf`: `oldcity-1934`, `oldcity-2049`, `circus-1934`); `sounds` changes the sound of a thing; `phone: false` keeps the glass phone away. `stories.js` lists them in the order of their years.

## Files

| File | What | Who |
|---|---|---|
| `src/story/tale.js` | the rules: scenes, found things, choices, two pages together. No DOM, no three.js | controller |
| `src/story/lastCircus.js` | the first story: only words and what follows what | controller |
| `src/story/flight.js` | flying after the sparks | controller |
| `src/story/index.js`, `story.css` | the page: goes in and out, camera, words, buttons | controller |
| `src/story/places/` `terrace.js`, `skyroad.js`, `circus.js`, `oldcity.js` | the places and the flying car | look session |
| `src/story/places/` `heights.js`, `flyer.js` | what the floating city is made of (sky, sea of clouds, towers, lights) and Zoya's car | look session |
| `src/story/holo/` `light.js`, `animals.js`, `phone.js` | what holograms look like, the animals, the phone in the hand | Hair session |

Everything is fetched only when a story is opened (`import()`), so the first download stays as it is.

## How two play

One page leads and alone says how far the story is; the other sends what it found and wants until it is heard. Each reads at its own speed, and the next
scene waits until both have read to the end (the other one says so with every message, `read`), 60 seconds at most. The one who was asked plays nothing until the first message says which story it is. A choice counts when both want the same. If they
want different things they have 45 seconds to talk, then a coin decides; if only one answers, that counts after 60. If one leaves, the other goes on alone. The flight: both lean, and
the car does what both together want. One cannot fail; a missed spark comes again.

One asks the other along from their chat in *Friends* (*Play a story*); the invitation carries the code of a room for two (`talk.js`, `storyInvitation`) and has a button for three hours.
While waiting one can start alone. Who invited leads and stands at `me`, the other one at `them`. They can write to each other under the card. The way in alone is *Story* in the World.

`cast.js` brings the animals and the phone on. A line of the story may carry a `cue` (`line(text, when, 'hears')`); the scene in `cast.js` waits for it. The phone rings at the cue `ring`, is open while
somebody speaks to us, and is away otherwise and in the car. A place may give `spots.run`: the points Noor runs along in the scene *free*.

`sound.js`: quiet music for each scene (`musicFor`, `notesOf`) from plain tones, like the car's radio, and short sounds for sparks, lamps, the phone, the radio and what answers. No sound file.
*Sound on / Sound off* at the top is kept in the browser (`story-sound`). Everything one hears is also in the words.

## What a place gives

A function like those in `src/places/index.js`: `(options) => { group, background, fog, light, update(dt), dispose() }`, and besides:

- `spots`: `me`, `them`: `[x, z, yaw]` where the two stand; `eye`: `[x, y, z]` and `at`: `[x, y, z]`, the camera and what it looks at, for a phone held upright and good on a laptop too;
  one `[x, y, z]` for each id of the scene's task (middle of the thing one presses); animals: `[x, y, z, yaw]`.
- `when(scene, picks)`: a scene of the story has begun here (names in `lastCircus.js`); the place sets its light and what is there. Also called for the first one.
- `lit(id)`: this thing was found or lit: it glows, burns, comes on. It stays so until the next `when`.

| Place | Scenes | Spots besides | What it is |
|---|---|---|---|
| `terrace` | call, free | `lion` | a terrace of the floating city at night: towers with lit windows, clouds below, room for a car. In `free` Noor runs over the roofs: `run`: a list of `[x, y, z]` |
| `skyroad` | crossing, flight | | the flying car from behind, the two in it, clouds, towers far and near. `fly(at, ahead)` each frame: `at` { s, x, y, lean, rise } and `ahead` [{ k, s, x, y }] from `flight.js`; x to the right and y up in metres; the car's middle is at (x, y, 0) and it is turned by `tiltOf(at)`. `when` with `picks.way`: `storm` (rain, far lightning, no flashing) or `towers`. `seats`: { me, them } `[x, y, z, yaw]` |
| `circus` | ring, news, home | `paw`, `ticket`, `radio`, `lion`, `whale`, `elephants` (3) | a ring with a floor of dark glass under a tent of light; the empty place in the middle; in `news` one sees the small golden light far below |
| `oldcity` | below, noor, light, answer | `l1` … `l4`, `lion`, `eyes` | a street that has been empty for sixty years: plants on the walls, one parked car, a bus stop, fog. The street lamps come on with `lit`. In `light` all lamps down the street wake up one after the other and a window opens; in `answer` two eyes that reflect light at the end of the street |

Not heavier than the rooftop is now (triangles, draw calls), calm mode (`reducedMotion`) without fast movement, nothing downloaded, no package.

A place may also give `cue(name)`, called when a line's cue comes; `spots.seats`: then the two sit; `spots.round`: the way a real lion runs on the terrace; `spots.beside`, `spots.far`: where Noor lies
down at dawn, and where the two lions go. *Leave* goes back to where the story was opened: the World, or Home (`onOut`).

## What a hologram gives

- `light.js`: `holoMaterial({ colour, strength })`: see-through light with fine lines, brighter at the edges, drawn after the solid things; `mood` 0 … 1 from strong to going out. One look
  for all: warm gold for Noor, pale ivory and blue for the others. Works with *Stylized* too. No flicker faster than twice a second.
- `animals.js`: `createHoloAnimal(kind)`, kind: `lion`, `elephant`, `whale`: `{ object3d, update(dt), walk(on), look([x, y, z] | null), light(0 … 1), solid(0 … 1), dispose() }`. Feet (the whale: its middle) at 0,
  size as in nature, front along +z. It breathes, turns its head and ears; `walk` moves the legs, not the place. `solid` makes the lion real, for the end *light*. Shapes grown up and true to
  nature, not toys.
- `phone.js`: `createHoloPhone(avatar)`: `{ ring(), open(), close(), update(dt), dispose() }`: a thin glass phone in the avatar's hand, a soft light when it rings, and when open a pane of light
  over it. The words on the pane are the page's (`.story-phone`), so that they can be read.

More than was asked, for the places: the lion has `lie(on)` and `listen(on)` (the elephant listens too: she spreads her ears); `speed` is how many metres a second the place moves an animal while it
walks, or its paws slide; `light(n, true)` and `solid(n, true)` at once. `createHoloAnimal(kind, { calm: true })` and `createHoloPhone(avatar, { calm: true })` for calm mode. An animal is made when it is first
asked for (the lion about 0.4 to 1.8 seconds on the laptop, the others 0.2 to 0.8), a second one of the same kind is there at once: make them while the screen is dark. `phone.update(dt)` goes after `avatar.update(dt)`.
The arm belongs to the phone through `avatar.setCarry` (avatar/index.js); `dispose()` gives it back.

## A scene one plays

*The Last Circus*, scene `noor`, is played instead of read (since 30 December): nothing is told that one could do, see or hear. The scene has no `says` but `heard`: the few words of
Zoya, which pass by themselves, the hints, and `seen`, a sentence for whoever hears the page instead of seeing it. The rules are in `meeting.js` (no DOM, no three.js; `test/meeting.test.js`).

- **He comes.** Noor walks out of the dark while the picture is pulled slowly or not at all; pulled fast (half its width in a second, or an arrow key held) he backs off up to 2.4 m
  and comes again. After 40 seconds he shies less, after 60 not at all, so everybody meets him. His light gets weaker over 100 seconds, to two fifths, and stays there: no time limit.
- **What becomes of him** is done, not picked from a list: four things show by themselves that they can be used, and Noor glances at them. Each is pressed and held for about a second; let go before, it goes back.
  `light`: the lamp in the hand is held out. `call`: the whistle goes to the lips, then one blows into the microphone. `free`: one steps aside, and paw prints light up past us. `home`: Zoya's car opens and lays down a way of light.
  At the end each is a `tale.vote`, so ends, ways and the rules for two are the same as with buttons. For two, a thing the other one holds shows itself too, with their name.
- **Hints** come only after 8 seconds of nothing, after a tap that was too short, or when he has shied twice.
- **Without holding or a microphone**: *Choose with buttons* shows the plain buttons. By keys: Tab to a thing, hold Enter or the space bar.
- **Nothing lies over the things**: what is said, the hints and the last lines of the chat are above, under the title; *Choose with buttons* is in the lower corner. While two disagree, the hint for the whistle is shown together with the countdown.
- **A hold lasts until the finger or the mouse button is lifted**, also when the page loses the focus. By keys it ends with the focus.
- **Stepping aside**: each to their own side, out of his way. On a narrow picture the camera goes along, and turns less far, so that we and Noor both stay in it.
- **The microphone** (`ears.js`) is asked for only when the whistle is at the lips, without the browser's noise filters (they take a breath for noise). Only its loudness is looked at; nothing is recorded, kept or sent, and it is switched off
  as soon as one has blown, after 9 seconds, or when one leaves. Refused or not there: the whistle is simply held longer. A page that is not on https or this computer has no microphone at all.

`holo/keepsake.js` is the lamp or the whistle in the right hand (it gives the hand to the phone when that rings), `places/meetingPlace.js` the car and the trail. *The Last Roar* has its own scene `noor`, still read.

## Trying one scene

While developing: `/?story=noor&take=lamp` opens that scene after these choices (`take`, `way`, `fate`). A place that is not built yet is `places/standIn.js`.

## Adding a story

A file like `lastCircus.js`, added to `stories.js`. `test/chapters.test.js` walks every way through the new ones (`test/story.test.js` the first): each must end, each scene and each end must be reached, no line longer than 130 letters.
