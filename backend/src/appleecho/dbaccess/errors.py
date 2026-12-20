"""Structured database errors with safe messages.

Each error has a stable ``code`` and a caller-chosen ``label`` ("messages database"). Messages
never contain a path (a home-folder path reveals the account name), SQL, or a record value.
SQLite's own message is deliberately dropped: it can quote values from constraint failures or
names from a crafted schema.
"""

import sqlite3


class DatabaseAccessError(Exception):
    code = "database_error"
    message = "could not be read"

    def __init__(self, label: str, *, detail_code: str | None = None) -> None:
        self.label = label
        self.detail_code = detail_code or self.code
        super().__init__(f"The {label} {self.message}.")


class UnsafePathError(DatabaseAccessError):
    code = "path_rejected"
    message = "was refused: its location is not allowed"


class DatabaseMissingError(DatabaseAccessError):
    code = "database_missing"
    message = "was not found"


class DatabaseUnreadableError(DatabaseAccessError):
    code = "database_unreadable"
    message = "could not be opened for reading"


class DatabaseCorruptError(DatabaseAccessError):
    code = "database_corrupt"
    message = "is damaged or is not a SQLite database"


class DatabaseLockedError(DatabaseAccessError):
    code = "database_locked"
    message = "is locked by another program; try again shortly"


class DatabaseEmptyError(DatabaseAccessError):
    code = "database_empty"
    message = "contains no tables"


class WriteAttemptError(DatabaseAccessError):
    code = "write_refused"
    message = "is opened read-only; a change was refused"


class SnapshotError(DatabaseAccessError):
    code = "snapshot_failed"
    message = "could not be copied safely"


class SchemaUnsupportedError(DatabaseAccessError):
    """Missing tables or columns, or an unexpected version. Names are schema identifiers only."""

    code = "schema_unsupported"
    message = "has a layout AppleEcho does not support yet"

    def __init__(
        self,
        label: str,
        *,
        missing_tables: tuple[str, ...] = (),
        missing_columns: tuple[str, ...] = (),
        version: int | None = None,
    ) -> None:
        super().__init__(label)
        self.missing_tables = missing_tables
        self.missing_columns = missing_columns
        self.version = version


def translate(exc: sqlite3.Error, label: str) -> DatabaseAccessError:
    """Map a SQLite exception to a safe, structured error (primary result codes, sqlite3.h)."""
    primary = (getattr(exc, "sqlite_errorcode", 0) or 0) & 0xFF
    match primary:
        case 5 | 6:  # SQLITE_BUSY, SQLITE_LOCKED
            return DatabaseLockedError(label)
        case 11 | 26:  # SQLITE_CORRUPT, SQLITE_NOTADB
            return DatabaseCorruptError(label)
        case 14 | 3:  # SQLITE_CANTOPEN, SQLITE_PERM
            return DatabaseUnreadableError(label)
        case 23 | 8:  # SQLITE_AUTH, SQLITE_READONLY
            return WriteAttemptError(label)
    return DatabaseAccessError(label, detail_code=f"sqlite_{primary}" if primary else None)
