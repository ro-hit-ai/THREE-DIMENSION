# Dress up

The **Dress up** button opens a panel for the realistic body: ready-made looks, hair, clothes, hats, glasses, jewellery, backdrops, moves, confetti and a photo button (saves `my-avatar.png`).

- Everything is drawn in code: no models, pictures or packages were added.
- The clothes and backdrop on the avatar, and up to 12 saved looks, stay in this browser (`localStorage`: `avatar-studio-look`, `avatar-studio-looks`). Nothing about them goes to the backend. A saved look also remembers hair style and colour; hair chosen without saving belongs to the character, as before.
- Choosing something to wear on the stylised body or the mannequin switches to the realistic body.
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
