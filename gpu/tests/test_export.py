"""Tests for the export to .gshead, with a stand-in head model (no FLAME files, no torch, no GPU). Run: python -m pytest gpu/tests"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

GPU = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(GPU))

from export_head import build_shapes, export, splats_from_ply  # noqa: E402
from gshead import read_head, write_head  # noqa: E402
from make_fixture import tiny, write as write_fixture  # noqa: E402
from ply import read_ply_points, write_ply_points  # noqa: E402
from shapes import solve, targets  # noqa: E402


def face_landmarks() -> np.ndarray:
    """68 points laid out like a face (metres; +x the subject's left, +y up, +z forward)."""
    p = np.zeros((68, 3))
    p[0:17] = [[-0.07 + 0.14 * i / 16, -0.02 - 0.05 * np.sin(np.pi * i / 16), 0.02] for i in range(17)]  # jaw line
    p[17:27] = [[-0.05 + 0.1 * i / 9, 0.045, 0.07] for i in range(10)]  # brows
    p[27:36] = [[0, 0.03 - 0.01 * i, 0.09] for i in range(9)]  # nose
    for base, cx in ((36, -0.032), (42, 0.032)):  # eyes: corner, two upper, corner, two lower
        p[base:base + 6] = [[cx - 0.012, 0.02, 0.07], [cx - 0.004, 0.025, 0.072], [cx + 0.004, 0.025, 0.072],
                            [cx + 0.012, 0.02, 0.07], [cx + 0.004, 0.015, 0.072], [cx - 0.004, 0.015, 0.072]]
    for i in range(12):  # outer lips, 48 = one corner, 54 = the other
        a = np.pi * i / 6
        p[48 + i] = [-0.025 * np.cos(a), -0.04 + 0.008 * np.sin(a), 0.08]
    for i in range(8):
        a = np.pi * i / 4
        p[60 + i] = [-0.018 * np.cos(a), -0.04 + 0.003 * np.sin(a), 0.079]
    return p


class FakeHead:
    """A stand-in for the FLAME head: random local expression components, a jaw that turns (the wrong way round, to test the sign
    check) and two eyeballs. Landmarks are the last 68 vertices."""

    def __init__(self, K=120, seed=0):
        rng = np.random.default_rng(seed)
        th, ph = rng.uniform(0, np.pi, 400), rng.uniform(0, 2 * np.pi, 400)
        skin = np.stack([0.08 * np.sin(th) * np.cos(ph), 0.11 * np.cos(th), 0.09 * np.sin(th) * np.sin(ph)], 1)
        self.eyes = np.concatenate([c + 0.012 * rng.normal(size=(20, 3)) for c in ([-0.032, 0.02, 0.06], [0.032, 0.02, 0.06])])
        self.v = np.concatenate([skin, self.eyes, face_landmarks()])
        V = len(self.v)
        self.lmk_idx = np.arange(V - 68, V)
        self.eye_idx = np.arange(400, 440)
        centres = self.v[rng.integers(0, V, K)]
        dirs = rng.normal(size=(K, 3)) * 0.006
        fall = np.exp(-((self.v[None] - centres[:, None]) ** 2).sum(-1) / (2 * 0.012 ** 2))  # (K, V)
        self.basis = fall[:, :, None] * dirs[:, None, :]  # (K, V, 3)
        self.basis[:, self.eye_idx] = 0
        self.n_expr = K
        self.faces = rng.integers(0, V, size=(300, 3))

    def forward(self, expr, jaw, eyes):
        expr, jaw, eyes = (np.asarray(a, dtype=float) for a in (expr, jaw, eyes))
        out = []
        for e, j, g in zip(expr, jaw, eyes):
            v = self.v + np.tensordot(e, self.basis, 1)
            low = v[:, 1] < -0.035
            a = -j[0]  # wrong way round on purpose: a positive angle lifts the chin here
            d = v[low] - [0, 0.0, -0.03]
            c, s = np.cos(a), np.sin(a)
            v[low] = np.stack([d[:, 0], d[:, 1] * c - d[:, 2] * s, d[:, 1] * s + d[:, 2] * c], 1) + [0, 0.0, -0.03]
            for idx, centre in ((self.eye_idx[:20], [-0.032, 0.02, 0.06]), (self.eye_idx[20:], [0.032, 0.02, 0.06])):
                d = v[idx] - centre
                cy, sy, cx, sx = np.cos(g[1]), np.sin(g[1]), np.cos(g[0]), np.sin(g[0])
                d = np.stack([d[:, 0] * cy + d[:, 2] * sy, d[:, 1], -d[:, 0] * sy + d[:, 2] * cy], 1)
                d = np.stack([d[:, 0], d[:, 1] * cx - d[:, 2] * sx, d[:, 1] * sx + d[:, 2] * cx], 1)
                v[idx] = d + centre
            out.append(v)
        verts = np.stack(out)
        return verts, verts[:, self.lmk_idx]


def fake_ply(n=500, faces=300, seed=1):
    rng = np.random.default_rng(seed)
    cols = {k: rng.normal(size=n).astype(np.float32) for k in ("x", "y", "z", "f_dc_0", "f_dc_1", "f_dc_2", "rot_1", "rot_2", "rot_3")}
    cols["rot_0"] = (1 + rng.random(n)).astype(np.float32)
    for i in range(3):
        cols[f"scale_{i}"] = rng.uniform(-4, -1, n).astype(np.float32)
    cols["opacity"] = rng.uniform(-8, 4, n).astype(np.float32)
    cols["f_rest_0"] = np.zeros(n, np.float32)
    cols["binding_0"] = rng.integers(0, faces, n).astype(np.int32)
    return cols


def test_ply_round_trip(tmp_path):
    cols = fake_ply(50)
    write_ply_points(tmp_path / "p.ply", cols)
    back = read_ply_points(tmp_path / "p.ply")
    assert set(back) == set(cols)
    for k in cols:
        np.testing.assert_array_equal(back[k], cols[k])


def test_splats_take_colour_opacity_size_and_drop_faint_ones():
    cols = fake_ply(400)
    s, stats = splats_from_ply(cols)
    alpha = 1 / (1 + np.exp(-cols["opacity"].astype(float)))
    keep = alpha >= 1 / 255
    assert stats["splats_kept"] == keep.sum() and stats["dropped_too_faint"] == (~keep).sum()
    assert stats["view_dependent_colour_dropped"] is True
    np.testing.assert_allclose(s["scale"], np.exp(np.stack([cols[f"scale_{i}"] for i in range(3)], 1))[keep], rtol=1e-6)
    np.testing.assert_allclose(np.linalg.norm(s["rotation"], axis=1), 1, atol=1e-6)
    rgb = np.clip(0.5 + 0.28209479177387814 * cols["f_dc_0"][keep], 0, 1)
    np.testing.assert_array_equal(s["color"][:, 0], np.round(rgb * 255).astype(np.uint8))
    np.testing.assert_array_equal(s["binding"], cols["binding_0"][keep])


def test_a_head_trained_without_binding_is_refused():
    cols = fake_ply(10)
    del cols["binding_0"]
    with pytest.raises(ValueError, match="bind_to_mesh"):
        splats_from_ply(cols)


def test_shapes_move_the_right_parts_the_right_way():
    m = FakeHead()
    v0, shapes, rep = build_shapes(m)
    l0 = v0[m.lmk_idx]
    lm = lambda name, w=1.0: (v0 + w * shapes[name])[m.lmk_idx]  # noqa: E731
    # the jaw sign was found: the lower lip goes down even though this model turns the other way
    assert rep["jaw_angle"] < 0 and rep["jaw_lower_lip_drop_mm"] > 0
    assert lm("jawOpen")[57, 1] < l0[57, 1] - 0.001
    width = lambda l: np.linalg.norm(l[54] - l[48])  # noqa: E731
    assert width(lm("lipsWide")) > width(l0) * 1.02
    assert width(lm("lipsRound")) < width(l0) * 0.97
    corners_up = lambda l: (l[48, 1] + l[54, 1]) / 2  # noqa: E731
    assert corners_up(lm("lipsSmile")) > corners_up(l0) + 0.0005
    gap = lambda l: np.mean([l[41, 1] - l[37, 1], l[40, 1] - l[38, 1], l[47, 1] - l[43, 1], l[46, 1] - l[44, 1]])  # noqa: E731
    assert abs(gap(lm("blink"))) < abs(gap(l0)) * 0.6
    for name in ("lipsWide", "lipsRound", "lipsSmile", "blink"):
        assert rep[f"{name}_achieved"] > 0.3, (name, rep)
    # the eyes turn, the rest of the face does not
    for name in ("gazeYaw", "gazePitch"):
        moved = np.abs(shapes[name]).max(1) > 1e-9
        assert set(np.flatnonzero(moved)) <= set(m.eye_idx)
    # a positive pitch looks down: the front of the eyeballs goes down
    front = m.eye_idx[np.argsort(-v0[m.eye_idx, 2])[:5]]
    assert shapes["gazePitch"][front, 1].mean() < 0


def test_unreachable_targets_give_a_mild_expression_not_a_wild_one():
    rng = np.random.default_rng(3)
    basis = rng.normal(size=(68, 3, 10)) * 1e-6  # almost no movement available
    t, w = targets(face_landmarks())["lipsWide"]
    e, achieved = solve(basis, t, w, max_norm=3.0)
    assert np.linalg.norm(e) <= 3.0 + 1e-9
    assert achieved < 0.5


def test_export_writes_a_file_the_viewer_layout_reads(tmp_path):
    m = FakeHead()
    out = tmp_path / "head.gshead"
    rep = export(m, fake_ply(300, faces=len(m.faces)), out, pivot=(0, -0.05, 0), info={"iteration": "iteration_1"})
    h = read_head(out)
    assert h["header"]["counts"] == {"vertices": len(m.v), "faces": 300, "splats": rep["splats_kept"]}
    assert set(h["header"]["shapes"]) == {"jawOpen", "lipsWide", "lipsRound", "lipsSmile", "blink", "gazeYaw", "gazePitch"}
    assert h["header"]["pivot"] == [0, -0.05, 0]
    assert h["header"]["angles"]["jawOpen"] == pytest.approx(0.25)
    assert "non-commercial" in h["header"]["licence_note"]
    assert h["header"]["report"]["splats_kept"] == rep["splats_kept"]
    assert h["splats"]["binding"].max() < 300


def test_export_refuses_splats_bound_past_the_mesh(tmp_path):
    m = FakeHead()
    with pytest.raises(ValueError, match="does not match"):
        export(m, fake_ply(50, faces=1000), tmp_path / "x.gshead")


def test_write_and_read_back(tmp_path):
    h = tiny()
    write_head(tmp_path / "t.gshead", **h)
    back = read_head(tmp_path / "t.gshead")
    np.testing.assert_array_equal(back["vertices"], h["vertices"])
    np.testing.assert_array_equal(back["faces"], h["faces"])
    for k, v in h["splats"].items():
        np.testing.assert_array_equal(back["splats"][k], v)
    assert back["header"]["pivot"] == pytest.approx([0.01, -0.02, 0.0])
    with pytest.raises(ValueError, match="vertices"):
        write_head(tmp_path / "bad.gshead", **{**h, "shapes": {"jawOpen": np.zeros((3, 3))}})


def test_the_committed_frontend_fixture_is_what_the_writer_makes_now(tmp_path):
    made = write_fixture(tmp_path)
    committed = GPU.parent / "frontend" / "test" / "fixtures"
    assert made.read_bytes() == (committed / "tiny.gshead").read_bytes(), "run: python gpu/make_fixture.py"
    assert (tmp_path / "tiny.json").read_text() == (committed / "tiny.json").read_text()
