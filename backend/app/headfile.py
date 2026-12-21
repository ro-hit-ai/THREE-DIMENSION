"""Checks a .gshead file (a photo-real 3D head of Gaussian splats, see docs/HEAD_3D.md) before it is stored.

Standard library only. Reads the header and checks that every block it lists lies inside the file with the right size; the numbers
themselves are checked again by the page when it loads the head (frontend/src/heads/format.js).
"""

from __future__ import annotations

import json
import struct

MAGIC = b"GSHD"
VERSION = 1
MAX_HEADER = 1_000_000
MAX_SPLATS = 3_000_000
_SIZE = {"f32": 4, "u32": 4, "u8": 1}


class HeadFileError(ValueError):
    """The file is not a head, or is damaged. The message is plain English for the page."""


def inspect_head(prefix: bytes, total_size: int) -> dict:
    """prefix: the first bytes of the file (at least up to the end of the header); total_size: the whole file's size.

    Returns a short summary: {vertices, faces, splats, shapes, method, licence_note, report}.
    """
    if total_size < 12 or len(prefix) < 12:
        raise HeadFileError("This is not a 3D head file (it is too short).")
    if prefix[:4] != MAGIC:
        raise HeadFileError("This is not a 3D head file (.gshead). Choose the file the build step made.")
    version, hlen = struct.unpack_from("<II", prefix, 4)
    if version != VERSION:
        raise HeadFileError(f"This head file has version {version}; this app reads version {VERSION}.")
    if hlen % 4 or hlen > MAX_HEADER or 12 + hlen > total_size:
        raise HeadFileError("The head file is damaged (header).")
    if len(prefix) < 12 + hlen:
        raise HeadFileError("The head file's header could not be read.")
    try:
        header = json.loads(prefix[12:12 + hlen].decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HeadFileError("The head file is damaged (header is not readable).") from None
    if not isinstance(header, dict):
        raise HeadFileError("The head file is damaged (header).")
    counts = header.get("counts") or {}
    v, f, n = (counts.get(k) for k in ("vertices", "faces", "splats"))
    if not all(isinstance(x, int) and not isinstance(x, bool) and x > 0 for x in (v, f, n)):
        raise HeadFileError("The head file is damaged (counts).")
    if n > MAX_SPLATS:
        raise HeadFileError(f"The head has {n:,} splats; at most {MAX_SPLATS:,} are supported.")
    shapes = header.get("shapes") or []
    if not isinstance(shapes, list) or not all(isinstance(s, str) and s.isidentifier() and len(s) <= 40 for s in shapes):
        raise HeadFileError("The head file is damaged (shape names).")
    want = {"vertices": ("f32", v * 3), "faces": ("u32", f * 3), "splat.position": ("f32", n * 3), "splat.scale": ("f32", n * 3),
            "splat.rotation": ("f32", n * 4), "splat.color": ("u8", n * 4), "splat.binding": ("u32", n)}
    want.update({f"shape:{s}": ("f32", v * 3) for s in shapes})
    blocks = header.get("blocks") or {}
    data_start = 12 + hlen
    for name, (kind, count) in want.items():
        b = blocks.get(name)
        if not isinstance(b, dict):
            raise HeadFileError(f'The head file is missing "{name}".')
        off = b.get("offset")
        if b.get("type") != kind or b.get("count") != count or not isinstance(off, int) or off < 0 or off % 4:
            raise HeadFileError(f'The head file is damaged ("{name}").')
        if data_start + off + count * _SIZE[kind] > total_size:
            raise HeadFileError(f'The head file is cut short ("{name}"). Was the download finished?')
    source = header.get("source") if isinstance(header.get("source"), dict) else {}
    report = header.get("report") if isinstance(header.get("report"), dict) else {}
    note = header.get("licence_note")
    return {
        "vertices": v, "faces": f, "splats": n, "shapes": shapes,
        "method": str(source.get("method", ""))[:200],
        "licence_note": str(note)[:300] if isinstance(note, str) else None,
        "report": {k: val for k, val in report.items() if isinstance(val, (int, float, bool)) and isinstance(k, str)},
    }


def header_bytes_needed(prefix: bytes) -> int:
    """How many bytes from the start are needed to read the header (12 when unknown)."""
    if len(prefix) >= 12 and prefix[:4] == MAGIC:
        hlen = struct.unpack_from("<I", prefix, 8)[0]
        return 12 + min(hlen, MAX_HEADER)
    return 12
