"""Writes and reads .gshead files (a 3D head of Gaussian splats bound to a mesh). Same layout as frontend/src/heads/format.js.

Layout (little-endian): b"GSHD", uint32 version (1), uint32 header length (multiple of 4), JSON header padded with spaces, then the
data. header["blocks"][name] = {"offset", "type" ("f32" | "u32" | "u8"), "count"}; offsets count from the start of the data and are
multiples of 4. Only numpy is needed.
"""

from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np

MAGIC = b"GSHD"
VERSION = 1
_DTYPES = {"f32": np.dtype("<f4"), "u32": np.dtype("<u4"), "u8": np.dtype("u1")}


def write_head(path: str | Path, *, vertices, faces, shapes: dict, splats: dict, pivot=(0.0, 0.0, 0.0), info: dict | None = None) -> int:
    """Writes the file and returns its size in bytes.

    vertices (V, 3) float, faces (F, 3) int, shapes {name: (V, 3)}, splats {position (N, 3), scale (N, 3), rotation (N, 4) wxyz,
    color (N, 4) uint8 rgba, binding (N,) int}.
    """
    vertices = np.asarray(vertices, dtype="<f4").reshape(-1, 3)
    faces = np.asarray(faces, dtype="<u4").reshape(-1, 3)
    n = len(np.asarray(splats["binding"]).reshape(-1))
    blocks, parts, offset = {}, [], 0

    def add(name, kind, arr):
        nonlocal offset
        a = np.ascontiguousarray(np.asarray(arr).reshape(-1).astype(_DTYPES[kind]))
        blocks[name] = {"offset": offset, "type": kind, "count": int(a.size)}
        raw = a.tobytes()
        parts.append(raw)
        offset += len(raw)
        pad = (-offset) % 4
        if pad:
            parts.append(b"\0" * pad)
            offset += pad

    add("vertices", "f32", vertices)
    add("faces", "u32", faces)
    names = list(shapes)
    for name in names:
        d = np.asarray(shapes[name], dtype="<f4").reshape(-1, 3)
        if d.shape != vertices.shape:
            raise ValueError(f"shape {name!r} has {d.shape[0]} vertices, the mesh has {vertices.shape[0]}")
        add(f"shape:{name}", "f32", d)
    add("splat.position", "f32", np.asarray(splats["position"]).reshape(n, 3))
    add("splat.scale", "f32", np.asarray(splats["scale"]).reshape(n, 3))
    add("splat.rotation", "f32", np.asarray(splats["rotation"]).reshape(n, 4))
    add("splat.color", "u8", np.asarray(splats["color"]).reshape(n, 4))
    add("splat.binding", "u32", np.asarray(splats["binding"]).reshape(n))
    header = {"format": "gshead", "version": VERSION, "units": "metres", "up": "+y", "front": "+z", **(info or {}),
              "pivot": [float(x) for x in pivot],
              "counts": {"vertices": int(vertices.shape[0]), "faces": int(faces.shape[0]), "splats": int(n)},
              "shapes": names, "blocks": blocks}
    js = json.dumps(header, separators=(",", ":")).encode("utf-8")
    js += b" " * ((-len(js)) % 4)
    data = b"".join(parts)
    Path(path).write_bytes(MAGIC + struct.pack("<II", VERSION, len(js)) + js + data)
    return 12 + len(js) + len(data)


def read_head(path: str | Path) -> dict:
    """Reads a file written by write_head (or by format.js). Returns {header, vertices, faces, shapes, splats} as numpy arrays."""
    buf = Path(path).read_bytes()
    if buf[:4] != MAGIC:
        raise ValueError("not a .gshead file")
    version, hlen = struct.unpack_from("<II", buf, 4)
    if version != VERSION:
        raise ValueError(f"version {version}, expected {VERSION}")
    header = json.loads(buf[12:12 + hlen].decode("utf-8"))
    start = 12 + hlen

    def block(name):
        b = header["blocks"][name]
        dt = _DTYPES[b["type"]]
        return np.frombuffer(buf, dtype=dt, count=b["count"], offset=start + b["offset"]).copy()

    return {
        "header": header,
        "vertices": block("vertices").reshape(-1, 3),
        "faces": block("faces").reshape(-1, 3),
        "shapes": {n: block(f"shape:{n}").reshape(-1, 3) for n in header["shapes"]},
        "splats": {
            "position": block("splat.position").reshape(-1, 3),
            "scale": block("splat.scale").reshape(-1, 3),
            "rotation": block("splat.rotation").reshape(-1, 4),
            "color": block("splat.color").reshape(-1, 4),
            "binding": block("splat.binding"),
        },
    }
