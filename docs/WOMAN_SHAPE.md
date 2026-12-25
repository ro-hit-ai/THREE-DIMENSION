# A woman's shape on the photo body

The app is for men and women. There are two ways to show a woman:

- **Character > Female**: a woman's own model (Rocketbox Female_Adult_01, see [FEMALE_BODY.md](FEMALE_BODY.md)). The best body; it takes the face from the photo and has long hair, a bob and Dress up, but not hair from the photo.
- **Character > Male, My photo on: A woman's body** (shown with a photo) (this page): the man's model given a woman's shape in code. Everything made for the man works on her: photo face, face model, hair from the photo, long hair styles, Dress up.

**Shape: Man / Woman** at the top of the character panel picks it. The choice is kept in this browser
(and saved with the avatar), so a new photo or "Reset to photo" keeps it. A man's body is exactly as before.

## How the woman is made

There is still one model file, the Rocketbox man (`public/models/male08`). The woman is made from him in code, so everything built for him works for her
unchanged: the photo face, the 3D face model, hair from the photo, clothes and jewellery (Dress up), gestures, blinking and lip sync. No new download.

- **Head** (`src/avatar/female.js`, morph target `shape_female` in `headShape.js`): a slimmer neck without an Adam's apple and a softer brow ridge.
  Where no photo shapes the face (no face outline and no face model), also a narrower jaw and chin and a smaller nose. With a photo, the photo decides those.
- **Body** (`planFemaleBody`): shoulders 2.2 cm narrower on each side (the arm bones move in with them, so the arms still bend at the right places),
  slimmer arms, a bust, a waist, wider hips and a slimmer collar. The body has few vertices (about 20 round the chest), so these shapes are broad and soft.
- **Skin**: the man's shade of beard and stubble, his sideburns and the short hair painted on the sides of his head are taken off the head's skin.
- **Clothes**: the shirt and trousers are his, on her shape; skirts, leggings and the rest are under Dress up.

## Long hair

- New styles for the realistic body: **Long** and **Long, wavy** (and the existing bob, ponytail and top knot).
- **From the photo**, for a woman: when the hair beside the face reaches past the nose, the photo's hair is built as long hair with the photo's hairline, colour and
  fullness. It ends where the photo shows it ending (a chin-length cut), or, when it goes on past the bottom of what is measured (about the chin), a little below the shoulders:
  a face photo cannot show how much longer it is. Pick Long or Long, wavy to change that. For a man the photo's hair is planned as before
  (side hair that low can be sideburns running into a beard); a man can still pick the long styles.
- Below the jaw the hair lies on the neck, the shoulders, the chest and the back (`src/avatar/hairHang.js`, an outline of the body measured on the model, with her shape for a woman):
  some of the hair at the sides comes forward over the shoulders, the rest falls behind. Above the jaw it moves with the head, below it with the chest.

## Not done

- **No automatic detection.** The app's face detector (YuNet) finds faces and points, not whether a person is a man or a woman, and guessing it from face
  proportions or hair length would often be wrong. So it is a choice in the panel.
- A woman's own model looks better than a reshaped man, above all the body from the side: that is Character > Female (photo face, long hair and Dress up yes; hair from the photo not yet).
- Long hair does not swing or collide while the avatar moves; it bends between head and chest.
- How long the hair is beyond the chin cannot be read from a face photo.
