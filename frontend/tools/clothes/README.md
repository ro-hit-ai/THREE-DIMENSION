# Clothes made as cloth

How everything in `public/models/clothes` was made. Needed only to make a garment again or add one, not to run the app: Python 3.13 with Blender as a package (`bpy` 5.3.1, about 430 MB), Pillow, and Playwright for the first step.

    node read-body.cjs him           # his body and hers, read out of the running app (npm run dev): him.json, her.json
    node read-body.cjs her
    python make.py blazer her out    # one garment on one body, 1 to 4 minutes; `make.py blazer her out .014` is a quick draft
    sh batch.sh "blazer kurta" out .0085 .021    # several on both bodies, four at a time

Then copy `out/*` to `public/models/clothes`. `w/` keeps the hanging cloth, so that a change of the fabric only is quick: `AGAIN=1` hangs it anew.

| File | What it does |
|---|---|
| `specs.py` | the garments: length, ease, opening, collar, buttons, material. A new one starts here |
| `figure.py` | the bodies and how cloth is bound to the bones |
| `build.py` | the garment round the body, cut open at neck, front, cuffs and hem |
| `hang.py` | the arms come down and the cloth hangs (Blender's cloth) |
| `finish.py` | the light mesh, collars and lapels, folds as a picture, the file the app loads |
| `fabric.py`, `art.py` | weave, seams, pockets, stitches and embroidery; the embroidery is our own design |

A new garment also needs its name in `TAILORED` (`src/avatar/outfit.js`), a drawn one in `LAYERS` for when its files cannot be fetched, an entry in `WARDROBE` and tiles (`tools/make-pictures.mjs`). `test/tailored.test.js` checks the files.
