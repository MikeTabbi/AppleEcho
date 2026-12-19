"""AppleEcho's normalized SQLite store.

This is AppleEcho's own database, never one of Apple's. It holds the synthetic dataset now and,
from Phase 4, data normalized from read-only snapshots of Apple's databases.
"""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from importlib.resources import files
from pathlib import Path

from appleecho.privacy import ensure_not_protected

SCHEMA_VERSION = 1


def schema_sql() -> str:
    return files("appleecho.store").joinpath("schema.sql").read_text(encoding="utf-8")


@contextmanager
def open_store(path: Path, *, read_only: bool = True) -> Iterator[sqlite3.Connection]:
    """Open an AppleEcho store. Read-only by default; refuses protected Apple locations."""
    ensure_not_protected(path)
    if read_only:
        conn = sqlite3.connect(f"{Path(path).absolute().as_uri()}?mode=ro", uri=True)
    else:
        conn = sqlite3.connect(path)
    try:
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        yield conn
    finally:
        conn.close()
