"""Safe access to SQLite databases AppleEcho did not create (docs/DATABASE_ACCESS.md).

Built and tested on synthetic databases in Phase 2.5. Phase 3 uses it, with explicit
authorization, for Apple's databases.
"""

from appleecho.dbaccess.connection import open_readonly, quick_check, read_transaction
from appleecho.dbaccess.errors import (
    DatabaseAccessError,
    DatabaseCorruptError,
    DatabaseEmptyError,
    DatabaseLockedError,
    DatabaseMissingError,
    DatabaseUnreadableError,
    SchemaUnsupportedError,
    SnapshotError,
    UnsafePathError,
    WriteAttemptError,
)
from appleecho.dbaccess.paths import file_state, validate_source_path
from appleecho.dbaccess.schema import (
    Capability,
    CapabilityReport,
    Requirement,
    SchemaInfo,
    SchemaProfile,
    check_profile,
    detect_capabilities,
    inspect_schema,
)
from appleecho.dbaccess.snapshot import remove_stale_snapshots, snapshot

__all__ = [
    "Capability",
    "CapabilityReport",
    "DatabaseAccessError",
    "DatabaseCorruptError",
    "DatabaseEmptyError",
    "DatabaseLockedError",
    "DatabaseMissingError",
    "DatabaseUnreadableError",
    "Requirement",
    "SchemaInfo",
    "SchemaProfile",
    "SchemaUnsupportedError",
    "SnapshotError",
    "UnsafePathError",
    "WriteAttemptError",
    "check_profile",
    "detect_capabilities",
    "file_state",
    "inspect_schema",
    "open_readonly",
    "quick_check",
    "read_transaction",
    "remove_stale_snapshots",
    "snapshot",
    "validate_source_path",
]
