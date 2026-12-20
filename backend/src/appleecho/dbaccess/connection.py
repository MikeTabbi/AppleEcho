"""Read-only connections with three independent locks against writing.

1. The file is opened with SQLite's ``mode=ro`` URI parameter: the OS-level open is read-only.
2. ``PRAGMA query_only = ON``: SQLite refuses any statement that would change the database.
3. An authorizer callback allows only reading statements and an allowlist of read-only pragmas,
   so ``ATTACH``, ``VACUUM INTO``, ``PRAGMA writable_schema`` and the like are refused even
   where (1) and (2) would not catch them.

``SQLITE_DBCONFIG_DEFENSIVE`` is on and ``trusted_schema`` is off, so a crafted database cannot
use its schema (views, triggers, defaults) to call risky functions.

``immutable=1`` is **not** used: it tells SQLite to ignore locks and the WAL file, which would read
a live database inconsistently. WAL databases are read normally: committed transactions in the
``-wal`` file are visible, uncommitted ones are not.
"""

import contextlib
import os
import sqlite3
from collections.abc import Iterator, Sequence
from contextlib import contextmanager

from appleecho.dbaccess.errors import (
    DatabaseCorruptError,
    WriteAttemptError,
    translate,
)
from appleecho.dbaccess.paths import validate_source_path

DEFAULT_BUSY_TIMEOUT_MS = 2000

#: Pragmas that read information. Any pragma given a value (``PRAGMA x = y``) is refused.
READ_PRAGMAS = frozenset(
    {
        "table_info", "table_xinfo", "table_list", "index_list", "index_info", "index_xinfo",
        "foreign_key_list", "user_version", "schema_version", "application_id", "journal_mode",
        "page_count", "page_size", "freelist_count", "encoding", "data_version", "quick_check",
        "integrity_check", "compile_options",
    }
)  # fmt: skip

_ALLOWED_ACTIONS = frozenset(
    {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE}
)


def _authorizer(
    action: int, arg1: str | None, arg2: str | None, _db: str | None, _src: str | None
) -> int:
    if action in _ALLOWED_ACTIONS:
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_TRANSACTION and arg1 in {"BEGIN", "COMMIT", "ROLLBACK"}:
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_PRAGMA and arg1 is not None:
        name = arg1.lower()
        # Table-valued pragma functions (pragma_table_info('t')) pass their argument as arg2.
        if name in READ_PRAGMAS and (arg2 is None or name in {"table_info", "table_xinfo",
                                                             "index_list", "index_info",
                                                             "index_xinfo", "foreign_key_list",
                                                             "table_list", "quick_check",
                                                             "integrity_check"}):  # fmt: skip
            return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


def _is_write_refusal(exc: sqlite3.Error) -> bool:
    text = str(exc).lower()
    return "not authorized" in text or "readonly" in text or "read-only" in text


@contextmanager
def open_readonly(
    path: str | os.PathLike[str],
    *,
    label: str,
    allowed_roots: Sequence[str | os.PathLike[str]] | None = None,
    busy_timeout_ms: int = DEFAULT_BUSY_TIMEOUT_MS,
) -> Iterator[sqlite3.Connection]:
    """Open a database we did not create, strictly read-only. Errors are ``DatabaseAccessError``.

    The connection is in autocommit mode; use ``read_transaction`` for a consistent snapshot
    across several queries.
    """
    resolved = validate_source_path(path, label=label, allowed_roots=allowed_roots)
    try:
        conn = sqlite3.connect(
            f"{resolved.as_uri()}?mode=ro",
            uri=True,
            timeout=busy_timeout_ms / 1000,
            autocommit=True,
        )
    except sqlite3.Error as exc:
        raise translate(exc, label) from None
    try:
        try:
            conn.setconfig(sqlite3.SQLITE_DBCONFIG_DEFENSIVE, True)
            conn.setconfig(sqlite3.SQLITE_DBCONFIG_TRUSTED_SCHEMA, False)
            conn.enable_load_extension(False)
            conn.execute("PRAGMA query_only = ON")
            conn.set_authorizer(_authorizer)
            # Touch the schema now, so "not a database" surfaces here rather than mid-query.
            conn.execute("SELECT COUNT(*) FROM sqlite_schema").fetchone()
        except sqlite3.Error as exc:
            raise translate(exc, label) from None
        try:
            yield conn
        except sqlite3.Error as exc:
            if _is_write_refusal(exc):
                raise WriteAttemptError(label) from None
            raise translate(exc, label) from None
    finally:
        conn.close()


@contextmanager
def read_transaction(conn: sqlite3.Connection, *, label: str) -> Iterator[sqlite3.Connection]:
    """Hold one read snapshot for several queries: writes committed meanwhile are not seen."""
    try:
        conn.execute("BEGIN")
        conn.execute("SELECT COUNT(*) FROM sqlite_schema").fetchone()  # start the snapshot now
    except sqlite3.Error as exc:
        raise translate(exc, label) from None
    try:
        yield conn
    finally:
        with contextlib.suppress(sqlite3.Error):
            conn.execute("ROLLBACK")  # read-only: nothing to commit


def quick_check(conn: sqlite3.Connection, *, label: str) -> None:
    """Run ``PRAGMA quick_check``; raise ``DatabaseCorruptError`` unless it reports ``ok``."""
    try:
        rows = conn.execute("PRAGMA quick_check").fetchall()
    except sqlite3.Error as exc:
        raise translate(exc, label) from None
    if [tuple(r) for r in rows] != [("ok",)]:
        raise DatabaseCorruptError(label, detail_code="quick_check_failed")
