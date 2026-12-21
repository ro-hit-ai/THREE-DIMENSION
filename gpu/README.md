# gpu/: building a photo-real 3D head

Scripts that turn a video of a head turning into a `.gshead` file for the app. They need a Linux computer with an NVIDIA GPU (or Google
Colab); nothing here runs on the app's own computer. The full guide, the licences and what has and has not been checked are in
[docs/HEAD_3D.md](../docs/HEAD_3D.md).

| File | What it does |
|---|---|
| `colab_build_head.ipynb` | The whole build in Google Colab, step by step |
| `setup_env.sh` | Installs VHAP, GaussianAvatars and their parts in their own folder (once per machine or Colab session) |
| `build_head.sh` | Video to `.gshead`: frames, tracking, training, export; continues where it stopped |
| `export_head.py` | A trained GaussianAvatars head to `.gshead` |
| `shapes.py` | The lip and lid shapes, solved in FLAME's expression space |
| `gshead.py`, `ply.py` | The file format, and a reader for GaussianAvatars' point files |
| `make_fixture.py` | Writes the small test file the frontend tests read |

Tests (numpy and pytest only, no GPU): `python -m pytest gpu/tests`.
