# Dress up

The **Dress up** button opens a panel for the realistic body: ready-made looks, hair, clothes, hats, glasses, jewellery, backdrops, moves, confetti and a photo button (saves `my-avatar.png`).

- Everything but one coat is drawn in code, and no packages were added. The plain sherwani on the man is made as cloth (`avatar/tailored.js`, `tools/clothes`): a light mesh whose folds and embroidery are pictures, in the colours chosen. The woman, patterns and prints, and a coat that could not be fetched, use the drawn one. The pictures of the ready-made looks are taken from the app itself (`tools/make-pictures.mjs`, `PICTURES=outfits`).
- The clothes and backdrop on the avatar, and up to 12 saved looks, stay in this browser (`localStorage`: `avatar-studio-look`, `avatar-studio-looks`). Nothing about them goes to the backend. A saved look also remembers hair style and colour.
- Hair chosen for an avatar without a photo is kept too (`avatar-studio-hair`). An avatar made from a photo always brings its own hair, and changes to that hair are saved with that avatar, not here.
- Under a skirt there are bare legs, leggings or the trousers. For the first two the trousers' surface is drawn in to the size of a leg.
- Hats that cover the head press the hair flat at the brim (a ponytail stays as it is).
- With "reduce motion" switched on in the system there is no confetti.

| File | What it does |
|---|---|
| `frontend/src/avatar/wardrobe.js` | what there is to wear, the ready-made looks, checking of stored looks |
| `frontend/src/avatar/cloth.js` | patterns, and recolouring the clothes painted on the body |
| `frontend/src/avatar/outfit.js` | garments, hats and jewellery, attached to the skeleton |
| `frontend/src/avatar/hairStyles.js` | hair, including afro, curly, spiky, mohawk, bob, ponytail and top knot |
| `frontend/src/dressUp.js`, `dressUp.css` | the panel |
| `frontend/src/party.js` | backdrops and confetti |

In code: `avatar.wear(look)`; missing values are the shipped clothes. A new item needs an entry in `WARDROBE` and its shape in `outfit.js`; `test/wardrobe.test.js` then tries it on.
