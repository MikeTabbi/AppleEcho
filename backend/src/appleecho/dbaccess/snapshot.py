"""SQLite-aware snapshots, for when a direct read-only query is not enough.

Copying a live database file byte by byte can capture a torn state: the main file and the
``-wal`` file are written at different moments. A snapshot here uses SQLite's online backup API
from a read-only connection instead. It copies a transactionally consistent image, including
committed transactions that still live in the WAL file.

Snapshots live in a fresh ``mkdtemp`` folder (mode 0700) as a 0600 file, and the context manager
deletes the folder however the block exits. ``remove_stale_snapshots`` clears folders a crash left
behind; it touches only folders carrying AppleEcho's marker file.
"""

import contextlib
import logging
import os
import shutil
import sqlite3
import stat
import tempfile
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from appleecho.dbaccess.errors import SnapshotError, translate
from appleecho.privacy import ensure_not_protected

PREFIX = "appleecho-snapshot-"
MARKER = ".appleecho-snapshot"
SNAPSHOT_NAME = "snapshot.sqlite"

log = logging.getLogger("appleecho.dbaccess")


@contextmanager
def snapshot(source: sqlite3.Connection, *, label: str, root: Path | None = None) -> Iterator[Path]:
    """Copy ``source`` (an ``open_readonly`` connection) to a private file; delete it afterwards."""
    if root is not None:
        ensure_not_protected(root)
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix=PREFIX, dir=root))  # mkdtemp creates it with 0700
    try:
        (folder / MARKER).touch(mode=0o600)
        target = folder / SNAPSHOT_NAME
        fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        os.close(fd)
        try:
            with contextlib.closing(sqlite3.connect(target)) as dest:
                source.backup(dest)
        except sqlite3.Error as exc:
            raise SnapshotError(label, detail_code=translate(exc, label).code) from None
        if (
            stat.S_IMODE(target.stat().st_mode) & 0o077
            or stat.S_IMODE(folder.stat().st_mode) & 0o077
        ):
            raise SnapshotError(label, detail_code="permissions_not_private")
        yield target
    finally:
        try:
            shutil.rmtree(folder)
        except OSError:
            # Fixed message: the folder path is not logged. remove_stale_snapshots retries later.
            log.warning("A temporary database copy could not be deleted; it will be retried.")


def remove_stale_snapshots(
    root: Path, *, older_than_seconds: float = 3600, now: float | None = None
) -> int:
    """Delete AppleEcho snapshot folders older than the threshold. Returns how many were removed."""
    ensure_not_protected(root)
    if not root.is_dir():
        return 0
    current = time.time() if now is None else now
    removed = 0
    for entry in root.iterdir():
        if not entry.name.startswith(PREFIX) or entry.is_symlink() or not entry.is_dir():
            continue
        if not (entry / MARKER).is_file():
            continue  # not ours: never delete
        if current - entry.stat().st_mtime < older_than_seconds:
            continue
        shutil.rmtree(entry, ignore_errors=True)
        removed += 0 if entry.exists() else 1
    return removed
