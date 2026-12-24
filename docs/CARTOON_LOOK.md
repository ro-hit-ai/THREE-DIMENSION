# Realistic or Stylized

The brush button at the side of the stage (and **Realistic look / Stylized look** in the Character panel) changes how the avatar is drawn. Typing or saying "stylized" or "realistic" to the avatar does the same (undo does not take it back; say the other word). The choice is kept in this browser (`avatarDrawing` in localStorage).

This is not the **Cartoon** character in the Character panel (called Stylised before, `styled` in the code): that is another body, built in code. The look works on every body.

## How it works

One avatar, two ways of drawing it (`frontend/src/avatar/drawing.js`). No second model, no extra files, no packages.

- Every lit material of an avatar gets a few more shader lines, switched on by one number. Changing the look sets that number, so nothing is loaded, built or compiled for the materials then.
  With the number at 0 the lines are skipped and the picture is the realistic one.
- **Light:** the light three.js worked out (lamps, room, shadows, the mood's light) is turned into three soft steps, with warm shade.
- **Skin and cloth:** the picture is averaged with what is around it that has about the same colour, so pores, blotches and small folds go while brows, lips, seams and prints keep their edge. Fine relief is off.
- **Eyes:** a little brighter, with one round glint on a photo's iris. **Hair:** strands differ less, the shine is one clean band.
- **Studio:** the lamps are warmer with more light in the shade (`LOOK_LAMPS` in `studio.js`), and the backdrop is a warm plum (`BACKDROP` in `stage.js`). The mood's light builds on whichever lamps are set.
- **Black hair and thin beards:** black hair gets a soft light on its locks, or it would be one flat shape. A thin beard is a soft shade: its few single hairs looked like specks.
- **Outline:** each solid mesh is drawn once more, a little larger and seen from inside, in dark brown. It shares geometry, bones and face shapes, so it follows every movement.
  Its width follows the distance: about one and a half pixels. Hair darkens at its own edge instead; glasses and jewellery have none.
- The points of the face are never moved for the look, so the likeness is the avatar's own.

It hangs on the scene (`scene.onBeforeRender`), so whatever draws the scene has the look: the stage, recordings, the share card, saved-avatar pictures, the conversation and live rooms.
The avatars on dating cards are drawn in a scene of their own (`dating/portrait.js`), which takes the look from the stage; its kept pictures are made again for the other look.
In a live room each person's own setting decides how **everyone** is drawn on **their** screen; it is not sent to the others.

A new material on an avatar needs nothing. Hair, eyes, and shapes that are cut out in the shader say so in `material.userData.cartoon` (see `addCartoon`).

## Limits

- A photo-real 3D head from a video (docs/HEAD_3D.md) and the talking photo are pictures, not lit surfaces: they look the same in both.
- The skin smoothing reads the picture 17 times per pixel and the outline draws the solid meshes again, so Stylized costs more than Realistic. On the owner's laptop at 1920x1080 the first version took 13.8 ms a picture for the body (Realistic 13.1) and 22.1 ms close to the face (19.4).
