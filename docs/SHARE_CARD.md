# Share card

**Share card** in the top bar (on a phone the arrow button), or "make a card" in the line on the stage: a picture of the avatar to send to friends. Code: `frontend/src/card/`.

- **Designs**: *Cover* (the name in large letters behind the head), *Collector card* (with what is worn), *Polaroid* (with the backdrop the avatar stands in), *Sticker* (cut out with a white edge, see-through around it, 1024 x 1024).
- **Sizes**: post 1080 x 1350, story 1080 x 1920, square 1080 x 1080. PNG.
- **Six poses** (`shot.js`): a gesture stopped at a good moment, with a friendly face unless a mood was chosen, and open eyes.
- **With a pet** (docs/PETS.md) it is on the card too, unless its box is not ticked.
- **Save picture**, **Copy**, and **Share…** where the browser can share files (phones mostly). Nothing is sent before the person does so. The choices, name and line are kept in this browser.
- With a **photo face** the window says that the card shows a face made from the photo.
- Not during a recording, a presentation or two avatars talking: the button then says why.

## How the avatar is cut out

It is drawn twice between two frames, on black and on white (`takeShot`, `stage.picture`). A pixel that is the same on both is solid; the more it differs, the more one sees through it (`cutOut`). So single hairs and thin cloth keep their soft edges. The camera stands 5.2 m away, as with a portrait lens. The pose is made and undone in the same step, so the stage never shows it.

Fonts are the computer's own, so letters look a little different from one computer to another.

## Not checked

A real phone's share window, and other browsers than Chrome.
