# Base mesh options: replacing the primitive-shape body

Research only, 2026-12-16. Nothing was installed and no model was saved to disk. No app code changed.

**How facts were checked**

- **Measured:** I read the file itself in memory (GLB headers, MakeHuman's text mesh and rig files, one 2 MB Rocketbox file).
- **Page:** stated on the project's own page or repo.
- **[NV]** not verified. **[EST]** my estimate.

I have not seen any of these models rendered, so nothing here is a judgement of looks.

## Recommendation

**Use a MakeHuman character (CC0), authored once with the free MPFB add-on in Blender and exported as one GLB.**

- It is the only option found with a CC0 licence, adjustable body and face shape, separate clothes and hair, and blink, jaw and viseme shapes.
- It loads with `GLTFLoader`, which is already in the project's copy of Three.js. **No new npm package.**
- Blender is an offline tool. The app never needs it, and it needs no account or payment.

**Runner-up: Microsoft Rocketbox (MIT).** Lighter (7,440 triangles) and has a separate face texture, but the body, clothes and identity are fixed.

## Comparison

| | MakeHuman / MPFB | Rocketbox | VRoid CC0 samples | Quaternius Universal Base |
|---|---|---|---|---|
| Style | Realistic, neutral | Realistic, about 2010s game quality [EST] | Anime | Stylised game |
| Licence | **CC0** | **MIT** | CC0 for samples D to G [NV at source] | **CC0** |
| Public portfolio | Yes | Yes, include the MIT notice | Yes, if CC0 is confirmed | Yes |
| Triangles | 26,756 body only; 83,686 in a full sample | **7,440 all in** | 40,792 in a similar VRoid sample | About 13,000 (page) |
| Blink and mouth shapes | **Yes**, 52 ARKit-style + visemes | **Yes**, 52 ARKit + 15 visemes | Yes | Not mentioned [NV] |
| Face UV | Part of one body sheet, rotated 90° | Own head texture | Own face texture, flat anime face | [NV] |
| Clothes and hair separate | **Yes** | No | Partly | Hair yes, clothes are another pack |
| Body and face adjustable | **Yes**, before export | No | Only in VRoid Studio | No |

## Our joints against each skeleton

| Ours | MakeHuman "game engine" rig | MakeHuman sample GLB, Mixamo-style | Rocketbox |
|---|---|---|---|
| `hips` | `pelvis` | `Hips` | `Bip01 Pelvis` |
| `spine` | `spine_01` (to `spine_03`) | `Spine` (to `Spine2`) | `Bip01 Spine` (to `Spine2`) |
| `neck` | `neck_01` | `Neck` | `Bip01 Neck` |
| `head` | `head` | `Head` | `Bip01 Head` |
| `shoulder_l` | `upperarm_l` | `LeftArm` | `Bip01 L UpperArm` |
| `elbow_l` | `lowerarm_l` | `LeftForeArm` | `Bip01 L Forearm` |
| `wrist_l` | `hand_l` | `LeftHand` | `Bip01 L Hand` |
| `hip_l` | `thigh_l` | `LeftUpLeg` | `Bip01 L Thigh` |
| `knee_l` | `calf_l` | `LeftLeg` | `Bip01 L Calf` |
| `ankle_l` | `foot_l` | `LeftFoot` | `Bip01 L Foot` |

The right side follows the same pattern. All 16 joints map in all three. One trap: our `shoulder` is the **upper arm**. In Mixamo-style rigs the bone called `LeftShoulder` is the collarbone.

VRoid's bone names also map (the sample uses Mixamo-style names). Quaternius says only "Humanoid rig"; bone names are [NV].

## The options in detail

### 1. MakeHuman base mesh, with MPFB (recommended)

**Licence and source.** github.com/makehumancommunity (`makehuman`, `mpfb2`).
- Base mesh, shape targets, rigs, weights, bundled clothes and textures: **CC0**. The mesh file's own header says it was released as CC0 in September 2020.
- The program code is AGPL (MakeHuman) or GPLv3 (MPFB). The project states that exported characters carry no code licence. We would ship only the exported GLB and copy no code.
- **Trap:** some asset packs are **CC-BY** and need credit: Hair 02 and 03, Shirts 02 and 03, Pants 02 and 03, Shoes 02 and 03, Suits 03 and others. Stay with the CC0 packs, or keep a credits list.

**Size (measured).**
- The body alone is 13,378 quads, or 26,756 triangles. Skin hidden under clothes can be removed.
- A ready-made CC0 sample exists: `mpfb.glb` in the TalkingHead project, 36.8 MB, 83,686 triangles, 67 bones. It is larger than we want. 43,110 of those triangles are only eyebrows and eyelashes, and about 19 MB is seven PNG textures.
- Our target: **about 40,000 triangles and 3 to 8 MB [EST]**, with simpler brows and lashes, JPEG or WebP textures of 1K to 2K, and only the morphs we use.

**Skeleton (measured).** Several rigs are included. "Game engine" has 53 bones with the names above. The Mixamo-style one has 52. Neither has jaw or eye bones, so face movement comes from morphs.

**Face shapes (measured in the sample GLB).** 66 on the body mesh, including `eyeBlinkLeft`, `eyeBlinkRight`, `jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthStretchLeft/Right` and 14 visemes. Teeth, tongue, brows and lashes have matching shapes. They come from two small packs that the MakeHuman site lists as CC0: Faceunits 01 (0.26 MB) and Visemes 02 (0.13 MB).

**Face UV (measured).** The whole body shares one UV sheet.
- The head is one connected island: U 0.641 to 0.994, V 0.149 to 0.818.
- The front of the face is only about **U 0.76 to 0.98, V 0.36 to 0.60**.
- **It is rotated 90°:** U runs from forehead (0.777) to chin (0.942), and V runs across the face. The centre line is V = 0.483, and the cheeks are evenly spaced either side.
- On a 2048 texture the face gets about 460 x 490 pixels, close to our existing 512 x 512 photo crop.
- The face has no seam through the middle. The inside of the mouth and the eye sockets are separate islands or folded parts.

**Clothes and hair.** Separate meshes that follow the same skeleton, so they can be swapped.

**What we would have to download**, after your approval:

| Item | Size |
|---|---|
| Blender, portable zip (5.2.6, or 4.5.9 LTS) | 406 MB or 399 MB; about 1 to 1.5 GB unpacked [EST] |
| MPFB add-on 2.0.18 | 43.8 MB |
| MakeHuman system assets (eyes, teeth, hair, skins, basic clothes) | 281 MB |
| Faceunits 01 and Visemes 02 | 0.4 MB |
| Optional CC0 clothing packs | 20 to 79 MB each |
| **Total** | **about 730 MB, about 2 GB on D: unpacked [EST]** |

All of it fits on D:, which has 35.9 GB free. Blender's portable mode keeps its settings beside the program, so nothing large lands on C:.

**Main risk:** whether current Blender runs on this laptop's Intel UHD graphics and its older driver (27.20.100.9664) is **[NV]**.
**If it does not:** a script of ours can build the GLB straight from MakeHuman's CC0 text files: mesh 1.7 MB, rig 0.04 MB, weights 3.0 MB, shapes 0.4 MB. No Blender needed, but fitting clothes, hair and eyes then becomes our own work.

### 2. Microsoft Rocketbox

- **Licence:** MIT since the 2020 licence update. Keep the copyright notice. 115 characters. The repo is archived (last change October 2022), so no fixes will come. The licence covers copyright; whether the faces are based on real people is [NV].
- **Size (measured on Male_Adult_01):** 4,025 vertices, **7,440 triangles**. FBX 2.0 MB with face shapes. Textures are seven uncompressed TGA files, 92 MB in total, which must be converted.
- **Skeleton:** `Bip01` names, including jaw, eyelid and lip bones.
- **Face shapes:** 175, including `AK_09_EyeBlinkLeft`, `AK_10_EyeBlinkRight`, `AK_25_JawOpen` and 15 visemes.
- **Face UV:** the head has its own 2048 texture. Sampled points suggest the face is upright and centred, which is the easiest layout of all for our photo. Exact feature positions are [NV].
- **Clothes and hair:** clothes are part of the body mesh. Hair and lashes are cards with transparency on the same mesh.
- **Loading:** `FBXLoader` is in Three.js, but converting to GLB first is better.
- **Why not first:** you would be choosing the closest of 115 fixed people. Body shape, head shape and clothes cannot follow your photo.

### 3. VRoid / VRM sample models

- **Licence:** differs per model.
  - AvatarSample D to G are listed as CC0 by OpenGameArt and a mirror of VRoid's help page. **The official page blocked my access [NV].**
  - Samples A to C have their own conditions and are **not** CC0.
  - The VRM project's `Seed-san` uses the VRM Public License 1.0, not CC0.
- **Size:** the zips are 11 to 17 MB. I measured a different VRoid file, TalkingHead's sample: 40,792 triangles, 244 bones (mostly hair and skirt), 2.3 MB compressed.
- **Face shapes:** blink plus A, I, U, E, O mouth shapes.
- **Loading:** `GLTFLoader` treats a VRM as a GLB. The `@pixiv/three-vrm` package (MIT, 2.7 MB plus sub-packages) adds VRM features.
- **Why not:** the faces are anime. Large painted eyes and almost no nose do not suit a real photo.

### 4. Quaternius Universal Base Characters

- **Licence:** CC0, on both the author's site and itch.io.
- **Contents:** six characters in the full kit. The free download (122 MB) has two bodies and five hairstyles. The source version costs $19.99, so it is out.
- **Formats:** FBX and glTF.
- **Why not:** no face shapes are mentioned anywhere. Without them, blinking and lip sync would need our painted-face method again. Bone names and face UVs are [NV].

### 5. Also checked

| Option | Result |
|---|---|
| Grab3D "Woman / Man Base Mesh" | CC0, but AI-generated. The woman's rigged GLB has **300,000 triangles and no face shapes** (measured), although its page advertises visemes |
| Blender Studio Human Base Meshes | CC0, 49 MB according to a third-party list. Sculpting bases; no rig or face shapes mentioned [NV] |
| ICT-FaceKit | MIT, very good face shapes, but a head only. Joining it to a body is a project of its own |
| Ready Player Me, Avaturn, AvatarSDK samples | Non-commercial terms, and hosted services. Out |

## How the photo face would map onto it

Today the photo is a 512 x 512 levelled crop with five landmarks, placed on a separate curved patch in front of the head. On the new mesh it becomes part of the skin:

1. **Prepare the mesh once.** Record where the mesh's eye centres, nose tip and mouth corners are. From the file, the eyes are 6.2 cm apart, at (±0.31, 7.28) in the mesh's units of 10 cm.
2. **Warp the photo.** Move and stretch it so its five landmarks land on the mesh's five, seen from the front. The backend crop and landmarks stay as they are.
3. **Bake it into the face's UV area.** Draw the head's triangles flat, at their UV positions, and colour each point from the warped photo. The 90° rotation takes care of itself, because every point is looked up by its 3D position.
4. **Use a separate face canvas.** Cover only the face area of the UV sheet with a 1024 x 1024 canvas, instead of repainting a whole body texture.
5. **Blend the edges.** Fade to the skin texture at the hairline, jaw and wherever the surface turns sideways, because a front photo smears there. Keep the existing colour matching, and tint the body skin to the measured tone.
6. **Leave the eyeballs to the model.** They are separate meshes. Tint the iris, and cut the photo's eyes out so they do not print on the eyelids.

**Blinking and lip sync**

| Today | On the mesh |
|---|---|
| `blink` 0 to 1 | `eyeBlinkLeft` + `eyeBlinkRight` |
| `open` 0 to 1 | `jawOpen`, plus a little `viseme_aa` |
| `widthFactor` below 1 | `mouthPucker` or `mouthFunnel` |
| `widthFactor` above 1 | `mouthStretchLeft` + `mouthStretchRight` |

The blink timer, the audio-clock lip sync and the talking beats do not change. Only the rig's `setExpression` does.

Two details need care. Closed eyelids have no photo pixels, so paint them with skin colour as we do now. And a smiling photo with visible teeth will look wrong when the mouth opens, so a closed-mouth photo works best.

**Gestures**

Gestures keep using our 16 joint names, but the new skeleton rests differently: arms out in an A-pose with bent elbows, where ours hang almost straight. An adapter stores each bone's rest rotation, turns it into our "limbs hang down" pose, and applies our rotations on top. Expect to retune:

- **`think`**, because the arm lengths differ (upper arm 23 cm against our 30 cm, before resizing), so the hand will miss the chin.
- **`success`**, because arms raised that high can pinch the skin at the shoulder.

**A project rule must change.** `CLAUDE.md` and `styled.test.js` require every rig to have the mannequin's exact joint positions. A real body cannot. I suggest: same joint names, same rest *directions*, its own positions. Gesture tests should then check results such as "hand near chin".

## What would be lost

| Today | With the mesh |
|---|---|
| Live sliders for face width, eye spacing and proportions | Fixed at export, unless we also export those shapes as morphs |
| Seven hairstyles and colours built in code | Only the hair we export. Recolouring still works |
| Clothing colours by material | Still possible by tinting, less freely |
| No asset files; everything is code | One GLB of 3 to 8 MB [EST] in git |
| Character rebuilt fully from the spec | Needs an export step in Blender for new shapes |
| Very light to draw | Heavier. Should be fine on this GPU, but not measured [EST] |
| Photo shown exactly as shot on a smooth patch | Photo bends with a real nose and lips. More lifelike, but misalignment is more visible |

**What does not improve:** likeness still depends on one front photo. The sides and back of the head are generic, and the head shape is only as close as we make it.

**Keep the current styled rig** as the fallback behind the same interface.

## Cost on this laptop

Not measured. My expectation for Intel UHD **[EST]**: about 40,000 triangles, one skeleton and 8 to 15 morphs is fine at 60 fps. Transparent hair at full screen and large textures are the likelier problems. Limits to hold:

- 45,000 triangles or fewer
- 10 materials or fewer
- 15 morphs or fewer
- 2K textures or smaller

## Suggested next steps (need your approval)

1. **Cheap test first:** download only `mpfb.glb` (36.8 MB, CC0) to `D:\avatar_tmp`. Load it on a separate test page and measure the frame rate, the gesture adapter, blinking and jaw. It is a woman with a ponytail and a casual outfit, so it tests the method, not your likeness.
2. If that works, download Blender, MPFB and the assets (about 730 MB), and author a body close to yours.
3. Then do the photo baking.

Step 1 answers the two largest unknowns, speed and gestures, before the larger download.

## Not verified

- How any model looks, and any frame rate on this laptop.
- Blender on this graphics driver.
- VRoid's official licence page.
- Quaternius bone names, face UVs and face shapes.
- Rocketbox beyond one of its 115 characters.
- The shape names inside the two MakeHuman face packs; I saw them only in the sample GLB.
- Whether every CC0 clothing item really belongs to its uploader. CC0 has no warranty, so prefer the MakeHuman system assets.
- I am not a lawyer; the licence notes are my reading.

## Sources

- MakeHuman: https://github.com/makehumancommunity/makehuman, https://github.com/makehumancommunity/mpfb2, https://static.makehumancommunity.org/assets/assetpacks.html
- MPFB add-on: https://extensions.blender.org/add-ons/mpfb/
- TalkingHead sample avatars and their licences: https://github.com/met4citizen/TalkingHead
- Rocketbox: https://github.com/microsoft/Microsoft-Rocketbox
- VRoid CC0 samples: https://opengameart.org/content/vroid-studio-cc0-models
- VRM samples: https://github.com/vrm-c/vrm-specification/tree/master/samples
- Quaternius: https://quaternius.com/packs/universalbasecharacters.html, https://quaternius.itch.io/universal-base-characters
- Grab3D mirror: https://harikishanbs88.github.io/woman-base-character/
- ICT-FaceKit: https://github.com/ICT-VGL/ICT-FaceKit
