"""Turns a trained GaussianAvatars head into one .gshead file for the browser viewer (frontend/src/heads/).

    python export_head.py --ga-root /path/to/GaussianAvatars --model-dir /path/to/output/<run> --out my-head.gshead

What goes in:
  * the splats from point_cloud.ply: their place, size and turn in their triangle's frame, their colour and their triangle
  * the head mesh at rest, with the person's own shape and the small per-vertex offsets found while tracking (flame_param.npz)
  * shapes the viewer drives: jaw open, lips wide, lips round, smile, blink, and the eyes turning (see shapes.py)

Runs on the CPU in the GaussianAvatars Python environment (it uses GaussianAvatars' own FLAME code and the FLAME files placed there);
it takes a minute or so and needs no GPU. The maths of the export itself (export(), below) only needs numpy and is tested with a
stand-in head model in tests/test_export.py.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gshead import write_head  # noqa: E402
from ply import read_ply_points  # noqa: E402
from shapes import N_LMK, solve, targets  # noqa: E402

SH_C0 = 0.28209479177387814
ANGLES = {"jawOpen": 0.25, "gazeYaw": 0.2, "gazePitch": 0.2}  # radians, the turn baked into each full-strength shape


def splats_from_ply(cols: dict, min_alpha: float = 1 / 255):
    """GaussianAvatars' saved splats -> the .gshead splat blocks. Splats too faint to see are dropped. Returns (splats, stats)."""
    need = ["x", "y", "z", "f_dc_0", "f_dc_1", "f_dc_2", "opacity", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"]
    missing = [k for k in need if k not in cols]
    binding_key = next((k for k in ("binding_0", "binding") if k in cols), None)
    if missing or binding_key is None:
        raise ValueError(f"point_cloud.ply is missing {missing or ['binding_0']}: was the head trained with --bind_to_mesh?")
    alpha = 1 / (1 + np.exp(-cols["opacity"].astype(np.float64)))
    keep = alpha >= min_alpha
    rgb = 0.5 + SH_C0 * np.stack([cols[f"f_dc_{i}"] for i in range(3)], 1).astype(np.float64)
    color = np.concatenate([np.clip(rgb, 0, 1), alpha[:, None]], 1)
    rot = np.stack([cols[f"rot_{i}"] for i in range(4)], 1).astype(np.float64)  # w x y z
    rot /= np.maximum(np.linalg.norm(rot, axis=1, keepdims=True), 1e-12)
    splats = {
        "position": np.stack([cols["x"], cols["y"], cols["z"]], 1)[keep],
        "scale": np.exp(np.stack([cols[f"scale_{i}"] for i in range(3)], 1).astype(np.float64))[keep],
        "rotation": rot[keep],
        "color": np.round(color[keep] * 255).astype(np.uint8),
        "binding": np.asarray(cols[binding_key]).astype(np.int64)[keep],
    }
    rest = sum(1 for k in cols if k.startswith("f_rest_"))
    stats = {"splats_in_file": int(len(alpha)), "splats_kept": int(keep.sum()), "dropped_too_faint": int((~keep).sum()),
             "view_dependent_colour_dropped": rest > 0}
    return splats, stats


def build_shapes(model, angles: dict = ANGLES, lip_shapes: bool = True):
    """The mesh at rest and the shapes, from a head model.

    model.forward(expr (B, K), jaw (B, 3), eyes (B, 6)) -> (verts (B, V, 3), landmarks (B, >=68, 3)), no head turn, no neck turn;
    model.n_expr = K. Returns (verts0 (V, 3), shapes {name: (V, 3)}, report).
    """
    K = model.n_expr
    z_e, z3, z6 = np.zeros((1, K)), np.zeros((1, 3)), np.zeros((1, 6))
    v0, l0 = model.forward(z_e, z3, z6)
    v0, l0 = v0[0].astype(np.float64), l0[0, :N_LMK].astype(np.float64)
    shapes, report = {}, {}

    # jaw: turn about x; the sign is checked so that the lower lip goes down
    a = angles["jawOpen"]
    v, l = model.forward(z_e, np.array([[a, 0, 0]]), z6)
    if l[0, 57, 1] > l0[57, 1]:
        a = -a
        v, l = model.forward(z_e, np.array([[a, 0, 0]]), z6)
    shapes["jawOpen"] = v[0] - v0
    report["jaw_lower_lip_drop_mm"] = round(float(l0[57, 1] - l[0, 57, 1]) * 1000, 2)

    # mouth and lids: solved in the expression space
    if lip_shapes:
        amp = 1.0
        basis = np.zeros((N_LMK, 3, K))
        for s in range(0, K, 25):
            k = np.arange(s, min(K, s + 25))
            e = np.zeros((len(k), K))
            e[np.arange(len(k)), k] = amp
            _, lk = model.forward(e, np.zeros((len(k), 3)), np.zeros((len(k), 6)))
            basis[:, :, k] = np.transpose(lk[:, :N_LMK] - l0[None], (1, 2, 0)) / amp
        for name, (t, w) in targets(l0).items():
            e, achieved = solve(basis, t, w)
            v, _ = model.forward(e[None], z3, z6)
            shapes[name] = v[0] - v0
            report[f"{name}_achieved"] = round(achieved, 3)
            report[f"{name}_expression_size"] = round(float(np.linalg.norm(e)), 3)

    # eyes: both eyeballs turn together (yaw about y, pitch about x: a positive pitch looks down)
    g = angles["gazeYaw"]
    v, _ = model.forward(z_e, z3, np.array([[0, g, 0, 0, g, 0]]))
    if np.abs(v[0] - v0).max() > 1e-7:
        shapes["gazeYaw"] = v[0] - v0
    g = angles["gazePitch"]
    v, _ = model.forward(z_e, z3, np.array([[g, 0, 0, g, 0, 0]]))
    if np.abs(v[0] - v0).max() > 1e-7:
        shapes["gazePitch"] = v[0] - v0
    report["jaw_angle"] = a
    return v0, shapes, report


def export(model, ply_cols: dict, out: str | Path, *, pivot=None, info: dict | None = None, angles: dict = ANGLES,
           lip_shapes: bool = True, min_alpha: float = 1 / 255) -> dict:
    """Writes the .gshead file. model: as build_shapes, plus model.faces (F, 3). Returns a report (also stored in the file)."""
    splats, stats = splats_from_ply(ply_cols, min_alpha)
    faces = np.asarray(model.faces).reshape(-1, 3)
    if len(splats["binding"]) and splats["binding"].max() >= len(faces):
        raise ValueError(f"a splat is bound to triangle {splats['binding'].max()}, but the mesh has {len(faces)}: "
                         "the head model does not match the trained head (teeth on or off? FLAME version?)")
    v0, shapes, shape_report = build_shapes(model, angles, lip_shapes)
    if pivot is None:
        pivot = v0.mean(0)
    report = {**stats, **shape_report}
    header_info = {
        "angles": {"jawOpen": abs(shape_report["jaw_angle"]), "gazeYaw": angles["gazeYaw"], "gazePitch": angles["gazePitch"]},
        "source": {"method": "GaussianAvatars (rigged 3D Gaussians on FLAME), exported by gpu/export_head.py",
                   "exported": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), **(info or {})},
        "report": report,
        "licence_note": "Made with FLAME, VHAP and GaussianAvatars: personal, non-commercial use only. Do not share or sell.",
    }
    size = write_head(out, vertices=v0, faces=faces, shapes=shapes, splats=splats, pivot=pivot, info=header_info)
    report["file_bytes"] = size
    return report


class GaussianAvatarsFlame:
    """The FLAME head of a trained GaussianAvatars run (with its teeth), using GaussianAvatars' own code. Needs torch."""

    def __init__(self, ga_root: str | Path, flame_param_path: str | Path):
        import torch  # only here: the export maths above does not need it

        self.torch = torch
        ga_root = Path(ga_root).resolve()
        if str(ga_root) not in sys.path:
            sys.path.insert(0, str(ga_root))
        p = np.load(flame_param_path)
        shape = np.asarray(p["shape"], dtype=np.float32).reshape(-1)
        self.n_expr = int(np.asarray(p["expr"]).shape[-1])
        cwd = os.getcwd()
        os.chdir(ga_root)  # FLAME's file paths are relative to the GaussianAvatars folder
        try:
            from flame_model.flame import FlameHead

            self.flame = FlameHead(shape.shape[0], self.n_expr, add_teeth=True).eval()
        finally:
            os.chdir(cwd)
        V = self.flame.v_template.shape[0]
        offset = np.zeros((V, 3), dtype=np.float32)
        if "static_offset" in p:
            s = np.asarray(p["static_offset"], dtype=np.float32).reshape(-1, 3)
            offset[: len(s)] = s[:V]
        self.shape = torch.from_numpy(shape)[None]
        self.static_offset = torch.from_numpy(offset)[None]
        self.faces = self.flame.faces.cpu().numpy()

    def forward(self, expr, jaw, eyes):
        t = self.torch
        B = len(expr)
        f = lambda a: t.as_tensor(np.asarray(a), dtype=t.float32)  # noqa: E731
        z = t.zeros(B, 3)
        with t.no_grad():
            verts, lmks = self.flame(self.shape.expand(B, -1), f(expr), z, z, f(jaw), f(eyes), z,
                                     return_landmarks=True, static_offset=self.static_offset)
        return verts.cpu().numpy(), lmks.cpu().numpy()

    def neck_pivot(self) -> np.ndarray:
        """Where the head turns on the neck (FLAME's neck joint), at rest."""
        verts, _ = self.forward(np.zeros((1, self.n_expr)), np.zeros((1, 3)), np.zeros((1, 6)))
        J = self.flame.J_regressor.cpu().numpy() @ verts[0]
        return J[1]


def latest_point_cloud(model_dir: Path) -> Path:
    runs = []
    for d in (model_dir / "point_cloud").glob("iteration_*"):
        m = re.fullmatch(r"iteration_(\d+)", d.name)
        if m and (d / "point_cloud.ply").exists():
            runs.append((int(m.group(1)), d / "point_cloud.ply"))
    if not runs:
        raise SystemExit(f"No point_cloud/iteration_*/point_cloud.ply in {model_dir}")
    return max(runs)[1]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--ga-root", required=True, help="the GaussianAvatars folder (with FLAME files in flame_model/assets/flame)")
    ap.add_argument("--model-dir", help="a GaussianAvatars output folder; the latest saved iteration is used")
    ap.add_argument("--ply", help="a point_cloud.ply (instead of --model-dir)")
    ap.add_argument("--flame-param", help="its flame_param.npz (default: next to the ply)")
    ap.add_argument("--out", required=True, help="the .gshead file to write")
    ap.add_argument("--no-lip-shapes", action="store_true", help="only the jaw and the eyes, no lip or lid shapes")
    args = ap.parse_args(argv)
    ply = Path(args.ply) if args.ply else latest_point_cloud(Path(args.model_dir))
    flame_param = Path(args.flame_param) if args.flame_param else ply.parent / "flame_param.npz"
    print(f"splats: {ply}\nFLAME parameters: {flame_param}")
    model = GaussianAvatarsFlame(args.ga_root, flame_param)
    report = export(model, read_ply_points(ply), args.out, pivot=model.neck_pivot(), lip_shapes=not args.no_lip_shapes,
                    info={"iteration": ply.parent.name})
    Path(args.out).with_suffix(".report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    print(f"Wrote {args.out} ({report['file_bytes'] / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
