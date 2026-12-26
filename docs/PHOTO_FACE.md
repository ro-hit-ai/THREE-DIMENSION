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
- "My face from the photo" in the Character panel, under Face; without a photo the button says so and opens **Photo**; it turns on by itself when the avatar was built from a photo.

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

## Texture size: a 1024 px trial (not shipped)

The face texture stays at 512 x 512. A trial built it at 1024 when the face crop in the photo was 900 px or wider (setting to fall back to 512, tests, no frontend change), and it was reverted:

- On the benchmark photo (eye distance 331 px, so the 512 texture already throws away about half the photo's resolution) the render showed only about +1% fine detail on the eyes and brows and +2% on the mouth and moustache. That photo is soft (hazy, little skin detail), and the head map and the screen limit what reaches the picture.
- Cost: +0.9 MB per texture file (0.39 MB -> 1.29 MB) and about +4 MB of graphics memory.
- A face crop below 900 px stays at 512 anyway (enlarging adds no detail), so photo 2 (crop 324 px) would not change.
- Speed was not measured on the owner's laptop; only the eye lookups use the photo texture per frame, so no change was expected.

Revisit with a sharp, high-resolution photo (face at least about 1000 px wide, in focus, even light): that is the only case where the extra resolution can show. If it does, the trial is a small change in `texture.py` (`texture_size`) plus a `FACE_TEXTURE_MAX_SIZE` setting.

## 3/4 and side views, forehead and open mouth (2026-12-17)

- **Temple streak.** The photo's own brow tail and eye-corner lines near the outline of the face patch were dragged by the turning head and showed as a dark streak. Near the edge (`vEdge` 0.7-0.88, rows -0.75..1.15 eye distances) the colour is lifted to the skin tone (`SIDE_EDGE_*` in `maleRig.js`). Limit: fine detail at the very edge of the face is lost.
- **Forehead band.** The hairline detector's "warm skin" test failed on a pale, well lit forehead, so the patch ended just above the brows and left a flat grey band with a bright edge. Bright pixels that are not clearly less warm than the skin now count as skin (`skinish` in `faceOutline.js`); dark pixels still end the face. A faint edge at the very top of the patch can remain.
- **Open mouth.** The opening is a lens shape with a darker, redder lip rim and an interior that is darkest under the upper lip, instead of a hard black trapezoid that read as part of a moustache. Checked in headless Chrome on two photos only, not with live speech.

## Side view: the grey block on the cheek (2026-12-17)

In side views a flat, blurred grey block with a hard top edge sat on the cheek between the face and the ear. Debugging showed it was the photo itself: near the outline of the face patch the photo is stretched round the side of the head and only smears (the shipped skin underneath, the jaw-edge lift, the blurred extension and the under-jaw light were each ruled out). The photo now fades out earlier on the cheeks and jaw (`CHEEK_END`, `vEdge` 0.6-0.85 below 0.35-0.65 eye distances), so the plain skin takes over. Limit: the outer cheek shows less of the photo's own detail in 3/4 and side views. Checked on three photos in headless Chrome. The grey seam line along the jaw on the benchmark photo (a skin-tone edge in the photo) is a separate, older issue and is not fixed.

## Skin warmth, stubble and swept-back hair (2026-12-17)

- **Warmth.** On the test photo the avatar's skin was less warm than the photo everywhere (warmth (R-B)/(R+G+B): cheeks 0.084/0.113 against 0.107/0.150 in the photo). The scene lights were cool (blue-grey ground light, blue fill). The ground light and fill are now neutral-warm and the key light slightly warm (`stage.js`); cheeks now measure 0.104/0.136, forehead 0.066 (photo 0.071). This changes the look of every body, not only photo faces.
- **Stubble.** A new facial hair choice, "Stubble": thin strokes over the lower face (cheeks, jaw, chin; lips free) at 75% strength. It is chosen by hand; the photo analysis still only reports none, moustache or beard. Limit: it does not copy the photo's own pattern.
- **Swept back.** A new procedural hair style: a high hairline (4 cm above the natural one, the scalp cap follows it), short sides, a top combed back. It is built from the same strands as the other styles and is only a rough match for long, swept hair; the strands are short, so the top does not fall past the crown.
- The spec has two new values, so `API_SCHEMA` is 3: a backend started before this change is flagged as stale.

## Floor tint, speaking mouth tilt, swept-back sides (2026-12-17)

- **Floor.** The warm lights gave the ground a pink tint; the ground colour is now slightly cooler (`0xecf6ff`, `stage.js`). Headless render: floor (231,235,240) against wall (233,238,245). Not looked at in the owner's Chrome.
- **Mouth tilt.** When the photo's mouth corners are at different heights, the opening follows that slope (`mouthTilt`, clamped to +-0.35, in `mouthFromPhoto`). A closed mouth is unchanged. Limit: the lower lip and chin under the opening can still look slightly crumpled; checked on one photo only, not with live speech.
- **Swept-back sides.** The hair cap used to end at one height all round, which looked like a helmet with flaps over the ears. Styles with `sideRise` (swept back) now start higher above the ears (`hairRise`, used by the strands and the scalp cap), so the sides are tapered. Strands are fewer and wider, with some lighter ones as grey streaks. Limit: still shorter and less full on top than long swept hair.

## Dark skin with strong light, full beard, cropped hair (2026-12-18)

Found on a photo with dark skin, a studio light that falls off hard at the sides, a full beard and close-cut hair.

- **Skin tone at the edges.** The measured skin tone was right (it matches the lit cheeks), but the photo's own edges (temples, upper forehead) are two to three times darker than that, so the patch ended in dark blocks against a much lighter head, and a forehead rectangle showed. The tone match near the edge of the patch now starts earlier (`NEAR_FROM` 0.40, was 0.55), also covers the top of the forehead, and can lift the brightness up to 4x on the upper face (1.8x below the eyes, as before, so jaw shadows and beards are not turned into pale bars). Brightness and colour are moved separately: a dark edge lifted a lot takes the head's own colour, otherwise it turns saturated orange or yellow, and a pixel already lifted at the temple or jaw is not lifted past the head's skin. Checked on three photos in headless Chrome; the benchmark photo's old grey jaw seam is unchanged.
- **Full beard.** "Chin beard" is now "Full beard": moustache, chin and jaw, rising along the cheeks to a sideburn, also on the side of the jaw (not cut off at the front). It is drawn dense (mixing dark hair over skin in linear light at 0.88 still read as brown skin) and in clumps, thinner on the cheeks and above the lip, so its edge breaks up. When the photo has a beard and the choice keeps it, the photo's dark beard is no longer lifted towards the skin tone at the edges or smoothed away as a jaw seam. Limits: one colour (the hair swatch) with a few lighter hairs; it does not copy grey from the photo, and the texture is coarse up close.
- **Cropped hair.** A new style, "Cropped, receding": about 1 cm long all over, lying back along the head, corners of the forehead cut back, sides tapered above the ears. It sits on `HEAD_TOP`, an ellipsoid measured on the head (the skull ellipsoid of the longer styles is too far back: it buried short hair at the front and floated it 2-4 cm off the back). The spec has a new value, so `API_SCHEMA` is 4. Limits: the hair surface is smooth and even, without the texture of real close-cut hair; small bumps of hair stand out above the ears in the front view.

## The photo's own beard, one skin tone, swept-back hair on the head (2026-12-19)

Follows the section above, on the same photo; it replaces what that section says about the beard having one colour when the photo has a beard.

- **The photo's own beard shows.** A dark beard was taken for the end of the face, so the chin was placed at the mouth and the real beard cut off. When the analysis reports a beard the chin is never placed higher than an average one (`beard` option of `measureOutline`), and the shader does not treat beard pixels as background (`keepBeard`). The sides of the jaw, which a front photo does not show, are filled with pieces of the photo's own beard. Limits: that fill is coarser than real hair from the side, and the photo crop ends at about the tip of the chin. A beard chosen for a photo without one is still drawn in the hair colour.
- **Forehead.** Skin that gets darker gradually towards the temples is no longer taken for hair, so the photo covers the forehead out to the temples, and shade there is evened out more locally than on the rest of the face. A soft ring of shade can remain on photos with hard light.
- **Skin tone in uneven light.** The tone came from three spots where a lamp in front hits hardest, so ears, neck and temples were lighter than the face. If the whole face is darker than those spots (by more than 3 L*), the tone moves 75% towards the median of the face (`whole_face_skin` in `analysis.py`). An evenly lit face keeps its tone.
- **Swept back** now sits on the measured head top like the cropped style, so there is no slab floating at the side, and the sides run back over the ears.

Checked on three photos in headless Chrome, not in a normal browser and not with live speech.

## Realism: light, skin, hair, eyes (2026-12-19)

All built in code: no new files to download, no packages.

- **Studio light** (`studio.js`). A soft lamp in front, a weaker one opposite and two behind, turned into an environment map once at the start, plus directional lights for the shadow and the edge light. The tone curve only rolls off highlights and deepens shadows a little; three.js's own curves either shifted the photo's colours or turned dark hair black. `useSoftHighlights` replaces a piece of three.js shader text; a test fails if a new three.js version changes that text.
  The key lamp is slightly warm and the two strips behind give a soft edge on hair and shoulders. Combed hair has a silkier shine and lets light from behind through at its outline (`SILK_LIGHT` in `surface.js`); short hair and beards keep `HAIR_LIGHT`.
- **Skin and cloth** (`surface.js`). Pores and weave are a small relief made from noise and the picture's own fine detail; shadows end soft and reddish, as light does in skin; shine varies over the face. In the photo part of the light it was taken in is evened out, since the scene brings its own.
- **Hair** (`hairFuzz.js`). Short hair is 16 thin layers over the head's own surface, blended from the inside out (a hair that covers a tenth of a pixel shows as a tenth, not as a dot), so it cannot float or overhang. It is the whole cropped style and the ground under short, wavy, swept-up and swept-back hair, whose ribbons are now tufts of fine hairs with a hair-like shine. All built-in styles sit on the measured head top.
- **Eyes.** Whites are limited in brightness, the eyeball is wet and reflects the lamps, and the eyes move on the body's own eye bones: they hold the viewer while the head drifts, look away now and then and make tiny jumps (`createGaze`). With reduced motion they only hold the viewer.
  Each iris has one small catch light, high and on the lamp's side, drawn at a fixed place so that it does not disappear under a tilted head.
- **Face outline fix.** three.js sends morph targets to the graphics card only once, so the head width and length measured from the photo were worked out but not shown if the head had already been drawn. `setFit` now makes it send them again.
- **Jaw and brows.** On a face without a beard the photo ends earlier along the jaw (the wall behind showed as grey scratches), and the tail of the brow is no longer cut off.

Cost, measured in headless Chrome on the owner's Intel UHD Graphics at 1440 x 900: about 10 ms a frame against 7 to 8 ms before. The frame rate in a normal window was not measured.

## Fine skin and single hairs (2026-12-21)

Built in code: no texture files, no packages, nothing downloaded.

- **Pores and lines** (`SKIN_DETAIL_GLSL` in `surface.js`). Pores are small pits at real size, 0.55 mm apart on the forehead and 0.8 mm on the nose and cheeks, where they are wider and deeper; between them runs the network of fine lines skin has, some lines deep and most faint; the lips have fine upright lines instead of pores. They sit in the head's own space, so they stay on the skin when the face moves, and there are no seams. Each gives its slope directly, without extra samples. Once they are smaller than a pixel they are not worked out any more and only make the skin a little less shiny, as tiny pits do. Inside a pore or a line the skin is darker and rougher; the oily nose keeps shine between its pores. The face's old relief made of noise is gone; the photo's own fine detail stays. Neck and hands keep the old relief.
- **Colour.** Faint blotches a few per centimetre, a little redder or paler.
- **Light under the skin** (`SKIN_LIGHT_GLSL`). Red light comes out of skin a little further on and does not show small bumps, so their shading is softer and slightly red. It wraps three.js's own direct light (`RE_Direct`), so shadows count; a test fails if a new three.js version changes that text.
- **Single hairs** (`strandMaterial` in `maleRig.js`, `HAIR_GAP` in `hairStyles.js`). A ribbon knows how many hairs it stands for (its width over 0.12 mm) and is drawn as those hairs, each slightly lighter or darker, gently bent by itself, ending at its own length, with a highlight broken along it. Where single hairs would be thinner than about two pixels, neighbours are drawn together as one line, so hair always shows lines along the strands and does not shimmer. Neighbouring ribbons are closer in tone than before, so the texture is in the hairs and not in patches. Loose hairs are single hairs. Short-hair fuzz has the broken highlight too.

Checked on drawn faces only, in headless Chrome with software graphics (GitHub Actions, `render.yml`, views `pores` and `hair-close`). Not checked: the look on a real photo, the frame rate on the owner's laptop, the built-in `wavy` style seen from above (still shows short chips of ribbon, as before).

Limits: the hairline can look a little drawn-on up close; clothes are one fixed set.

## Skin in patches on a photo with hard light (2026-12-19)

A photo with one strong lamp in front has skin that falls into deep shade at the forehead corners, temples and outer cheeks. That shade was taken for hair and cut away, which left a ring and patches. Measured against the photo, and changed:

- **Skin tone** (`whole_face_skin`). Shaded skin is told from hair by its colour, not its lightness, so the darker parts of the face count and the tone is no longer too light.
- **Scene light.** Lower for every avatar; skin came out lighter than its own tone.
- **Hard light** (`measureHardLight`, 0 to 1). Compares the middle of the face with both sides; light from one side only counts as 0. The higher it is, the more the plain skin of forehead, temples and cheeks is brought to one brightness and the less dark skin is treated as hair. The corners of the forehead use the avatar's own skin.
- **Bald** is bald: the hair painted on the shipped head is replaced by skin. With a hair style it takes the hair colour.
- **Beard at the sides.** No front photo shows it, so it is grown as hair on the jaw (`hairFuzz.js`, `BEARD_GLSL`), with a few grey hairs, and meets the photo's own beard in front. It needs its own shader key: three.js otherwise reuses the shader of the scalp hair.

Cost with the beard: 10 to 14 ms a frame in headless Chrome, same machine and size as above.

Limits: a photo lit from one side keeps its darker side; the shape of the beard at the sides is a typical one, not the person's; the head keeps the shipped head's facets on a bald outline; ears and neck can be a little lighter than in the photo.

## Hair from the photo (2026-12-19)

Hair style `photo` ("From the photo" in the menu) is chosen by itself when the hair can be read. It is built from measurements, not from a list of cuts.

- **Reading it** (`backend/app/hair.py`). Two cuts with OpenCV's grabCut, no model: the person from the wall, then the hair from the skin. Measured in eye distances: the height of the hairline at four places, how far the hair stands off the head at the upper corners and the sides, how far down the sides it reaches, how gradual the hairline is, and its colour (from all of the hair, not one patch). About 0.3 s a photo. It travels in `measurements.hair`.
- **Nothing is guessed.** A top of the head with the colour of skin gives `bald`. When the top of the head is not in the photo or the hair cannot be told from the skin, the avatar gets the plain short cut and a note says so.
- **Building it** (`planPhotoHair` in `hairStyles.js`). Close-cut hair is fuzz only, with skin showing at a gradual hairline. Fuller hair is strands that rise to the measured thickness and then lie along the head, in tufts. The forehead of the photo is fitted to the same hairline.
- The other styles can still be picked by hand. API schema 5.

Checked on four photos of different cuts (cropped, combed back, two full). A bald head was only tested with drawn heads.

Limits: a front photo does not show the back, so that is a guess from the front; curls are drawn as loose waves; long hair ends at the ears; hair of the same colour as the wall can be read wrongly; a side parting is not drawn as a line; how the hair is combed is guessed from the hairline.

### Left and right, locks, one skin measurement (2026-12-19, later)

- **Each side on its own.** `line_sides` is the hairline left and right, `outline` the distance to the edge of the hair in seven directions. The strands take their height from that outline, so hair swept to one side is fuller there and is combed that way. A camera close to the face sees little of the top, so the top is never thinner than the corners suggest.
- **Locks.** Strands wave along their length and rise and fall together with their neighbours.
- **Skin.** The photo on the face is now compared with `skin_in_photo`, measured the same way as the avatar's skin tone. Before, it was compared with a median of the face texture that stubble and shade from glasses pull down, and the whole face was brightened to make up for it.
- **Hair painted on the shipped head** (behind and above the ears) takes the hair colour from the picture itself; on light skin it used to turn pale.
- **Jaw.** Without the face outline, a jaw that reads as wide as the cheeks (beard, collar, wall) is no longer used.

## Lips and ears from the photo (2026-12-19)

- **Where the mouth opens** (`backend/app/mouth.py`, `measurements.lips`). The face detector's mouth corners often sit on the moustache, so the mouth opened between moustache and upper lip. The line where the lips meet now comes from the landmark model (see `FACE_OVAL.md`) when it is set up, otherwise it is traced in the picture: a thin dark line with lip colour above and below, close to the detected corners. The shader opens the mouth along that line, with its slope and curve, and the head's own lips are fitted to it too. A photo in which neither finds a line uses the detected corners as before.
- **Ears** (`backend/app/ears.py`, `measurements.ears`). Top, lobe and how far they stand off the head, from the outline of the person. The head's ears are moved, stretched and laid back to match (`planEars`, `earOffset` in `headFit.js`), at most 0.25 eye distances up or down, because a head held a little down in the photo moves its ears as well. Ears hidden by hair cannot be read and lie close to the head. Their colour follows the skin tone; the shipped ones were much redder.
- API schema 6: restart the backend.

Checked on four photos (three with a moustache or beard). With the landmark model the line lay on the lips in all four; traced from the picture alone it did in three, and the fourth (glasses, smile, heavy moustache) fell back to the corners. The ears could be read in two of the four.

Limits: the inner shape of the ears is the shipped head's, not the person's; both ears get the same shape.

## Combed-up hair: the front lift (2026-12-19)

- **Read from the photo** (`measure_comb` in `hair.py`). Which way the strands run above the hairline, at five places, and how much lighter and darker strands differ. A direction only counts where the strands clearly agree (0.5 of 1); curls, waves and cropped hair do not, and keep their look.
- **Built** (`planPhotoHair`, `rise`). Where strands are seen going up, the front stands up from the hairline (at least 1.3 cm) instead of bulging out over the forehead, and runs back in locks that lean as in the photo. Their brightness differs as much as measured.
- API schema 7.

Checked on four photos: two combed up (drawn so), one wavy and one cropped (both left as they were).

Limits: the single locks are not those of the photo, only their direction; how far the front stands out is not visible from the front, so its height is a typical one; loose strands at the side of the head are not drawn.

## Glasses (2026-12-19)

- **Found and measured** (`backend/app/glasses.py`, `measurements.glasses`). A frame is a thin dark line that closes around each eye, crosses the bare cheek and joins over the nose. Rims (48 points each), thickness, bridge and colour are read with OpenCV, no model, about 0.15 s.
- **Taken off the face.** The face texture is made without the frame: it is painted over from the skin beside it, brows and eyes left alone.
- **Worn as an object** (`frontend/src/avatar/glasses.js`). A frame with depth, curved to the face, lenses, and arms that clear the sides of the head and end behind the ears. Both rims get the average shape of the two. It sits on the head bone and comes and goes with the photo face.
- API schema 8.

Checked on four photos: the one with glasses was measured all the way round, the three without were not touched (the rim below the eye: 100 % covered against at most 54 %).

Limits: only dark full frames. Rimless, half-rim, pale or transparent frames and sunglasses are not found and stay painted on the face as before. What the lenses reflected or distorted in the photo (a blue reflection on an eye) stays on the face. The arms are plain: no front photo shows them.

## Face shape, side of the face and long hair (2026-12-21)

Found on a photo of a man with dark hair combed back: the head was wider than the face, the shipped head's own man showed at the sides, and the hair was a flat cap.

- **Outline** (`MODEL_OVAL` in `headFit.js`). The reference the face is compared with was read from the bare head. With a photo on it the same landmark model reads the head about 4 % wider and the chin lower, so the fit made faces wider and longer that should have become narrower. The reference is now the head with a photo on it. Test photo, widest at the cheeks / jaw / chin (eye distances): photo 1.04 / 0.72 / 1.81, before 1.12 / 0.85 / 1.95, now 1.05 / 0.71 / 1.80.
- **Side of the face** (`cleanAt` in the painter of `maleRig.js`). With a photo and the hair from the photo, the sides, nape and neck of the shipped texture are plain skin in one tone with the pores of a clean piece of cheek: no sideburn, cropped hair, neck hair or beard shade of the shipped man. The photo fades out over a longer stretch of cheek (`CHEEK_END`), and its blurred colour is carried on less, which had left a grey block.
- **Hair in locks** (`growLocks`, `lyingStrand` in `hairStyles.js`). Strands belong to one of 440 locks and close in on its middle towards the tip. Hair that is combed back in the photo is up to about 10 cm long, shorter towards the nape, and runs over the crown and the ears and down to the nape. It lies on the real surface of the head (`HEAD_SKIN`, a table baked from the model): the ellipsoid used before buried strands at the back corners, which left bare patches.
- **Edges** (`edgesOf`, `hairFuzz.js`). A nape line, and a sideburn in front of the ear as far down as the hair reaches in the photo.
- **Grey.** In dark hair, strands much lighter than the rest (`light`) are taken for grey hair. The photo analysis does not say where they are; they are put mostly at the temples, where hair usually greys first.

Tests: the reference narrows a typical face, the table matches the shipped head, no bare patch at the back, combed-back hair is long and ends above the collar, grey only in dark hair with light strands. Looked at in headless Chrome (Intel graphics) from the front, 40 degrees, both sides, back and above: one real photo, one drawn face, close-cut hair set by hand, and the plain head. The strands add about 1 to 3 ms a frame at 900 x 1000.

Limits: length and shape at the back and the nape are typical ones, a front photo does not show them; the profile of nose, lips and chin is the model's (see the next section); the reference was read with one real photo on the head, a drawn face reads about 5 % wider still; a parting and single loose strands are not drawn. Not checked: other real photos, women's hair, other graphics cards, the hair in fast head movement.

## Nose, lips and chin: size from the front, profile from a side photo (2026-12-21)

- **What a front photo shows** (`features_from_model` in `backend/app/profile.py`, `measurements.features`; needs the landmark model of `FACE_OVAL.md`). How wide the nose is, where it ends, where the lips begin and end. The head's nose and lips get that size and place (`placeFeatures` in `faceProfile.js`; at most 9 mm up or down, 5 mm per nostril), so the photo's nose and lips lie on the head's.
- **What it does not show.** The landmark model also gives a depth, but it is a typical face's, not the person's: with the head's nose or chin moved by 8 mm in a render, the reading from the front changed by 0 to 1.4 mm. So without a side photo the profile stays the model's; nothing is guessed.
- **Side photo (optional).** In the upload panel after the avatar is built, or `POST /api/avatars/{id}/side-photo` (`file`, `consent`) → `{profile, reason}`. The edge between the face and the wall is the profile. It is found with OpenCV, no model, by laying an average profile over it, in either direction, about 1.2 s. The photo is measured in memory and **not stored**, so it has to be added again after a page reload.
- **On the head** (`planProfile`, `profileOffset`). The middle line follows the measured profile from the bridge of the nose to the chin: at most 12 mm at the nose and 10 mm at lips and chin, less towards the cheeks. Eyes, forehead, neck and hair do not move.
- **Refused with a reason:** a face turned towards the camera (up to about 50 degrees), no plain wall, no nose in the outline, a face that is too small. An earlier side photo then stays in use.
- API schema 10: restart the backend.

Checked with renders of the head whose nose, lips or chin were moved by a known amount, used as side photos in the page. 8 mm at the nose or chin was read as 6.7 to 7.5 mm, 6 mm at the lips as 4.6 to 5.6 mm. The head's profile ended up 0.6 to 0.9 mm from the one shown on average (3.3 mm at the worst place, under the nose) instead of 2.2 mm. Turned 60 to 110 degrees instead of 90, the reading was off by up to 1.8 mm on average.

Limits: **no real side photo has been tried**, there was none. A head held up or down in the side photo changes the chin; a beard is read as chin; hair over the profile or a patterned wall can spoil it. Forehead, cheekbones, the width of the bridge and the tip of the nose are the model's.

## Face width: middle reference (2026-12-21)

With the head-with-a-photo reference (above), faces came out clearly thinner than the photo. A typical face outline (the one in `test/headfit.test.js`) was made 5 to 8 % narrower on every row, most at the jaw; on a drawn face in headless Chrome the head was visibly pinched. That reference was read with one photo on the head, so it carries that photo's painting. `MODEL_OVAL` is now the middle of the bare-head and the photo readings: the same typical face comes out 1 to 3 % narrower at the cheeks and about as wide as the head at the jaw. Checked: the tests, and renders of a drawn face with that outline (headless Chrome, GitHub Actions). Not checked: a real photo; if a face now looks too wide or still too thin, the reference in `headFit.js` is the one number set to move.

## Fullness

The shipped head is a lean face: flat cheeks under the cheekbones, a light jaw and a hollow under the chin. Matching the width of the
face oval is not enough for a round face, which carries more over the same bones, so it still looked thin. How round the face is in
the photo (`measurements.face_ratio_raw`, width / height from the landmarks) sets the `shape_full` morph (`headShape.js`,
`fullnessOf` in `spec.js`): a long face (0.74) gets none, a typical one (0.82) about half, a round one (0.86 and up) the most, up to
about 9 mm at the jaw corners and cheeks. Eyes, nose and lips stay where they are. Without a photo, or without the measurement,
the head stays as shipped. `test/fullness.test.js` checks it with synthetic ratios, and the render workflow's `round` scene shows it.
