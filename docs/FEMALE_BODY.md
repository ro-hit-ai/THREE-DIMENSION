# The realistic female body

Microsoft Rocketbox, character `Female_Adult_01`, under Character > Female. Chosen by the owner from the library's women: uncovered forehead, hair tied back,
no jewellery, plain shirt and jeans, so that photo face and dress-up have the best chance of fitting later. 8,732 triangles, 3.4 MB in the app.

## What works and what does not

| Works | Not yet |
|---|---|
| All gestures and dances, blinking, gaze, lip sync, recording | Photo face, face shape sliders |
| Skin tone, hair colour, height | Hair styles, facial hair |
| A female voice when she is on the stage (see [SPEECH.md](SPEECH.md)) | Dress up (its button is off while she is shown) |

With a photo loaded she takes its skin and hair colour, not the face. For a woman with her photo face, hair from the photo and Dress up today, use Male with Shape: Woman ([WOMAN_SHAPE.md](WOMAN_SHAPE.md)). Untouched standard hair is her own blonde; a colour picked on the man stays when switching.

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
`maleRig.js` is measured on the man: his five face points, outline, hairline, hair styles and clothes. For photo face and dress-up those have to be measured on her.

- She stands 5.5 cm further forward than shipped, so the camera turns around her head.
- The face view looks 4 % lower than for the man (`viewScale` in `index.js`).
- If her files cannot be loaded, the stylised body is shown, as with the man.
