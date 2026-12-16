"""Tiny SQLite layer (standard library only). One short-lived connection per call."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS avatars (
    id         TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    status     TEXT NOT NULL,
    photo_path TEXT NOT NULL,   -- relative to the storage dir
    checks     TEXT NOT NULL,   -- JSON: image size, faces, check results
    spec       TEXT,            -- JSON: {spec, source, notes} once an AvatarSpec exists
    texture    TEXT             -- JSON: face texture info (landmark fractions, rotation) once built
)
"""


@contextmanager
def connect(storage_dir: Path):
    storage_dir.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(storage_dir / "avatars.db")
    con.row_factory = sqlite3.Row
    try:
        con.execute(SCHEMA)
        have = {r[1] for r in con.execute("PRAGMA table_info(avatars)")}
        for col in ("spec", "texture"):  # databases created by earlier milestones
            if col not in have:
                con.execute(f"ALTER TABLE avatars ADD COLUMN {col} TEXT")
        yield con
        con.commit()
    finally:
        con.close()


def row_to_dict(row: sqlite3.Row) -> dict:
    d = dict(row)
    d["checks"] = json.loads(d["checks"])
    d["spec"] = json.loads(d["spec"]) if d.get("spec") else None
    d["texture"] = json.loads(d["texture"]) if d.get("texture") else None
    return d
