# Realistic or Stylized

The brush button at the side of the stage (and the two pictures under **Look** in the Character panel, made by `tools/make-pictures.mjs`) changes how the avatar is drawn. Typing or saying "stylized" or "realistic" to the avatar does the same (undo does not take it back; say the other word). The choice is kept in this browser (`avatarDrawing` in localStorage).

It is not another body. (The old cartoon figure, `styled` in the code, cannot be picked any more; only older Friends cards still show it.) The look works on every body.

## How it works

One avatar, two ways of drawing it (`frontend/src/avatar/drawing.js`). No second model, no extra files, no packages.

- Every lit material of an avatar gets a few more shader lines, switched on by one number. Changing the look sets that number, so nothing is loaded, built or compiled for the materials then.
  With the number at 0 the lines are skipped and the picture is the realistic one.
- **Light:** the light three.js worked out (lamps, room, shadows, the mood's light) is turned into three soft steps, with warm shade.
- **Skin and cloth:** the picture is averaged with what is around it that has about the same colour, so pores, blotches and small folds go while brows, lips, seams and prints keep their edge. Fine relief is off.
- **Eyes:** a little brighter, with one round glint on a photo's iris. **Hair:** strands differ less, the shine is one clean band.
- **Studio:** the lamps are warmer with more light in the shade (`LOOK_LAMPS` in `studio.js`), and the backdrop is a warm plum (`BACKDROP` in `stage.js`). The mood's light builds on whichever lamps are set.
- **Black hair and thin beards:** black hair gets a light of its own where its locks shine, in the hair's tint, or it would be one flat shape. When the studio light or the hair's shine (`surface.js`) changes, look at black hair again: too much shine everywhere makes it one even grey. Dark hair without silky strands (her tied-back hair, short, curly and afro) gets a painted patch or band on the side of the lamp instead (`darkHairShine` in `surface.js`, run through `calm`); on tied-back hair it lies in streaks along the strands and fades towards the tip of the tail. A thin beard is a soft shade: its few single hairs looked like specks. In Realistic its hairs are drawn, but faintly (`hairFuzz.js`), for the same reason; a full beard is drawn as before.
- **Outline:** each solid mesh is drawn once more, a little larger and seen from inside, in dark brown. It shares geometry, bones and face shapes, so it follows every movement.
  Its width follows the distance: about one and a half pixels. Hair darkens at its own edge instead; glasses and jewellery have none.
- The points of the face are never moved for the look, so the likeness is the avatar's own.

It hangs on the scene (`scene.onBeforeRender`), so whatever draws the scene has the look: the stage, recordings, the share card, saved-avatar pictures, the conversation and live rooms.
The avatars on dating cards are drawn in a scene of their own (`dating/portrait.js`), which takes the look from the stage; its kept pictures are made again for the other look.
In a live room each person's own setting decides how **everyone** is drawn on **their** screen; it is not sent to the others.

A new material on an avatar needs nothing. Hair, eyes, and shapes that are cut out in the shader say so in `material.userData.cartoon` (see `addCartoon`).

Where a surface folds into itself (an open collar, a lapel, the corner of his jaw) the line would double or show its brown inside. Those vertices carry `noInk = 1` and get no line.

## Several people at once (`avatar/unseen.js`)

For both looks, and only for the one picture being drawn:

- Who stands outside the shadow's picture (3.2 m round the middle) is not drawn into it, and who is behind the camera is not drawn at all. Not one pixel changes.
- From 6.5 m on (as seen through the stage's lens; back below 6 m) hair has half its strands and a third of their steps: about a sixth of the triangles.
- In Stylized, someone from 5.4 m on (back below 5.1 m; one's own avatar on the square is at 4.7 m) has a dark edge in the shader in place of the outline mesh, and no smoothing.

Measured on the owner's laptop, 1920x1080, six people, four of them far away, the variants taking turns picture by picture (median of 116, other programs running):

| | before | now |
| --- | --- | --- |
| Realistic, different hair styles | 29.1 ms, 2.68 million triangles | 25.6 ms, 1.48 million |
| Stylized, different hair styles | 31.6 ms, 2.73 million | 27.0 ms, 1.50 million |
| Realistic, short hair and ponytails | 19.8 ms, 0.60 million | 19.1 ms, 0.31 million |
| Stylized, short hair and ponytails | 22.1 ms, 0.64 million | 20.3 ms, 0.33 million |

## Limits

- A photo-real 3D head from a video (docs/HEAD_3D.md) and the talking photo are pictures, not lit surfaces: they look the same in both.
- The skin smoothing reads the picture 17 times per pixel and the outline draws the solid meshes again, so Stylized costs more than Realistic. On the owner's laptop at 1920x1080 the first version took 13.8 ms a picture for the body (Realistic 13.1) and 22.1 ms close to the face (19.4).
