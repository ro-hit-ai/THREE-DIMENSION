# Clothes made as cloth

How `public/models/clothes/sherwani*` was made. Needed only to make a garment again, not to run the app: Python 3.13 with Blender as a package (`bpy` 5.3.1, about 430 MB) and Pillow.
In a folder with these files, `models` being `frontend/public/models`:

    python build.py .008 hi.pkl      # the coat round the body, cut open; also lo.pkl with .021
    python build.py .021 lo.pkl
    python sim.py base=hi.pkl out=hi.npz self=0 loose=.012 bend=2.5 q=6 end=60 cut=.8   # arms come down, the cloth hangs
    python finish.py out=out         # light mesh, folds and embroidery as pictures

`stand.json` holds the bones of the standing avatar, read from the app. `art.py` draws the embroidery; it is our own design.
