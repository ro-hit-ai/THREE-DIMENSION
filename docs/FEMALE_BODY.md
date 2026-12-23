# The realistic female body

Microsoft Rocketbox, character `Female_Adult_01`, under Character > Female. Chosen by the owner from the library's women: uncovered forehead, hair tied back,
no jewellery, plain shirt and jeans, so that photo face and dress-up have the best chance of fitting later. 8,732 triangles, 3.4 MB in the app.

## What works and what does not

| Works | Not yet |
|---|---|
| All gestures and dances, blinking, gaze, lip sync, recording | |
| The face from a photo, shaped by the 3D face model or the measured outline | Face shape sliders, ears from the photo |
| Skin tone, colour cast, hair colour, height | Hair styles (also hair from the photo), facial hair |
| A female voice when she is on the stage; a natural one (Kristin) when it is installed (see [SPEECH.md](SPEECH.md)) | Dress up (its button is off while she is shown) |

With a photo loaded she takes its face, skin and hair colour; her hair stays tied back. For long hair, hair from the photo and Dress up today, use Male with Shape: Woman ([WOMAN_SHAPE.md](WOMAN_SHAPE.md)). Untouched standard hair is her own blonde; a colour picked on the man stays when switching.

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
```

The general mask finds skin by colour and took her blonde hair and pink shirt for skin. `make-female-mask.py` outlines the hair by hand and tells skin from pink.

## How it fits the app

`src/avatar/femaleRig.js` has the same interface as `maleRig.js` and shares joints, gestures, blinking, gaze and mouth shapes with it. It is a file of its own because
`maleRig.js` is measured on the man: his five face points, outline, hairline, hair styles and clothes. For the photo face hers were measured (below); for hair styles and dress-up that is still to be done.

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
- **Known limits:** two of the made-up faces got a crease between the brows and untidy upper lids. The man shows the same with the same faces, so it is in the shared code; the cause was not looked for.
  With very dark, shiny skin (a render) the landmark model read the face badly, and the likeness suffered on both bodies; the same face in a lighter skin came out as close on her as on him. Long hair or a fringe in the photo is not shown.
- **Checked** with computer-made faces only (her own, two made by the face model, the man's, a drawn one). Not checked: photos of real people, the side photo, graphics other than the software renderer.
