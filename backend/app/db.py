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
    checks     TEXT NOT NULL    -- JSON: image size, faces, check results
)
"""


@contextmanager
def connect(storage_dir: Path):
    storage_dir.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(storage_dir / "avatars.db")
    con.row_factory = sqlite3.Row
    try:
        con.execute(SCHEMA)
        yield con
        con.commit()
    finally:
        con.close()


def row_to_dict(row: sqlite3.Row) -> dict:
    d = dict(row)
    d["checks"] = json.loads(d["checks"])
    return d
