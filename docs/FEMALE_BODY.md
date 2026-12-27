# The realistic female body

Microsoft Rocketbox, character `Female_Adult_01`, under Character > Female. Chosen by the owner from the library's women: uncovered forehead, hair tied back,
no jewellery, plain shirt and jeans, so that photo face and dress-up have the best chance of fitting later. 8,732 triangles, 3.4 MB in the app.

## What works and what does not

| Works | Not yet |
|---|---|
| All gestures and dances, blinking, gaze, lip sync, recording | |
| The face from a photo, shaped by the 3D face model or the measured outline | Face shape sliders, ears from the photo |
| Skin tone, colour cast, hair colour, height | Hair from the photo, the man's short styles, facial hair |
| Hair styles: her own (tied back), long, long and wavy, a bob, curly, an afro | Built hair does not follow a face that the photo reshapes |
| Dress up: clothes, colours and patterns of her shirt, jeans and shoes, hats, glasses, jewellery | Glasses from the photo |
| A female voice when she is on the stage; a natural one (Kristin) when it is installed (see [SPEECH.md](SPEECH.md)) | |

With a photo loaded she takes its face, skin and hair colour; her hair stays as chosen. Hair from the photo works on Male with Shape: Woman ([WOMAN_SHAPE.md](WOMAN_SHAPE.md)). Untouched standard hair is her own blonde; a colour picked on the man stays when switching.

## Source and licence

- Repository: https://github.com/microsoft/Microsoft-Rocketbox, commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9`, folder `Assets/Avatars/Adults/Female_Adult_01`.
- Licence: **MIT**; a copy is next to the model (`frontend/public/models/female01/LICENSE.md`). It covers copyright; whether the face is based on a real person is not stated.

Downloaded (44.2 MB, each file's hash matches GitHub's record):

| File | Bytes | SHA-256 |
|---|---|---|
| `Export/Female_Adult_01_facial.fbx` | 2,226,864 | `2e6ba71fb83a6899e3d4dd35da07fb5b078eef0c4d593f73d70cfc05dc4644cb` |
| `Textures/f001_body_color.tga` | 12,582,956 | `c038b01c5d05831c3f4e8c6daa18394e8a4851372acd3fcbdf30e7ee53c56cae` |
| `Textures/f001_head_color.tga` | 12,582,956 | `0d3153c59c54908d5f5194ffe3a7d882351f0dd74f9ef44ab3a2f164a3bf9d8e` |
| `Textures/f001_opacity_color.tga` | 16,777,260 | `12c9c366814e665687fe64056421213686b50a972a5ad47295f247d6a8ff7369` |

## Conversion

From `frontend`, with the four files in one folder:

```bash
node tools/convert-rocketbox.mjs <folder>/Female_Adult_01_facial.fbx public/models/female01/female01.glb
../backend/.venv/bin/python tools/convert-rocketbox-textures.py <folder> public/models/female01
../backend/.venv/bin/python tools/make-female-mask.py <folder> public/models/female01      # after the line above: it replaces the mask
../backend/.venv/bin/python -c "from PIL import Image; [Image.open(f'public/models/female01/{n}.jpg').save(f'public/models/female01/{n}.webp', quality=82, method=6) for n in ('head', 'body')]"  # half the size; then delete the two jpg
```

The general mask finds skin by colour and took her blonde hair and pink shirt for skin. `make-female-mask.py` outlines the hair by hand and tells skin from pink.

## How it fits the app

`src/avatar/femaleRig.js` has the same interface as `maleRig.js` and shares joints, gestures, blinking, gaze and mouth shapes with it. It is a file of its own because
`maleRig.js` is measured on the man: his five face points, outline, hairline, hair styles and clothes. For the photo face hers were measured (below); hair styles and Dress up are hung on her bones (below).

- She stands 5.5 cm further forward than shipped, so the camera turns around her head.
- The face view looks 4 % lower than for the man (`viewScale` in `index.js`).
- If her files cannot be loaded, the stylised body is shown, as with the man.

## Photo face

`src/avatar/femaleFace.js`. All of the photo face (painting, shaders, outline fit, face model) is written in the man's measures. Her head comes from the same family:
the eyeballs have the same place in the head picture, and after scaling by the distance between the eyes her mouth and chin lie within a few millimetres of his. So her
vertices are brought into his measures (`toMale`), the same code runs, and what it moves is brought back. The man's own result did not change (pictures before and after: no pixel differs).

Her own numbers there come from the landmark model (docs/FACE_OVAL.md) reading seven renders of each head: 0.6, 0.9 and 1.4 m away, 7 degrees to each side, 6 degrees from above
and below. The man's reading came out as published in `faceModel.js` (0.06 apart on average), so hers can be trusted; the difference between the two was added to his numbers.
Take the readings again when the landmark model, `FIT` in `faceModel.js` or her head changes.

- **3D face model:** its shapes exist on the man's vertices. `public/models/female01/face-map.bin` says where each of her vertices lies on his head
  (`node tools/make-female-face-map.mjs`, from the two models in the repository, no download).
- **Hair:** it is painted on her head, so the photo ends at her hairline, and that hair gets no pores or skin shine.
- **Known limits:** With very dark, shiny skin (a render) the landmark model read the face badly, and the likeness suffered on both bodies; the same face in a lighter skin came out as close on her as on him. Long hair or a fringe in the photo is not shown.
- **Checked** with computer-made faces only (her own, two made by the face model, the man's, a drawn one). Not checked: photos of real people, the side photo, graphics other than the software renderer.

## Hair styles and Dress up

`src/avatar/womanFit.js`. The same bones run through both bodies (the 80 of Rocketbox's biped). The hair styles (`hairStyles.js`) and Dress up (`outfit.js`, `cloth.js`) are
built in the man's rest pose and hung on her bones as if they were his: a point at p in his pose shows at her bone x his bone^-1 x p. His bones' rest places are in
`src/avatar/maleBones.js` (`node tools/measure-male-bones.mjs`). Moved into his pose the same way, her head is his within about a centimetre (top, width, the ear and
the nose within 3 to 8 mm), so hats, a hood and the hair's top fit without changes.

- **Her body in his pose:** what has to fit her own surface (a collar, a skirt round the hips, a necklace on the chest, bangles) is measured on her body and head moved into
  his pose (`inMan`), built there, and brought back by her bones. Garments that follow the skin are made from her own vertices.
- **Long hair:** it lies on her front and back as measured on her body in his pose (`src/avatar/herBody.js`, `python3 tools/measure-her-body.py`; figure `her` in `hairHang.js`).
  In a count of about 14,000 points of long hair below the head, 16 (0.1 %) dipped into her, at the sides of the chest. The ponytail of her own head (two pieces of the head mesh,
  320 triangles) and her loose strands are taken out while built hair is on; her lashes stay.
- **Long hair over clothes made as cloth** (`src/avatar/hairOver.js`, on him and on her): where a garment is, `long` and `longwavy` lie on it instead of running through it, lean out above a hood or a collar, and move with the bones of the cloth under them. Worked out when the garment is put on (about 0.1 s); without the garment the hair is as built. The drawn clothes and the cape do not have this.
- **Her own ponytail** (`src/avatar/hairTail.js`): strands in 19 locks round a solid core, on her head's bone, in place of the two painted sheets (which stay hidden; only the black tie of
  the head mesh is still drawn). About 560 fine hairs soften the hairline painted on her head; with a photo they are off, for a photo brings its own hairline.
- **Curly and afro** (`curls.js`, `HER_CURLS`): the same coils as on the man, in shapes of her own (`curly-her`, `afro-her`; their hairline is in `hairStyles.js`): they start lower, at the nape and close round the ears, and cover the ears and the back of the neck. With his hairline they looked like a cap over short sides. Her own tail leaves a gap at the back of her head, so between the curls the scalp cap stays visible there.
- **Locks** (`herHair.js`): loose hair is combed into 24 to 26 locks a side. Strands of a lock draw together towards the tips, and each lock has its own length, depth, wave and tone; the layers beside the face end higher,
  the hairs at the hairline are finer, and 420 single hairs stand a little off the rest. No wave or loose hair may swing in front of an eye. The strands that hang underneath are not drawn together, so no gap opens at the back.
- **Her clothes:** her picture is laid out otherwise than his, so shirt, jeans and shoes are told apart by their colour (pink, blue, nearly black) and by the bones a point moves with.
  Their brightness in the picture (0.27 and 0.06, linear) keeps the folds. Under a skirt her legs are not drawn in: her jeans are narrow already.
- **Glasses:** her eyes sit 9 mm lower on the head than his, so the glasses are moved down by that.
- **Edge at the face:** the hair beside the forehead goes out in a round arch before it falls (`arch`), over fine short hairs at the hairline, and some 126 loose single hairs (`wisps`) hang beside the face. Her curls
  start in an arched line too (a `recede` below 0 fills the corners of the forehead) and their fringe ends at uneven heights (`fringe`).
- **Short hair on the scalp:** under built hair the man's scalp fuzz is drawn on her head moved into his measures, and her hair gathered at the back (up to 2 cm off his skull)
  is laid down by a shape of the head (`underHair`). The top of the long styles looks as smooth on her as on the man.
- **Known limits:** a jacket's hem is a little ragged at the back where it meets a skirt; bare legs under a skirt keep the shape of her jeans.
- **Checked** with tests (`test/womanfit.test.js`) and renders (`tools/render-shots.mjs`, `her-*`; drawn faces only). Not checked: photos of real people, moving with every
  gesture (only the rest pose was measured), graphics other than the software renderer.
