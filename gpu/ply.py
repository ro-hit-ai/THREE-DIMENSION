"""A small reader for binary PLY point files (the point_cloud.ply that GaussianAvatars saves). Only numpy is needed.

Reads the first element (the points) of a binary_little_endian PLY with scalar properties, and returns {property name: array}.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

_TYPES = {
    "char": "i1", "int8": "i1", "uchar": "u1", "uint8": "u1",
    "short": "<i2", "int16": "<i2", "ushort": "<u2", "uint16": "<u2",
    "int": "<i4", "int32": "<i4", "uint": "<u4", "uint32": "<u4",
    "float": "<f4", "float32": "<f4", "double": "<f8", "float64": "<f8",
}


def read_ply_points(path: str | Path) -> dict[str, np.ndarray]:
    raw = Path(path).read_bytes()
    end = raw.find(b"end_header\n")
    if not raw.startswith(b"ply\n") or end < 0:
        raise ValueError("not a PLY file")
    lines = raw[:end].decode("ascii").splitlines()
    fmt = next((l.split()[1] for l in lines if l.startswith("format ")), None)
    if fmt != "binary_little_endian":
        raise ValueError(f"PLY format {fmt!r} is not supported (binary_little_endian only)")
    count, props, seen_first = None, [], False
    for l in lines:
        parts = l.split()
        if parts[:1] == ["element"]:
            if seen_first:
                break  # only the first element is read
            seen_first, count = True, int(parts[2])
        elif parts[:1] == ["property"] and seen_first:
            if parts[1] == "list":
                raise ValueError("list properties are not supported")
            props.append((parts[2], _TYPES[parts[1]]))
    if count is None:
        raise ValueError("PLY file has no elements")
    dtype = np.dtype(props)
    data = np.frombuffer(raw, dtype=dtype, count=count, offset=end + len(b"end_header\n"))
    return {name: np.array(data[name]) for name, _ in props}


def write_ply_points(path: str | Path, columns: dict[str, np.ndarray]) -> None:
    """Writes columns as a binary PLY (float32, except int32 for names starting with 'binding'). Used by the tests."""
    names = list(columns)
    n = len(next(iter(columns.values())))
    kinds = [("int", "<i4") if k.startswith("binding") else ("float", "<f4") for k in names]
    header = "ply\nformat binary_little_endian 1.0\n" + f"element vertex {n}\n"
    header += "".join(f"property {t} {k}\n" for (t, _), k in zip(kinds, names)) + "end_header\n"
    arr = np.empty(n, dtype=[(k, d) for (_, d), k in zip(kinds, names)])
    for k in names:
        arr[k] = columns[k]
    Path(path).write_bytes(header.encode("ascii") + arr.tobytes())
