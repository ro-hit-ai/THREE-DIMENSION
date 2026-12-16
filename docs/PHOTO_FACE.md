# M2 part 2: photo on the face

## Backend (`backend/app/texture.py`)
`build_face_texture(image, face)` from the stored photo and the face box + 5 landmarks:
1. Rotate about the midpoint of the eyes so the eye line is level (`leveling_matrix`; tested with known tilted landmarks and
   with dots drawn at the eyes that must end up level at the returned fractions).
2. Crop a square: side = 2.9 x eye distance, eyes 42% from the top, **clamped inside the image** (shifted, and shrunk if the
   photo is smaller than the crop; a note says so).
3. Resize to 512 x 512. Colours outside the photo are filled by replication, so there is no dark fringe.
4. Alpha: 1 over the face, smooth fall-off to 0 at a face-shaped ellipse (centre 0.5/0.49, half size 0.40 x 0.49 of the
   square, fully faded by the ellipse, opaque inside 72% of it), and 0 where rotation left no photo.
5. Returns the right eye, left eye, nose, mouth corners and mouth centre as fractions of the texture size.

Files and routes (the PNG is a private derived file at `storage/avatars/<id>/face_texture.png`, git-ignored, removed with the avatar):

| Route | Behaviour |
| --- | --- |
| `POST /api/avatars/{id}/face-texture` | build or rebuild; returns landmarks, rotation, crop size, notes |
| `GET /api/avatars/{id}/face-texture` | the PNG (RGBA, `Cache-Control: private, no-store`); 404 if none |
| `GET /api/avatars/{id}/face-texture/info` | the same metadata |

Image contents are never logged.

## Frontend (`frontend/src/avatar/facePatch.js`, `styledRig.js`)
- The patch is a 40 x 40 grid mesh placed **on the skull ellipsoid by angles**: longitude = (u - eyeMid) x kPhi and
  latitude = thetaEye + (v - eyeV) x kTheta, with kPhi/kTheta chosen so the photo's eyes land on the character's eyes
  and the photo's mouth on the character's mouth. Angle mapping (instead of flat projection) avoids smearing the photo
  where the head turns away. The patch sits 1.2 mm outside the skin and stays in front of the head.
- With the photo face on, the modelled eyes, brows and mouth are hidden. The modelled nose stays (smaller, moved to the
  photo nose's height, kept near the centre line) so the profile still has a nose.
- It follows live edits (face width, eye spacing, ...) and does not touch the skeleton, so gestures are unchanged.
  If the landmarks are unusable the character silently keeps its modelled face.
- "Photo face" toggle in the Character panel; it turns on by itself after "Build avatar from photo".

## Lighting: how it was chosen
Compared on a generated cartoon face (headless Chrome, same camera):
| mode | result |
| --- | --- |
| `unlit` (MeshBasicMaterial) | exact photo colours, but a flat bright oval that stands out from the shaded skin around it |
| `soft`, self-lighting 0.55 / 0.3 | brighter and closer to the photo, but a visible bright mask edge on cheeks and chin |
| `soft`, self-lighting 0 | seamless with the skin, but a little dim, like the neck |
| **`soft`, self-lighting 0.2 (default)** | lit like the skin so the edges blend, with a small lift so it is not muddy |

Dev switches: `?photoLighting=unlit|soft` and `?photoEmissive=0..1` in the page URL. Constants: `PHOTO_LIGHTING`, `PHOTO_EMISSIVE`.

## Known limits
- **Not verified on a real face.** Everything above was checked on generated images and a drawn cartoon face only.
  Alignment, how much background or hair leaks at the edges, skin match with the measured skin tone, and the likeness are
  for the owner to judge with their own photo.
- The photo is projected once, from the front: no depth, so the face is flat, and expression/lighting from the photo are
  baked in (shadows from the photo's lighting stay in the texture).
- Glasses, beards, long fringes and strong head turns are not handled specially. The frontal check allows some turn.
- The photo's own hair or background inside the ellipse is shown as is (the 3D hair cap covers the top of the head).
- The same texture is used for any head shape; extreme `face_ratio` or `eye_spacing` edits stretch the photo.
