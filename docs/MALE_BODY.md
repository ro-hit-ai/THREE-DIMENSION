# The realistic male body

**Route taken: Microsoft Rocketbox, character `Male_Adult_08`.** It is the default body now. The stylised body and the mannequin are still there as buttons.
The code-built body was not upgraded, because Rocketbox looks far better and is light: 7,364 triangles, against 83,686 for the MakeHuman sample in [MESH_TEST.md](MESH_TEST.md).

Of the 21 men in the library, 08 has the broadest shoulders and the clearest taper to the waist, a strong neck and jaw, short hair and neutral clothes.

## Check the speed yourself

```
cd D:\THREED\frontend
npx vite --config vite.meshtest.config.js
```

Open <http://localhost:5190/body-test.html> in Chrome. The frame rate is at the top left, the triangle count on the right. The counter cannot exceed the screen's refresh rate.
No frame rate is quoted here, because it was only run in an automated browser without a window.

## Source and licence

- Repository: https://github.com/microsoft/Microsoft-Rocketbox, commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9`, folder `Assets/Avatars/Adults/Male_Adult_08`.
- Licence: **MIT**, read in the repo's `LICENSE.md`. A copy is kept next to the model, which the licence requires: `frontend/public/models/male08/LICENSE.md`.
- The licence covers copyright. Whether the face is based on a real person is not stated.

Downloaded (43.9 MB, each file's hash matches GitHub's record):

| File | Bytes | SHA-256 |
|---|---|---|
| `Export/Male_Adult_08_facial.fbx` | 1,913,408 | `a736f359d8adb61436de72fd59ba0acac4b42d18751b22ac4d3e2b574d7a71e0` |
| `Textures/m014_head_color.tga` | 12,582,956 | `5d3723b8d6f6175b26adb1f2d46ade55b19630c2cee1bd2e43dbd293c6fa7d38` |
| `Textures/m014_body_color.tga` | 12,582,956 | `9b6cef05b86497ffca6f131842950341302fa170e5ce3de1c2446501be774b91` |
| `Textures/m014_opacity_color.tga` | 16,777,260 | `282684b09dd7e3b7b521387240855773f419a90c67ba58ff9ad478a7ec01cc93` |

The character's whole folder is 95.1 MB. The surface and shine maps were not needed.

## Conversion

Three.js can open the FBX directly, but the textures are uncompressed and there are 175 face shapes, so it is converted once. The result is 3.1 MB, in `frontend/public/models/male08`.

```
node tools/convert-rocketbox.mjs <Male_Adult_08_facial.fbx> public/models/male08/male08.glb        (from frontend)
..\backend\.venv\Scripts\python tools/convert-rocketbox-textures.py <folder with the tga files> public/models/male08
```

It uses only what the project already has. It keeps 9 face shapes, changes centimetres to metres, makes a mask of where skin is, and moves two pairs of bones:
Rocketbox hangs the thighs on the spine and the collar bones on the neck, so a nod would have moved the shoulders.

## How it fits the app

`src/avatar/maleRig.js` offers the same interface as the other bodies, so gestures, blinking and lip sync are the same code.

| Ours | Bone | Ours | Bone |
|---|---|---|---|
| hips | Bip01_Pelvis | spine | Bip01_Spine |
| neck | Bip01_Neck | head | Bip01_Head |
| shoulder_l / _r | Bip01_L / R_UpperArm | elbow_l / _r | Bip01_L / R_Forearm |
| wrist_l / _r | Bip01_L / R_Hand | hip_l / _r | Bip01_L / R_Thigh |
| knee_l / _r | Bip01_L / R_Calf | ankle_l / _r | Bip01_L / R_Foot |

- **Blink and mouth:** `AK_09/10_EyeBlink`, `AK_25_JawOpen`, pucker, funnel and stretch, renamed to the ARKit names.
- **Gestures:** wave, nod and success are the shared ones. "Think" has its own arm angles here; the shared ones folded this arm into the chest.
- **Skin tone:** changes head, neck, forearms and hands together.
- **Photo face:** drawn into a copy of the head texture, matched on five points.
  The eyes and lids stay the model's, so that a closed eye does not show the photo's open eye. Above the brows the model's forehead stays, because a fringe in the photo would print as a dark band.
- **Fixed as shipped:** hair, clothes, body shape. Only skin and height have controls.
- If the files cannot be loaded, the app shows the stylised body and says so.

## What is not perfect

- The photo changes colour, not shape: nose, jaw and eye shape stay the model's. Eye colour stays grey-green.
- Photo brows and the model's brows meet at the outer ends and may not line up exactly.
- With a very low fringe in the photo a thin line can remain above the brows.
- Very light skin tones look a little flat, because the texture's contrast is reduced to keep them from turning green.
- From behind and the side a few bluish flecks show in the hair at the crown.
- With the mouth open you see tongue but hardly any teeth.
- In "think" the hand is held just in front of the chin and does not touch it.
- "Oo" and "ee" differ less from "aa" than on a real face.

## The nose on the stylised body

With "Photo face" on, the modelled nose is now hidden, so there is no dot or second nose over the photo's. With it off, the nose is back.
Front and three-quarter look clean. **The side profile is flat**: the head is an egg, and nothing sticks out where the nose should be.

Suggestion, not added: raise the photo patch itself by 6 to 8 mm along the nose, fading to nothing at the nostrils and brow. The photo would stay in one piece, so nothing separate could show from the front;
from the side there would be a low ridge. A painted shadow would not help, because the outline is what is missing. The realistic body does not have the problem, since its nose is part of the head.

## Checks

- Run: 84 frontend tests (7 new for this body); production build; the whole app in an automated browser against a temporary backend with a **drawn** face: upload, build, photo face, all three bodies, speech, delete.
  No errors in the final runs. In one earlier run the browser lost its graphics memory and the head went black; the cause is unknown. The head is now repainted after that, tested by forcing it.
- Not checked: speed and look in a normal Chrome window, sound against mouth, any real photo, other browsers. Backend tests were not run, as no backend file changed.
